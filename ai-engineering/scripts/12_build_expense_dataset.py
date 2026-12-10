"""Bangun dataset untuk klasifikasi teks pengeluaran -> akun pembukuan.

Label (akun) berasal dari bagan akun ASLI Dapoer Katendjo
(config/expense_accounts.json, sumber: DATA PEMBUKUAN KATENJO (2).xlsx sheet MASTER,
diberikan pemilik usaha) -- bukan kategori buatan.

Kalimat pengeluarannya sendiri tetap DUMMY: belum ada log transaksi tunai per baris
dengan teks bebas (ledger aplikasi baru 12 baris, bagan akun cuma saldo per akun,
bukan teks per transaksi). Kalimat dibuat dari template + kata kunci yang disalin dari
nama akun itu sendiri (mis. "PBB Unggas (Ayam, Bebek, Burung Dll.)") supaya tetap berakar
pada data asli, bukan tebakan bebas. Template, satuan, dan kualifier dipilih PER JENIS akun
(bahan_baku/perlengkapan/tagihan/gaji) supaya kalimatnya masuk akal (barang fisik dapat
"kg"/"pak", tagihan/gaji tidak). Lihat README bagian 12 untuk keterbatasannya.

Setiap baris punya `template_id` (akun + gaya kalimat) sehingga split train/val/test
nanti dikelompokkan per template, bukan per baris -> mencegah model menghafal satu gaya
kalimat yang kebetulan muncul di train dan test (lihat scripts/13_train_eval_expense.py).
"""
import csv
import json
import sys
from itertools import product
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "work"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(42)

ACCOUNTS = json.loads((ROOT / "config" / "expense_accounts.json").read_text(encoding="utf-8"))["akun"]

TAILS = ["", "(tunai)", "(transfer BCA)", "(QRIS)", "via toko Pasar Baru", "dari CV Sumber Rejeki",
         "untuk outlet cafe", "untuk outlet resto"]

# Per jenis akun: verb (kata kerja), qualifier tambahan untuk item, satuan, dan rentang qty yang masuk akal.
JENIS_CFG = {
    "bahan_baku": {
        "verbs": ["Restock", "Beli", "Belanja", "Order", "Ambil stok", "Stok ulang"],
        "qualifiers": ["", "segar", "pilihan", "kiloan", "lokal"],
        "units": ["kg", "liter", "pak", "dus", "karung", "krat", "botol"],
        "qty": ["", "2", "3", "5", "10", "15", "20", "25"],
    },
    "perlengkapan": {
        "verbs": ["Beli", "Belanja", "Order", "Restock", "Ambil"],
        "qualifiers": [""],
        "units": ["pak", "lusin", "box", "roll", "pcs"],
        "qty": ["", "2", "3", "5", "10", "20"],
    },
    "tagihan": {
        "verbs": ["Bayar", "Pembayaran", "Top up", "Isi ulang", "Pengeluaran untuk"],
        "qualifiers": [""],
        "units": ["bulan", "minggu", "kali", ""],
        "qty": ["", "1", "2", "3"],
    },
    "gaji": {
        "verbs": ["Bayar", "Pembayaran", "Transfer", "Pengeluaran untuk"],
        "qualifiers": [""],
        "units": ["bulan", "minggu", "shift", "orang", ""],
        "qty": ["", "1", "2", "3", "5"],
    },
}
SKELETONS = [
    "{verb} {item} {qty} {unit} {tail}",
    "{verb} {item} {unit} {tail}",
    "{verb} {item} {tail}",
    "{verb} {item}",
]


def rows_for(acc: dict, target: int) -> list[dict]:
    cfg = JENIS_CFG[acc["jenis"]]
    items = acc["kata_kunci"]
    combos = list(product(cfg["verbs"], range(len(SKELETONS))))
    per_combo = max(1, target // len(combos))
    out = []
    for verb, sk_idx in combos:
        skeleton = SKELETONS[sk_idx]
        template_id = f"{acc['no_rek']}|{verb}|{sk_idx}"
        for _ in range(per_combo):
            item = " ".join(filter(None, [rng.choice(items), rng.choice(cfg["qualifiers"])]))
            unit = rng.choice(cfg["units"])
            qty = rng.choice(cfg["qty"]) if unit else ""
            tail = rng.choice(TAILS)
            text = skeleton.format(verb=verb, item=item, qty=qty, unit=unit, tail=tail)
            text = " ".join(text.split())
            out.append({"desc": text, "no_rek": acc["no_rek"], "nama_rek": acc["nama_rek"],
                        "template_id": template_id})
    return out


rows = [r for acc in ACCOUNTS for r in rows_for(acc, target=140)]
order = rng.permutation(len(rows))
rows = [rows[i] for i in order]

path = OUT / "expense_dataset.csv"
with open(path, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["desc", "no_rek", "nama_rek", "template_id"])
    w.writeheader()
    w.writerows(rows)

print(f"{len(rows)} baris dummy (label akun asli) ditulis ke {path}")
for acc in ACCOUNTS:
    n = sum(1 for r in rows if r["no_rek"] == acc["no_rek"])
    n_templates = len({r["template_id"] for r in rows if r["no_rek"] == acc["no_rek"]})
    print(f"  {acc['no_rek']} {acc['nama_rek']:45s} {n:4d} baris, {n_templates} gaya kalimat")
