"""Bangun database penjualan untuk chatbot pemilik dari ekspor Olsera.

Pakai : python scripts/10_build_sales_db.py raw work
Input : raw/Item Penjualan*.xlsx
Output: work/sales.db (tanpa kolom identitas kasir/pelanggan maupun catatan bebas)

Jalankan ulang setiap kali ada ekspor baru; database dibuat ulang dari nol.
"""
import difflib
import glob
import re
import sqlite3
import sys
from pathlib import Path

import pandas as pd

RAW, WORK = sys.argv[1], Path(sys.argv[2])
# Hanya kolom ini yang dibaca; sisanya (nama/email kasir, pelanggan, catatan) tidak pernah disimpan
KEEP = ["order no", "order time", "return date", "item group", "item name", "qty", "amount",
        "total cost", "paid"]

files = sorted(glob.glob(f"{RAW}/Item Penjualan*.xlsx"))
if not files:
    sys.exit(f"Tidak ada file 'Item Penjualan*.xlsx' di '{RAW}/'.")
df = pd.concat([pd.read_excel(f, usecols=KEEP) for f in files], ignore_index=True)

# Baris retur bernilai negatif dan tetap dihitung agar omzet = omzet bersih.
# Baris belum dibayar yang bukan retur dibuang.
is_return = df["return date"].notna()
df = df[(df["paid"] == 1) | is_return].copy()


def norm(s) -> str:
    s = re.sub(r"\(\s*\d+\s*\)", "", str(s).upper().strip())
    return re.sub(r"\s+", " ", s).strip(" -")


df["item"] = df["item name"].map(norm)
df["grp"] = df["item group"].fillna("PAKET").str.upper()

# Satukan salah ketik item CUSTOM (diketik manual kasir) ke nama yang lebih sering
counts = df["item"].value_counts()
typos = {}
for name in sorted(df.loc[df["grp"] == "CUSTOM", "item"].unique(), key=lambda n: -counts[n]):
    better = [c for c in counts.index if counts[c] > counts[name]]
    match = difflib.get_close_matches(name, better, n=1, cutoff=0.9)
    if match:
        typos[name] = match[0]
df["item"] = df["item"].replace(typos)

out = pd.DataFrame({
    "order_no": df["order no"],
    "day": pd.to_datetime(df["order time"]).dt.strftime("%Y-%m-%d"),
    "hour": pd.to_datetime(df["order time"]).dt.hour,
    "item": df["item"],
    "grp": df["grp"],
    "qty": df["qty"],
    "amount": df["amount"],
    "cost": df["total cost"],
})

WORK.mkdir(parents=True, exist_ok=True)
tmp = WORK / "sales.db.tmp"
tmp.unlink(missing_ok=True)
con = sqlite3.connect(tmp)
out.to_sql("sales", con, index=False)
con.execute("CREATE INDEX idx_sales_day ON sales(day)")
con.commit()
con.close()
tmp.replace(WORK / "sales.db")

print(f"{len(out)} baris, {out.order_no.nunique()} order, {out.day.min()} s.d. {out.day.max()}")
print(f"omzet bersih Rp{out.amount.sum():,.0f}; {len(typos)} salah ketik disatukan -> {WORK / 'sales.db'}")
