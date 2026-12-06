"""Assessing data transaksi item Olsera Dapoer Katendjo (Mei-Des 2026)."""
import glob, itertools, os, sys
from collections import Counter
import pandas as pd

RAW = sys.argv[1]
OUT = sys.argv[2]
KEEP = ["order no", "order date", "order time", "return date", "order source", "item group",
        "item name", "qty", "basic_price", "price", "discount amount", "amount", "total cost",
        "profit", "notes", "paid", "payment type", "order status"]

files = sorted(glob.glob(f"{RAW}/Item Penjualan*.xlsx"))
if not files:
    sys.exit(f"Tidak ada file 'Item Penjualan*.xlsx' di folder '{RAW}/'. "
             "Taruh ekspor Olsera di sana dulu (lihat README bagian 2 & 8).")
os.makedirs(OUT, exist_ok=True)

frames = [pd.read_excel(f)[KEEP] for f in files]
df = pd.concat(frames, ignore_index=True)
df["order time"] = pd.to_datetime(df["order time"])
df.to_csv(f"{OUT}/items_raw.csv", index=False)  # kolom identitas (email/nama kasir, pelanggan) sengaja dibuang

print("Ukuran")
print("baris item :", len(df))
print("order unik :", df["order no"].nunique())
print("rentang    :", df["order time"].min(), "->", df["order time"].max())
print("\nDuplikat baris persis:", df.duplicated().sum())
print("\nStatus order:\n", df["order status"].value_counts(dropna=False))
print("\nRetur (return date terisi):", df["return date"].notna().sum())
print("\nSumber order:\n", df["order source"].value_counts(dropna=False))
print("\nPaid:\n", df["paid"].value_counts(dropna=False))
print("\nQty <= 0:", (df["qty"] <= 0).sum())
print("\nItem group (top 25):\n", df["item group"].value_counts(dropna=False).head(25))
custom = df["item group"].eq("CUSTOM")
print("\nItem CUSTOM (diketik manual kasir):", custom.sum(), "baris,",
      df.loc[custom, "item name"].nunique(), "nama unik")
print(df.loc[custom, "item name"].str.lower().str.strip().value_counts().head(15))
print("\nItem tanpa group (kemungkinan paket):")
print(df.loc[df["item group"].isna(), "item name"].value_counts().head(15))

# basket per order (nama item dinormalisasi)
df["item_norm"] = df["item name"].astype(str).str.strip().str.upper()
baskets = df.groupby("order no")["item_norm"].apply(lambda s: sorted(set(s)))
size = baskets.apply(len)
print("\nUkuran basket (item unik per order):")
print(size.describe().round(2))
print("order dgn >=2 item unik:", (size >= 2).sum(), f"({(size>=2).mean():.1%})")
print("item unik total:", df["item_norm"].nunique())

print("\nTop 15 item (berdasarkan jumlah order):")
item_orders = Counter(i for b in baskets for i in b)
n = len(baskets)
for k, v in item_orders.most_common(15):
    print(f"{v:6d}  {v/n:6.1%}  {k}")

pairs = Counter(p for b in baskets if len(b) >= 2 for p in itertools.combinations(b, 2))
print("\nTop 20 pasangan item (support, conf A->B, lift):")
for (a, b), c in pairs.most_common(20):
    sup = c / n; conf = c / item_orders[a]; lift = conf / (item_orders[b] / n)
    print(f"{c:5d}  sup={sup:.3f}  conf={conf:.2f}  lift={lift:5.2f}  {a}  +  {b}")
print("\npasangan dgn >=10 kemunculan:", sum(1 for v in pairs.values() if v >= 10))

print("\nPer bulan:")
m = df.assign(bulan=df["order time"].dt.to_period("M")).groupby("bulan").agg(
    baris=("order no", "size"), order=("order no", "nunique"), omzet=("amount", "sum"))
print(m)
print("\nJam ramai:")
print(df.drop_duplicates("order no")["order time"].dt.hour.value_counts().sort_index())
