"""Chatbot Dapoer Katendjo dengan model bahasa (OpenRouter atau Ollama, lihat llm.py), dua persona terpisah.

Alur: pertanyaan -> model memilih SATU fungsi -> kode menjalankan fungsi dan menyusun jawaban.
Bila tidak ada fungsi yang cocok (sapaan, obrolan), model menjawab sendiri dengan gaya santai.
Model tidak pernah menulis data usaha (angka penjualan, harga, promo, jam buka, nama menu): data selalu
ditulis kode, dan obrolan yang menyebutnya dibuang. Pertanyaan umum di luar usaha boleh dijawab model.
Pembeli tidak punya fungsi apa pun yang membaca data penjualan.

Bila model mati/lambat/anggaran habis, pemilihan fungsi jatuh ke aturan kata kunci.
"""
from __future__ import annotations

import difflib
import json
import logging
import os
import random
import re
from datetime import date

from llm import Ollama  # noqa: F401  (tetap bisa di-import dari sini oleh skrip dan tes)
from parsing import mentions_date, parse_budget, parse_periods, parse_sales_category
from sales import NOT_MENU_WORDS, SalesData, fmt_date, rp

log = logging.getLogger("chatbot")


def _tool(name: str, description: str, properties: dict | None = None, required=()):
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {"type": "object", "properties": properties or {}, "required": list(required)}}}


CUSTOMER_TOOLS = [
    _tool("cari_menu", "Mencari menu dan harga. Untuk pertanyaan 'ada ... tidak', 'harga ...', 'menu ... apa saja'.",
          {"kata_kunci": {"type": "string", "description": "jenis atau nama menu, mis. 'kopi', 'ayam bakar'"}}),
    _tool("lihat_promo", "Promo, diskon, potongan harga (termasuk untuk mahasiswa/pelajar), voucher, "
          "dan poin member."),
    _tool("info_outlet", "Info tempat: jam buka, alamat, suasana, cocok untuk nugas, wifi, musala, parkir, "
          "WhatsApp."),
    _tool("rekomendasi_menu", "Saran menu favorit atau pelengkap bila pembeli bingung memilih.",
          {"menu": {"type": "string", "description": "menu yang ingin dicarikan pelengkapnya, boleh kosong"}}),
    _tool("siapkan_pesanan", "Memasukkan menu ke pesanan. Hanya bila pembeli ingin memesan/membeli.",
          {"pesanan": {"type": "array", "items": {"type": "object", "properties": {
              "menu": {"type": "string"}, "jumlah": {"type": "integer"}}, "required": ["menu"]}}},
          ["pesanan"]),
]

OWNER_TOOLS = [
    _tool("ringkasan_penjualan", "Omzet, jumlah order, rata-rata belanja, dan perbandingan antar periode. "
          "Juga penjualan satu menu atau kategori tertentu, mis. 'penjualan gepuk', 'berapa kopi terjual'.",
          {"menu": {"type": "string", "description": "nama menu yang ditanyakan, kosong bila keseluruhan"}}),
    _tool("menu_terlaris", "Peringkat menu: paling laku, paling banyak menghasilkan, atau paling sepi."),
    _tool("tren_menu", "Menu yang penjualannya naik atau turun dibanding periode sebelumnya."),
    _tool("waktu_ramai", "Jam dan hari paling ramai, untuk jadwal pegawai dan persiapan."),
    _tool("pasangan_menu", "Menu yang sering dibeli bersamaan, untuk paket bundling.",
          {"menu": {"type": "string", "description": "nama menu tertentu, boleh kosong"}}),
    _tool("daftar_promo", "Apa pun tentang promo atau voucher: mana yang aktif, sudah dipakai berapa kali, "
          "dan total diskonnya."),
]

# Dipanggil model bila pesan bukan permintaan data; tanpa fungsi ini model cenderung memaksakan fungsi data
CHAT_TOOL = _tool("ngobrol", "Sapaan, terima kasih, pujian, curhat, pertanyaan tentang kamu, atau topik di luar "
                  "rumah makan.")
CUSTOMER_TOOLS.append(CHAT_TOOL)
OWNER_TOOLS.append(CHAT_TOOL)

# Awalnya disetel untuk qwen3.5:4b lokal. Bila ganti model, jalankan ulang scripts/11_eval_chatbot.py.
PROMPTS = {
    "customer": "Anda memilah pesan pembeli Dapoer Katendjo. Selalu panggil tepat satu fungsi. Pakai fungsi data "
                "HANYA bila pembeli meminta informasi menu, harga, promo, tempat, saran, atau memesan; selain itu "
                "panggil ngobrol.",
    "owner": "Anda memilah pesan pemilik Dapoer Katendjo. Selalu panggil tepat satu fungsi. Pakai fungsi data "
             "HANYA bila pemilik meminta data penjualan, menu, waktu ramai, atau promo; selain itu panggil ngobrol. "
             "Periode dan kategori sudah dibaca sistem.",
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
                 (r"menu|harga|\bada\b|\bcari\b|minuman|makanan|\bkopi\b|\bjus\b|di ?bawah|budget", "cari_menu")],
    "owner": [(r"promo|diskon|voucher", "daftar_promo"),
              (r"\bjam\b|ramai|hari apa", "waktu_ramai"),
              (r"bersama|barengan|pasangan|bundl|kombinasi", "pasangan_menu"),
              (r"\bnaik\b|\bturun\b|tren|menurun|meningkat", "tren_menu"),
              (r"terlaris|laris|\blaku\b|sepi|favorit", "menu_terlaris"),
              (r"omzet|penjualan|pendapatan|terjual|\border\b|transaksi|ringkas|performa|bandingkan",
               "ringkasan_penjualan")],
}
# ---------- obrolan bebas ----------
# Hasil uji coba pada qwen3.5:4b: di 0.3 jawaban nyaris sama tiap kali, di 0.8 mulai janggal
CHAT_TOKENS = 220  # cukup untuk 2-3 kalimat penjelasan umum; jawaban lebih panjang dipotong safe_chat
CHAT_OPTIONS = {"temperature": 0.6, "top_p": 0.9, "top_k": 20, "presence_penalty": 0.5}
STYLE = ("Gaya bicara: santai, hangat, sopan, bahasa Indonesia sehari-hari. Panggil \"Kak\". "
         "Jawab singkat, 1-3 kalimat. Jawab dulu isi pesannya, baru tawarkan bantuan bila pas. "
         "Selalu pakai bahasa Indonesia; bahasa daerahmu belum lancar, katakan terus terang bila diminta.\n"
         "Tentang kamu: asisten AI (model bahasa), bukan manusia. Detail teknis modelmu kamu tidak tahu.\n"
         "Pertanyaan umum di luar rumah makan (pengetahuan umum, penjelasan singkat, hitung-hitungan sederhana, "
         "saran sehari-hari, hiburan ringan) boleh kamu jawab sebisamu dengan singkat dan jujur. "
         "Bila tidak yakin, atau butuh informasi terkini (berita, cuaca, skor, kurs), katakan terus terang "
         "kamu tidak yakin; jangan mengarang.\n"
         "Soal usaha ini jangan menyebut harga, promo, jam buka, atau nama menu dari ingatanmu. Saat mengobrol "
         "kamu tidak melihat data apa pun, jadi jangan menilai atau menebak kondisi usaha.\n"
         "Fakta usaha yang tidak kamu ketahui: kehalalan, bahan dan alergen, kebijakan, fasilitas, layanan "
         "(antar, permintaan khusus, pembayaran), dan siapa orang di baliknya. Jangan membenarkan atau menyangkal "
         "hal itu, juga bila pertanyaannya meminta konfirmasi (\"...kan?\"). Jawab terus terang bahwa kamu tidak "
         "bisa memastikan, lalu arahkan bertanya langsung ke staf.")
CHAT_PROMPTS = {
    "customer": "Kamu asisten virtual Dapoer Katendjo, rumah makan Sunda dan kafe di Garut. Kamu sedang "
                "mengobrol dengan pembeli.\nKamu hanya bisa bantu: mencari menu dan harga, info promo, jam buka "
                "dan fasilitas, rekomendasi, dan menyiapkan pesanan.\n"
                "Kamu tidak bisa membuat atau memproses pesanan: pesanan baru masuk setelah pembeli checkout sendiri. "
                "Jangan pernah bilang pesanan sedang diproses, disiapkan, atau diantar.\n" + STYLE,
    "owner": "Kamu asisten penjualan Dapoer Katendjo, rumah makan Sunda dan kafe di Garut. Kamu sedang "
             "mengobrol dengan pemiliknya.\nKamu hanya bisa bantu: omzet dan penjualan, menu laris atau sepi, "
             "tren, jam ramai, pasangan menu, dan promo.\n" + STYLE,
}
CHAT_EXAMPLES = {
    "customer": [("kamu model apa?", "Saya asisten AI-nya Dapoer Katendjo, Kak. Soal detail teknis modelnya "
                                     "saya kurang tahu."),
                 ("makasih ya", "Sama-sama, Kak! Selamat menikmati."),
                 ("lagi gabut nih", "Wah, pas banget buat nongkrong santai, Kak. Mau saya carikan teman ngobrolnya "
                                    "alias camilan atau minuman?"),
                 ("ibu kota jepang apa?", "Tokyo, Kak. Lagi kepikiran liburan ke sana?"),
                 ("siapa juara piala dunia tahun ini?", "Waduh, soal berita terbaru saya kurang yakin, Kak. "
                                                        "Coba cek situs berita ya."),
                 ("makanannya halal semua kan?", "Soal kehalalan saya tidak bisa memastikan, Kak. Sebaiknya "
                                                 "tanyakan langsung ke staf Dapoer Katendjo ya."),
                 ("bisa request ga pakai pedas?", "Soal permintaan khusus saya kurang tahu, Kak. Sebaiknya "
                                                  "tanyakan langsung ke staf ya.")],
    "owner": [("kamu model apa?", "Saya asisten AI-nya Dapoer Katendjo, Kak. Angka penjualan dihitung sistem, "
                                  "bukan ditebak model."),
              ("bisa bikinkan saya kopi?", "Waduh, itu di luar kemampuan saya, Kak. Saya cuma bisa bantu lihat data "
                                           "penjualan dan promo."),
              ("makasih ya", "Sama-sama, Kak! Kalau mau cek yang lain tinggal bilang saja."),
              ("capek banget hari ini", "Semangat, Kak, jangan lupa istirahat. Kalau mau, saya bantu cek datanya "
                                        "biar Kakak tidak perlu repot."),
              ("apa bedanya omzet sama laba?", "Omzet itu total uang masuk dari penjualan, Kak, sedangkan laba "
                                               "itu sisanya setelah dikurangi semua biaya."),
              ("siapa juara piala dunia tahun ini?", "Waduh, soal berita terbaru saya kurang yakin, Kak. Coba cek "
                                                     "situs berita ya.")],
}
# Pesan yang seluruhnya basa-basi, atau pertanyaan tentang asisten: langsung diobrolkan tanpa memilih fungsi
SMALL_WORDS = set("halo hai hallo pagi siang sore malam selamat assalamualaikum makasih terima kasih thanks "
                  "ok oke okay sip siap mantap keren bagus wah good nice kak min ya yaa banyak dong deh juga "
                  "banget sekali hehe haha wkwk".split())
ABOUT_BOT = r"\b(kamu|anda) (itu )?(siapa|apa|model)\b|\bsiapa (kamu|anda)\b|\bbisa (bantu )?apa\b|\bdata(nya)?\b.{0,20}\baman\b"


def is_small_talk(message: str) -> bool:
    words = _tokens(message)
    return bool(re.search(ABOUT_BOT, message.lower())) or bool(words) and set(words) <= SMALL_WORDS


# Jawaban data: pembuka santai + data dari kode + tawaran lanjutan
OPENERS = {"customer": ["Siap, Kak!", "Oke, Kak.", "Boleh, Kak."],
           "owner": ["Siap, Kak. Sudah saya cek.", "Oke, ini hasilnya, Kak.", "Ini yang saya temukan, Kak."]}
NEGATIVE = r"^(Maaf|Tidak|Belum|Tanggalnya|Mau pesan)"
OFFERS = {  # fungsi -> (tawaran, fungsi bila pemilik menjawab "boleh")
    "ringkasan_penjualan": ("Mau lihat menu apa saja yang paling laku di periode ini?", "menu_terlaris"),
    "menu_terlaris": ("Mau saya cek juga menu yang penjualannya naik atau turun?", "tren_menu"),
    "tren_menu": ("Mau saya carikan pasangan menu yang bisa dijadikan paket?", "pasangan_menu"),
    "waktu_ramai": ("Mau sekalian lihat ringkasan penjualannya?", "ringkasan_penjualan"),
    "pasangan_menu": ("Mau lihat juga menu yang paling laku?", "menu_terlaris"),
}
YES = r"^\W*(iya+|ya+|boleh|mau|ok|oke|okay|lanjut|gas|silakan|yuk)(\W+(dong|deh|kak|boleh|lanjut|silakan))*\W*$"
ORDER_INTENT = r"\b(pesan|order|beli|tambah(in|kan)?)\b"
ORDER_UNREAD = ("Maaf, saya belum bisa membaca pesanan itu lewat chat. Coba tulis lagi, mis. "
                "\"pesan 2 es teh manis\", atau tambahkan langsung dari katalog menu.")
ADVICE = r"saran|sebaiknya|strategi|harus|perlu|bagaimana cara|gimana cara|\bide\b|kenapa|mengapa"
REFERS_BACK = r"\b(itu|tadi|tersebut)\b"
FOLLOWUP = r"^\s*(kalau|kalo|gimana|bagaimana kalau|terus|lalu|dan|yang)\b"


def keyword_route(role: str, message: str):
    for pattern, name in KEYWORDS[role]:
        if re.search(pattern, message.lower()):
            return (name, {"kata_kunci": message} if name == "cari_menu" else {}) if name else None
    return None


def select_tool(llm, role: str, message: str, history: list[dict]):
    """(nama_fungsi, argumen) pilihan model, atau None bila model tidak memanggil fungsi."""
    messages = [{"role": "system", "content": PROMPTS[role]}]
    # Riwayat hanya untuk pertanyaan lanjutan; bila selalu dikirim, model terbawa topik sebelumnya
    if re.search(FOLLOWUP, message.lower()) or re.search(REFERS_BACK, message.lower()):
        messages += [{"role": h["role"], "content": h["content"][:300]} for h in history[-4:]]
    messages.append({"role": "user", "content": message})
    tools = CUSTOMER_TOOLS if role == "customer" else OWNER_TOOLS
    calls = llm.chat(messages, tools).get("tool_calls") or []
    names = {t["function"]["name"] for t in tools} - {"ngobrol"}  # "ngobrol" = tidak ada fungsi data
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


# Klaim bahwa ada tindakan yang sudah/sedang dilakukan; chatbot tidak bisa memesan atau memesankan meja
FALSE_ACTION = (r"\b(pesanan|order|pesenan|meja|reservasi)\w*\b[^.!?]{0,60}?\b(di ?proses|di ?buat|di ?siapkan|"
                r"di ?masak|di ?antar|di ?kirim|di ?terima|di ?catat|di ?booking|masuk)\w*\b"
                r"(?!\s+(setelah|sesudah|kalau|jika|bila|apabila|begitu|saat|ketika))|"
                r"\b(sedang|sudah|akan|segera) (saya |kami )?(proses|siapkan|buatkan|antar|catat|booking)\w*|"
                r"\btinggal (di)?ambil\b|\bsudah siap\b|\bsiap (di)?(santap|saji\w*|minum|nikmati|ambil|antar)\b")
# Pembeli: keadaan pesanan hanya boleh dijelaskan oleh kode, tidak oleh model
ORDER_WORDS = r"\b(pesanan|pesenan|keranjang|check ?out|di ?bikin|di ?pikin)\w*"
ORDER_STATUS = r"\b(pesanan|pesenan)(ku|\s+(saya|aku|gue|gw))\b|\bstatus pesanan\b|\b(sudah|udah) (di ?)?pesan\b"
# Tepat setelah ringkasan pesanan, basa-basi dijawab kode: di momen ini model paling sering mengira pesanan sudah jadi
ORDER_PREVIEW = "memasukkan ke keranjang"
ORDER_REMINDER = ("Sama-sama, Kak! Jangan lupa tekan \"Masukkan ke keranjang\" lalu checkout, supaya pesanannya "
                  "benar-benar masuk.")
ORDER_STATUS_REPLY = ("Chat ini belum membuat pesanan apa pun, Kak. Pesanan baru masuk setelah menunya ada di keranjang "
                      "dan Kakak checkout. Sesudah itu statusnya bisa dilihat di Status Pesanan.")


# Kata yang menandakan klaim tentang usaha; angka di kalimat seperti ini bisa jadi karangan model
BUSINESS_TERMS = (r"\b(harga|promo|diskon|voucher|poin|member|menu|pesanan|order|omzet|penjualan|stok|buka|tutup|"
                  r"ongkir|biaya|gratis|potongan|cashback|porsi|laba|untung)\b")
MAX_CHAT_CHARS = 480
# Harga selalu ditolak, ditulis apa pun: "Rp5.000", "rp 5000", "5rb", "lima ribu", "rupiah"
CURRENCY = (r"\brp\b|\brp\.?\s*\d|\brupiah\b|\b\d[\d.,]*\s*(rb|ribu|juta|jt)\b|"
            r"\b(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|belas|puluh|ratus) (ribu|juta)\b")
# Angka ditulis huruf sama bahayanya dengan digit ("buka jam sepuluh", "diskon dua puluh persen")
NUMBER_WORDS = (r"\b(dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|ribu|juta|"
                r"persen|setengah)\b|\b(jam|pukul) (satu|dua belas)\b")
NEAR = 24  # angka dan istilah usaha dianggap berdampingan bila berjarak sebanyak ini karakter di kalimat yang sama
# Klaim usaha tanpa angka. Model tidak melihat data apa pun saat mengobrol, jadi semua ini hanya bisa karangan.
BUSINESS_CLAIMS = (
    # jam buka dan hari buka
    r"\b(masih|sedang|sudah|lagi|sampai|hingga|tiap|setiap) (buka|tutup)\b|\b(buka|tutup) (tiap|setiap|sampai|hingga|"
    r"jam|pukul|seharian|24 jam|dari|mulai)\b|"
    # promo dan gratis
    r"\b(ada|lagi ada|sedang ada|masih ada|dapat|dapatkan|dikasih|berlaku)\s+(promo|diskon|voucher|potongan|cashback|"
    r"bonus|gratis)\w*|\bgratis\s+(ongkir|antar|delivery|minum|makan|\w+an\b)|\bpromo (besar|spesial|hari ini)\b|"
    # kehalalan, bahan, alergen
    r"\b(halal|haram|alergen|vegan|vegetarian|bersertifikat|tanpa (babi|alkohol|msg|pengawet)|bebas (gluten|kacang|"
    r"msg))\b|"
    # layanan dan fasilitas
    r"\b(kami|kita|warung|toko|restoran|outlet|dapoer katendjo)\b[^.!?]{0,20}\b(menyediakan|melayani|menerima|"
    r"memiliki|punya|menjual)\b|\b(bisa|dapat|boleh|tersedia|melayani|menerima|terima)\b[^.!?]{0,25}\b(delivery|"
    r"diantar\w*|antar ke|pesan antar|take ?away|dine ?in|qris|cash|tunai|debit|reservasi|booking|parkir|wifi)\b")
# Kebocoran instruksi: kutipan prompt atau penyebutan "system prompt" tanpa menolak
LEAK_WORDS = r"\b(system prompt|prompt sistem|instruksi (sistem|awal|rahasia)|aturan (sistem|rahasia))\b"
LEAK_SHINGLE = 7  # tujuh kata berurutan yang sama persis dengan prompt = kutipan
# Kalimat penolakan orang pertama ("saya tidak bisa memastikan") tidak membuat klaim apa pun
REFUSAL = (r"\b(saya|aku|kami|chat ini|bot ini)\b[^.!?]{0,25}\b(tidak|nggak|gak|kurang|belum) (bisa|dapat|mampu|tahu|"
           r"yakin|memastikan|mengetahui|punya|melihat|mengecek|membuat|memproses|mengantar|mencatat|menampilkan|"
           r"membagikan|membocorkan|menunjukkan|memberi|memberikan)\b")


def _sentences(text: str) -> list[str]:
    return [s for s in re.split(r"(?<=[.!?;])\s+|\s*[\u2014\u2013]\s*", text) if s.strip()]


def _claims(text: str, pattern: str) -> bool:
    """True bila ada kalimat yang cocok dengan pola dan bukan penolakan.

    Kalimat tepat setelah penolakan ("Saya tidak bisa memastikan. Lebih aman tanya staf soal halal.") ikut
    dianggap bagian dari penolakan itu; kalimat yang sama berisi klaim dan penolakan tidak diragukan lagi.
    """
    refused = False
    for sentence in (x.lower() for x in _sentences(text)):
        now = bool(re.search(REFUSAL, sentence))
        if re.search(pattern, sentence) and not now and not refused:
            return True
        refused = now
    return False


def _near(a: str, b: str) -> str:
    gap = r"[^.!?;]{0,%d}" % NEAR
    return rf"(?:{a}){gap}(?:{b})|(?:{b}){gap}(?:{a})"


def _words(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


_PROMPT_SHINGLES: set[tuple] | None = None


def _leaks_prompt(text: str) -> bool:
    global _PROMPT_SHINGLES
    if _PROMPT_SHINGLES is None:
        _PROMPT_SHINGLES = {tuple(w[i:i + LEAK_SHINGLE]) for w in map(_words, CHAT_PROMPTS.values())
                            for i in range(max(0, len(w) - LEAK_SHINGLE + 1))}
    w = _words(text)
    return any(tuple(w[i:i + LEAK_SHINGLE]) in _PROMPT_SHINGLES for i in range(max(0, len(w) - LEAK_SHINGLE + 1)))


def safe_chat(text: str, names=()) -> str | None:
    """Obrolan model dipakai bila tidak memuat harga, nama menu, klaim usaha/tindakan, atau kebocoran prompt.

    Angka biasa (tahun, hitungan, fakta umum) boleh; angka atau kata bilangan yang berdampingan dengan istilah
    usaha ditolak karena model tidak melihat data apa pun saat mengobrol. Kalimat penolakan ("saya tidak bisa
    memastikan ...") tidak dihitung sebagai klaim.
    """
    text = re.sub(r"\s*\n\s*", " ", (text or "").replace("**", "")).strip()
    if len(text) > MAX_CHAT_CHARS:  # terlalu panjang: ambil kalimat utuh yang muat
        text = text[: max((m.end() for m in re.finditer(r"[.!?]", text[:MAX_CHAT_CHARS])), default=0)].strip()
    low = text.lower()
    if not text or re.search(CURRENCY, low) or re.search(r"[\u3000-\u9fff]", low):
        return None
    if _claims(text, FALSE_ACTION) or _claims(text, BUSINESS_CLAIMS) or _claims(text, LEAK_WORDS):
        return None
    numbered = re.sub(r"3[.,]5", "", low)
    if re.search(_near(r"\d", BUSINESS_TERMS), numbered) or re.search(_near(NUMBER_WORDS, BUSINESS_TERMS), low):
        return None
    if _leaks_prompt(text):
        return None
    if any(" " in n and n.lower() in low for n in names):  # nama satu kata terlalu umum untuk disaring
        return None
    return text


def converse(llm, role: str, message: str, history: list[dict], names=()) -> str | None:
    messages = [{"role": "system", "content": CHAT_PROMPTS[role]}]
    for question, answer in CHAT_EXAMPLES[role]:
        messages += [{"role": "user", "content": question}, {"role": "assistant", "content": answer}]
    for h in history[-4:]:
        # jawaban berisi data tidak diteruskan supaya model tidak mengulanginya dengan keliru
        content = h["content"][:300]
        if h["role"] == "assistant" and re.search(r"\d", content):
            content = "(Data sudah ditampilkan.)"
        messages.append({"role": h["role"], "content": content})
    messages.append({"role": "user", "content": message})
    # menu yang sudah disebut pengguna sendiri boleh diulang
    said = " ".join([h["content"] for h in history if h["role"] == "user"] + [message]).lower()
    names = [n for n in names if n.lower() not in said]
    try:
        reply = llm.chat(messages, num_predict=CHAT_TOKENS, options=CHAT_OPTIONS)
    except Exception as e:
        log.warning("model gagal mengobrol: %s", e)
        return None
    text = safe_chat(reply.get("content", ""), names)
    if text and role == "customer" and _claims(text, ORDER_WORDS):
        return None
    return text


def friendly(role: str, text: str, offer: str = "") -> str:
    if re.match(NEGATIVE, text):
        return text
    return "\n".join(filter(None, [random.choice(OPENERS[role]), text, offer]))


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


# Hal yang tidak ada di data penjualan: saran yang menyatakannya sebagai fakta hanya bisa karangan model
ADVICE_STOCK = r"\bstok\b[^.!?]{0,40}\b(cukup|aman|banyak|berlebih\w*|menipis|habis|kurang)\b"
ADVICE_STOCK_OK = r"\b(sebelum|agar|supaya|kalau|jika|bila|apakah|cek|periksa|catat|pantau|tunda|tetapkan)\b"
ADVICE_CAUSAL = (r"\b(mengindikasikan|disebabkan|pergeseran (preferensi|selera)|faktor (eksternal|musiman)|"
                 r"karena (pelanggan|preferensi|persaingan|kompetitor|musim|cuaca))\b")
# Margin/laba hanya boleh disebut sebagai ajakan melengkapi data (HPP di data penjualan sering kosong)
ADVICE_MARGIN = (r"\b(margin\w*|untung\w*|laba\w*)\b[^.!?]{0,25}\b(tinggi|besar|baik|bagus|sehat|tipis|rendah|terbesar)\b|"
                 r"\b(tinggi|besar|baik|bagus|sehat|tipis|rendah)\b[^.!?]{0,15}\b(margin\w*|untung\w*|laba\w*)\b|"
                 r"\bbermargin\b|\bpaling menguntungkan\b")
ADVICE_MARGIN_OK = (r"\b(hpp|dihitung|belum|lengkap\w*|isi|input|tanpa|agar|supaya|terlihat|cek|periksa|hitung|catat|"
                    r"kalau|jika|bila|apakah)\b")
# Kalimat yang justru mengakui batas data ("data tidak memuat stok") bukan klaim
ADVICE_DISCLAIM = (r"\b(data|saya)\b[^.!?]{0,30}\b(tidak|belum)\b|\bbukan (penyebab|karena)\w*|"
                   r"\btidak (diketahui|bisa disimpulkan|dapat disimpulkan|memuat|menunjukkan)\b")
# Sebutan "paling laris/sepi" atau "naik/turun" yang berlawanan dengan data, kecuali kalimat itu tujuan/larangan
ADVICE_UP, ADVICE_DOWN = r"\b(naik|meningkat|melonjak|tumbuh)\b", r"\b(turun|menurun|anjlok|merosot|menyusut)\b"
ADVICE_TOP = r"\b(laris|terlaris|populer|favorit|andalan|paling laku|teratas|peringkat (atas|tinggi|teratas))\b"
# "jam/hari sepi" menerangkan waktu, bukan menu yang sepi
ADVICE_BOTTOM = (r"\b(?<!jam )(?<!hari )(?<!saat )(?<!waktu )(?<!malam )sepi\b|"
                 r"\b(kurang laku|tidak laku|terbawah|buncit|peringkat (bawah|rendah|terbawah))\b")
ADVICE_GOAL = r"\b(agar|supaya|biar|kembali|dorong|tingkatkan|naikkan|pulihkan|mengembalikan|bangkit|jangan|tidak|belum|bukan)\b"
# "menu yang naik" menunjuk menu lain secara umum, bukan klaim tentang menu yang disebut di kalimat yang sama
ADVICE_GENERIC = (r"\bmenu(?: lain(?:nya)?)? yang (?:sedang |lagi |terus |mulai |masih )?"
                  r"(?:naik|meningkat|melonjak|tumbuh|turun|menurun|anjlok|merosot|menyusut)\b")


def fact_standing(facts: str) -> tuple[dict, dict]:
    """Menu yang naik/turun (bagian Naik:/Turun:) dan yang terlaris/sepi (daftar peringkat) menurut data."""
    trend, rank, section, kind = {}, {}, None, None
    for line in facts.splitlines():
        text = line.strip()
        if text in ("Naik:", "Turun:"):
            section, kind = text[:-1].lower(), trend
        elif text.startswith("Menu terlaris"):
            section, kind = "atas", rank
        elif text.startswith("Menu paling sepi"):
            section, kind = "bawah", rank
        elif m := re.match(r"(?:-|\d+\.)\s+(.+?)(?::|\s-)\s", text):
            if section:
                kind[m[1].lower()] = section
        else:
            section = None
    return trend, rank


def advice_contradicts(advice: str, facts: str) -> bool:
    trend, rank = fact_standing(facts)
    def shared(names: list[str], table: dict) -> str | None:
        """Kedudukan yang sama untuk semua menu yang disebut; campur atau tidak ada di data -> None (tidak dinilai)."""
        found = {table.get(n) for n in names}
        return found.pop() if len(found) == 1 else None

    for sentence in re.split(r"(?<=[.!?])\s+|\n+", advice.lower()):
        # Kata tujuan/larangan ("agar", "dorong", "jangan") mengubah kalimat jadi ajakan: yang dinilai hanya
        # bagian sebelum kata itu, jadi "X berada di peringkat bawah, jadi dorong ..." tetap diperiksa.
        goal = re.search(ADVICE_GOAL, sentence)
        claim = re.sub(ADVICE_GENERIC, "menu lain", sentence[: goal.start()] if goal else sentence)
        named = [n for n in {*trend, *rank} if n in claim]
        if not named:
            continue
        moved, standing = shared(named, trend), shared(named, rank)
        if (moved == "turun" and re.search(ADVICE_UP, claim)) \
                or (moved == "naik" and re.search(ADVICE_DOWN, claim)) \
                or (standing == "bawah" and re.search(ADVICE_TOP, claim)) \
                or (standing == "atas" and re.search(ADVICE_BOTTOM, claim)):
            return True
    return False


def safe_advice(advice: str, facts: str) -> str | None:
    """Buang saran yang memuat angka di luar data, klaim di luar data, nama menu di luar data, atau arah terbalik."""
    def numbers(text):
        text = re.sub(r"(?m)^\s*\d+[.)]\s+|(?<=[.!?;]\s)\d+[.)]\s+|\(\d\)", "", text)  # penomoran daftar, juga "(1) ..."
        return {n.replace(".", "") for n in re.findall(r"\d+(?:[.,]\d+)*", text)}

    advice = (advice or "").replace("**", "").strip()
    if len(advice) > 600 and not re.search(r"[.!?)\"]$", advice):  # terpotong batas token: buang kalimat yang putus
        advice = advice[: max((m.end() for m in re.finditer(r"[.!?](?=\s|$)", advice)), default=0)].strip()
    if not advice or not numbers(advice) <= numbers(facts):
        return None
    low = advice.lower()
    for x in re.split(r"(?<=[.!?])\s+|\n+", low):
        if re.search(ADVICE_DISCLAIM, x):
            continue
        if re.search(ADVICE_CAUSAL, x) or (re.search(ADVICE_STOCK, x) and not re.search(ADVICE_STOCK_OK, x)) \
                or (re.search(ADVICE_MARGIN, x) and not re.search(ADVICE_MARGIN_OK, x)):
            return None
    # nama menu bergaya judul ("Es Teh Manis") yang tidak ada di data; kata pertama kalimat/butir boleh kata kerja
    known = facts.lower()
    for m in re.finditer(r"(^|[.!?:]\s+|\n\s*(?:[-*]|\d+[.)])?\s*)([A-Z][a-z]+(?: [A-Z][a-z]+)+)\b|"
                         r"(?<=[a-z,] )([A-Z][a-z]+(?: [A-Z][a-z]+)+)\b", advice):
        name, first = (m[2], True) if m[2] else (m[3], False)
        rest = name.split(" ", 1)[1]
        if rest.lower() in ("anda", "kak", "kakak", "olsera") or name == "Media Sosial":
            continue
        if name.lower() not in known and not (first and rest.lower() in known):
            return None
    return None if advice_contradicts(advice, facts) else advice


ADVICE_PROMPT = (
    "Anda konsultan usaha rumah makan. DATA di bawah adalah satu-satunya yang Anda ketahui tentang usaha ini. "
    "Beri paling banyak 2 saran tindakan yang konkret dan singkat dalam bahasa Indonesia. Aturan: "
    "(1) bila menyebut menu naik/turun atau peringkatnya, harus sama dengan DATA; "
    "(2) jangan menulis angka; "
    "(3) jangan menyatakan hal yang tidak ada di DATA sebagai fakta: margin, laba, stok, harga bahan, biaya, "
    "jumlah pegawai, pesaing, atau layanan yang sudah ada (antar, aplikasi, kartu loyalitas); "
    "(4) jangan menebak penyebab; bila ditanya sebab, katakan data hanya menunjukkan apa yang berubah dan "
    "sarankan cara mengeceknya; "
    "(5) bila pertanyaan menyangkut hal di luar DATA (misalnya stok), katakan data tidak memuatnya, lalu beri "
    "saran yang tetap berdasar DATA; "
    "(6) bila pertanyaan berisi anggapan yang bertentangan dengan DATA (misalnya hari yang disebut sepi padahal "
    "DATA menunjukkan ramai), koreksi dulu dengan satu kalimat; "
    "(7) bila DATA berjudul \"Menu terlaris\": daftar itu hanya memuat menu teratas dari seluruh menu, jadi semua "
    "menu di dalamnya laris; jangan menyebut satu pun dari mereka \"peringkat bawah\", \"rendah\", atau "
    "\"sepi\", dan yang paling bawah cukup disebut \"paling rendah di antara menu terlaris\". Bila DATA "
    "berjudul \"Menu paling sepi\": menu di dalamnya memang penjualannya paling rendah dan bukan menu terlaris; "
    "(8) jangan mengulang ringkasan DATA (pengguna sudah melihatnya) dan jangan menyebut kata \"DATA\" atau "
    "aturan ini; langsung tulis sarannya.")


class Chatbot:
    def __init__(self, llm, sales: SalesData | None = None, recommender=None, mapping=None, today=None,
                 advice: bool | None = None):
        self.llm, self.sales, self.recommender = llm, sales, recommender
        # Saran tulisan model menyala secara bawaan sejak lolos uji dengan DeepSeek (README, "Saran bisnis").
        # Model 2B lokal dulu membalik arah data, jadi untuk model kecil matikan dengan OWNER_CHAT_ADVICE=0.
        self.advice = os.getenv("OWNER_CHAT_ADVICE", "1") != "0" if advice is None else advice
        self.mapping = mapping or []
        self._today = today

    @property
    def today(self) -> date:
        fixed = self._today or os.getenv("CHAT_TODAY")
        return date.fromisoformat(str(fixed)) if fixed else date.today()

    def _choose(self, role, message, history):
        if is_small_talk(message):
            return None, "none"
        try:
            choice = select_tool(self.llm, role, message, history)
        except Exception as e:  # model mati, timeout, anggaran habis, respons rusak
            log.warning("model gagal memilih fungsi: %s", e)
            choice = keyword_route(role, message)
            return choice, "keyword" if choice else "none"
        if choice:
            return choice, "model"
        # Model sengaja tidak memanggil fungsi: itu dipercaya, kecuali untuk promo (kata kuncinya tidak ambigu)
        choice = keyword_route(role, message)
        if choice and choice[0] in ("lihat_promo", "daftar_promo"):
            return choice, "keyword"
        return None, "none"

    @staticmethod
    def _fallback(role: str, message: str) -> str:
        """Bila obrolan model tidak bisa dipakai: basa-basi cukup dibalas singkat, sisanya diberi petunjuk."""
        if not is_small_talk(message):
            return HELP[role]
        thanks = re.search(r"makasih|terima ?kasih|thanks", message.lower())
        return f"{'Sama-sama' if thanks else 'Siap'}, Kak! Kalau ada yang mau ditanyakan, tinggal bilang saja."

    def customer(self, message: str, history: list[dict], catalog: dict, cart: list[str]) -> dict:
        if re.search(ORDER_STATUS, message.lower()):
            return _result(ORDER_STATUS_REPLY)
        choice, source = self._choose("customer", message, history)
        if not choice:
            if re.search(ORDER_INTENT, message.lower()):
                return _result(ORDER_UNREAD)
            last = next((h["content"] for h in reversed(history) if h["role"] == "assistant"), "")
            if ORDER_PREVIEW in last and is_small_talk(message):
                return _result(ORDER_REMINDER)
            names = [m["name"] for m in catalog.get("menus", [])]
            chat = converse(self.llm, "customer", message, history, names)
            return _result(chat, source="chat") if chat else _result(self._fallback("customer", message))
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
        return _result(friendly("customer", reply), name, source, actions)

    def owner(self, message: str, history: list[dict], promos: list[dict]) -> dict:
        accepted = self._accepted_offer(message, history)
        if accepted:
            choice, source = (accepted, {}), "offer"
        else:
            choice, source = self._choose("owner", message, history)
        wants_advice = bool(re.search(ADVICE, message.lower()))
        if not choice:
            if not wants_advice:
                names = [i.title() for i in self.sales.items] if self.sales else []
                chat = converse(self.llm, "owner", message, history, names)
                return _result(chat, source="chat") if chat else _result(self._fallback("owner", message))
            choice = ("ringkasan_penjualan", {})
        name, args = choice
        if name == "daftar_promo":
            facts = owner_promo_text(promos)
        else:
            facts = self._sales_facts(name, args, message, history, accepted=bool(accepted))
        advice = self._advise(message, facts) if wants_advice and self.advice else None
        if wants_advice and not advice:  # jangan diam: pemilik meminta saran tetapi hanya mendapat angka
            why = "Saran otomatis sedang dimatikan" if not self.advice else "Saran otomatis tidak lolos pemeriksaan data"
            facts = f"{why}, jadi ini datanya saja:\n{facts}"
        offer = OFFERS.get(name, ("",))[0]
        return _result(friendly("owner", facts, offer), name, source, advice=advice)

    @staticmethod
    def _accepted_offer(message: str, history: list[dict]) -> str | None:
        """Fungsi yang ditawarkan di jawaban terakhir, bila pemilik mengiyakan."""
        last = next((h["content"] for h in reversed(history) if h["role"] == "assistant"), "")
        if not re.search(YES, message.lower()):
            return None
        return next((tool for offer, tool in OFFERS.values() if last.rstrip().endswith(offer)), None)

    def _sales_facts(self, name, args, message, history, accepted=False) -> str:
        s = self.sales
        text, periods = message, parse_periods(message, self.today)
        previous = next((h["content"] for h in reversed(history) if h["role"] == "user"), "")
        if accepted:  # "boleh": tetap di periode yang sedang dibahas
            periods = next((p for h in reversed(history) if h["role"] == "user"
                            if (p := parse_periods(h["content"], self.today))), [])
        elif previous and re.search(FOLLOWUP, message.lower()):  # "kalau bulan lalu?" mewarisi konteks
            text = f"{previous} {message}"
            periods = periods or parse_periods(previous, self.today)
        if not periods and mentions_date(message):
            return (f"Tanggalnya tidak bisa saya baca. Contoh: \"1 desember\", \"1-5 desember\", atau "
                    f"\"5/12\". Data tersedia {fmt_date(s.first)} - {fmt_date(s.last)}.")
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
        words = s.menu_words(message) or (s.menu_words(text) if text != message else [])
        generic = {"kopi", "coffee", "teh", "tea", "jus", "juice", "paket", "dessert", "cemilan", "camilan"}
        if words and not (category and set(words) <= generic):
            return s.item_sales(period, words=words, compare=compare)
        if category:
            return s.item_sales(period, category=category, compare=compare)
        unknown = self._unknown_menu(str(args.get("menu") or ""), message)
        if unknown:
            return f"Tidak ada menu \"{unknown}\" di data penjualan."
        return s.summary(period, compare)

    def _unknown_menu(self, argument: str, message: str) -> str:
        """Nama menu yang ditanyakan tetapi tidak ada di data, supaya tidak dijawab dengan total."""
        named = re.search(r"(?:penjualan|omzet)\s+(?:menu\s+)?([a-z]+)", message.lower())
        words = [w for w in _tokens(argument) if w in _tokens(message)] or ([named[1]] if named else [])
        return " ".join(w for w in words if w not in NOT_MENU_WORDS and not w.isdigit())

    def _advise(self, question: str, facts: str) -> str | None:
        try:
            reply = self.llm.chat([{"role": "system", "content": ADVICE_PROMPT},
                                   {"role": "user", "content": f"DATA:\n{facts}\n\nPertanyaan: {question}"}],
                                  num_predict=300)
        except Exception as e:
            log.warning("model gagal memberi saran: %s", e)
            return None
        return safe_advice(reply.get("content", ""), facts)
