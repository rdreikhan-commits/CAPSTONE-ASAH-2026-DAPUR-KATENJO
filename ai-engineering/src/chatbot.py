"""Chatbot Dapoer Katendjo dengan model lokal (Ollama), dua persona terpisah.

Alur: pertanyaan -> model memilih SATU fungsi -> kode menjalankan fungsi dan menyusun jawaban.
Model tidak pernah menulis angka, harga, atau nama menu di jawaban. Pembeli tidak punya
fungsi apa pun yang membaca data penjualan.

Bila Ollama mati/lambat, pemilihan fungsi jatuh ke aturan kata kunci.
"""
from __future__ import annotations

import difflib
import json
import logging
import os
import re
import urllib.request
from datetime import date

from parsing import parse_budget, parse_periods, parse_sales_category
from sales import SalesData, rp

log = logging.getLogger("chatbot")


class Ollama:
    def __init__(self, url=None, model=None, timeout=None):
        self.url = (url or os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")).rstrip("/")
        self.model = model or os.getenv("OLLAMA_MODEL", "qwen3.5:2b")
        self.timeout = float(timeout or os.getenv("OLLAMA_TIMEOUT", "60"))

    def chat(self, messages: list[dict], tools: list[dict] | None = None, num_predict: int = 160) -> dict:
        body = {"model": self.model, "messages": messages, "stream": False, "think": False,
                "keep_alive": "30m",
                "options": {"temperature": 0, "num_ctx": 4096, "num_predict": num_predict}}
        if tools:
            body["tools"] = tools
        req = urllib.request.Request(f"{self.url}/api/chat", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.load(resp)["message"]


def _tool(name: str, description: str, properties: dict | None = None, required=()):
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {"type": "object", "properties": properties or {}, "required": list(required)}}}


CUSTOMER_TOOLS = [
    _tool("cari_menu", "Mencari menu dan harga. Untuk pertanyaan 'ada ... tidak', 'harga ...', 'menu ... apa saja'.",
          {"kata_kunci": {"type": "string", "description": "jenis atau nama menu, mis. 'kopi', 'ayam bakar'"}}),
    _tool("lihat_promo", "Daftar promo, diskon, voucher, dan poin member yang berlaku."),
    _tool("info_outlet", "Jam buka, alamat, fasilitas (wifi, musala, parkir), dan nomor WhatsApp."),
    _tool("rekomendasi_menu", "Saran menu favorit atau pelengkap bila pembeli bingung memilih.",
          {"menu": {"type": "string", "description": "menu yang ingin dicarikan pelengkapnya, boleh kosong"}}),
    _tool("siapkan_pesanan", "Memasukkan menu ke pesanan. Hanya bila pembeli ingin memesan/membeli.",
          {"pesanan": {"type": "array", "items": {"type": "object", "properties": {
              "menu": {"type": "string"}, "jumlah": {"type": "integer"}}, "required": ["menu"]}}},
          ["pesanan"]),
]

OWNER_TOOLS = [
    _tool("ringkasan_penjualan", "Omzet, jumlah order, rata-rata belanja, dan perbandingan antar periode."),
    _tool("menu_terlaris", "Peringkat menu: paling laku, paling banyak menghasilkan, atau paling sepi."),
    _tool("tren_menu", "Menu yang penjualannya naik atau turun dibanding periode sebelumnya."),
    _tool("waktu_ramai", "Jam dan hari paling ramai, untuk jadwal pegawai dan persiapan."),
    _tool("pasangan_menu", "Menu yang sering dibeli bersamaan, untuk paket bundling.",
          {"menu": {"type": "string", "description": "nama menu tertentu, boleh kosong"}}),
    _tool("daftar_promo", "Daftar promo yang sedang berjalan di aplikasi."),
]

PROMPTS = {
    "customer": "Anda asisten pemesanan Dapoer Katendjo. Panggil satu fungsi yang paling sesuai dengan "
                "pesan pembeli. Jika pesan hanya sapaan atau di luar topik rumah makan, jawab tanpa fungsi.",
    "owner": "Anda asisten bisnis pemilik Dapoer Katendjo. Panggil satu fungsi yang paling sesuai. "
             "Periode dan kategori sudah dibaca sistem. Jika di luar topik bisnis, jawab tanpa fungsi.",
}
HELP = {
    "customer": "Halo! Saya bisa bantu cari menu dan harga, cek promo, info jam buka, memberi rekomendasi, "
                "atau menyiapkan pesanan. Contoh: \"pesan 2 es teh manis\".",
    "owner": "Saya bisa bantu: ringkasan penjualan, menu terlaris/sepi, tren naik-turun, jam ramai, "
             "pasangan menu untuk bundling, dan daftar promo. Contoh: \"menu minuman terlaris bulan lalu\".",
}
KEYWORDS = {
    "customer": [(r"promo|diskon|voucher|poin", "lihat_promo"),
                 (r"\bjam\b|\bbuka\b|tutup|alamat|lokasi|di ?mana|wifi|musala|parkir|whatsapp|\bwa\b", "info_outlet"),
                 (r"\b(pesan|order|beli)\b", None),  # butuh model untuk membaca isi pesanan
                 (r"rekomend|saran|bingung|enak|favorit|best ?seller|terlaris", "rekomendasi_menu"),
                 (r"menu|harga|\bada\b|\bcari\b", "cari_menu")],
    "owner": [(r"promo|diskon|voucher", "daftar_promo"),
              (r"\bjam\b|ramai|hari apa", "waktu_ramai"),
              (r"bersama|barengan|pasangan|bundl|kombinasi", "pasangan_menu"),
              (r"\bnaik\b|\bturun\b|tren|menurun|meningkat", "tren_menu"),
              (r"terlaris|laris|\blaku\b|sepi|favorit", "menu_terlaris"),
              (r"omzet|penjualan|pendapatan|\border\b|transaksi|ringkas|performa|bandingkan", "ringkasan_penjualan")],
}
ADVICE = r"saran|sebaiknya|strategi|harus|perlu|bagaimana cara|gimana cara|\bide\b|kenapa|mengapa"
FOLLOWUP = r"^\s*(kalau|kalo|gimana|bagaimana kalau|terus|lalu|dan|yang)\b"


def keyword_route(role: str, message: str):
    for pattern, name in KEYWORDS[role]:
        if re.search(pattern, message.lower()):
            return (name, {"kata_kunci": message} if name == "cari_menu" else {}) if name else None
    return None


def select_tool(llm, role: str, message: str, history: list[dict]):
    """(nama_fungsi, argumen) pilihan model, atau None bila model tidak memanggil fungsi."""
    messages = [{"role": "system", "content": PROMPTS[role]}]
    messages += [{"role": h["role"], "content": h["content"][:300]} for h in history[-4:]]
    messages.append({"role": "user", "content": message})
    tools = CUSTOMER_TOOLS if role == "customer" else OWNER_TOOLS
    calls = llm.chat(messages, tools).get("tool_calls") or []
    names = {t["function"]["name"] for t in tools}
    for call in calls:
        fn = call.get("function", {})
        args = fn.get("arguments") or {}
        if isinstance(args, str):
            try:
                args = json.loads(args)
            except ValueError:
                args = {}
        if fn.get("name") in names:
            return fn["name"], args if isinstance(args, dict) else {}
    return None


def _result(reply, tool=None, source="none", actions=None, advice=None):
    return {"reply": reply, "advice": advice, "actions": actions or [], "tool": tool, "source": source}


# ================= PEMBELI =================
STOPWORDS = set("menu apa saja aja ada yang di ke dan atau dong kak min mau cari carikan harga berapa tidak gak "
                "enggak nggak punya jual lihat tolong saya aku kami untuk dengan bawah dibawah budget maks maksimal "
                "rp ribu rb k an nya kah sih deh ya itu ini rekomendasi".split())
CATEGORY_WORDS = {
    "minuman": {"Coffee", "Milk Base", "Juice", "Mocktail", "Tea"}, "makanan": {"Makanan"},
    "makan": {"Makanan"}, "kopi": {"Coffee"}, "coffee": {"Coffee"}, "jus": {"Juice"}, "juice": {"Juice"},
    "teh": {"Tea"}, "tea": {"Tea"}, "mocktail": {"Mocktail"}, "dessert": {"Dessert"},
    "cemilan": {"Dessert"}, "camilan": {"Dessert"},
}


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", str(text).lower())


def match_menu(name: str, menus: list[dict]) -> list[dict]:
    """Menu yang cocok dengan sebutan pembeli: persis, lalu mengandung semua kata, lalu mirip ejaan."""
    want = " ".join(_tokens(name))
    if not want:
        return []
    exact = [m for m in menus if " ".join(_tokens(m["name"])) == want]
    if exact:
        return exact[:1]
    subset = [m for m in menus if set(want.split()) <= set(_tokens(m["name"]))]
    if subset:
        return subset
    by_name = {" ".join(_tokens(m["name"])): m for m in menus}
    return [by_name[n] for n in difflib.get_close_matches(want, by_name, n=3, cutoff=0.75)]


def search_menu(keyword: str, message: str, menus: list[dict]) -> str:
    words = _tokens(keyword) or _tokens(message)
    cats = set().union(*[CATEGORY_WORDS[w] for w in words if w in CATEGORY_WORDS], set())
    budget = parse_budget(message)
    terms = [w for w in words if w not in STOPWORDS and w not in CATEGORY_WORDS and not re.fullmatch(r"\d+k?", w)]
    found = [m for m in menus
             if (not cats or m.get("category") in cats)
             and (budget is None or m["price"] <= budget)
             and all(t in f"{m['name']} {m.get('desc', '')}".lower() for t in terms)]
    # nama yang cocok lebih relevan daripada deskripsi; lalu yang paling laku
    found.sort(key=lambda m: (-sum(t in m["name"].lower() for t in terms), -m.get("soldCount", 0), m["price"]))
    limit_text = f" di bawah {rp(budget)}" if budget else ""
    if not found:
        what = " ".join(terms) or "itu"
        return f"Maaf, tidak ada menu yang cocok dengan \"{what}\"{limit_text}."
    lines = [f"- {m['name']}: {rp(m['price'])}" for m in found[:6]]
    more = f"\n({len(found) - 6} menu lain bisa dilihat di katalog.)" if len(found) > 6 else ""
    return f"Menu yang tersedia{limit_text}:\n" + "\n".join(lines) + more


def promo_text(catalog: dict) -> str:
    lines = []
    for p in catalog.get("promos", []):
        if not p.get("active"):
            continue
        value = f"{p['value']}%" if p.get("type") == "PERCENT" else rp(p["value"])
        lines.append(f"- {p['code']}: {p['title']} (diskon {value}, minimal belanja {rp(p.get('minSpend', 0))})")
    head = "Promo yang berlaku:\n" + "\n".join(lines) if lines else "Saat ini belum ada voucher promo aktif."
    rules = catalog.get("memberRules") or []
    return "\n".join([head, *[f"- {r}" for r in rules]])


def outlet_text(outlet: dict) -> str:
    rows = [("Jam buka", outlet.get("openHours")), ("Alamat", outlet.get("address")),
            ("Fasilitas", ", ".join(outlet.get("facilities") or [])), ("WhatsApp", outlet.get("whatsapp"))]
    return "\n".join(f"{k}: {v}" for k, v in rows if v) or "Info outlet belum tersedia."


def recommend_text(args: dict, catalog: dict, cart: list[str], model, mapping: list[dict]) -> str:
    menus = {m["id"]: m for m in catalog.get("menus", [])}
    named = match_menu(args.get("menu") or "", list(menus.values()))
    context_ids = [named[0]["id"]] if named else cart
    to_pos = {r["app_menu_id"]: r["olsera_items"] for r in mapping}
    from_pos = {}
    for r in mapping:
        for item in r["olsera_items"]:
            from_pos.setdefault(item, r["app_menu_id"])
    context = [to_pos[i][0] for i in context_ids if to_pos.get(i)]
    picked, paired = [], False
    for rec in (model.recommend(context, 25) if model else []):
        mid = from_pos.get(rec.item)
        if mid in menus and mid not in context_ids and mid not in picked:
            picked.append(mid)
            paired = paired or rec.type == "cross_sell"
        if len(picked) == 4:
            break
    if not picked:
        return "Maaf, rekomendasi belum tersedia. Silakan lihat katalog menu."
    head = "Sering dipesan bersama pilihanmu:" if paired else "Menu favorit pelanggan:"
    return "\n".join([head] + [f"- {menus[i]['name']}: {rp(menus[i]['price'])}" for i in picked])


def prepare_order(args: dict, menus: list[dict]):
    """Cocokkan isi pesanan. Tidak membuat order; pembeli menekan tombol untuk memasukkan ke keranjang."""
    wanted = args.get("pesanan")
    if isinstance(wanted, str):
        try:
            wanted = json.loads(wanted)
        except ValueError:
            wanted = [{"menu": wanted}]
    items, notes = [], []
    for row in wanted if isinstance(wanted, list) else []:
        if not isinstance(row, dict) or not row.get("menu"):
            continue
        try:
            qty = min(max(int(row.get("jumlah") or 1), 1), 20)
        except (TypeError, ValueError):
            qty = 1
        found = match_menu(row["menu"], menus)
        if len(found) == 1:
            m = found[0]
            items.append({"menuId": m["id"], "name": m["name"], "qty": qty, "price": m["price"]})
        elif found:
            options = ", ".join(m["name"] for m in found[:5])
            notes.append(f"\"{row['menu']}\" ada beberapa pilihan: {options}. Mau yang mana?")
        else:
            notes.append(f"\"{row['menu']}\" tidak ada di menu yang tersedia.")
    lines = []
    if items:
        lines += ["Ini pesananmu:"] + [f"- {i['qty']}x {i['name']}: {rp(i['price'] * i['qty'])}" for i in items]
        lines.append(f"Subtotal {rp(sum(i['price'] * i['qty'] for i in items))} (sebelum promo). "
                     "Tekan tombol di bawah untuk memasukkan ke keranjang.")
    lines += notes
    if not lines:
        lines = ["Mau pesan apa? Sebutkan nama menu dan jumlahnya."]
    return "\n".join(lines), ([{"type": "add_to_cart", "items": items}] if items else [])


# ================= PEMILIK =================
def owner_promo_text(promos: list[dict]) -> str:
    if not promos:
        return "Belum ada promo di aplikasi."
    lines = [f"- {p['code']} ({'aktif' if p.get('active') else 'nonaktif'}): {p['title']}, "
             f"dipakai {p.get('usageCount', 0)} kali, total diskon {rp(p.get('totalDiscountGiven', 0))}"
             for p in promos]
    return "\n".join(["Promo di aplikasi:", *lines,
                      "Catatan: ekspor Olsera tidak mencatat voucher, jadi dampak promo terhadap "
                      "penjualan belum bisa diukur."])


def safe_advice(advice: str, facts: str) -> str | None:
    """Buang saran yang memuat angka di luar data (indikasi karangan model)."""
    def numbers(text):
        text = re.sub(r"(?m)^\s*\d+[.)]\s+", "", text)  # penomoran daftar
        return {n.replace(".", "") for n in re.findall(r"\d+(?:[.,]\d+)*", text)}

    advice = (advice or "").replace("**", "").strip()
    return advice if advice and numbers(advice) <= numbers(facts) else None


class Chatbot:
    def __init__(self, llm, sales: SalesData | None = None, recommender=None, mapping=None, today=None):
        self.llm, self.sales, self.recommender = llm, sales, recommender
        self.mapping = mapping or []
        self._today = today

    @property
    def today(self) -> date:
        fixed = self._today or os.getenv("CHAT_TODAY")
        return date.fromisoformat(str(fixed)) if fixed else date.today()

    def _choose(self, role, message, history):
        try:
            choice = select_tool(self.llm, role, message, history)
            if choice:
                return choice, "model"
        except Exception as e:  # Ollama mati, timeout, respons rusak
            log.warning("model lokal gagal: %s", e)
        choice = keyword_route(role, message)
        return choice, "keyword" if choice else "none"

    def customer(self, message: str, history: list[dict], catalog: dict, cart: list[str]) -> dict:
        choice, source = self._choose("customer", message, history)
        if not choice:
            return _result(HELP["customer"])
        name, args = choice
        menus = [m for m in catalog.get("menus", []) if m.get("available", True)]
        catalog = {**catalog, "menus": menus}
        actions = []
        if name == "cari_menu":
            reply = search_menu(str(args.get("kata_kunci") or ""), message, menus)
        elif name == "lihat_promo":
            reply = promo_text(catalog)
        elif name == "info_outlet":
            reply = outlet_text(catalog.get("outlet", {}))
        elif name == "rekomendasi_menu":
            reply = recommend_text(args, catalog, cart, self.recommender, self.mapping)
        else:
            reply, actions = prepare_order(args, menus)
        return _result(reply, name, source, actions)

    def owner(self, message: str, history: list[dict], promos: list[dict]) -> dict:
        choice, source = self._choose("owner", message, history)
        wants_advice = bool(re.search(ADVICE, message.lower()))
        if not choice:
            if not wants_advice:
                return _result(HELP["owner"])
            choice = ("ringkasan_penjualan", {})
        name, args = choice
        if name == "daftar_promo":
            facts = owner_promo_text(promos)
        else:
            facts = self._sales_facts(name, args, message, history)
        advice = self._advise(message, facts) if wants_advice else None
        return _result(facts, name, source, advice=advice)

    def _sales_facts(self, name, args, message, history) -> str:
        s = self.sales
        text, periods = message, parse_periods(message, self.today)
        previous = next((h["content"] for h in reversed(history) if h["role"] == "user"), "")
        if previous and re.search(FOLLOWUP, message.lower()):  # "kalau bulan lalu?" mewarisi konteks
            text = f"{previous} {message}"
            periods = periods or parse_periods(previous, self.today)
        asked = periods or [s.default_period()]
        clipped = [s.clip(p) for p in asked[:2]]
        for original, p in zip(asked, clipped):
            if p is None:
                return s.no_data(original)
        clipped.sort(key=lambda p: p.start)
        period = clipped[-1]
        compare = clipped[0] if len(clipped) == 2 else None
        category = parse_sales_category(message) or parse_sales_category(text)
        low = text.lower()
        if name == "menu_terlaris":
            return s.top_items(period, category,
                               by_revenue=bool(re.search(r"omzet|pendapatan|rupiah|menghasilkan", low)),
                               worst=bool(re.search(r"sepi|kurang laku|tidak laku|gak laku|sedikit|jarang|terendah", low)))
        if name == "tren_menu":
            return s.trend(period, category)
        if name == "waktu_ramai":
            return s.busy_times(period)
        if name == "pasangan_menu":
            return s.pairs(period, str(args.get("menu") or "").strip())
        return s.summary(period, compare)

    def _advise(self, question: str, facts: str) -> str | None:
        prompt = ("Anda konsultan usaha rumah makan. Berdasarkan DATA, beri paling banyak 2 saran tindakan "
                  "yang konkret dan singkat dalam bahasa Indonesia. Jangan menulis angka.")
        try:
            reply = self.llm.chat([{"role": "system", "content": prompt},
                                   {"role": "user", "content": f"DATA:\n{facts}\n\nPertanyaan: {question}"}],
                                  num_predict=220)
        except Exception as e:
            log.warning("model lokal gagal memberi saran: %s", e)
            return None
        return safe_advice(reply.get("content", ""), facts)
