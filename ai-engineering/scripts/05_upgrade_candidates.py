"""Susun kandidat pasangan upgrade varian dari master produk Olsera + data penjualan.

Aturan kandidat: dua varian dari menu induk yang sama, varian tujuan lebih mahal,
dan perbedaannya berupa UKURAN/PORSI (RAMES->PORSI->LENGKAP, KECIL->BESAR, 5->10 tusuk)
atau JENIS bahan (Boiler->Pejantan->Kampung). Perbedaan rasa, suhu, atau kemasan tidak dihitung upgrade.
Output: config/upgrade_candidates.csv
  - kolom `usulan`   : "ya" bila varian asal >=10 order dan varian tujuan >=5 order (lolos saringan data)
  - kolom `approved` : DIISI MANUAL dengan "ya"/"tidak". Isi yang sudah ada dipertahankan saat script dijalankan ulang.
"""
import re, sys
from pathlib import Path
import pandas as pd

RAW, WORK, CFG = map(Path, sys.argv[1:4])
CFG.mkdir(parents=True, exist_ok=True)

norm = lambda s: re.sub(r"\s+", " ", str(s).upper().strip())
p = pd.read_excel(next(RAW.glob("product-*.xlsx")))
p = p[(p.category != "BAHAN") & p.variant_names.notna() & (p.pos_hidden == 0) & (p.pos_sell_price > 0)].copy()
p["parent"] = p["name"].map(norm)
p["variant"] = p["variant_names"].map(norm)
p["item"] = p["parent"] + " - " + p["variant"]          # format nama item di laporan penjualan Olsera

SIZE_ORDER = {"RAMES": 1, "PORSI": 2, "LENGKAP": 3, "KECIL": 1, "BESAR": 2, "5 TUSUK": 1, "10 TUSUK": 2}
TYPE_ORDER = {"BOILER": 1, "PEJANTAN": 2, "KAMPUNG": 3}

items = pd.read_csv(WORK / "items_clean.csv")
sold = items.groupby("item")["order no"].nunique()

rows = []
for parent, g in p.groupby("parent"):
    g = g.set_index("variant")
    for a in g.index:
        for b in g.index:
            if a == b or g.at[b, "pos_sell_price"] <= g.at[a, "pos_sell_price"]:
                continue
            if a in SIZE_ORDER and b in SIZE_ORDER and SIZE_ORDER[b] == SIZE_ORDER[a] + 1:
                kind = "ukuran"
            elif a in TYPE_ORDER and b in TYPE_ORDER and TYPE_ORDER[b] == TYPE_ORDER[a] + 1:
                kind = "jenis"
            else:
                continue
            rows.append({"from_item": g.at[a, "item"], "to_item": g.at[b, "item"], "kategori": g.at[a, "category"],
                         "jenis_upgrade": kind, "harga_from": int(g.at[a, "pos_sell_price"]),
                         "harga_to": int(g.at[b, "pos_sell_price"]),
                         "tambahan_rp": int(g.at[b, "pos_sell_price"] - g.at[a, "pos_sell_price"]),
                         "order_from": int(sold.get(g.at[a, "item"], 0)), "order_to": int(sold.get(g.at[b, "item"], 0)),
                         "approved": ""})
out = pd.DataFrame(rows).sort_values(["jenis_upgrade", "order_from"], ascending=[False, False])
out["usulan"] = ((out.order_from >= 10) & (out.order_to >= 5)).map({True: "ya", False: "tidak"})

# pertahankan keputusan approved yang sudah pernah diisi
path = CFG / "upgrade_candidates.csv"
if path.exists():
    old = pd.read_csv(path, dtype={"approved": str})
    keep = old.dropna(subset=["approved"]).set_index(["from_item", "to_item"])["approved"]
    out["approved"] = [keep.get((a, b), "") for a, b in zip(out.from_item, out.to_item)]
out = out[[c for c in out.columns if c != "approved"] + ["approved"]]
out.to_csv(path, index=False)
print(len(out), "kandidat,", (out.usulan == "ya").sum(), "lolos saringan data,",
      (out.approved.str.lower() == "ya").sum(), "sudah approved")
print(out.drop(columns="approved").to_string(index=False))
