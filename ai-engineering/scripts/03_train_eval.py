"""Tuning (val Okt 2026) + evaluasi akhir (test Nov-Des 2026) model rekomendasi.

Protokol leave-one-out per basket:
  untuk tiap order uji dengan >=2 item target-eligible, sembunyikan satu item target,
  sisanya jadi konteks keranjang, model memberi top-K; hit bila item tersembunyi ada di top-K.
Item target-eligible = kandidat model (muncul >=5 order di data latih, bukan NASI PUTIH).
Order bulk/katering dikeluarkan dari latih dan uji.
"""
import itertools, json, sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from recommender import PopularityRecommender, CooccurrenceRecommender, ItemKNNRecommender, active_items  # noqa: E402

WORK, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
KS = (3, 5, 10)

b = pd.read_csv(WORK / "baskets.csv", parse_dates=["t"])
b = b[~b.is_bulk]
B = {s: [x.split("|") for x in b.loc[b.split == s, "items"]] for s in ("train", "val", "test")}
BT = list(zip(b["t"], b["items"].str.split("|")))
ACTIVE_DAYS = 60
# Menu aktif = terjual dalam 60 hari sebelum periode yang dinilai (tanpa mengintip periode itu sendiri)
ACTIVE_VAL = active_items(BT, "2026-10-01", ACTIVE_DAYS)
ACTIVE_TEST = active_items(BT, "2026-11-01", ACTIVE_DAYS)


def evaluate(model, baskets, ks=KS):
    hits = {k: [] for k in ks}; rr = []; recommended = set()
    kmax = max(ks)
    for basket in baskets:
        targets = [i for i in set(basket) if i in model.candidates_]
        if len(set(basket)) < 2 or not targets:
            continue
        for t in targets:
            ctx = [i for i in basket if i != t]
            recs = [r.item for r in model.recommend(ctx, kmax)]
            recommended.update(recs[:5])
            for k in ks:
                hits[k].append(t in recs[:k])
            rr.append(1 / (recs.index(t) + 1) if t in recs else 0.0)
    res = {f"HitRate@{k}": float(np.mean(hits[k])) for k in ks}
    res.update({f"Precision@{k}": float(np.mean(hits[k]) / k) for k in ks})
    res["MRR@10"] = float(np.mean(rr))
    res["Coverage@5"] = len(recommended) / len(model.candidates_)
    res["n_kasus_uji"] = len(rr)
    return res


# 1) Tuning di validasi
grid = []
pop = PopularityRecommender(allowed=ACTIVE_VAL).fit(B["train"])
grid.append({"model": "popularity", "config": "-", **evaluate(pop, B["val"])})
for metric, mpc in itertools.product(["confidence", "lift", "conf_x_lift"], [2, 5, 10, 20]):
    m = CooccurrenceRecommender(metric=metric, min_pair_count=mpc, allowed=ACTIVE_VAL).fit(B["train"])
    grid.append({"model": "cooccurrence", "config": f"metric={metric}, min_pair={mpc}", **evaluate(m, B["val"])})
for nn, sh in itertools.product([10, 20, 50, 0], [0, 10, 50]):
    m = ItemKNNRecommender(n_neighbors=nn, shrink=sh, allowed=ACTIVE_VAL).fit(B["train"])
    grid.append({"model": "item_knn", "config": f"neighbors={nn or 'all'}, shrink={sh}", **evaluate(m, B["val"])})
# ablation: apakah NASI PUTIH sebaiknya ikut jadi konteks?
for cls, kw in ((CooccurrenceRecommender, dict(metric="conf_x_lift", min_pair_count=10)),
                (ItemKNNRecommender, dict(n_neighbors=50, shrink=10))):
    for ign in (True, False):
        m = cls(ignore_staple_context=ign, allowed=ACTIVE_VAL, **kw).fit(B["train"])
        grid.append({"model": f"ablation_{m.name}", "config": f"ignore_nasi_ctx={ign}", **evaluate(m, B["val"])})
grid = pd.DataFrame(grid)
grid.to_csv(OUT / "tuning_val.csv", index=False)
print(grid[grid.model.str.startswith("ablation")][["model","config","HitRate@5","HitRate@10","MRR@10"]].round(4).to_string(index=False))
grid = grid[~grid.model.str.startswith("ablation")]
best = grid.sort_values("HitRate@5", ascending=False).groupby("model").head(1).set_index("model")
print("Konfigurasi terbaik per model (validasi Okt 2026):")
print(best[["config", "HitRate@5", "HitRate@10", "MRR@10", "Coverage@5"]].round(4).to_string())


def build(model, cfg, allowed=None):
    if model == "popularity":
        return PopularityRecommender(allowed=allowed)
    kv = dict(p.split("=") for p in cfg.split(", "))
    if model == "cooccurrence":
        return CooccurrenceRecommender(metric=kv["metric"], min_pair_count=int(kv["min_pair"]), allowed=allowed)
    return ItemKNNRecommender(n_neighbors=0 if kv["neighbors"] == "all" else int(kv["neighbors"]),
                              shrink=float(kv["shrink"]), allowed=allowed)


# 2) Uji akhir: latih ulang di train+val, uji di Nov-Des
train_full = B["train"] + B["val"]
final = []
models = {}
for name, row in best.iterrows():
    m = build(name, row["config"], ACTIVE_TEST).fit(train_full)
    models[name] = m
    final.append({"model": name, "config": row["config"], **evaluate(m, B["test"])})
final = pd.DataFrame(final).sort_values("HitRate@5", ascending=False)
final.to_csv(OUT / "test_results.csv", index=False)
print("\nHasil uji (Nov-Des 2026, data tidak dilihat saat latih/tuning):")
cols = ["model", "config", "HitRate@3", "HitRate@5", "HitRate@10", "Precision@5", "MRR@10", "Coverage@5", "n_kasus_uji"]
print(final[cols].round(4).to_string(index=False))

# 3) Contoh rekomendasi dari model terbaik
winner = final.iloc[0]["model"]
wm = models[winner]
examples = {}
for ctx in (["GUDEG NANGKA - RAMES"], ["AYAM GORENG - PEJANTAN", "NASI PUTIH"],
            ["SOTO SARAPAN - AYAM"], ["PAKET KOMPLIT AYAM BOILER"], ["KOPI SUSU GULA AREN - ICE"],
            ["PISANG GORENG"]):
    examples[" + ".join(ctx)] = [r.__dict__ for r in wm.recommend(ctx, 5)]
json.dump({"winner": winner, "examples": examples}, open(OUT / "examples.json", "w"), indent=2, ensure_ascii=False)
print(f"\nContoh rekomendasi ({winner}):")
for c, rs in examples.items():
    print(f"\nKeranjang: {c}")
    for r in rs:
        print(f"  - {r['item']:32s} [{r['type']}] {r['reason']}")

# 4) Bootstrap berpasangan: apakah selisih HitRate@5 antar model nyata?
def per_case_hits(model, baskets, k=5):
    out = []
    for basket in baskets:
        targets = [i for i in set(basket) if i in model.candidates_]
        if len(set(basket)) < 2 or not targets:
            continue
        for t in sorted(targets):
            ctx = [i for i in basket if i != t]
            out.append(t in [r.item for r in model.recommend(ctx, k)])
    return np.array(out, dtype=float)

H = {n: per_case_hits(m, B["test"]) for n, m in models.items()}
rng = np.random.default_rng(42)
idx = rng.integers(0, len(H["item_knn"]), size=(2000, len(H["item_knn"])))
boot = {}
for a, b2 in (("item_knn", "cooccurrence"), ("item_knn", "popularity"), ("cooccurrence", "popularity")):
    d = (H[a][idx] - H[b2][idx]).mean(axis=1)
    lo, hi = np.percentile(d, [2.5, 97.5])
    boot[f"{a} - {b2}"] = {"selisih_HitRate@5": float(H[a].mean() - H[b2].mean()), "CI95": [float(lo), float(hi)]}
json.dump(boot, open(OUT / "bootstrap_test.json", "w"), indent=2)
print("\nBootstrap berpasangan (2000x) selisih HitRate@5 di test:")
for k, v in boot.items():
    print(f"{k:28s} {v['selisih_HitRate@5']:+.4f}  CI95 [{v['CI95'][0]:+.4f}, {v['CI95'][1]:+.4f}]")
