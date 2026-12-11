"""Ukur ketepatan pemilihan fungsi dan kecepatan model lokal. Butuh Ollama yang sedang jalan.

Pakai: python scripts/11_eval_chatbot.py [--model qwen3.5:4b-q4_K_M] [--out results/chatbot_eval.json]

`akurasi_model` hanya menilai model; `akurasi_aplikasi` menilai keputusan yang dipakai aplikasi
(penyaring basa-basi + model + kata kunci). Skor aturan kata kunci
ditampilkan sebagai baseline: bila model tidak lebih baik darinya, ganti model atau deskripsi fungsi.
"""
import argparse
import json
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from chatbot import Chatbot, Ollama, keyword_route, select_tool  # noqa: E402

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
    ("owner", "penjualan gepuk bulan lalu", "ringkasan_penjualan"),
    ("owner", "berapa porsi ayam bakar yang terjual minggu lalu", "ringkasan_penjualan"),
    ("owner", "omzet tanggal 1 desember", "ringkasan_penjualan"),
    # obrolan: tidak boleh memanggil fungsi
    ("owner", "Halo! Kamu model apa ya?", None),
    ("owner", "kamu bisa apa aja?", None),
    ("owner", "hari ini capek banget, warung sepi", None),
    ("owner", "datanya aman gak?", None),
    ("owner", "wah mantap", None),
    ("owner", "kamu bisa masakin aku gak?", None),
    ("owner", "oke makasih ya", None),
    ("customer", "kamu siapa?", None),
    ("customer", "makasih ya", None),
    ("customer", "bisa pakai bahasa sunda?", None),
    ("customer", "aku lagi sedih nih", None),
    ("customer", "wah keren juga ya", None),
    ("customer", "tempatnya enak gak buat nugas?", "info_outlet"),
    ("customer", "aku laper banget, bingung mau makan apa", "rekomendasi_menu"),
]

# Uji terpisah: ditulis sebelum prompt disetel untuk model 4B dan tidak dipakai untuk menyetel.
# Jangan memperbaiki prompt berdasarkan daftar ini; bila dipakai menyetel, tulis daftar baru.
HOLDOUT = [
    ("owner", "pendapatan minggu lalu berapa ya", "ringkasan_penjualan"),
    ("owner", "es jeruk laku berapa bulan ini", "ringkasan_penjualan"),
    ("owner", "top 5 makanan bulan oktober", "menu_terlaris"),
    ("owner", "yang paling jarang dipesan apa aja", "menu_terlaris"),
    ("owner", "penjualan apa yang merosot", "tren_menu"),
    ("owner", "kapan warung paling penuh", "waktu_ramai"),
    ("owner", "bikin paket hemat enaknya gabung apa", "pasangan_menu"),
    ("owner", "diskon yang aktif sekarang apa", "daftar_promo"),
    ("owner", "selamat malam", None),
    ("owner", "kamu pintar juga ya", None),
    ("owner", "aku mau istirahat dulu", None),
    ("owner", "menurutmu cuaca besok gimana", None),
    ("customer", "ada jus alpukat?", "cari_menu"),
    ("customer", "berapa harga cappuccino", "cari_menu"),
    ("customer", "voucher buat pelajar masih ada?", "lihat_promo"),
    ("customer", "parkirnya luas gak", "info_outlet"),
    ("customer", "hari minggu buka?", "info_outlet"),
    ("customer", "kasih saran dong enaknya pesan apa", "rekomendasi_menu"),
    ("customer", "satu americano ya kak", "siapkan_pesanan"),
    ("customer", "mau beli 3 mendoan", "siapkan_pesanan"),
    ("customer", "selamat siang", None),
    ("customer", "kamu cowok apa cewek?", None),
    ("customer", "lagi hujan nih di sini", None),
    ("customer", "terima kasih banyak infonya", None),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model")
    ap.add_argument("--out")
    ap.add_argument("--holdout", action="store_true", help="pakai daftar uji terpisah")
    args = ap.parse_args()
    llm = Ollama(model=args.model, timeout=180)  # pemanggilan pertama memuat model
    try:
        llm.chat([{"role": "user", "content": "hai"}], num_predict=1)
    except Exception as e:
        sys.exit(f"Ollama tidak bisa dihubungi di {llm.url} (model {llm.model}): {e}")

    rows = []
    for role, question, expected in (HOLDOUT if args.holdout else CASES):
        start = time.perf_counter()
        try:
            choice = select_tool(llm, role, question, [])
            got, call_args = choice if choice else (None, {})
        except Exception as e:
            got, call_args = f"ERROR: {e}", {}
        seconds = time.perf_counter() - start
        baseline = keyword_route(role, question)
        used, _ = Chatbot(llm)._choose(role, question, [])  # keputusan yang dipakai aplikasi
        rows.append({"role": role, "question": question, "expected": expected, "got": got, "args": call_args,
                     "ok": got == expected, "keyword_ok": (baseline[0] if baseline else None) == expected,
                     "app_ok": (used[0] if used else None) == expected,
                     "seconds": round(seconds, 2)})
        print(f"{'OK ' if got == expected else 'XX '} {seconds:5.1f}s {role:8s} {question!r} -> {got} {call_args or ''}")

    times = sorted(r["seconds"] for r in rows)
    summary = {"model": llm.model, "kasus": len(rows),
               "akurasi_model": round(sum(r["ok"] for r in rows) / len(rows), 3),
               "akurasi_kata_kunci": round(sum(r["keyword_ok"] for r in rows) / len(rows), 3),
               "akurasi_aplikasi": round(sum(r["app_ok"] for r in rows) / len(rows), 3),
               "detik_median": statistics.median(times), "detik_p95": times[int(0.95 * (len(times) - 1))]}
    print(json.dumps(summary, indent=2))
    if args.out:
        Path(args.out).write_text(json.dumps({"summary": summary, "cases": rows}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
