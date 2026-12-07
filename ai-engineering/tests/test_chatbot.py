"""Uji chatbot tanpa Ollama: model diganti tiruan, data penjualan buatan kecil."""
import sqlite3
import sys
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))
import api.main as main  # noqa: E402
from chatbot import Chatbot, match_menu, safe_advice  # noqa: E402
from parsing import parse_budget, parse_periods  # noqa: E402
from sales import SalesData  # noqa: E402

TODAY = date(2026, 12, 7)  # Senin


class FakeLLM:
    def __init__(self, tool=None, args=None, content="", error=None):
        self.tool, self.args, self.content, self.error = tool, args or {}, content, error

    def chat(self, messages, tools=None, num_predict=0):
        if self.error:
            raise self.error
        if tools and self.tool:
            return {"tool_calls": [{"function": {"name": self.tool, "arguments": self.args}}]}
        return {"content": self.content}


CATALOG = {
    "menus": [
        {"id": "t1", "name": "Es Teh Manis", "category": "Tea", "price": 6000, "available": True},
        {"id": "k1", "name": "Es Kopi Susu", "category": "Coffee", "price": 18000, "available": True},
        {"id": "m1", "name": "Ayam Goreng Boiler", "category": "Makanan", "price": 12000, "available": True},
        {"id": "m2", "name": "Ayam Goreng Pejantan", "category": "Makanan", "price": 22000, "available": True},
        {"id": "x1", "name": "Gepuk Habis", "category": "Makanan", "price": 20000, "available": False},
    ],
    "promos": [{"code": "HEMAT", "title": "Hemat", "type": "FIXED", "value": 5000, "minSpend": 25000, "active": True},
               {"code": "LAMA", "title": "Lama", "type": "FIXED", "value": 1, "active": False}],
    "outlet": {"openHours": "09:00 - 23:00"},
}


@pytest.fixture
def sales(tmp_path):
    path = tmp_path / "sales.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE sales(order_no TEXT, day TEXT, hour INT, item TEXT, grp TEXT, qty INT, amount REAL, cost REAL)")
    rows = [
        ("A", "2026-01-01", 8, "ES TEH", "TEA", 1, 5000, 0),
        ("B", "2026-10-10", 12, "ES TEH", "TEA", 2, 10000, 0),
        ("C", "2026-11-10", 12, "ES TEH", "TEA", 4, 20000, 0),
        ("C", "2026-11-10", 12, "GEPUK", "DAGING SAPI", 1, 20000, 8000),
        ("D", "2026-11-11", 19, "ROKOK", "KONSINYASI", 9, 90000, 0),
        ("E", "2026-11-12", 19, "GEPUK", "DAGING SAPI", -1, -20000, -8000),  # retur
        ("F", "2026-12-05", 12, "GEPUK", "DAGING SAPI", 1, 20000, 8000),
    ]
    con.executemany("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)", rows)
    con.commit()
    con.close()
    return SalesData(str(path))


def customer(llm, message, history=()):
    return Chatbot(llm).customer(message, list(history), CATALOG, [])


def owner(sales, llm, message, history=()):
    return Chatbot(llm, sales=sales, today=TODAY).owner(message, list(history), [])


def test_parse_periods():
    last_month = parse_periods("omzet bulan lalu", TODAY)[0]
    assert (last_month.start, last_month.end) == (date(2026, 11, 1), date(2026, 11, 30))
    both = parse_periods("bandingkan Oktober dengan november", TODAY)
    assert [p.start.month for p in both] == [10, 11]
    yesterday = parse_periods("penjualan kemarin", TODAY)[0]
    assert yesterday.start == yesterday.end == date(2026, 12, 6)
    assert parse_periods("bulan kemarin", TODAY)[0].label == "November 2026"
    assert parse_periods("menu terlaris", TODAY) == []


def test_parse_budget():
    assert parse_budget("minuman di bawah 15 ribu") == 15000
    assert parse_budget("budget 20k") == 20000
    assert parse_budget("maks Rp15.000") == 15000
    assert parse_budget("pesan 2 es teh") is None


def test_summary_counts_returns_and_compares_previous_month(sales):
    r = owner(sales, FakeLLM("ringkasan_penjualan"), "ringkasan bulan lalu")
    assert "Rp110.000" in r["reply"]            # 20+20+90-20 ribu
    assert "Oktober 2026: omzet Rp10.000" in r["reply"]
    assert r["source"] == "model"


def test_ranking_excludes_consignment(sales):
    reply = owner(sales, FakeLLM("menu_terlaris"), "menu terlaris november")["reply"]
    assert "Es Teh" in reply and "Rokok" not in reply


def test_followup_inherits_category(sales):
    history = [{"role": "user", "content": "menu minuman terlaris november"}]
    reply = owner(sales, FakeLLM("menu_terlaris"), "kalau oktober?", history)["reply"]
    assert "kategori minuman Oktober 2026" in reply and "Gepuk" not in reply


def test_no_data_period(sales):
    assert "Belum ada data" in owner(sales, FakeLLM("ringkasan_penjualan"), "omzet hari ini")["reply"]


def test_advice_with_invented_numbers_is_dropped(sales):
    ask = "ada saran untuk bulan lalu?"
    bad = owner(sales, FakeLLM("ringkasan_penjualan", content="Naikkan harga 37%."), ask)
    assert bad["advice"] is None
    good = owner(sales, FakeLLM("ringkasan_penjualan", content="1. Buat paket es teh.\n2. Latih kasir."), ask)
    assert good["advice"].startswith("1. Buat paket")
    assert safe_advice("Omzet Rp110.000 perlu dijaga", "Omzet bersih: Rp110.000")


def test_order_matching_and_clarification():
    args = {"pesanan": [{"menu": "es teh manis", "jumlah": 2}, {"menu": "ayam goreng"}, {"menu": "gepuk habis"}]}
    r = customer(FakeLLM("siapkan_pesanan", args), "pesan 2 es teh manis, ayam goreng, gepuk")
    assert r["actions"][0]["items"] == [{"menuId": "t1", "name": "Es Teh Manis", "qty": 2, "price": 6000}]
    assert "beberapa pilihan" in r["reply"] and "tidak ada di menu" in r["reply"]


def test_menu_search_respects_budget_and_availability():
    r = customer(FakeLLM("cari_menu", {"kata_kunci": "minuman"}), "minuman di bawah 10 ribu")
    assert "Es Teh Manis" in r["reply"] and "Es Kopi Susu" not in r["reply"]
    assert match_menu("es teh manes", CATALOG["menus"])[0]["id"] == "t1"
    assert "Gepuk" not in customer(FakeLLM("cari_menu", {"kata_kunci": "makanan"}), "makanan apa")["reply"]


def test_customer_cannot_reach_sales_tools():
    r = customer(FakeLLM("ringkasan_penjualan"), "berapa omzet bulan lalu?")
    assert r["tool"] is None and "Rp" not in r["reply"]


def test_free_text_from_model_is_never_shown():
    r = customer(FakeLLM(content="Kami punya rendang Rp5.000!"), "halo")
    assert "rendang" not in r["reply"]


def test_keyword_fallback_when_model_is_down():
    r = customer(FakeLLM(error=OSError("mati")), "ada promo apa?")
    assert r["source"] == "keyword" and "HEMAT" in r["reply"] and "LAMA" not in r["reply"]


def test_chat_endpoints(monkeypatch, sales):
    client = TestClient(main.app)
    monkeypatch.setattr(main, "LLM", FakeLLM("info_outlet"))
    r = client.post("/api/v1/chat/customer", json={"message": "buka jam berapa", "catalog": CATALOG})
    assert r.status_code == 200 and "09:00" in r.json()["reply"]
    monkeypatch.setattr(main, "SALES_DB", "/tidak/ada.db")
    assert client.post("/api/v1/chat/owner", json={"message": "omzet"}).status_code == 503
    monkeypatch.setattr(main, "SALES_DB", sales.path)
    monkeypatch.setattr(main, "LLM", FakeLLM("waktu_ramai"))
    assert client.post("/api/v1/chat/owner", json={"message": "jam ramai november"}).status_code == 200
    monkeypatch.setattr(main, "AI_API_KEY", "rahasia")
    assert client.post("/api/v1/chat/owner", json={"message": "omzet"}).status_code == 401
