"""Ukur ketepatan pemilihan fungsi dan kecepatan model lokal. Butuh Ollama yang sedang jalan.

Pakai: python scripts/11_eval_chatbot.py [--model qwen3.5:2b] [--out results/chatbot_eval.json]

Hanya model yang dinilai (aturan kata kunci cadangan tidak ikut). Skor aturan kata kunci
ditampilkan sebagai baseline: bila model tidak lebih baik darinya, ganti model atau deskripsi fungsi.
"""
import argparse
import json
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from chatbot import Ollama, keyword_route, select_tool  # noqa: E402

# (persona, pertanyaan, fungsi yang diharapkan; None = tidak memanggil fungsi)
CASES = [
    ("customer", "ada kopi apa aja kak?", "cari_menu"),
    ("customer", "harga ayam bakar berapa", "cari_menu"),
    ("customer", "minuman di bawah 10 ribu dong", "cari_menu"),
    ("customer", "jual mie goreng ga?", "cari_menu"),
    ("customer", "lagi ada diskon gak?", "lihat_promo"),
    ("customer", "buat mahasiswa ada potongan?", "lihat_promo"),
    ("customer", "poin member bisa dipake buat apa", "lihat_promo"),
    ("customer", "buka sampai jam berapa?", "info_outlet"),
    ("customer", "tempatnya di mana ya", "info_outlet"),
    ("customer", "ada wifi buat nugas ga", "info_outlet"),
    ("customer", "bingung nih, yang enak apa", "rekomendasi_menu"),
    ("customer", "cocoknya makan gepuk sama apa", "rekomendasi_menu"),
    ("customer", "menu favorit di sini apa", "rekomendasi_menu"),
    ("customer", "pesan 2 es teh manis sama 1 nasi goreng", "siapkan_pesanan"),
    ("customer", "aku mau kopi susu gula aren satu", "siapkan_pesanan"),
    ("customer", "tambahin kentang goreng 3 ya", "siapkan_pesanan"),
    ("customer", "halo", None),
    ("customer", "siapa presiden indonesia?", None),
    ("owner", "berapa omzet bulan lalu?", "ringkasan_penjualan"),
    ("owner", "bandingkan penjualan oktober sama november", "ringkasan_penjualan"),
    ("owner", "gimana performa minggu ini", "ringkasan_penjualan"),
    ("owner", "rata-rata belanja pelanggan berapa", "ringkasan_penjualan"),
    ("owner", "menu apa yang paling laku?", "menu_terlaris"),
    ("owner", "minuman yang paling banyak menghasilkan bulan ini", "menu_terlaris"),
    ("owner", "menu mana yang kurang laku, mau saya hapus", "menu_terlaris"),
    ("owner", "menu apa yang penjualannya turun?", "tren_menu"),
    ("owner", "ada menu yang lagi naik daun ga", "tren_menu"),
    ("owner", "jam berapa paling rame", "waktu_ramai"),
    ("owner", "hari apa saya perlu tambah pegawai", "waktu_ramai"),
    ("owner", "mau bikin paket bundling, menu apa yang cocok digabung", "pasangan_menu"),
    ("owner", "orang yang beli gudeg biasanya beli apa lagi", "pasangan_menu"),
    ("owner", "promo apa yang sedang jalan", "daftar_promo"),
    ("owner", "voucher mahasiswa sudah dipakai berapa kali", "daftar_promo"),
    ("owner", "selamat pagi", None),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model")
    ap.add_argument("--out")
    args = ap.parse_args()
    llm = Ollama(model=args.model, timeout=180)  # pemanggilan pertama memuat model
    try:
        llm.chat([{"role": "user", "content": "hai"}], num_predict=1)
    except Exception as e:
        sys.exit(f"Ollama tidak bisa dihubungi di {llm.url} (model {llm.model}): {e}")

    rows = []
    for role, question, expected in CASES:
        start = time.perf_counter()
        try:
            choice = select_tool(llm, role, question, [])
            got, call_args = choice if choice else (None, {})
        except Exception as e:
            got, call_args = f"ERROR: {e}", {}
        seconds = time.perf_counter() - start
        baseline = keyword_route(role, question)
        rows.append({"role": role, "question": question, "expected": expected, "got": got, "args": call_args,
                     "ok": got == expected, "keyword_ok": (baseline[0] if baseline else None) == expected,
                     "seconds": round(seconds, 2)})
        print(f"{'OK ' if got == expected else 'XX '} {seconds:5.1f}s {role:8s} {question!r} -> {got} {call_args or ''}")

    times = sorted(r["seconds"] for r in rows)
    summary = {"model": llm.model, "kasus": len(rows),
               "akurasi_model": round(sum(r["ok"] for r in rows) / len(rows), 3),
               "akurasi_kata_kunci": round(sum(r["keyword_ok"] for r in rows) / len(rows), 3),
               "detik_median": statistics.median(times), "detik_p95": times[int(0.95 * (len(times) - 1))]}
    print(json.dumps(summary, indent=2))
    if args.out:
        Path(args.out).write_text(json.dumps({"summary": summary, "cases": rows}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
