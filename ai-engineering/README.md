# Dapoer Katendjo – Model Rekomendasi Menu (AI Main Quest)

Model ini memberi saran menu pelengkap
("sering dipesan bersama") berdasarkan isi keranjang pelanggan.

## 1. Masalah dan pengguna
- **Pengguna sasaran:** pelanggan Dapoer Katendjo yang memesan lewat aplikasi web (halaman keranjang/checkout),
  serta pemilik/admin yang ingin melihat pasangan menu yang laku bersama.
- **Sebelum ada solusi:** saran menu tambahan hanya bergantung pada ingatan kasir/pelayan dan tidak konsisten.
  Pemilik tidak punya cara melihat menu apa yang biasa dipesan bersama tanpa membaca ribuan baris laporan Olsera.
- **Tujuan model:** diberi isi keranjang, kembalikan 3–5 menu pelengkap beserta alasan yang bisa dijelaskan.

## 2. Data
| Item | Keterangan |
|---|---|
| Sumber | Ekspor resmi Olsera Backoffice → Laporan Penjualan → *Item Penjualan berdasarkan Tanggal* (per bulan, filter "Telah Bayar") dan Katalog → Produk → Export. Diambil dengan izin pemilik UMKM. |
| Periode | 1 Januari – 5 Desember 2026 |
| Ukuran awal | 32.299 baris item, 8.088 order, 553 nama item |
| Privasi | Kolom nama/email kasir dan seluruh kolom pelanggan **dibuang** saat ingestion. Data mentah **tidak** disimpan di repository. |

Data mentah tidak disertakan. Letakkan file ekspor di `raw/` untuk menjalankan ulang pipeline.

## 3. Preprocessing (`scripts/02_prepare.py`)
1. Buang 36 baris retur / belum dibayar / qty ≤ 0.
2. Normalisasi nama item: huruf besar, spasi ganda, penanda jumlah seperti "(3)".
3. Satukan **salah ketik item CUSTOM** (diketik manual kasir) ke nama yang lebih sering muncul
   bila kemiripan string ≥ 0,9 (42 pemetaan, daftar lengkap di `work/cleaning_log.json`), misalnya
   `KERUPUK PANJANH → KERUPUK PANJANG`, `KRIPIK PISANG → KERIPIK PISANG`.
4. Keluarkan item non-menu: konsinyasi rokok (dari kategori master produk), BOX, CHARGE, dll.
5. Tandai **order katering/rombongan** (nilai > persentil 99 ≈ Rp962 rb, atau > 15 item unik): 161 order,
   dikeluarkan dari latih dan uji karena polanya tidak mewakili pembeli biasa.
6. Bentuk *basket* = himpunan item unik per order.
7. **Split berdasarkan waktu** (mencegah kebocoran data): train Jan–Sep (6.369 order), validasi Okt (681),
   test Nov–5 Des (845).

**Penanganan khusus NASI PUTIH:** muncul di ±32% order. Item ini tidak direkomendasikan dan tidak dipakai
sebagai pemicu rekomendasi; tanpa aturan ini semua saran akan didominasi "sering dipesan bersama nasi".

## 4. Model yang dibandingkan
| Model | Ide |
|---|---|
| Popularitas (baseline) | Selalu menyarankan menu terlaris yang belum ada di keranjang. |
| Co-occurrence / association rules | Skor menu B = Σ bobot aturan A→B untuk tiap A di keranjang; bobot = confidence, lift, atau confidence×lift; pasangan langka disaring dengan `min_pair`. |
| Item-kNN (collaborative filtering) | Cosine similarity antar menu pada matriks biner order × menu, dengan *shrinkage* untuk meredam pasangan yang jarang. |

Hyperparameter dituning di data **validasi Oktober** (grid 25 konfigurasi, `results/tuning_val.csv`).
Konfigurasi terbaik lalu dilatih ulang di Jan–Okt dan diuji **sekali** di Nov–Des.

## 5. Evaluasi
**Protokol leave-one-out:** untuk setiap order uji, satu menu disembunyikan, sisa keranjang jadi konteks,
model memberi top-K. *Hit* bila menu tersembunyi muncul di top-K. Total 2.324 kasus uji.

| Model (test Nov–Des 2026) | Konfigurasi | HitRate@3 | HitRate@5 | HitRate@10 | Precision@5 | MRR@10 | Coverage@5 |
|---|---|---|---|---|---|---|---|
| **Item-kNN** | neighbors=all, shrink=10 | **0,174** | **0,239** | **0,349** | **0,048** | **0,160** | **0,80** |
| Co-occurrence | conf×lift, min_pair=10 | 0,169 | 0,229 | 0,335 | 0,046 | 0,151 | 0,51 |
| Popularitas | – | 0,073 | 0,126 | 0,241 | 0,025 | 0,074 | 0,05 |

Bootstrap berpasangan (2.000×) selisih HitRate@5 di test:
- Item-kNN − Popularitas: **+0,114** (CI95 +0,095 s.d. +0,133)
- Co-occurrence − Popularitas: **+0,103** (CI95 +0,085 s.d. +0,121)
- Item-kNN − Co-occurrence: **+0,011** (CI95 +0,001 s.d. +0,021), unggul tipis

**Filter menu aktif (v1.1):** hanya menu yang terjual dalam **60 hari terakhir** yang boleh disarankan,
sehingga menu musiman atau yang berhenti dijual (mis. Paket Ramadhan) otomatis keluar dan masuk lagi bila dijual kembali.
Item non-menu (ES, ES BATU, CIKI, ADDITIONAL …) juga dikecualikan. Saat evaluasi, menu aktif dihitung dari 60 hari
*sebelum* periode uji (tanpa mengintip data uji). Dampak: kandidat 236 → 194 menu; order Nov–Des yang mendapat saran
menu tidak aktif turun dari 3,3% menjadi 0%; HitRate@5 tetap (0,238 → 0,239).

**Model terpilih: Item-kNN.** Akurasinya setara atau sedikit lebih baik dari co-occurrence, dan menyarankan
menu yang jauh lebih beragam (80% vs 51% menu kandidat pernah muncul di top-5). Ini penting supaya
rekomendasi tidak selalu menyodorkan menu yang sama. Kedua model hampir dua kali lebih baik dari baseline popularitas.

Cara membaca: pada ±24% kasus, menu yang benar-benar dipesan pelanggan ada di 5 saran teratas, dibanding ±13%
bila hanya menyarankan menu terlaris.

**Ablation NASI PUTIH sebagai konteks** (validasi): mengabaikan nasi sebagai pemicu tidak menurunkan metrik
(HitRate@5 item-kNN 0,251 vs 0,248), tetapi alasan rekomendasi menjadi relevan dengan lauk yang dipesan.

## 6. Contoh keluaran
```
Keranjang: AYAM GORENG - PEJANTAN + NASI PUTIH
  - PERKEDEL KENTANG   Sering muncul bersama AYAM GORENG - PEJANTAN (86 order)
  - MENDOAN            Sering muncul bersama AYAM GORENG - PEJANTAN (87 order)
  - TAHU GORENG        Sering muncul bersama AYAM GORENG - PEJANTAN (59 order)
```
Contoh lain ada di `results/examples.json`.

## 7. REST API (FastAPI)
```
POST /api/v1/recommendations
{ "cart_items": ["AYAM GORENG - PEJANTAN", "NASI PUTIH"], "limit": 3 }
→ { "recommendations": [{"product_name": "PERKEDEL KENTANG", "score": 0.18,
      "reason": "Sering muncul bersama AYAM GORENG - PEJANTAN (86 order)",
      "recommendation_type": "cross_sell"}, ...],
    "unknown_items": [], "fallback_used": false, "model_version": "itemknn-v1.1-20261206" }
GET  /health
```
- Menu tak dikenal → dilaporkan di `unknown_items`, saran diisi menu populer (`fallback_used: true`).
- Keranjang kosong atau `limit` di luar 1–10 → HTTP 422. Model gagal dimuat → HTTP 503.
- Dokumentasi interaktif (Swagger): `/docs`.

## 7b. Saran upgrade varian (berbasis aturan yang disetujui)
Upgrade **tidak ditebak model**. Saran upgrade hanya muncul dari daftar pasangan yang disetujui
(`config/upgrade_rules.json`, dibangun oleh `scripts/06_build_upgrade_rules.py`).

Proses seleksi:
1. `05_upgrade_candidates.py` mengambil 38 kandidat dari master produk: varian dari menu induk yang sama,
   varian tujuan lebih mahal, dan bedanya berupa ukuran (Rames→Porsi→Lengkap, Kecil→Besar) atau jenis (Boiler→Pejantan).
2. Saring dengan bukti penjualan: varian asal ≥10 order dan varian tujuan ≥5 order, menyisakan 17 pasangan.
3. `07_upgrade_evidence.py` membandingkan **konteks pesanan** kedua varian.

| Pasangan | Dipilih varian tujuan | Order berisi nasi (asal→tujuan) | Lauk rames lain di order (asal→tujuan) | Kemiripan konteks | Keputusan |
|---|---|---|---|---|---|
| Ayam Goreng Boiler → Pejantan | 69% | 61% → 76% | 0,65 → 0,72 | 0,97 | **Disetujui** |
| Ayam Bakar Boiler → Pejantan | 44% | 79% → 76% | 0,42 → 0,51 | 0,95 | **Disetujui** |
| Impun Goreng Rames → Porsi | 75% | 59% → 55% | 1,06 → 0,60 | 0,89 | **Disetujui** |
| 13 pasangan lauk Rames → Porsi lain | 18–61% | ±80% → ±45% | ±1,1 → ±0,2 | 0,54–0,87 | Ditolak |
| Kerupuk Rorombeheun Kecil → Besar | 3% | – | – | 0,56 | Ditolak |

Alasan penolakan Rames→Porsi: varian RAMES hampir selalu dipesan bersama nasi dan lauk rames lain
(pelanggan sedang menyusun nasi rames), sedangkan varian PORSI lebih sering dipesan tanpa nasi
(lauk sendiri/untuk berbagi). Keduanya melayani kebutuhan berbeda, jadi menawarkan "upgrade" akan janggal.
Impun Goreng adalah pengecualian karena kedua variannya dipesan dalam konteks yang sama.

Status: disetujui tim AI (6 Des 2026), **menunggu konfirmasi pemilik UMKM** sebelum dipakai di demo.

Di respons API, saran upgrade ada di field `upgrades` (maksimal 2). Varian lain dari menu yang sudah ada
di keranjang tidak pernah muncul sebagai cross-sell.

## 8. Menjalankan
```bash
pip install -r requirements.txt
python scripts/01_assess.py raw work
python scripts/02_prepare.py raw work
python scripts/03_train_eval.py work results
python scripts/04_export_model.py work results models
python scripts/05_upgrade_candidates.py raw work config     # lalu isi kolom approved
python scripts/07_upgrade_evidence.py work config
python scripts/06_build_upgrade_rules.py config "Nama Penyetuju"
pytest -q                                                    # 14 tes API, aturan upgrade & filter menu aktif
# serving
uvicorn api.main:app --reload    # http://localhost:8000/docs
```
Artefak model: `models/recommender_itemknn_v1.{npz,json}` (tanpa pickle).

## 9. Keterbatasan dan rencana
- Nama menu mengikuti nama di Olsera. Integrasi Full-Stack harus memakai nama/ID yang sama, atau menambahkan tabel pemetaan.
- Model belum memfilter menu yang sedang **tidak tersedia**. Backend sebaiknya menyaring hasil dengan status aktif di katalog.
- Hubungan "sering dipesan bersama" adalah korelasi, bukan sebab-akibat. Sebagian pasangan berasal dari order
  satu meja berisi beberapa orang (misalnya Soto Ayam + Soto Sapi).
- Bootstrap dihitung per kasus uji. Kasus dari order yang sama saling berkaitan, sehingga CI sedikit terlalu sempit.
- Aturan upgrade baru disetujui tim. Konfirmasi pemilik masih diperlukan.

## 10. Deploy (Render, gratis)
File yang dipakai: `render.yaml`, `requirements-api.txt` (dependensi minimum untuk serving).
1. Push repo ke GitHub (pastikan `raw/` dan `work/` tidak ikut, sudah diatur di `.gitignore`).
2. Render → **New → Blueprint** → pilih repo → Render membaca `render.yaml`.
3. Isi environment variable `AI_API_KEY` dengan string acak. Bagikan ke backend lewat jalur privat, **jangan** ditulis di repo atau README.
4. Setelah build selesai, cek `https://<nama-service>.onrender.com/health` dan `/docs`.

Backend memanggil API dengan header `X-API-Key: <AI_API_KEY>`. Tanpa header itu, respons 401.
`/health` dan `/docs` tetap publik.

Catatan paket gratis Render: service "tidur" setelah ±15 menit tanpa trafik, dan permintaan pertama
sesudahnya butuh ±30–60 detik. Panggil `/health` beberapa menit sebelum demo.

Alternatif: `Dockerfile` (port 7860) untuk Hugging Face Spaces / Railway.

## 11. Chatbot dengan model lokal (pembeli & pemilik)

> **7 Des 2026:** model lokal dihapus dari server dan akan diganti API cloud (OpenRouter). Sampai itu terpasang,
> chatbot memakai aturan kata kunci. Uraian dan angka uji di bawah berlaku untuk versi model lokal. Untuk
> menghidupkannya lagi pada GTX 1050: paket AUR `ollama-cuda12-bin`, `LLAMA_ARG_MMPROJ_OFFLOAD=0`,
> `LLAMA_ARG_FIT_TARGET=128`, `OLLAMA_FLASH_ATTENTION=true`, `OLLAMA_NUM_PARALLEL=1`.

```
Browser -> Express (/api/v1/chat/customer | /chat/owner) -> FastAPI (127.0.0.1:8000) -> Ollama (qwen3.5:4b-q4_K_M)
```
Untuk pertanyaan data, model **hanya memilih fungsi**. Periode, kategori, dan budget dibaca kode (`src/parsing.py`);
seluruh angka disusun kode, lalu dibungkus kalimat pembuka dan tawaran lanjutan (bisa dijawab "boleh").
Sapaan dan obrolan dijawab model sendiri (temperature 0,6); jawaban yang memuat angka, harga, nama menu yang
tidak disebut pengguna, atau klaim tindakan ("pesanan sedang diproses") dibuang. Status pesanan dijawab kode. Model tidak dipakai menarasikan data karena pada uji coba sekitar sepertiga
narasinya keliru. Bila Ollama mati, pemilihan fungsi jatuh ke aturan kata kunci (`source: "keyword"`).

| | Pembeli | Pemilik |
|---|---|---|
| Akses | publik | wajib `OWNER_CHAT_KEY` |
| Data | katalog, promo aktif, info outlet | penjualan Olsera (`work/sales.db`), promo |
| Fungsi | cari menu, promo, info outlet, rekomendasi, siapkan pesanan | ringkasan (juga per menu/kategori/tanggal), terlaris/sepi, tren, jam ramai, pasangan menu, daftar promo |

- Pesanan tidak pernah dibuat chatbot. Pembeli menekan "Masukkan ke keranjang" lalu checkout seperti biasa.
- Saran bisnis tulisan model **dimatikan** (`OWNER_CHAT_ADVICE=1` untuk menyalakan). Pada uji coba, 2 dari 4
  contoh membalik fakta (menu paling sepi disebut paling laku) walau angkanya lolos saringan.
- GPU melayani satu permintaan sekaligus. Yang menunggu lebih dari 20 detik dijawab dengan aturan kata kunci.
- Laba tidak dilaporkan karena HPP di Olsera belum lengkap. Efek promo belum bisa diukur karena ekspor Olsera
  tidak mencatat voucher.

### Pemasangan
Lihat [`deploy/README.md`](../deploy/README.md). Untuk pengembangan tanpa service: jalankan `ollama serve`,
`python scripts/10_build_sales_db.py raw work`, lalu `uvicorn api.main:app --port 8000`.

### Hasil uji model (7 Des 2026, GTX 1050 4 GB, `qwen3.5:4b-q4_K_M`, 100% GPU)
```bash
python scripts/11_eval_chatbot.py --out results/chatbot_eval.json
python scripts/11_eval_chatbot.py --holdout --out results/chatbot_eval_holdout.json
```
| Ketepatan pemilihan fungsi | 24 pertanyaan terpisah | 51 kasus penyetelan |
|---|---|---|
| **4B, prompt sekarang** | **95,8%** | 98,0% |
| 2B Q8, prompt sebelumnya | 87,5% | 94,1% |
| Aturan kata kunci | 62,5% | 78,4% |

Daftar terpisah ditulis sebelum prompt disetel untuk 4B. Perbandingan kuantisasi: `results/quantization_bench.json`.

| Beban (4B) | Hasil |
|---|---|
| Satu penanya | data sekitar 3 detik, obrolan 3-7 detik |
| 3 / 6 / 10 bersamaan | terlama 9 / 21 / 23 detik; pada 10, tiga dijawab jalur cadangan |
| 6 menit tanpa jeda (2 penanya) | suhu GPU naik ke 90 derajat C tanpa pelambatan (batas 97) |

Kembali ke 2B: ubah `OLLAMA_MODEL` di `deploy/systemd/katendjo-ai.service` menjadi `qwen3.5:2b`, jalankan
`deploy/install.sh`. Prompt sekarang disetel untuk 4B, jadi jalankan ulang ujinya.
