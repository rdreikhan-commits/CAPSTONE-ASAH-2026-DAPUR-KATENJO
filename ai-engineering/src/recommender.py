"""Model rekomendasi produk 'sering dipesan bersama' untuk Dapoer Katendjo.

Tiga model dengan antarmuka yang sama:
- PopularityRecommender  : baseline/fallback, menu terlaris.
- CooccurrenceRecommender: association rules (support, confidence, lift) dari basket order.
- ItemKNNRecommender     : item-based collaborative filtering, cosine similarity order x item.

Semua model dilatih dari list basket (list[list[str]]) dan memberi top-K item
beserta skor dan alasan yang bisa dijelaskan ke pengguna.
"""
from __future__ import annotations

import json
from collections import Counter
from dataclasses import dataclass, field
from itertools import combinations

import numpy as np
from scipy import sparse

STAPLES = {"NASI PUTIH"}  # pelengkap wajib; tidak direkomendasikan karena hampir selalu dipesan
NON_MENU = {"ES", "ES BATU", "CIKI"}  # tambahan/barang titipan, bukan menu yang layak disarankan
NON_MENU_PREFIX = ("ADDITIONAL",)     # mis. "ADDITIONAL JUS", "ADDITIONAL JUS MANGGA"


def is_recommendable(item: str) -> bool:
    return item not in STAPLES and item not in NON_MENU and not item.startswith(NON_MENU_PREFIX)


def active_items(baskets_with_time, end, days=60):
    """Menu yang terjual dalam `days` hari sebelum `end` (menu musiman/berhenti dijual otomatis keluar)."""
    import pandas as pd
    end = pd.Timestamp(end)
    start = end - pd.Timedelta(days=days)
    return {i for t, items in baskets_with_time if start <= t < end for i in items}


@dataclass
class Rec:
    item: str
    score: float
    reason: str
    type: str  # "cross_sell" | "popular"


@dataclass
class _Base:
    min_item_count: int = 5          # item harus muncul >= n order di data latih agar jadi kandidat
    exclude: set = field(default_factory=lambda: set(STAPLES))
    allowed: set | None = None        # bila di-set, hanya menu di sini yang boleh disarankan (menu aktif)
    ignore_staple_context: bool = True  # NASI PUTIH di keranjang tidak dipakai sebagai pemicu

    def _ctx(self, context):
        ctx = set(context)
        core = ctx - STAPLES if self.ignore_staple_context else ctx
        return core or ctx

    def _fit_common(self, baskets):
        self.n_orders_ = len(baskets)
        self.item_count_ = Counter(i for b in baskets for i in set(b))
        self.candidates_ = {i for i, c in self.item_count_.items()
                            if c >= self.min_item_count and i not in self.exclude and is_recommendable(i)
                            and (self.allowed is None or i in self.allowed)}
        self.popular_ = [i for i, _ in self.item_count_.most_common() if i in self.candidates_]

    def _fill_popular(self, recs, context, k):
        seen = {r.item for r in recs} | set(context)
        for i in self.popular_:
            if len(recs) >= k:
                break
            if i not in seen:
                share = self.item_count_[i] / self.n_orders_
                recs.append(Rec(i, 0.0, f"Menu populer: dipesan di {share:.0%} order", "popular"))
        return recs


@dataclass
class PopularityRecommender(_Base):
    name: str = "popularity"

    def fit(self, baskets):
        self._fit_common(baskets)
        return self

    def recommend(self, context, k=5):
        return self._fill_popular([], context, k)


@dataclass
class CooccurrenceRecommender(_Base):
    """score(b | context) = sum_a  w(a->b), w = confidence | lift | conf*lift."""
    name: str = "cooccurrence"
    metric: str = "confidence"
    min_pair_count: int = 5

    def fit(self, baskets):
        self._fit_common(baskets)
        pc = Counter()
        for b in baskets:
            u = sorted(set(b))
            pc.update(combinations(u, 2))
        self.rules_: dict[str, dict[str, tuple[float, float, int]]] = {}
        n = self.n_orders_
        for (a, b), c in pc.items():
            if c < self.min_pair_count:
                continue
            for x, y in ((a, b), (b, a)):
                if y not in self.candidates_:
                    continue
                conf = c / self.item_count_[x]
                lift = conf / (self.item_count_[y] / n)
                self.rules_.setdefault(x, {})[y] = (conf, lift, c)
        return self

    def _w(self, conf, lift):
        return {"confidence": conf, "lift": lift, "conf_x_lift": conf * lift}[self.metric]

    def recommend(self, context, k=5):
        ctx = set(context)
        scores, best = Counter(), {}
        for a in self._ctx(context):
            for b, (conf, lift, c) in self.rules_.get(a, {}).items():
                if b in ctx:
                    continue
                w = self._w(conf, lift)
                scores[b] += w
                if b not in best or conf > best[b][1]:
                    best[b] = (a, conf, c)
        recs = [Rec(b, round(s, 4),
                    f"{best[b][1]:.0%} pemesan {best[b][0]} juga memesan {b} ({best[b][2]} order)",
                    "cross_sell")
                for b, s in scores.most_common(k)]
        return self._fill_popular(recs, context, k)

    def to_json(self, path):
        json.dump({"metric": self.metric, "min_pair_count": self.min_pair_count,
                   "n_orders": self.n_orders_, "item_count": self.item_count_,
                   "popular": self.popular_,
                   "rules": {a: {b: list(v) for b, v in d.items()} for a, d in self.rules_.items()}},
                  open(path, "w"), ensure_ascii=False)


@dataclass
class ItemKNNRecommender(_Base):
    """Cosine similarity antar item pada matriks biner order x item, dengan shrinkage."""
    name: str = "item_knn"
    n_neighbors: int = 20
    shrink: float = 10.0

    def fit(self, baskets):
        self._fit_common(baskets)
        vocab = sorted(self.item_count_)
        self.idx_ = {i: j for j, i in enumerate(vocab)}
        self.vocab_ = np.array(vocab)
        rows, cols = [], []
        for r, b in enumerate(baskets):
            for i in set(b):
                rows.append(r); cols.append(self.idx_[i])
        X = sparse.csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(baskets), len(vocab)))
        co = (X.T @ X).toarray()
        norms = np.sqrt(np.diag(co))
        sim = co / (np.outer(norms, norms) + self.shrink + 1e-9)
        np.fill_diagonal(sim, 0.0)
        cand_mask = np.array([v in self.candidates_ for v in vocab])
        sim[:, ~cand_mask] = 0.0
        if self.n_neighbors:
            keep = np.argsort(-sim, axis=1)[:, : self.n_neighbors]
            pruned = np.zeros_like(sim)
            np.put_along_axis(pruned, keep, np.take_along_axis(sim, keep, axis=1), axis=1)
            sim = pruned
        self.sim_ = sim
        self.co_ = co
        return self

    def recommend(self, context, k=5):
        ids = [self.idx_[i] for i in self._ctx(context) if i in self.idx_]
        in_ctx = [self.idx_[i] for i in set(context) if i in self.idx_]
        recs = []
        if ids:
            s = self.sim_[ids].sum(axis=0)
            s[in_ctx] = 0.0
            for j in np.argsort(-s)[: k]:
                if s[j] <= 0:
                    break
                anchor = max(ids, key=lambda a: self.sim_[a, j])
                c = int(self.co_[anchor, j])
                recs.append(Rec(str(self.vocab_[j]), round(float(s[j]), 4),
                                f"Sering muncul bersama {self.vocab_[anchor]} ({c} order)", "cross_sell"))
        return self._fill_popular(recs, context, k)


def save_itemknn(model: ItemKNNRecommender, prefix: str, meta: dict) -> None:
    """Simpan model tanpa pickle: matriks ke .npz, sisanya ke .json."""
    np.savez_compressed(prefix + ".npz", sim=model.sim_.astype(np.float32), co=model.co_.astype(np.int32))
    json.dump({**meta,
               "params": {"n_neighbors": model.n_neighbors, "shrink": model.shrink,
                          "min_item_count": model.min_item_count,
                          "ignore_staple_context": model.ignore_staple_context,
                          "exclude": sorted(model.exclude)},
               "vocab": model.vocab_.tolist(), "n_orders": model.n_orders_,
               "item_count": dict(model.item_count_), "candidates": sorted(model.candidates_)},
              open(prefix + ".json", "w"), ensure_ascii=False, indent=1)


def load_itemknn(prefix: str) -> tuple[ItemKNNRecommender, dict]:
    meta = json.load(open(prefix + ".json"))
    arr = np.load(prefix + ".npz")
    p = meta["params"]
    m = ItemKNNRecommender(n_neighbors=p["n_neighbors"], shrink=p["shrink"],
                           min_item_count=p["min_item_count"], exclude=set(p["exclude"]),
                           ignore_staple_context=p["ignore_staple_context"])
    m.vocab_ = np.array(meta["vocab"]); m.idx_ = {v: i for i, v in enumerate(meta["vocab"])}
    m.sim_, m.co_ = arr["sim"], arr["co"]
    m.n_orders_ = meta["n_orders"]; m.item_count_ = Counter(meta["item_count"])
    m.candidates_ = set(meta["candidates"])
    m.popular_ = [i for i, _ in m.item_count_.most_common() if i in m.candidates_]
    return m, meta
