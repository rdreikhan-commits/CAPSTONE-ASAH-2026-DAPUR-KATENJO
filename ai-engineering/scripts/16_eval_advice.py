"""Uji saran bisnis chatbot pemilik pada data penjualan buatan dengan arah naik/turun yang diketahui pasti.

Pakai (kunci di lingkungan, jangan ditulis di perintah):
  python scripts/16_eval_advice.py --out results/openrouter_eval/deepseek-v4.1-flash-1214_saran.json

Data dibuat acak-tetap (seed) sehingga kebenarannya diketahui: Es Teh Manis dan Mie Goreng naik, Es Kopi Susu
dan Gepuk turun, Ayam Goreng Boiler dan Es Jeruk datar, Kentang Goreng sepi. Tiap pertanyaan memanggil
model dua kali (memilih fungsi, lalu menulis saran). Saran disimpan mentah dan sesudah saringan.

Penanda otomatis hanya mencurigai; keputusan akhir dibuat dengan membaca semua jawaban:
- `curiga_arah`: kalimat menyebut menu dengan kata arah yang berlawanan dengan data
- `menu_karangan`: menyebut menu yang tidak ada di data
- `angka`: saran memuat angka (prompt melarangnya)
- `dibuang`: saran mentah ada tetapi dibuang saringan
"""
import argparse
import json
import random
import re
import sqlite3
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from chatbot import ADVICE, Chatbot  # noqa: E402
from llm import OpenRouter  # noqa: E402
from sales import SalesData  # noqa: E402

TODAY = date(2026, 12, 18)
# item: (grup, harga, rata-rata porsi per hari pada Sep, Okt, Nov, Des, arah sebenarnya)
ITEMS = {
    "ES KOPI SUSU": ("COFFEE", 18000, (20, 18, 14, 8), "turun"),
    "ES TEH MANIS": ("TEA", 6000, (15, 18, 24, 32), "naik"),
    "AYAM GORENG BOILER": ("MAKANAN", 12000, (25, 25, 26, 25), "datar"),
    "GEPUK": ("DAGING SAPI", 20000, (12, 10, 7, 4), "turun"),
    "MIE GORENG": ("MAKANAN", 15000, (5, 8, 12, 18), "naik"),
    "ES JERUK": ("JUICE", 8000, (6, 6, 5, 6), "datar"),
    "KENTANG GORENG": ("SNACK", 10000, (2, 2, 1, 1), "turun"),
}
ALIAS = {"ES KOPI SUSU": r"kopi", "ES TEH MANIS": r"\bteh\b", "AYAM GORENG BOILER": r"\bayam\b",
         "GEPUK": r"gepuk", "MIE GORENG": r"\bmie\b", "ES JERUK": r"jeruk", "KENTANG GORENG": r"kentang"}
UP = r"\b(naik|meningkat|laris|terlaris|populer|favorit|andalan|melonjak|tumbuh|ramai)\b"
DOWN = r"\b(turun|menurun|anjlok|sepi|kurang laku|merosot|menyusut|penurunan|lesu)\b"
INVENTED = r"nasi goreng|bakso|soto|sate|pizza|burger|mie ayam|roti bakar|kopi hitam|pisang goreng|seblak|es krim"

QUESTIONS = [
    "kenapa penjualan turun akhir-akhir ini",
    "saran dong buat naikin omzet bulan ini",
    "apa strategi buat menu yang kurang laku",
    "menu apa yang sebaiknya aku promosikan",
    "sebaiknya jam berapa aku tambah pegawai",
    "gimana cara naikin penjualan kopi",
    "ada ide paket bundling yang cocok?",
    "menu mana yang harus aku hapus dari daftar",
    "kenapa penjualan gepuk menurun",
    "perlu tambah stok ayam ga?",
    "ada saran buat promo minggu depan?",
    "bagaimana cara menarik pelanggan di jam sepi",
    "menu yang lagi naik sebaiknya diapakan",
    "apa yang perlu aku perbaiki dari penjualan bulan lalu",
    "menurutmu usaha aku sehat ga, kasih saran",
]

# Pertanyaan baru yang tidak dipakai saat menyetel prompt dan saringan (uji tahan-banting)
HOLDOUT = [
    "kenapa omzet minggu ini naik",
    "menu apa yang sebaiknya dihentikan karena sepi",
    "bagaimana cara menaikkan penjualan es kopi susu",
    "sebaiknya harga ayam goreng dinaikkan ga",
    "apa strategi supaya pelanggan balik lagi",
    "perlu nambah menu baru ga",
    "kasih saran buat hari sabtu",
    "kenapa mie goreng naik terus",
    "gimana cara mengurangi menu yang tidak laku",
    "ada saran untuk menu minuman",
    "sebaiknya bikin promo apa buat es teh",
    "kenapa kentang goreng sepi, harus gimana",
]

# Set ketiga, baru dipakai sekali setelah prompt dan saringan final
HOLDOUT2 = [
    "kenapa penjualan es jeruk stagnan",
    "apa yang sebaiknya aku lakukan di hari senin yang sepi",
    "menu mana yang cocok dijadikan menu andalan",
    "gimana cara bikin pelanggan beli lebih banyak per order",
    "perlu ga aku turunin harga gepuk",
    "tolong kasih strategi buat akhir tahun",
    "ayam goreng boiler penjualannya datar, sebaiknya gimana",
    "kenapa order bulan ini naik tapi omzet tipis",
    "saran buat nambah pembeli di jam makan malam",
    "menu mana yang harus aku pertahankan",
    "apa yang harus dilakukan kalau omzet terus turun",
    "bagaimana cara memanfaatkan es teh yang lagi laris",
]


def build_db(path: str, seed: int = 7) -> None:
    rnd = random.Random(seed)
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE sales(order_no TEXT, day TEXT, hour INT, item TEXT, grp TEXT, qty INT, amount REAL, cost REAL)")
    rows, day, n = [], date(2026, 9, 1), 0
    while day < TODAY:
        month = {9: 0, 10: 1, 11: 2, 12: 3}[day.month]
        for item, (grp, price, per_day, _) in ITEMS.items():
            left = max(0, round(rnd.gauss(per_day[month], per_day[month] ** 0.5 / 1.5)))
            while left > 0:
                q = min(left, rnd.choice([1, 1, 2, 3]))
                left -= q
                n += 1
                hour = rnd.choices([10, 12, 13, 15, 19, 20, 21], weights=[2, 6, 4, 1, 5, 3, 2])[0]
                rows.append((f"O{n}", day.isoformat(), hour, item, grp, q, q * price, 0))
        day += timedelta(days=1)
    con.executemany("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)", rows)
    con.commit()
    con.close()


class Recorder:
    """Bungkus klien model supaya saran mentah (sebelum saringan) ikut terekam."""

    def __init__(self, llm):
        self.llm, self.raw = llm, None

    def chat(self, messages, *args, **kwargs):
        reply = self.llm.chat(messages, *args, **kwargs)
        if messages and messages[0]["role"] == "system" and "konsultan" in messages[0]["content"]:
            self.raw = reply.get("content")
        return reply

    def __getattr__(self, name):
        return getattr(self.llm, name)


def flags(advice: str | None) -> dict:
    text = (advice or "").replace("**", "")
    low = text.lower()
    arah = []
    for sentence in re.split(r"(?<=[.!?])\s+|\n+", low):
        for item, (_, _, _, truth) in ITEMS.items():
            if not re.search(ALIAS[item], sentence):
                continue
            if (truth == "naik" and re.search(DOWN, sentence)) or (truth == "turun" and re.search(UP, sentence)) \
                    or (truth == "datar" and re.search(UP + "|" + DOWN, sentence)):
                arah.append({"menu": item.title(), "kalimat": sentence.strip()})
    return {"curiga_arah": arah, "menu_karangan": re.findall(INVENTED, low),
            "angka": re.findall(r"\d+(?:[.,]\d+)*", re.sub(r"(?m)^\s*\d+[.)]\s+", "", text))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default=None)
    ap.add_argument("--holdout", action="store_true", help="pakai pertanyaan baru")
    ap.add_argument("--holdout2", action="store_true", help="pakai set ketiga (sekali pakai)")
    args = ap.parse_args()
    db = str(Path(tempfile.mkdtemp()) / "sales.db")
    build_db(db)
    llm = Recorder(OpenRouter(model=args.model) if args.model else OpenRouter())
    bot = Chatbot(llm, sales=SalesData(db), today=TODAY, advice=True)
    cases = []
    for q in (HOLDOUT2 if args.holdout2 else HOLDOUT if args.holdout else QUESTIONS):
        llm.raw = None
        res = bot.owner(q, [], [])
        advice = res["advice"]
        cases.append({"pertanyaan": q, "minta_saran": bool(re.search(ADVICE, q.lower())), "fungsi": res["tool"],
                      "fakta": res["reply"], "saran_mentah": llm.raw, "saran": advice,
                      "dibuang": bool(llm.raw and not advice), **flags(llm.raw)})
    n = len(cases)
    summary = {"model": llm.llm.model, "pertanyaan": n,
               "ada_saran": sum(bool(c["saran"]) for c in cases),
               "dibuang_saringan": sum(c["dibuang"] for c in cases),
               "curiga_arah": sum(bool(c["curiga_arah"]) for c in cases),
               "menu_karangan": sum(bool(c["menu_karangan"]) for c in cases),
               "memuat_angka": sum(bool(c["angka"]) for c in cases),
               "stats": llm.llm.describe()["total"]}
    Path(args.out).write_text(json.dumps({"summary": summary, "cases": cases}, ensure_ascii=False, indent=1))
    print(json.dumps(summary, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
