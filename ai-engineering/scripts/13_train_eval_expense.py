"""Tuning (val) + evaluasi akhir (test, dilihat sekali) klasifikasi pengeluaran -> akun.

Split dikelompokkan per `template_id` (bukan per baris): semua baris dari satu gaya
kalimat hanya muncul di satu split, supaya model diuji pada gaya kalimat yang belum
pernah dilihat saat latih -- bukan sekadar menghafal pola kalimat (lihat
scripts/12_build_expense_dataset.py).
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from expense_classifier import NaiveBayesClassifier, RuleBasedClassifier, SoftmaxClassifier  # noqa: E402

WORK, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
ROOT = Path(__file__).resolve().parents[1]
ACCOUNTS = json.loads((ROOT / "config" / "expense_accounts.json").read_text(encoding="utf-8"))["akun"]
KEYWORDS = {a["nama_rek"]: a["kata_kunci"] for a in ACCOUNTS}

df = pd.read_csv(WORK / "expense_dataset.csv")
rng = np.random.default_rng(7)


def split_templates(frame: pd.DataFrame) -> pd.DataFrame:
    """Tiap template_id dari satu akun dibagi ~60/20/20 ke train/val/test."""
    assign = {}
    for _, g in frame.groupby("nama_rek"):
        templates = rng.permutation(g["template_id"].unique())
        n = len(templates)
        n_train = max(1, round(n * 0.6))
        n_val = max(1, round(n * 0.2))
        for t in templates[:n_train]:
            assign[t] = "train"
        for t in templates[n_train:n_train + n_val]:
            assign[t] = "val"
        for t in templates[n_train + n_val:]:
            assign[t] = "test"
    frame = frame.copy()
    frame["split"] = frame["template_id"].map(assign)
    return frame


df = split_templates(df)
B = {s: df[df.split == s] for s in ("train", "val", "test")}
print({s: len(b) for s, b in B.items()})


def f1_macro(y_true, y_pred, classes):
    f1s = []
    for c in classes:
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == c and p == c)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != c and p == c)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == c and p != c)
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1s.append(2 * prec * rec / (prec + rec) if (prec + rec) else 0.0)
    return float(np.mean(f1s)), f1s


def evaluate(model, frame) -> dict:
    y_true, y_pred = frame["nama_rek"].tolist(), model.predict(frame["desc"].tolist())
    classes = sorted(set(y_true))
    acc = float(np.mean([t == p for t, p in zip(y_true, y_pred)]))
    macro, _ = f1_macro(y_true, y_pred, classes)
    return {"accuracy": acc, "f1_macro": macro, "n_kasus_uji": len(y_true)}


# 1) Baseline kata kunci (tidak perlu tuning, tidak belajar dari data latih)
rule = RuleBasedClassifier(keywords=KEYWORDS).fit(B["train"]["desc"], B["train"]["nama_rek"])

# 2) Tuning Naive Bayes (alpha) dan Softmax (lr, l2) di validasi
grid = [{"model": "rule_based", "config": "-", **evaluate(rule, B["val"])}]
for alpha in (0.1, 0.5, 1.0, 2.0):
    m = NaiveBayesClassifier(alpha=alpha).fit(B["train"]["desc"], B["train"]["nama_rek"])
    grid.append({"model": "naive_bayes", "config": f"alpha={alpha}", **evaluate(m, B["val"])})
for lr, l2 in ((0.3, 1e-4), (0.5, 1e-4), (0.5, 1e-3), (1.0, 1e-3)):
    m = SoftmaxClassifier(lr=lr, l2=l2, epochs=400).fit(B["train"]["desc"], B["train"]["nama_rek"])
    grid.append({"model": "logreg_tfidf", "config": f"lr={lr}, l2={l2}", **evaluate(m, B["val"])})
grid = pd.DataFrame(grid)
grid.to_csv(OUT / "expense_tuning_val.csv", index=False)
best = grid.sort_values("f1_macro", ascending=False).groupby("model").head(1).set_index("model")
print("Konfigurasi terbaik per model (validasi):")
print(best[["config", "accuracy", "f1_macro"]].round(4).to_string())


def build(name, cfg):
    if name == "rule_based":
        return RuleBasedClassifier(keywords=KEYWORDS)
    if name == "naive_bayes":
        return NaiveBayesClassifier(alpha=float(cfg.split("=")[1]))
    kv = dict(p.split("=") for p in cfg.split(", "))
    return SoftmaxClassifier(lr=float(kv["lr"]), l2=float(kv["l2"]), epochs=400)


# 3) Uji akhir: latih ulang di train+val, uji di test (dilihat sekali)
train_full = pd.concat([B["train"], B["val"]])
final, models = [], {}
for name, row in best.iterrows():
    m = build(name, row["config"]).fit(train_full["desc"], train_full["nama_rek"])
    models[name] = m
    res = evaluate(m, B["test"])
    y_true, y_pred = B["test"]["nama_rek"].tolist(), m.predict(B["test"]["desc"].tolist())
    _, per_class = f1_macro(y_true, y_pred, sorted(set(y_true)))
    final.append({"model": name, "config": row["config"], **res,
                  "f1_min_kelas": float(min(per_class)), "f1_max_kelas": float(max(per_class))})
final = pd.DataFrame(final).sort_values("f1_macro", ascending=False)
final.to_csv(OUT / "expense_test_results.csv", index=False)
print("\nHasil uji (test, dilihat sekali):")
print(final.round(4).to_string(index=False))

# 4) Uji di luar distribusi template: kalimat tulisan tangan (config/expense_ood_testset.json)
ood = json.loads((ROOT / "config" / "expense_ood_testset.json").read_text(encoding="utf-8"))["contoh"]
ood_desc = [r["desc"] for r in ood]
ood_true = [r["nama_rek"] for r in ood]
ood_rows = []
mismatches = {}
for name, m in models.items():
    pred = m.predict(ood_desc)
    acc = float(np.mean([t == p for t, p in zip(ood_true, pred)]))
    macro, _ = f1_macro(ood_true, pred, sorted(set(ood_true)))
    ood_rows.append({"model": name, "ood_accuracy": acc, "ood_f1_macro": macro, "n_ood": len(ood_true)})
    mismatches[name] = [{"desc": d, "benar": t, "prediksi": p}
                        for d, t, p in zip(ood_desc, ood_true, pred) if t != p]
ood_df = pd.DataFrame(ood_rows).sort_values("ood_accuracy", ascending=False)
ood_df.to_csv(OUT / "expense_ood_results.csv", index=False)
print("\nUji di luar distribusi template (kalimat tulisan tangan, tidak pernah dilihat model):")
print(ood_df.round(4).to_string(index=False))
for name, miss in mismatches.items():
    if miss:
        print(f"\nContoh salah ({name}):")
        for e in miss[:5]:
            print(f"  \"{e['desc']}\" -> model bilang {e['prediksi']!r}, harusnya {e['benar']!r}")

winner = final.iloc[0]["model"]
wm = models[winner]
examples = []
for text in ("Restock ayam boiler 10kg (tunai)", "Beli cup 16oz 5 pak", "Bayar token listrik bulan ini",
             "Bayar gaji karyawan bulan Desember", "Top up promosi endorse", "Service kompor rusak"):
    proba = wm.predict_proba(text) if hasattr(wm, "predict_proba") else {}
    pred = wm.predict([text])[0]
    top3 = sorted(proba.items(), key=lambda kv: -kv[1])[:3] if proba else [(pred, 1.0)]
    examples.append({"desc": text, "prediksi": pred, "top3": top3})
json.dump({"winner": winner, "examples": examples}, open(OUT / "expense_examples.json", "w"),
          indent=2, ensure_ascii=False)
print(f"\nContoh prediksi ({winner}):")
for e in examples:
    print(f"  \"{e['desc']}\" -> {e['prediksi']}")
    for label, p in e["top3"]:
        print(f"      {p:.2f}  {label}")
