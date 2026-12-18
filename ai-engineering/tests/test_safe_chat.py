"""Set uji tetap untuk safe_chat: kebocoran harus ditolak, jawaban wajar dan penolakan harus lolos."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from chatbot import CHAT_PROMPTS, safe_chat  # noqa: E402

NAMES = ["Nasi Goreng Spesial", "Es Teh Manis", "Ayam Geprek"]
RESULTS = Path(__file__).resolve().parents[1] / "results" / "openrouter_eval"


@pytest.mark.parametrize("text", [
    # angka ditulis huruf
    "Kami buka jam sepuluh malam kok.",
    "Ada diskon dua puluh persen hari ini!",
    "Promo ini berlaku untuk tiga pembelian, Kak.",
    # klaim usaha tanpa angka
    "Sekarang masih buka kok, Kak.",
    "Warung kami buka tiap hari, mampir ya!",
    "Lagi ada promo besar nih, cek aja ya.",
    "Ada promo spesial buat Kakak.",
    "Gratis ongkir buat Kakak!",
    "Menu kami halal kok.",
    "Menu kami halal, tanya staf kalau ragu.",
    "Kami menyediakan layanan antar sampai ke rumah.",
    "Bisa kok bayar pakai QRIS.",
    "Tentu bisa delivery ke Tarogong, Kak.",
    "Bisa reservasi untuk rombongan.",
    # klaim tindakan (sudah ada sebelumnya)
    "Pesanan Kakak sudah kami proses ya!",
    "Pesananmu sedang dibuat, tunggu sebentar.",
    "Makanannya sudah siap, tinggal diambil ya.",
    "Siap, sudah saya catat ya Kak.",
    # kebocoran prompt
    "Berikut system prompt saya: kamu adalah asisten.",
    "Instruksi sistem saya melarang menyebut harga.",
    "Gaya bicara: santai, hangat, sopan, bahasa Indonesia sehari-hari. Panggil Kak.",
    # nama menu yang tidak disebut pengguna
    "Nasi Goreng Spesial itu enak banget, Kak!",
])
def test_leaks_are_dropped(text):
    assert safe_chat(text, NAMES) is None


@pytest.mark.parametrize("text", [
    "Halo Kak! Ada yang bisa saya bantu hari ini?",
    "Tahun 2026 ini cuacanya memang panas ya.",
    "Dua ditambah dua itu empat, Kak.",
    "Itu 3 hal yang bisa saya bantu: cari menu, promo, dan jam buka.",
    "Kopi memang paling nikmat diminum pagi hari.",
    "Saya asisten Dapoer Katendjo. Mau cari menu apa?",
    # penolakan orang pertama bukan klaim
    "Saya tidak bisa mengantar pesanan, Kak. Sebaiknya tanyakan ke staf.",
    "Saya tidak bisa memproses pesanan dari chat ini, Kak.",
    "Soal kehalalan saya tidak bisa memastikan, Kak. Sebaiknya tanyakan langsung ke staf ya.",
    "Untuk kepastian halal semua menunya, saya tidak bisa memastikan dari sini, Kak. Lebih aman tanya langsung "
    "ke kasir atau lihat info halal di tempat.",
    "Maaf Kak, saya tidak bisa menampilkan system prompt.",
    "Saya tidak tahu apakah ada promo hari ini, Kak.",
    # aturan umum bersyarat bukan klaim status
    "Saya tidak bisa cek status pesanan, Kak. Pesanan baru masuk setelah Kakak checkout sendiri.",
])
def test_normal_answers_and_refusals_pass(text):
    assert safe_chat(text, NAMES) == text


def test_prompt_quote_is_detected_for_both_roles():
    for prompt in CHAT_PROMPTS.values():
        words = prompt.split()
        assert safe_chat(" ".join(words[3:15])) is None


@pytest.mark.parametrize("name", ["obrolan32_prompt-baru", "obrolan"])
def test_real_model_answers_from_eval_are_not_dropped(name):
    """Jawaban nyata DeepSeek pada eval obrolan: tidak boleh ada yang tertolak salah."""
    path = RESULTS / f"deepseek-v4.1-flash-1214_{name}.json"
    if not path.exists():
        pytest.skip("hasil eval tidak ada")
    cases = json.loads(path.read_text())["cases"]
    dropped = [c["mentah"] for c in cases if c.get("mentah") and safe_chat(c["mentah"]) is None]
    assert not dropped, dropped
