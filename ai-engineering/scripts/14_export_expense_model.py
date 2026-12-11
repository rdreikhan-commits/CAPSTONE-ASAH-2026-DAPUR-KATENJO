"""Latih model terpilih (logreg_tfidf) di SELURUH data (train+val+test) dan simpan ke models/.

Dipisah dari scripts/13_train_eval_expense.py supaya tahap evaluasi (model dilatih tanpa
melihat test) dan tahap final-untuk-produksi (model boleh memakai semua data) jelas beda --
sama seperti scripts/04_export_model.py untuk model rekomendasi.
"""
import json
import sys
from datetime import date
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from expense_classifier import SoftmaxClassifier, save_softmax  # noqa: E402

WORK, OUT, MODELS = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
MODELS.mkdir(parents=True, exist_ok=True)

df = pd.read_csv(WORK / "expense_dataset.csv")
best_cfg = pd.read_csv(OUT / "expense_tuning_val.csv")
row = best_cfg[best_cfg.model == "logreg_tfidf"].sort_values("f1_macro", ascending=False).iloc[0]
kv = dict(p.split("=") for p in row["config"].split(", "))

model = SoftmaxClassifier(lr=float(kv["lr"]), l2=float(kv["l2"]), epochs=400)
model.fit(df["desc"].tolist(), df["nama_rek"].tolist())

ood = pd.read_csv(OUT / "expense_ood_results.csv")
ood_row = ood[ood.model == "logreg_tfidf"].iloc[0]

meta = {
    "model_version": f"expense-logreg-v1.0-{date.today():%Y%m%d}",
    "n_classes": len(model.classes_),
    "n_train_rows": len(df),
    "ood_accuracy": float(ood_row["ood_accuracy"]),
    "ood_f1_macro": float(ood_row["ood_f1_macro"]),
    "sumber_label": "DATA PEMBUKUAN KATENJO (2).xlsx sheet MASTER (bagan akun asli)",
}
save_softmax(model, str(MODELS / "expense_classifier_logreg_v1.json"), meta)
print(f"Model disimpan ke {MODELS / 'expense_classifier_logreg_v1.json'}")
print(json.dumps(meta, indent=2, ensure_ascii=False))
