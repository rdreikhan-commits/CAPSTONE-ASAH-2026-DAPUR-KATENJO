"""Uji model klasifikasi pengeluaran -> akun pembukuan. Jalankan: pytest -q"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from expense_classifier import (  # noqa: E402
    NaiveBayesClassifier, RuleBasedClassifier, SoftmaxClassifier, load_softmax, save_softmax, tokenize,
)

TEXTS = ["Beli ayam boiler 5kg", "Restock ayam pejantan 3kg", "Order bebek 2kg",
         "Bayar listrik bulan ini", "Top up token listrik", "Bayar wifi internet",
         "Transfer gaji karyawan bulan ini", "Bayar gaji barista", "Pembayaran upah shift pagi"]
LABELS = ["Unggas", "Unggas", "Unggas", "Listrik", "Listrik", "Listrik", "Gaji", "Gaji", "Gaji"]
KEYWORDS = {"Unggas": ["ayam", "bebek"], "Listrik": ["listrik", "wifi internet"], "Gaji": ["gaji", "upah"]}


def test_tokenize_lowercases_and_drops_stopwords():
    assert tokenize("Beli Ayam untuk Outlet (tunai)") == ["beli", "ayam", "outlet"]


def test_rule_based_matches_keyword_and_falls_back():
    m = RuleBasedClassifier(keywords=KEYWORDS).fit(TEXTS, LABELS)
    assert m.predict(["Beli ayam kampung 2kg"]) == ["Unggas"]
    assert m.predict(["kalimat tanpa kata kunci apapun"]) == [m.fallback_]


def test_naive_bayes_learns_separable_classes():
    m = NaiveBayesClassifier(alpha=0.5).fit(TEXTS, LABELS)
    assert m.predict(["Beli ayam boiler 10kg"]) == ["Unggas"]
    assert m.predict(["Bayar token listrik"]) == ["Listrik"]
    proba = m.predict_proba("Bayar gaji karyawan")
    assert abs(sum(proba.values()) - 1.0) < 1e-9
    assert max(proba, key=proba.get) == "Gaji"


def test_softmax_learns_separable_classes():
    m = SoftmaxClassifier(lr=0.5, epochs=300).fit(TEXTS, LABELS)
    assert m.predict(["Beli ayam boiler 10kg"]) == ["Unggas"]
    assert m.predict(["Bayar gaji barista bulan ini"]) == ["Gaji"]
    proba = m.predict_proba("Bayar token listrik")
    assert abs(sum(proba.values()) - 1.0) < 1e-6


def test_softmax_save_load_roundtrip_matches_predictions(tmp_path):
    m = SoftmaxClassifier(lr=0.5, epochs=300).fit(TEXTS, LABELS)
    path = tmp_path / "model.json"
    save_softmax(m, str(path), {"model_version": "test-v0"})
    loaded, meta = load_softmax(str(path))
    assert meta["model_version"] == "test-v0"
    assert loaded.predict(TEXTS) == m.predict(TEXTS)


def test_expense_accounts_config_matches_shipped_model():
    import json
    accounts = json.loads((ROOT / "config" / "expense_accounts.json").read_text(encoding="utf-8"))["akun"]
    model, meta = load_softmax(str(ROOT / "models" / "expense_classifier_logreg_v1.json"))
    assert set(model.classes_) == {a["nama_rek"] for a in accounts}
    assert meta["n_classes"] == len(accounts)
