"""Draf menu resto untuk dimasukkan ke aplikasi (sumber: transaksi Olsera 60 hari terakhir)."""
import re, difflib, sys
import pandas as pd

WORK, OUT, MASTER_DS = sys.argv[1], sys.argv[2], sys.argv[3]
it = pd.read_csv(f"{WORK}/items_clean.csv", parse_dates=["order time"])
rec = it[(it["order time"] >= "2026-10-06") & (it["qty"] > 0)].copy()
rec["up"] = rec.amount / rec.qty
g = rec.groupby("item").agg(grup_olsera=("item group", "first"), order_60hari=("order no", "nunique"),
                            harga=("up", "median"))
g["grup_olsera"] = g["grup_olsera"].fillna("PAKET")
DRINK = {"COFFEE", "MILK BASE", "JUICE", "TEA", "MOCKTAIL", "READY TO DRINK", "RTD"}
g = g[~g.grup_olsera.isin(DRINK | {"CUSTOM", "KONSINYASI"})].reset_index()

def nama_tampil(x):
    p = x.split(" - ")
    t = lambda s: " ".join(w if w in {"KFC"} else w.capitalize() for w in s.split())
    return t(p[0]) + (f" ({t(p[1])})" if len(p) > 1 else "")

ds = pd.read_excel(MASTER_DS, sheet_name="master_menu")
N = lambda s: re.sub(r"[^a-z0-9 ]", "", str(s).lower()).strip()
dsmap = {N(r.nama_menu): r for r in ds.itertuples()}
STOP = {"rames", "porsi", "lengkap", "per", "tusuk", "besar", "kecil", "satuan", "bungkus"}
tok = lambda s: set(re.sub(r"[^a-z ]", " ", str(s).lower().replace("sambel", "sambal").replace("katendjo", "katenjo")
                           .replace("prekedel", "perkedel")).split()) - STOP

PAKET = {
 "PAKET KOMPLIT AYAM BOILER": "Nasi putih, ayam boiler, gorengan, cah tumis sayur, lalapan, dan sambal",
 "PAKET KOMPLIT SATE AYAM MARANGGI": "Nasi putih, sate ayam maranggi, gorengan, cah tumis sayur, lalapan, dan sambal",
 "PAKET KOMPLIT BABAT TAMBUSU": "Nasi putih, babat/tambusu, gorengan, cah tumis sayur, lalapan, dan sambal",
 "PAKET KOMPLIT GEPUK": "Nasi putih, gepuk, gorengan, cah tumis sayur, lalapan, dan sambal",
 "PAKET KOMPLIT AYAM PEJANTAN": "Nasi putih, ayam pejantan, gorengan, cah tumis sayur, lalapan, dan sambal",
 "PAKET HEMAT AYAM GORENG": "Nasi putih, ayam goreng boiler, lalapan, dan sambal",
 "PAKET HEMAT AYAM PREKEDEL": "Nasi putih, ayam goreng, prekedel, lalapan, dan sambal",
 "PAKET HEMAT TELUR DADAR CRISPY": "Nasi putih, telur dadar crispy, lalapan, dan sambal",
 "PAKET HEMAT USUS PREKEDEL": "Nasi putih, usus ayam, prekedel, lalapan, dan sambal",
 "PAKET HEMAT SATE CAHTUMIS": "Nasi putih, sate ayam maranggi, cah tumis, lalapan, dan sambal",
}
rows = []
for r in g.sort_values(["grup_olsera", "order_60hari"], ascending=[True, False]).itertuples():
    parent = r.item.split(" - ")[0]
    desc, sumber = "", ""
    if r.item in PAKET:
        desc, sumber = PAKET[r.item], "poster paket (cek)"
    else:
        m = difflib.get_close_matches(N(parent), list(dsmap), n=1, cutoff=0.85)
        if m:
            desc, sumber = dsmap[m[0]].deskripsi_menu, f"master DS: {dsmap[m[0]].nama_menu}"
        else:  # cocokkan berdasarkan kumpulan kata (urutan kata boleh berbeda, mis. "Ayam Goreng Pejantan")
            t = tok(r.item)
            for d_ in ds.itertuples():
                u = tok(d_.nama_menu)
                if t and u and (u <= t or t <= u):
                    desc, sumber = d_.deskripsi_menu, f"master DS: {d_.nama_menu}"
                    break
    rows.append({"masukkan": "ya", "nama_di_aplikasi": nama_tampil(r.item), "item_olsera": r.item,
                 "grup_olsera": r.grup_olsera, "harga": int(round(r.harga, -2)), "order_60hari": r.order_60hari,
                 "deskripsi": desc, "sumber_deskripsi": sumber or "KOSONG - perlu diisi"})
out = pd.DataFrame(rows)
out.to_excel(f"{OUT}/draf_menu_resto.xlsx", index=False)
print(len(out), "menu;", (out.sumber_deskripsi.str.startswith("KOSONG")).sum(), "tanpa deskripsi")
print(out[["nama_di_aplikasi", "grup_olsera", "harga", "order_60hari", "sumber_deskripsi"]].to_string(index=False))
