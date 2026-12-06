"""Bangun objek menu resto (format MenuItem aplikasi) + tabel pemetaan menu aplikasi <-> item Olsera."""
import json, re, difflib, sys
import pandas as pd

DRAFT, APP_MENUS, OUT_MENUS, OUT_MAP = sys.argv[1:5]
d = pd.read_excel(DRAFT)
d = d[d["masukkan"] == "ya"].copy()
app = json.load(open(APP_MENUS))  # menu yang sudah ada di aplikasi (setelah dummy dihapus)
N = lambda s: re.sub(r"[^a-z0-9 ]", "", str(s).lower()).replace("katenjo", "").replace("katendjo", "").strip()
appN = {N(m["name"]): m for m in app}

IMG = {"PAKET": "nasi-goreng", "SARAPAN": "nasi-goreng", "ANEKA NASI": "nasi-goreng", "NASI DAN MIE": "nasi-goreng",
       "WARMINDO": "mie-tektek", "DAGING AYAM": "ayam-bakar", "DAGING SAPI": "ayam-bakar", "OLAHAN IKAN": "ayam-bakar",
       "BAKAR DAN SATE": "ayam-bakar", "ANEKA PEPES": "ayam-bakar", "SOP": "ayam-bakar"}
BADGE = {"PAKET": "Paket", "SARAPAN": "Sarapan"}

menus, mapping, skipped = [], [], []
for r in d.itertuples():
    if r.nama_di_aplikasi.startswith("Nasi Goreng") or r.nama_di_aplikasi.startswith("Mie Goreng"):
        dup = None
    else:
        m = difflib.get_close_matches(N(r.nama_di_aplikasi), list(appN), n=1, cutoff=0.9)
        dup = appN[m[0]] if m else None
    if dup:  # sudah ada di aplikasi -> tidak ditambah, cukup dipetakan
        skipped.append((r.nama_di_aplikasi, dup["id"], dup["name"]))
        mapping.append({"app_menu_id": dup["id"], "app_menu_name": dup["name"], "olsera_items": [r.item_olsera]})
        continue
    mid = f"rst_{len(menus)+1:03d}"
    desc = r.deskripsi if isinstance(r.deskripsi, str) and r.deskripsi.strip() else "Menu resto Dapoer Katendjo."
    menus.append({"id": mid, "name": r.nama_di_aplikasi, "category": "Makanan", "price": int(r.harga), "cupCost": 0,
                  "badge": BADGE.get(r.grup_olsera, "Resto"), "desc": desc,
                  "image": f"/images/{IMG.get(r.grup_olsera, 'mix-platter')}.svg", "available": True, "soldCount": 0,
                  "recipe": [], "stockMode": "ETALASE_BATCH"})
    mapping.append({"app_menu_id": mid, "app_menu_name": r.nama_di_aplikasi, "olsera_items": [r.item_olsera]})

# menu cafe yang sudah ada di aplikasi dan punya padanan di Olsera (varian HOT/ICE digabung)
CAFE = {"cof_1": ["V60"], "cof_3": ["VIETNAM DRIP - HOT", "VIETNAM DRIP - ICE"], "cof_4": ["ESPRESSO"],
        "cof_5": ["KOPI SUSU CLASSIC - HOT", "KOPI SUSU CLASSIC - ICE"], "cof_6": ["AMERICANO - HOT"], "cof_7": ["AMERICANO - ICE"], "cof_2": ["TUBRUK"],
        "cof_8": ["KOPI SUSU GULA AREN - HOT", "KOPI SUSU GULA AREN - ICE"],
        "cof_11": ["KOPI SUSU VANILLA - HOT", "KOPI SUSU VANILLA - ICE"],
        "cof_12": ["KOPI SUSU HAZELNUT - HOT", "KOPI SUSU HAZELNUT - ICE"],
        "cof_14": ["MOCHACCINO - HOT", "MOCHACCINO - ICE"], "cof_15": ["CAPPUCINO - HOT", "CAPPUCINO - ICE"],
        "mlk_1": ["MATCHA"], "mlk_2": ["RED VELVET - ICE"], "mlk_4": ["CHOCOHAZELNUT - HOT", "CHOCOHAZELNUT - ICE"],
        "mlk_5": ["CHOCOBERRY - ICE"], "mlk_6": ["CHOCO BANANA - ICE"],
        "jui_1": ["JUS MANGGA"], "jui_2": ["JUS STRAWBERRY"], "jui_3": ["MINUMAN JERUK - DINGIN"],
        "tea_1": ["TEH MANIS - HOT", "TEH MANIS - ICE"], "tea_2": ["LEMON TEA - HOT", "LEMON TEA - ICE"],
        "tea_3": ["LYCHEE TEA - HOT", "LYCHEE TEA - ICE"], "tea_4": ["STRAWBERRY TEA - ICE"], "tea_5": ["PEACH TEA - ICE"],
        "mck_1": ["REDPRESSO"], "mck_2": ["MAZAGRAN"], "mck_3": ["PEACH PUNCH"], "mck_4": ["BLUE OCEAN"],
        "mck_5": ["STARRY NIGHT"], "mck_6": ["LICIA ROSA"], "mck_7": ["MANGOON"], "mck_8": ["SQUASH"],
        "cof_10": ["KOPI SUSU SALTED CARAMEL - ICE", "KOPI SUSU SALTED CARAMEL - HOT"],
        "mlk_3": ["CHOCOLATE - ICE", "CHOCOLATE - HOT"], "mlk_7": ["STRAWBERRY MILKY - ICE"],
        "mlk_9": ["TARO - ICE", "TARO - HOT"], "mlk_10": ["THAITEA"], "mlk_11": ["GREENTEA"],
        "mlk_12": ["MILKY YAKULT - MANGO"], "mlk_13": ["MILKY YAKULT - STRAWBERRY"],
        "mlk_14": ["MILKY YAKULT - LYCHEE"], "mlk_15": ["MILKY YAKULT - LEMON"],
        "jui_4": ["JUS JAMBU"], "jui_5": ["JUS MELON"], "jui_6": ["JUS SIRSAK"], "jui_7": ["JUS BUAH NAGA"],
        "jui_8": ["JUS ALPUKAT"]}
byid = {m["id"]: m for m in app}
for k, v in CAFE.items():
    if k in byid:
        mapping.append({"app_menu_id": k, "app_menu_name": byid[k]["name"], "olsera_items": v})

json.dump(menus, open(OUT_MENUS, "w"), ensure_ascii=False, indent=2)
json.dump({"keterangan": "Pemetaan menu aplikasi (id) <-> nama item Olsera yang dipakai model rekomendasi",
           "mapping": mapping}, open(OUT_MAP, "w"), ensure_ascii=False, indent=2)
print(len(menus), "menu resto baru;", len(mapping), "baris pemetaan")
print("tidak ditambah (sudah ada di aplikasi):", skipped)
