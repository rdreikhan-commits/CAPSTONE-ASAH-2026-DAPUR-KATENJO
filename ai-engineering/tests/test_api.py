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
