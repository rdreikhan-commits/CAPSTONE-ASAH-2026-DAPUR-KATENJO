"""Bukti data untuk tiap kandidat upgrade (usulan == 'ya').

Upgrade dianggap kuat bila varian asal dan tujuan dipesan dalam KONTEKS yang mirip
(pelanggan yang sama-sama sedang 'makan berat' memilih ukuran berbeda), bukan dua kebutuhan berbeda
(mis. lauk kecil penyusun nasi rames vs lauk sharing satu meja).

Metrik per pasangan:
- share_to        : porsi order varian tujuan di antara order kedua varian (minat nyata pada varian besar)
- ctx_sim         : cosine similarity vektor menu-pendamping kedua varian (konteks pesanan mirip?)
- nasi_from/to    : % order yang berisi NASI PUTIH
- rames_from/to   : rata-rata jumlah item '- RAMES' lain di order (indikasi menyusun nasi rames)
- both_in_order   : % order yang memuat kedua varian sekaligus (indikasi sharing, bukan upgrade)
"""
import sys
from pathlib import Path
import numpy as np
import pandas as pd

WORK, CFG = map(Path, sys.argv[1:3])
c = pd.read_csv(CFG / "upgrade_candidates.csv")
c = c[c.usulan == "ya"].reset_index(drop=True)
items = pd.read_csv(WORK / "items_clean.csv")
items = items[~items.is_bulk]
B = items.groupby("order no")["item"].apply(set)


def profile(x):
    orders = [b for b in B if x in b]
    others = pd.Series([i for b in orders for i in b if i != x and i.split(" - ")[0] != x.split(" - ")[0]])
    vec = others.value_counts()
    nasi = np.mean(["NASI PUTIH" in b for b in orders])
    rames = np.mean([sum(i.endswith("- RAMES") and i != x for i in b) for b in orders])
    return orders, vec, nasi, rames


rows = []
for r in c.itertuples():
    of, vf, nf, rf = profile(r.from_item)
    ot, vt, nt, rt = profile(r.to_item)
    idx = vf.index.union(vt.index)
    a, b = vf.reindex(idx, fill_value=0).values, vt.reindex(idx, fill_value=0).values
    sim = float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
    both = len(set(map(id, of)) & set(map(id, ot)))
    rows.append({"no": len(rows) + 1, "from": r.from_item, "to": r.to_item, "tambah": r.tambahan_rp,
                 "share_to": r.order_to / (r.order_from + r.order_to), "ctx_sim": sim,
                 "nasi_from": nf, "nasi_to": nt, "rames_from": rf, "rames_to": rt,
                 "both_in_order": both / max(1, len(set(map(id, of)) | set(map(id, ot))))})
e = pd.DataFrame(rows)
e.to_csv(CFG / "upgrade_evidence.csv", index=False)
pd.set_option("display.width", 250)
print(e.round(2).to_string(index=False))
