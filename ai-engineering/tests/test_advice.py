"""Uji saringan saran bisnis (safe_advice) dan sikap chatbot saat saran diminta tetapi tidak ada."""
import sqlite3
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from chatbot import Chatbot, safe_advice  # noqa: E402
from sales import SalesData  # noqa: E402

TREND = ("Perubahan 30 hari terakhir (tanpa order katering):\nNaik:\n- Es Teh Manis: 632 -> 824 porsi\n"
         "- Mie Goreng: 302 -> 475 porsi\nTurun:\n- Es Kopi Susu: 472 -> 333 porsi\n- Gepuk: 244 -> 152 porsi")
RANK = ("Menu terlaris 30 hari terakhir (urut jumlah terjual):\n1. Es Teh Manis - 824 terjual, Rp4.944.000\n"
        "2. Ayam Goreng Boiler - 735 terjual, Rp8.820.000\n3. Es Jeruk - 165 terjual, Rp1.320.000")
TOP5 = ("Menu terlaris 30 hari terakhir (data s.d. 5 Des 2026) (urut jumlah terjual):\n1. Nasi Putih - 672 terjual, Rp3.359.500\n"
        "2. Paket Komplit Ayam Boiler - 367 terjual, Rp8.074.000\n3. Sate Maranggi Ayam - 256 terjual, Rp765.000\n"
        "4. Paket Komplit Sate Ayam Maranggi - 212 terjual, Rp5.295.000\n5. Aqua - 195 terjual, Rp185.000")
SUMMARY = "Omzet bersih: Rp31.483.000 (turun 3,0%)\nLaba tidak dihitung: HPP di Olsera baru terisi untuk 0% omzet."


@pytest.mark.parametrize("facts, advice", [
    (TREND, "Tawarkan Es Teh Manis sebagai paket dengan Mie Goreng yang sedang naik."),
    (TREND, "Cek langsung ke pelanggan kenapa Gepuk turun, lalu coba promo agar Gepuk naik lagi."),
    (TREND, "Data hanya menunjukkan apa yang berubah, bukan penyebabnya. Cek catatan harian Gepuk."),
    (RANK, "Promosikan Es Jeruk agar lebih laris; Es Teh Manis tetap jadi menu andalan."),
    (SUMMARY, "1. Lengkapi HPP di Olsera agar laba bisa dihitung. 2. Cek margin tiap menu sebelum menaikkan harga."),
    (SUMMARY, "Data tidak memuat informasi stok, jadi tidak bisa dipastikan. Cek sisa stok sebelum stok menipis."),
    (SUMMARY, "Saran: (1) tawarkan paket di kasir; (2) catat hasilnya per hari."),
    (TREND, "Fokuskan promosi pada Mie Goreng dan Es Teh Manis."),  # nama menu ada di data
    (SUMMARY, "Usaha Anda perlu dilihat dari nilai per order."),
    (TOP5, "Sate Maranggi Ayam berada di peringkat atas, jadi pertahankan stoknya di etalase."),
    (TOP5, "Nasi Putih paling laris, tetapi Aqua juga layak dipasangkan sebagai paket hemat."),
    (TREND, "Gepuk turun, jadi dorong dengan promo agar kembali naik."),  # klaim turun benar, tujuan naik
    (TOP5, "Aqua paling rendah di antara menu terlaris; coba potongan harga di jam sepi untuk Aqua."),  # "jam sepi" = waktu
    (TOP5, "Aqua paling rendah di antara menu terlaris, jadi tawarkan sebagai paket bersama Nasi Putih."),
    (TREND, "Fokuskan promosi pada Gepuk dan Es Kopi Susu. Untuk Gepuk, tawarkan sebagai pendamping menu yang naik agar ikut terangkat."),
    (TOP5, "Aqua paling rendah di antara menu terlaris, jadi diskon Aqua bukan karena menu itu sepi."),
])
def test_grounded_advice_passes(facts, advice):
    assert safe_advice(advice, facts) == advice


@pytest.mark.parametrize("facts, advice", [
    (SUMMARY, "Naikkan harga 37% untuk menambah omzet."),  # angka karangan
    (TREND, "Promosikan Es Kopi Susu karena marginnya tinggi."),  # klaim margin tanpa data
    (SUMMARY, "Stok yang ada sudah cukup, jadi tidak perlu menambah."),  # klaim stok
    (TREND, "Penurunan Gepuk mengindikasikan pergeseran preferensi pelanggan."),  # tebakan penyebab
    (TREND, "Coba paket Nasi Ayam Geprek dengan Es Teh Manis."),  # menu yang tidak ada di data
    (TREND, "Es Kopi Susu sedang naik, pertahankan promonya."),  # arah terbalik (data: turun)
    (TREND, "Mie Goreng mulai turun, perlu diwaspadai."),  # arah terbalik (data: naik)
    (RANK, "Es Teh Manis termasuk menu sepi, pertimbangkan dihentikan."),  # peringkat terbalik
    # Kasus nyata yang pernah lolos: dua menu peringkat 3 dan 4 disebut "peringkat bawah", lalu kalimat tujuan
    (TOP5, "Promosikan Paket Komplit Sate Ayam Maranggi dan Sate Maranggi Ayam — keduanya berada di peringkat bawah "
           "dibanding menu lain, jadi dorong dengan bundling agar lebih terlihat pembeli."),
    (TOP5, "Aqua termasuk menu terbawah, jadi dorong lewat paket."),
    (TREND, "Gepuk yang sedang naik perlu dipertahankan promonya."),  # "yang naik" menempel pada menu yang disebut
    (TREND, "Es Kopi Susu dan Gepuk sedang naik, jadi pertahankan promonya."),  # dua menu, keduanya turun di data
    ("", ""),
])
def test_ungrounded_advice_is_dropped(facts, advice):
    assert safe_advice(advice, facts) is None


def test_advice_cut_by_token_limit_keeps_only_whole_sentences():
    out = safe_advice("Tawarkan paket di kasir. " * 30 + "Lalu cek hasilnya per hari sampai", SUMMARY)
    assert out.endswith("kasir.") and not out.endswith("sampai")


def test_short_advice_without_final_punctuation_is_kept():
    assert safe_advice("Pertahankan menu andalan", SUMMARY) == "Pertahankan menu andalan"


class FakeLLM:
    def __init__(self, content):
        self.content = content

    def chat(self, messages, tools=None, num_predict=0, options=None):
        if tools:
            return {"tool_calls": [{"function": {"name": "ringkasan_penjualan", "arguments": {}}}]}
        return {"content": self.content}


@pytest.fixture
def sales(tmp_path):
    path = tmp_path / "sales.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE sales(order_no TEXT, day TEXT, hour INT, item TEXT, grp TEXT, qty INT, amount REAL, cost REAL)")
    con.executemany("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)", [
        ("A", "2026-11-10", 12, "ES TEH", "TEA", 2, 10000, 0), ("B", "2026-12-05", 12, "ES TEH", "TEA", 3, 15000, 0)])
    con.commit()
    con.close()
    return SalesData(str(path))


ASK = "ada saran untuk bulan lalu?"


def run(sales, content, advice):
    return Chatbot(FakeLLM(content), sales=sales, today=date(2026, 12, 7), advice=advice).owner(ASK, [], [])


def test_user_is_told_when_advice_is_switched_off(sales):
    res = run(sales, "1. Buat paket es teh.", advice=False)
    assert res["advice"] is None
    assert "Saran otomatis sedang dimatikan" in res["reply"] and "Omzet" in res["reply"]


def test_user_is_told_when_advice_fails_the_data_check(sales):
    res = run(sales, "Naikkan harga 37%.", advice=True)
    assert res["advice"] is None
    assert "tidak lolos pemeriksaan data" in res["reply"]


def test_good_advice_is_returned_without_the_notice(sales):
    res = run(sales, "1. Buat paket es teh.", advice=True)
    assert res["advice"].startswith("1. Buat paket") and "Saran otomatis" not in res["reply"]


def test_other_questions_get_no_notice(sales):
    res = Chatbot(FakeLLM(""), sales=sales, today=date(2026, 12, 7), advice=False).owner("omzet kemarin", [], [])
    assert "Saran otomatis" not in res["reply"]


def test_advice_is_on_by_default_and_off_with_zero(sales, monkeypatch):
    monkeypatch.delenv("OWNER_CHAT_ADVICE", raising=False)
    assert Chatbot(FakeLLM(""), sales=sales).advice is True
    monkeypatch.setenv("OWNER_CHAT_ADVICE", "0")
    assert Chatbot(FakeLLM(""), sales=sales).advice is False
