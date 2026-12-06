"""Latih model terpilih (item-kNN) di seluruh data non-bulk dan simpan artefak untuk serving."""
import json, sys
from pathlib import Path
import pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from recommender import ItemKNNRecommender, save_itemknn  # noqa: E402

WORK, RES, MODELS = map(Path, sys.argv[1:4])
MODELS.mkdir(parents=True, exist_ok=True)
b = pd.read_csv(WORK / "baskets.csv", parse_dates=["t"])
b = b[~b.is_bulk]
baskets = [x.split("|") for x in b["items"]]
cfg = pd.read_csv(RES / "test_results.csv").set_index("model").loc["item_knn", "config"]
kv = dict(p.split("=") for p in cfg.split(", "))
m = ItemKNNRecommender(n_neighbors=0 if kv["neighbors"] == "all" else int(kv["neighbors"]),
                       shrink=float(kv["shrink"])).fit(baskets)
metrics = pd.read_csv(RES / "test_results.csv").set_index("model").loc["item_knn"].to_dict()
save_itemknn(m, str(MODELS / "recommender_itemknn_v1"), {
    "model_version": "itemknn-v1-20261206", "trained_on": "Olsera item sales 2026-01-01..2026-12-05 (non-bulk)",
    "n_baskets": len(baskets), "test_metrics_nov_dec": {k: v for k, v in metrics.items() if k != "config"}})
print("saved; vocab", len(m.vocab_), "candidates", len(m.candidates_))
