"""Bangun config/upgrade_rules.json dari baris kandidat yang approved == 'ya'."""
import json, sys
from datetime import date
from pathlib import Path
import pandas as pd

CFG = Path(sys.argv[1])
APPROVER = sys.argv[2] if len(sys.argv) > 2 else "tim AI"
c = pd.read_csv(CFG / "upgrade_candidates.csv", dtype={"approved": str})
ok = c[c["approved"].fillna("").str.strip().str.lower() == "ya"]
rules = [{"from_item": r.from_item, "to_item": r.to_item, "extra_price": int(r.tambahan_rp),
          "order_from": int(r.order_from), "order_to": int(r.order_to),
          # porsi pemesan menu induk ini yang memilih varian tujuan (bukti data, bukan prediksi)
          "share_to": round(r.order_to / (r.order_from + r.order_to), 3) if (r.order_from + r.order_to) else None}
         for r in ok.itertuples()]
dup = ok["from_item"].duplicated()
assert not dup.any(), f"satu varian asal hanya boleh punya satu tujuan: {ok[dup].from_item.tolist()}"
json.dump({"meta": {"approved_by": APPROVER, "approved_on": str(date.today()), "n_rules": len(rules),
                    "status_pemilik": "menunggu konfirmasi pemilik UMKM"},
           "rules": rules}, open(CFG / "upgrade_rules.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{len(rules)} aturan aktif ditulis ke {CFG/'upgrade_rules.json'}")
