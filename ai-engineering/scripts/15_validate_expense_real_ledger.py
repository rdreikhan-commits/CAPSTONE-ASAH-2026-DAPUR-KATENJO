"""Validasi model klasifikasi pengeluaran terhadap transaksi ASLI dari ledger aplikasi.

Beda dari scripts/13_train_eval_expense.py (yang menguji ke data sintetis + 49 kalimat
tulisan tangan): script ini membaca `data/db.json` -> `ledger`, lalu membandingkan prediksi
model ke kategori yang BENAR-BENAR dicatat pemilik/kasir lewat aplikasi.

Catatan penting -- ini BUKAN retraining:
- Ledger mencatat `category` di granularitas aplikasi (4 kategori UI: "Belanja Stok Bahan
  Baku", "Kemasan & Perlengkapan", "Operasional & Utilitas", "Gaji & Upah Staf"), bukan
  `nama_rek` 14-akun yang jadi target asli model. Makanya prediksi model dipetakan dulu lewat
  `jenis` (field di config/expense_accounts.json) -> kategori aplikasi, persis logika
  JENIS_TO_APP_CATEGORY di server/aiService.js, sebelum dibandingkan.
- Jumlah baris ledger nyata (baru belasan saat ini, lihat angka di bawah) masih jauh dari
  cukup untuk retraining/validasi statistik yang bermakna (lihat README bagian 12,
  "Keterbatasan dan rencana"). Ini sekadar sinyal pemantauan kasar: jalankan ulang sewaktu-
  waktu (mis. tiap beberapa bulan) untuk memantau apakah model masih relevan dengan gaya
  penulisan kasir yang sesungguhnya, bukan vonis pass/fail.

Jalankan dari folder ai-engineering:
    python scripts/15_validate_expense_real_ledger.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from expense_classifier import load_softmax  # noqa: E402

APP_ROOT = ROOT.parent
DB_PATH = APP_ROOT / "data" / "db.json"
MODEL_PATH = ROOT / "models" / "expense_classifier_logreg_v1.json"
ACCOUNTS_PATH = ROOT / "config" / "expense_accounts.json"

# Sama persis dengan JENIS_TO_APP_CATEGORY di server/aiService.js -- kalau salah satu berubah,
# yang lain wajib ikut diperbarui.
JENIS_TO_APP_CATEGORY = {
    "bahan_baku": "Belanja Stok Bahan Baku",
    "perlengkapan": "Kemasan & Perlengkapan",
    "tagihan": "Operasional & Utilitas",
    "gaji": "Gaji & Upah Staf",
}

# Ledger menyimpan desc dengan prefix aktor, mis. "[Kasir: Arfiadjie Rayina] ..." -- bukan
# bagian dari deskripsi pengeluaran itu sendiri, dibuang sebelum diklasifikasi.
ACTOR_PREFIX = re.compile(r"^\[Kasir: [^\]]+\]\s*")


def main() -> None:
    model, meta = load_softmax(str(MODEL_PATH))
    accounts = json.loads(ACCOUNTS_PATH.read_text(encoding="utf-8"))["akun"]
    jenis_by_nama_rek = {a["nama_rek"]: a["jenis"] for a in accounts}

    db = json.loads(DB_PATH.read_text(encoding="utf-8"))
    expenses = [e for e in db["ledger"] if e.get("type") == "EXPENSE" and e.get("category")]

    if not expenses:
        print("Tidak ada baris EXPENSE di ledger -- tidak ada yang divalidasi.")
        return

    rows = []
    correct = 0
    for e in expenses:
        desc = ACTOR_PREFIX.sub("", e["desc"]).strip()
        proba = model.predict_proba(desc)
        pred_nama_rek = max(proba.items(), key=lambda kv: kv[1])[0]
        pred_jenis = jenis_by_nama_rek.get(pred_nama_rek)
        pred_category = JENIS_TO_APP_CATEGORY.get(pred_jenis)
        is_correct = pred_category == e["category"]
        correct += is_correct
        rows.append({
            "desc": desc,
            "actual_category": e["category"],
            "predicted_nama_rek": pred_nama_rek,
            "predicted_category": pred_category,
            "correct": is_correct,
        })

    n = len(rows)
    print(f"Model: {meta['model_version']}")
    print(f"Baris ledger EXPENSE nyata diuji: {n}")
    print(f"Akurasi (kategori aplikasi, bukan akun 14-kelas): {correct}/{n} = {correct / n:.1%}\n")
    for r in rows:
        mark = "OK  " if r["correct"] else "SALAH"
        print(f"[{mark}] \"{r['desc']}\"")
        print(f"        aktual={r['actual_category']!r}  prediksi={r['predicted_category']!r} "
              f"(nama_rek={r['predicted_nama_rek']!r})")

    if n < 30:
        print(f"\nCatatan: n={n} masih terlalu kecil untuk validasi statistik yang bermakna "
              f"(lihat README bagian 12). Jalankan ulang skrip ini sewaktu-waktu seiring ledger bertambah.")


if __name__ == "__main__":
    main()
