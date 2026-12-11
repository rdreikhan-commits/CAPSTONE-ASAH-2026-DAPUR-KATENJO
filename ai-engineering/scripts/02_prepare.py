"""Cleaning + pembentukan basket untuk model rekomendasi Dapoer Katendjo.

Input : work/items_raw.csv (hasil 01_assess.py, kolom identitas sudah dibuang)
        raw/product-*.xlsx (master produk Olsera)
Output: work/items_clean.csv, work/baskets.csv, work/cleaning_log.json
"""
import json, re, sys, difflib
import pandas as pd

RAW, WORK = sys.argv[1], sys.argv[2]
log = {}

df = pd.read_csv(f"{WORK}/items_raw.csv", parse_dates=["order time"])
log["baris_awal"] = len(df)

# 1) Buang retur / belum dibayar / qty tidak valid
bad = df["return date"].notna() | (df["paid"] != 1) | (df["qty"] <= 0)
log["dibuang_retur_unpaid_qty"] = int(bad.sum())
df = df[~bad].copy()

# 2) Normalisasi nama item
def norm(s: str) -> str:
    s = str(s).upper().strip()
    s = re.sub(r"\(\s*\d+\s*\)", "", s)      # "BOLU KETAN (3)" -> "BOLU KETAN"
    s = re.sub(r"\s+", " ", s).strip(" -")
    return s

df["item"] = df["item name"].map(norm)

# 2b) Satukan salah ketik item CUSTOM ke nama yang paling sering (similarity >= 0.9)
counts = df["item"].value_counts()
custom_names = df.loc[df["item group"] == "CUSTOM", "item"].unique()
canon_pool = list(counts.index)
mapping = {}
for name in sorted(custom_names, key=lambda n: -counts[n]):
    better = [c for c in canon_pool if counts[c] > counts[name] and c != name]
    m = difflib.get_close_matches(name, better, n=1, cutoff=0.9)
    if m:
        mapping[name] = m[0]
df["item"] = df["item"].replace(mapping)
log["custom_typo_disatukan"] = mapping

# 3) Keluarkan item non-menu: konsinyasi rokok, kemasan, jasa
master = next(__import__("glob").iglob(f"{RAW}/product-*.xlsx"), None)
if master:
    prod = pd.read_excel(master)
    konsinyasi = {norm(n) for n in prod.loc[prod["category"] == "KONSINYASI", "name"]}
else:  # tanpa ekspor master produk, pakai grup item pada data penjualan
    konsinyasi = set(df.loc[df["item group"] == "KONSINYASI", "item"])
NON_MENU = {"BOX", "EKSTEN JAM", "KANTONG", "PLASTIK", "CHARGE"}
is_nonmenu = df["item"].isin(konsinyasi | NON_MENU) | df["item"].str.split(" - ").str[0].isin(konsinyasi)
log["dibuang_non_menu"] = int(is_nonmenu.sum())
df = df[~is_nonmenu].copy()

# 4) Tandai order katering / rombongan (nilai > persentil 99 atau > 15 item unik)
order = df.groupby("order no").agg(amount=("amount", "sum"), n_item=("item", "nunique"),
                                    t=("order time", "min"), source=("order source", "first"))
p99 = order["amount"].quantile(0.99)
order["is_bulk"] = (order["amount"] > p99) | (order["n_item"] > 15)
log["ambang_bulk_rp"] = float(p99)
log["order_bulk"] = int(order["is_bulk"].sum())

# 5) Split berdasarkan waktu (mencegah kebocoran data)
def split(t):
    if t < pd.Timestamp("2026-10-01"): return "train"
    if t < pd.Timestamp("2026-11-01"): return "val"
    return "test"
order["split"] = order["t"].map(split)

df = df.merge(order[["is_bulk", "split"]], left_on="order no", right_index=True)
df.drop(columns=["item name"]).to_csv(f"{WORK}/items_clean.csv", index=False)

baskets = (df.groupby("order no")
             .agg(t=("order time", "min"), split=("split", "first"), is_bulk=("is_bulk", "first"),
                  source=("order source", "first"), items=("item", lambda s: "|".join(sorted(set(s))))))
baskets.to_csv(f"{WORK}/baskets.csv")

log["baris_akhir"] = len(df)
log["order_akhir"] = len(baskets)
log["item_unik"] = int(df["item"].nunique())
log["order_per_split(non-bulk)"] = baskets[~baskets.is_bulk]["split"].value_counts().to_dict()
json.dump(log, open(f"{WORK}/cleaning_log.json", "w"), indent=2, ensure_ascii=False)
print(json.dumps({k: v for k, v in log.items() if k != "custom_typo_disatukan"}, indent=2, ensure_ascii=False))
print("contoh penyatuan typo:", list(mapping.items())[:12])
