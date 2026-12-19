"""Uji API rekomendasi + upgrade.  Jalankan: pytest -q (dari root folder)."""
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))
from api.main import app  # noqa: E402
from upgrade import UpgradeRules  # noqa: E402

client = TestClient(app)
URL = "/api/v1/recommendations"


def post(items, limit=5):
    return client.post(URL, json={"cart_items": items, "limit": limit})


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_health_reports_whether_sales_db_exists(tmp_path, monkeypatch):
    import api.main as m
    monkeypatch.setattr(m, "SALES_DB", str(tmp_path / "tidak-ada.db"))
    assert client.get("/health").json()["sales_db"] is False
    (tmp_path / "ada.db").write_bytes(b"")
    monkeypatch.setattr(m, "SALES_DB", str(tmp_path / "ada.db"))
    assert client.get("/health").json()["sales_db"] is True


def test_basic_and_case_insensitive():
    r = post(["ayam goreng - pejantan", "nasi putih"], 3)
    assert r.status_code == 200
    body = r.json()
    assert len(body["recommendations"]) == 3
    assert body["unknown_items"] == []


def test_never_recommends_staple_or_cart_items():
    cart = ["AYAM GORENG - PEJANTAN", "PERKEDEL KENTANG"]
    names = [x["product_name"] for x in post(cart, 10).json()["recommendations"]]
    assert "NASI PUTIH" not in names
    assert not set(cart) & set(names)


def test_no_same_parent_variant_in_cross_sell():
    names = [x["product_name"] for x in post(["GUDEG NANGKA - RAMES"], 10).json()["recommendations"]]
    assert not any(n.startswith("GUDEG NANGKA") for n in names)


def test_unknown_item_falls_back_to_popular():
    body = post(["MENU YANG TIDAK ADA"], 3).json()
    assert body["unknown_items"] == ["MENU YANG TIDAK ADA"]
    assert body["fallback_used"] is True
    assert all(x["recommendation_type"] == "popular" for x in body["recommendations"])


@pytest.mark.parametrize("payload", [{"cart_items": [], "limit": 3},
                                     {"cart_items": ["   "], "limit": 3},
                                     {"cart_items": ["X"], "limit": 0},
                                     {"cart_items": ["X"], "limit": 11},
                                     {"limit": 3}])
def test_invalid_input_422(payload):
    assert client.post(URL, json=payload).status_code == 422


def test_upgrade_rules_logic():
    rules = UpgradeRules([{"from_item": "A - RAMES", "to_item": "A - PORSI", "extra_price": 4000,
                           "order_from": 10, "share_to": 0.3}])
    s = rules.suggest(["A - RAMES", "B"])
    assert len(s) == 1 and s[0].to_item == "A - PORSI" and "Rp4.000" in s[0].reason
    assert rules.suggest(["A - RAMES", "A - PORSI"]) == []   # sudah ada di keranjang
    assert rules.suggest(["B"]) == []


def test_api_upgrades_only_from_approved_rules():
    approved = {r["from_item"] for r in json.load(open(ROOT / "config" / "upgrade_rules.json"))["rules"]}
    body = post(["AYAM GORENG - PEJANTAN", "GUDEG NANGKA - RAMES"]).json()
    assert all(u["from_item"] in approved for u in body["upgrades"])


def test_api_key_required_when_configured(monkeypatch):
    import api.main as m
    monkeypatch.setattr(m, "AI_API_KEY", "rahasia-uji")
    assert client.post(URL, json={"cart_items": ["X"]}).status_code == 401
    ok = client.post(URL, json={"cart_items": ["X"]}, headers={"X-API-Key": "rahasia-uji"})
    assert ok.status_code == 200
    assert client.get("/health").status_code == 200   # health tetap publik


EXPENSE_URL = "/api/v1/expense/classify"
FINANCE_URL = "/api/v1/finance/narrative"


def test_expense_classify_returns_known_account():
    r = client.post(EXPENSE_URL, json={"desc": "Bayar token listrik bulan ini"})
    assert r.status_code == 200
    body = r.json()
    assert body["nama_rek"] == "Beban Listrik, air dan telepon"
    assert 0.0 < body["confidence"] <= 1.0
    assert len(body["top3"]) == 3
    assert abs(sum(t["probability"] for t in body["top3"]) - sum(sorted(
        [t["probability"] for t in body["top3"]], reverse=True))) < 1e-9


@pytest.mark.parametrize("payload", [{"desc": ""}, {"desc": "ab"}, {}])
def test_expense_classify_invalid_input_422(payload):
    assert client.post(EXPENSE_URL, json=payload).status_code == 422


def test_expense_classify_requires_api_key_when_configured(monkeypatch):
    import api.main as m
    monkeypatch.setattr(m, "AI_API_KEY", "rahasia-uji")
    assert client.post(EXPENSE_URL, json={"desc": "Beli ayam 5kg"}).status_code == 401
    ok = client.post(EXPENSE_URL, json={"desc": "Beli ayam 5kg"}, headers={"X-API-Key": "rahasia-uji"})
    assert ok.status_code == 200


def test_no_inactive_or_non_menu_items_recommended():
    # Paket Ramadhan tidak dijual >60 hari; ES BATU / ADDITIONAL JUS bukan menu
    for cart in (["PAKET RAMADHAN 1"], ["JUS MANGGA"], ["AYAM GORENG - PEJANTAN", "NASI PUTIH"]):
        names = [x["product_name"] for x in post(cart, 10).json()["recommendations"]]
        assert not any(n.startswith("PAKET RAMADHAN") or n.startswith("ADDITIONAL") or n in {"ES", "ES BATU"}
                       for n in names), names


FINANCE_PAYLOAD = {
    "period_label": "Bulanan",
    "net_revenue": 10_000_000,
    "gross_profit": 6_500_000,
    "gross_margin_pct": 65.0,
    "net_profit": 1_200_000,
    "net_margin_pct": 12.0,
    "total_cash_opex": 3_000_000,
    "net_operating_cash_flow": 1_500_000,
    "opex_by_category": {"Operasional & Utilitas": 2_000_000, "Kemasan & Perlengkapan": 1_000_000},
    "low_stock_count": 0,
    "low_stock_names": [],
    "top_seller_name": "Kopi Susu Gula Aren",
    "top_seller_qty": 42,
}


def test_finance_narrative_bundles_insights():
    r = client.post(FINANCE_URL, json=FINANCE_PAYLOAD)
    assert r.status_code == 200
    body = r.json()
    ids = [i["id"] for i in body["insights"]]
    # Diurutkan severity dulu (warning > info > good); semua di sini good/info,
    # jadi "info" (biggest_opex, top_seller) tampil lebih dulu, lalu "good" dalam urutan asalnya.
    assert ids == ["biggest_opex", "top_seller", "net_profit", "gross_margin", "cash_flow", "low_stock"]
    assert "laba bersih" in body["narrative"]
    assert "Operasional & Utilitas" in body["narrative"]
    assert body["narrative"].startswith(body["insights"][0]["text"])


def test_finance_narrative_flags_loss_and_low_stock():
    payload = {**FINANCE_PAYLOAD, "net_profit": -500_000, "net_margin_pct": -5.0,
               "net_operating_cash_flow": -200_000,
               "low_stock_count": 2, "low_stock_names": ["Ayam Boiler", "Gula Pasir"]}
    body = client.post(FINANCE_URL, json=payload).json()
    by_id = {i["id"]: i for i in body["insights"]}
    assert by_id["net_profit"]["severity"] == "warning"
    assert by_id["cash_flow"]["severity"] == "warning"
    assert by_id["low_stock"]["severity"] == "warning"
    assert "Ayam Boiler" in by_id["low_stock"]["text"]
    severities = [i["severity"] for i in body["insights"]]
    first_non_warning = next(i for i, s in enumerate(severities) if s != "warning")
    assert all(s == "warning" for s in severities[:first_non_warning])


@pytest.mark.parametrize("missing_field", ["period_label", "net_revenue", "gross_margin_pct"])
def test_finance_narrative_invalid_input_422(missing_field):
    payload = {k: v for k, v in FINANCE_PAYLOAD.items() if k != missing_field}
    assert client.post(FINANCE_URL, json=payload).status_code == 422


def test_finance_narrative_requires_api_key_when_configured(monkeypatch):
    import api.main as m
    monkeypatch.setattr(m, "AI_API_KEY", "rahasia-uji")
    assert client.post(FINANCE_URL, json=FINANCE_PAYLOAD).status_code == 401
    ok = client.post(FINANCE_URL, json=FINANCE_PAYLOAD, headers={"X-API-Key": "rahasia-uji"})
    assert ok.status_code == 200
