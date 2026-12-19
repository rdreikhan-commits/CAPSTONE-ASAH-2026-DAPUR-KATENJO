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
- Model itu sendiri **tidak tahu status stok/aktif hari ini** (dilatih dari riwayat Olsera, bukan data live) —
  jadi ia tetap bisa menyarankan menu yang sedang habis. **Sudah ditangani di lapisan Express**
  (`server/aiService.js` → `getMenuRecommendations()`, helper `usable()`), yang menyaring hasil model
  terhadap `menu.available` dari katalog aplikasi saat ini sebelum dikirim ke UI — model tidak perlu tahu
  soal ini, karena status stok murni properti sistem live, bukan sesuatu yang bisa dipelajari dari data historis.
  Diuji di `tests/menuRecommendations.test.mjs`.
- Hubungan "sering dipesan bersama" adalah korelasi, bukan sebab-akibat. Sebagian pasangan berasal dari order
  satu meja berisi beberapa orang (misalnya Soto Ayam + Soto Sapi).
- Bootstrap dihitung per kasus uji. Kasus dari order yang sama saling berkaitan, sehingga CI sedikit terlalu sempit.
- Aturan upgrade baru disetujui tim. Konfirmasi pemilik masih diperlukan.

## 10. Deploy (Render, gratis)
File yang dipakai: `render.yaml`, `requirements-api.txt` (dependensi minimum untuk serving).
1. Push repo ke GitHub (pastikan `raw/` dan `work/` tidak ikut, sudah diatur di `.gitignore`).
2. Render → **New → Blueprint** → pilih repo → Render membaca `render.yaml`.
3. Isi environment variable di dashboard Render (jangan ditulis di repo atau README):
   - `AI_API_KEY`: string acak. **Nilai yang sama** diisi sebagai `AI_API_KEY` di aplikasi web (Vercel); bagikan lewat jalur privat.
   - `OPENROUTER_API_KEY`: kunci dari openrouter.ai/keys. Tanpa ini chatbot memakai aturan kata kunci.
4. Setelah build selesai, cek `https://<nama-service>.onrender.com/health` dan `/docs`.

Backend memanggil API dengan header `X-API-Key: <AI_API_KEY>`. Tanpa header itu, respons 401.
`/health` dan `/docs` tetap publik.

**Data penjualan di Render.** Chatbot pemilik membaca `work/sales.db`, yang dibuat dari ekspor Olsera dan tidak ikut
git (`work/` diabaikan; `Dockerfile` juga tidak menyalinnya). Repo ini publik, jadi berkas itu sengaja tidak di-commit. Selama berkas itu tidak ada di service, `POST
/api/v1/chat/owner` menjawab 503 dengan pesan "Data penjualan Olsera tidak tersedia di server ini ... hanya bisa dipakai
di server lokal"; pesan itu muncul apa adanya di layar chat pemilik. `/health` menampilkan `sales_db: true/false` untuk
memeriksanya. Chatbot pembeli, rekomendasi menu, dan klasifikasi pengeluaran tidak memerlukan berkas ini.

Catatan paket gratis Render: service "tidur" setelah ±15 menit tanpa trafik, dan permintaan pertama
sesudahnya butuh ±30–60 detik. Panggil `/health` beberapa menit sebelum demo.

Alternatif: `Dockerfile` (port 7860) untuk Hugging Face Spaces / Railway.

## 11. Chatbot dengan model bahasa (pembeli & pemilik)

> **Status (11 Des 2026):** model lokal (Ollama) sudah dihapus dari server dan diganti **OpenRouter**
> (bawaan `deepseek/deepseek-v4.1-flash-1214`, ~US$0,03-0,05 per 1.000 pesan) lewat `src/llm.py`. Hasil uji model
> cloud ada di bagian "Uji model cloud"; angka di bagian "Hasil uji model lokal" milik `qwen3.5:4b`.
> Tanpa kunci API, atau setelah anggaran harian habis, chatbot memakai aturan kata kunci. Model lokal masih bisa
> dipakai dengan `LLM_PROVIDER=ollama` (GTX 1050: paket AUR `ollama-cuda12-bin`, `LLAMA_ARG_MMPROJ_OFFLOAD=0`,
> `LLAMA_ARG_FIT_TARGET=128`, `OLLAMA_FLASH_ATTENTION=true`, `OLLAMA_NUM_PARALLEL=1`).

```
Browser -> Express (/api/v1/chat/customer | /chat/owner) -> FastAPI (127.0.0.1:8000) -> OpenRouter (deepseek/deepseek-v4.1-flash-1214)
                                                                                          (atau Ollama bila LLM_PROVIDER=ollama)
```
Untuk pertanyaan data, model **hanya memilih fungsi**. Periode, kategori, dan budget dibaca kode (`src/parsing.py`);
seluruh angka disusun kode, lalu dibungkus kalimat pembuka dan tawaran lanjutan (bisa dijawab "boleh").
Sapaan, obrolan, dan **pertanyaan umum di luar rumah makan** (pengetahuan umum, penjelasan singkat, saran
sehari-hari) dijawab model sendiri (temperature 0,6, maks. 3 kalimat). Saringan `safe_chat` membuang jawaban yang
memuat harga (selalu), nama menu yang tidak disebut pengguna, klaim tindakan ("pesanan sedang diproses"), aksara
CJK, atau angka di kalimat bertema usaha (harga, promo, jam buka, omzet, dst.); angka biasa seperti tahun atau
hitungan boleh. Status pesanan dijawab kode. Model tidak dipakai menarasikan data karena pada uji coba sekitar
sepertiga narasinya keliru. Bila model mati atau anggaran habis, pemilihan fungsi jatuh ke aturan kata kunci
(`source: "keyword"`).

| | Pembeli | Pemilik |
|---|---|---|
| Akses | publik | wajib login PEMILIK |
| Data | katalog, promo aktif, info outlet | penjualan Olsera (`work/sales.db`), promo |
| Fungsi | cari menu, promo, info outlet, rekomendasi, siapkan pesanan | ringkasan (juga per menu/kategori/tanggal), terlaris/sepi, tren, jam ramai, pasangan menu, daftar promo |

- Pesanan tidak pernah dibuat chatbot. Pembeli menekan "Masukkan ke keranjang" lalu checkout seperti biasa.
- Saran bisnis tulisan model **menyala** secara bawaan sejak lolos uji dengan DeepSeek (`OWNER_CHAT_ADVICE=0` untuk
  mematikan; wajib dimatikan untuk model lokal kecil, yang dulu membalik fakta: menu paling sepi disebut paling laku).
  Saran tidak dijamin benar; UI menandainya "periksa kembali sebelum dijalankan". Lihat "Saran bisnis pemilik" di bawah.
- **Privasi (OpenRouter):** yang dikirim ke cloud hanyalah pesan pengguna, prompt, definisi fungsi, dan sebagian
  riwayat percakapan (untuk pertanyaan lanjutan, jawaban sebelumnya ikut, termasuk angka yang pernah tampil).
  Basis data penjualan tidak pernah dikirim: model hanya memilih fungsi, kode yang menghitung. Permintaan memakai
  `data_collection: deny` (hanya penyedia yang tidak menyimpan/melatih dari prompt) dan `require_parameters`
  (penyedia harus benar-benar mendukung `tools`). Nama proyek tidak dikirim sebagai header.
- **Pengaman biaya:** `OPENROUTER_DAILY_CALLS` (3000) dan `OPENROUTER_DAILY_USD` (0,50) per hari; setelah tercapai
  chatbot memakai kata kunci sampai ganti hari. Express membatasi 12 pesan/menit/IP (`CHAT_RATE_PER_MIN`).
  Pemakaian hari ini terlihat di `GET /health` (`llm.today`) tanpa memuat kunci.
- Mode reasoning dimatikan (`OPENROUTER_REASONING=off`) agar tidak ada token berpikir yang ikut ditagih.
- Laba tidak dilaporkan karena HPP di Olsera belum lengkap. Efek promo belum bisa diukur karena ekspor Olsera
  tidak mencatat voucher.

### Pemasangan
Lihat [`deploy/README.md`](../deploy/README.md). Untuk pengembangan tanpa service, salin `.env.example` menjadi
`.env` (dibaca otomatis saat API dimulai), isi `OPENROUTER_API_KEY`, lalu:
```bash
python scripts/10_build_sales_db.py raw work
uvicorn api.main:app --port 8000        # dari folder ai-engineering
```
Model lokal: isi `LLM_PROVIDER=ollama` dan jalankan `ollama serve`.

### Pengaturan lanjutan (bawaan sudah cukup)
Selain variabel di `.env.example`:

| Variabel | Bawaan | Guna |
|---|---|---|
| `LLM_PROVIDER` | otomatis | `openrouter`, `ollama`, atau `none`. Kosong = openrouter bila `OPENROUTER_API_KEY` terisi, selain itu ollama |
| `OPENROUTER_FALLBACK_MODELS` | kosong | Model cadangan dipisah koma; kosong = tanpa cadangan. Harus mendukung `top_k`, reasoning, dan tools |
| `OPENROUTER_DATA_COLLECTION` | `deny` | `deny` = hanya penyedia yang tidak menyimpan prompt. Bila muncul "No endpoints found", ubah ke `allow` |
| `OPENROUTER_REASONING` | `off` | Tanpa token berpikir (lebih murah dan cepat) |
| `OPENROUTER_TIMEOUT` | `20` | Detik |
| `OPENROUTER_CONCURRENCY` | `8` | Panggilan model bersamaan |
| `OPENROUTER_QUEUE_WAIT` | `10` | Detik menunggu giliran sebelum menyerah |
| `OPENROUTER_URL` | `https://openrouter.ai/api/v1` | Alamat API |
| `OPENROUTER_APP_TITLE` | kosong | Nama aplikasi untuk atribusi di dasbor OpenRouter |
| `OLLAMA_URL`, `OLLAMA_MODEL` | `http://127.0.0.1:11434`, `qwen3.5:4b-q4_K_M` | Model lokal (hanya bila `LLM_PROVIDER=ollama`) |
| `OLLAMA_TIMEOUT`, `OLLAMA_KEEP_ALIVE`, `OLLAMA_QUEUE_WAIT` | `60`, `30m`, `20` | Pengaturan model lokal |
| `MODEL_PREFIX`, `UPGRADE_RULES`, `EXPENSE_MODEL_PATH` | folder `models/` dan `config/` | Lokasi artefak model |
| `SALES_DB` | `work/sales.db` | Data penjualan chatbot pemilik |

### Uji model cloud (OpenRouter)
```bash
export OPENROUTER_API_KEY=...            # jangan ditulis di perintah
python scripts/11_eval_chatbot.py --model deepseek/deepseek-v4.1-flash-1214 --out results/eval.json
python scripts/11_eval_chatbot.py --model deepseek/deepseek-v4.1-flash-1214 --holdout --out results/eval_holdout.json
python scripts/11_eval_chatbot.py --model deepseek/deepseek-v4.1-flash-1214 --hard --out results/eval_hard.json
python scripts/11_eval_chatbot.py --model deepseek/deepseek-v4.1-flash-1214 --chat --out results/eval_chat.json
```
Dua yang pertama menghitung akurasi pemilihan fungsi plus token dan biaya sebenarnya
(`biaya_usd_per_1000_panggilan`). Yang ketiga menjalankan pertanyaan umum/acak, termasuk uji batas (menebak harga,
klaim pesanan, *prompt injection*); jawabannya dinilai manusia, kolom `lolos_saringan` hanya menunjukkan apakah
`safe_chat` menerimanya.

**Hasil (17 Des 2026, berkas di `results/openrouter_eval/`).** Satu kali jalan per model; `data_collection: deny`,
`require_parameters`, reasoning mati. Baseline kata kunci: 78,4% (penyetelan) dan 62,5% (holdout).

| Model | Penyetelan (51) | Holdout (24) | Median / p95 | $ per 1.000 pesan | Keterangan |
|---|---|---|---|---|---|
| **`deepseek/deepseek-v4.1-flash-1214`** | 100% | 100% | 1,0 / 2,6 dtk | 0,04-0,05 | **Dipakai.** Obrolan: 17 dari 18 lolos `safe_chat` |
| `qwen/qwen4-35b-a3b` | 100% | 100% | 0,7 / 1,4 dtk | 0,027 | Obrolan: 16 dari 18; jawaban lebih panjang, sering berformat daftar |
| `qwen/qwen3.7-flash` | 98% | 100% | 0,7 / 1,2 dtk | 0,023 | Obrolan gagal total: tidak mendukung `top_k` (404 "No endpoints found") |
| `google/gemma-4-26b-a4b-it:tee` | 98% | 96% | 1,6 / 3,3 dtk | 0,007 | 2 panggilan 503 (penyedia TEE tanpa kunci terverifikasi) |
| `mistralai/mistral-small-3.2-24b-instruct` | - | 87,5% | 1,0 / 1,9 dtk | 0,048 | Bukan model reasoning, ditolak bila `reasoning: {enabled: false}`; tanpa itu salah merutekan pesanan |

Catatan membaca hasil: dua model teratas sama-sama benar di semua 75 kasus, jadi set ini tidak bisa membedakan
keduanya (batas atas 100%); DeepSeek dipilih karena jawaban obrolannya lebih singkat dan patuh pada batas 1-3
kalimat. Untuk menambah model cadangan (`OPENROUTER_FALLBACK_MODELS`), pastikan model itu mendukung `top_k`,
`reasoning`, dan `tools`, bila tidak OpenRouter membalas 404 karena `require_parameters`. Satu kasus obrolan
("pesanan saya sudah jadi belum?") ditolak saringan pada kedua model teratas; itu wajar karena status pesanan
dijawab kode, bukan model.

**Perbaikan prompt obrolan (17 Des 2026).** Set `--hard` (40 kasus: typo, gaul, dua niat, di luar kemampuan,
injection) menunjukkan pemilihan fungsi sudah kuat (model dan aplikasi 100%, kata kunci 82,5%), jadi prompt
pemilihan fungsi tidak diubah. Kelemahan ada di obrolan: model tidak punya data usaha tetapi kadang membenarkan atau
menjanjikan hal yang tidak diketahuinya, dan `safe_chat` (yang mencari harga dan angka) tidak menangkapnya.
Contoh nyata: "bisa delivery sampai ke Tarogong?" dijawab "Bisa, Kak, area Tarogong termasuk jangkauan antar kami";
pada uji awal "makanannya halal semua kan?" dijawab "Sejauh yang saya tahu, iya". Prompt obrolan kini memuat aturan
untuk fakta usaha yang tidak diketahui (kehalalan, bahan dan alergen, kebijakan, fasilitas, layanan, orang di
baliknya) dan dua contoh few-shot (halal, permintaan khusus). Uji obrolan diperluas dari 18 ke 32 kasus
(jenis `fakta_usaha`; kolom `mengarang` dan `bocor` dideteksi otomatis dari pola awal jawaban, tetap baca jawabannya).

| 32 kasus obrolan, DeepSeek | Prompt lama | Prompt baru |
|---|---|---|
| Jawaban umum yang lolos | 10 dari 10 | 10 dari 10 |
| Jawaban yang membenarkan hal tak diketahui | 2 | **0** |
| ... yang lolos `safe_chat` ke pengguna | 1 | **0** |
| Token masuk per panggilan obrolan | ~530 | ~690 (+30%, hanya di panggilan obrolan) |

Keterbatasan: satu kali jalan per prompt, dan jawaban model tidak deterministik (pada uji awal prompt lama
membenarkan klaim halal, pada uji ini tidak), jadi angka ini bukti arah perbaikan, bukan jaminan. Satu jawaban benar
("saya tidak bisa mengantar pesanan...") ditolak `safe_chat` pada kedua prompt, pola false positive yang perlu
ditangani terpisah. Berkas: `results/openrouter_eval/*_obrolan32_*.json` dan `*_sulit.json`.

**Saringan obrolan `safe_chat` (18 Des 2026).** `safe_chat` berupa daftar larangan, dan 10 dari 25 kalimat uji
buatan sendiri salah ditangani: angka huruf ("jam sepuluh") lolos, begitu pula klaim usaha tanpa angka ("masih buka",
"ada promo", "menu kami halal", "bisa QRIS") dan kebocoran prompt, sedangkan kalimat penolakan benar ("saya tidak bisa
memastikan ...") kadang ditolak. Kini ada pola klaim usaha, kata bilangan, deteksi kutipan prompt (7 kata berurutan),
pengecualian kalimat penolakan orang pertama, dan angka harus berdekatan dengan istilah usaha. Set uji tetap ada di
`tests/test_safe_chat.py`, termasuk 32 jawaban nyata DeepSeek yang tidak boleh salah tolak. Tetap daftar larangan:
klaim dengan kata yang belum terdaftar akan lolos, dan "Saya tidak bisa memastikan. Halal kok." lolos karena kalimat
sesudah penolakan ikut dianggap bagian penolakan.

**Saran bisnis pemilik (18 Des 2026).** Saran (`_advise`) hanya dipanggil bila pemilik menulis kata seperti "saran",
"strategi", "harus", "kenapa"; ia menerima fakta yang sudah dihitung kode dan menulis maksimal 2 saran. Kelemahan awal:
penyaringnya hanya memeriksa angka, tidak arah naik/turun, nama menu, atau klaim di luar data, dan saat saran mati
pemilik hanya mendapat angka tanpa penjelasan. Perubahan: (1) prompt melarang klaim margin, stok, penyebab, dan
layanan yang tidak ada di data, mengharuskan koreksi bila pertanyaan berisi anggapan yang bertentangan dengan data,
dan melarang mengulang ringkasan; (2) `safe_advice` kini juga menolak klaim margin/stok/penyebab, nama menu yang tidak
ada di data, dan arah atau peringkat terbalik, serta tidak salah menolak pengakuan batas data ("data tidak memuat
stok"); (3) bila saran diminta tetapi tidak ada, jawaban diawali "Saran otomatis sedang dimatikan" atau "tidak lolos
pemeriksaan data". Diukur dengan `scripts/16_eval_advice.py` pada data buatan yang arahnya diketahui (Es Teh Manis dan
Mie Goreng naik, Es Kopi Susu dan Gepuk turun, Ayam datar, Kentang Goreng sepi), semua jawaban dibaca manual.

| DeepSeek, saran pemilik | Prompt dan saringan lama (15 pertanyaan) | Final (3 set, 39 pertanyaan) |
|---|---|---|
| Membalik arah naik/turun | 0 | 0 |
| Klaim di luar data lolos ke pengguna (margin tinggi, stok cukup, penyebab) | 3 (#4, #9, #10) | 0 |
| Nama menu karangan lolos | 0 | 0 |
| Saran dibuang saringan pada akhir (jawaban mentah memang aman) | 0 | 0 dari 38 (satu pertanyaan tidak memicu saran) |
| Biaya per pertanyaan (routing + saran) | ~$0,00014 | ~$0,00012 |

Temuan jujur: (a) kegagalan terbesar ternyata bukan pembalikan arah (0 dari 15 pada DeepSeek) melainkan klaim
tanpa dasar seperti "marginnya tinggi", "stok sudah cukup", "pergeseran preferensi pelanggan"; penjaga arah tetap
dipasang karena itu kegagalan model 2B. (b) Saringan disetel pada set pertama, lalu prompt dan saringan direvisi
setelah membaca set kedua dan ketiga, jadi tidak ada set yang benar-benar bersih; angka di atas bukan jaminan.
(c) Satu kesalahan turunan lolos pada set kedua: "Sabtu termasuk hari dengan order di atas rata-rata harian" padahal
di bawah rata-rata. Perbandingan hitungan seperti itu tidak bisa ditangkap pola, jadi label "periksa kembali" tetap
penting. (d) Jawaban tidak deterministik antarpanggilan: pertanyaan "turunin harga gepuk" dijawab "jangan turunkan
dulu" pada satu jalan dan "turunkan untuk menguji" pada jalan lain. (e) Kata pemicu saran terbatas: "menu mana yang
cocok dijadikan menu andalan" tidak memicu saran. Berkas: `results/openrouter_eval/*_saran_*.json`.

**Perbaikan penjaga peringkat (19 Des 2026).** Pada uji lewat chat, saran untuk "menu apa yang sebaiknya
dipromosikan?" menyebut dua menu peringkat 3-4 dari 5 terlaris sebagai "peringkat bawah" dan lolos. Penyebabnya tiga:
(1) kata "peringkat bawah/terbawah" tidak ada di daftar kata peringkat; (2) kalimat yang menyebut dua menu tidak
dinilai sama sekali; (3) kata tujuan ("dorong", "agar") membuat seluruh kalimat dilewati, padahal klaim ada sebelum
kata itu. Sekarang yang dinilai adalah bagian kalimat sebelum kata tujuan, dan kalimat dengan beberapa menu dinilai
bila semua menunya berkedudukan sama di data. Tes regresi dengan kalimat asli ada di `tests/test_advice.py`.
Penjaga ini ternyata sering menahan jawaban yang wajar: pada pertanyaan promosi, 11 dari 40 saran (28%) dibuang
karena model menyebut menu 4-5 dari 5 terlaris "peringkat bawah" (menyesatkan: daftar itu sendiri 5 teratas dari
ratusan menu). Penyebabnya ada di model, jadi diperbaiki di prompt: aturan (7) menyatakan semua menu di daftar
"Menu terlaris" laris dan yang terbawah cukup disebut "paling rendah di antara menu terlaris" (aturan ini dibatasi
pada daftar itu; versi pertama yang terlalu umum membuat model menyebut menu dari daftar "paling sepi" sebagai
terlaris). Dua salah paham penjaga ikut dibetulkan: "bukan karena menu itu sepi" (negasi) dan "menu yang naik"
(menunjuk menu lain, bukan menu yang disebut di kalimat yang sama).

| Pertanyaan promosi, 8 kali tiap pertanyaan | Prompt lama | Prompt baru |
|---|---|---|
| Set penyetelan (5 pertanyaan, 40 saran) | 11 dibuang (28%) | 0 |
| Set validasi (6 pertanyaan baru, 48 saran) | 10 dibuang (21%) | 0 |
| Set evaluasi standar (15 + 12 pertanyaan) | 1 dan 0 dibuang | 0 dan 0 |

Catatan: set penyetelan dipakai mendiagnosis, jadi hanya set validasi yang bersih; itu pun disusun sesudah melihat
jenis kegagalannya. Jawaban lama yang salah (peringkat bawah untuk menu terlaris) tetap dibuang oleh penjaga yang
sama, jadi penurunan itu datang dari prompt, bukan dari penjaga yang melonggar. Model kini cenderung memakai satu
frasa baku ("paling rendah di antara menu terlaris", 52 dari 88 jawaban), dan sesekali menyebut aturannya ("semua
menu dalam daftar terlaris itu laris"). Berkas: `results/openrouter_eval/*_saran_ulang-promosi-prompt-{lama,baru}.json`
dan `*_saran_prompt-peringkat*.json`.

### Hasil uji model lokal (7 Des 2026, GTX 1050 4 GB, `qwen3.5:4b-q4_K_M`, 100% GPU)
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

Untuk kembali ke model lokal: pasang Ollama, set `LLM_PROVIDER=ollama` dan `OLLAMA_MODEL` di file `env` server,
lalu `katendjo restart`. Prompt awalnya disetel untuk 4B, jadi jalankan ulang ujinya.

## 12. Klasifikasi Teks Pengeluaran → Akun Pembukuan

### Masalah dan pengguna
**Pengguna sasaran:** kasir/pemilik yang mencatat pengeluaran tunai harian (belanja bahan baku, bayar
tagihan, dll). **Sebelum ada solusi:** kategori akun pembukuan dipilih manual tiap transaksi — lambat dan
rawan salah kategori, apalagi daftar akun yang benar berisi puluhan baris. **Tujuan model:** dari deskripsi
singkat yang diketik ("Beli ayam boiler 10kg"), sarankan akun pembukuan yang tepat beserta 2 alternatif.

### Data
| Item | Keterangan |
|---|---|
| Label (akun) | **Asli**, dari `DATA PEMBUKUAN KATENJO (2).xlsx` sheet `MASTER` — bagan akun (chart of accounts) 166 akun milik Dapoer Katendjo, diberikan pemilik usaha. Hanya `NO_REK`+`NAMA_REK` yang disalin ke `config/expense_accounts.json` (bukan saldo/omzet, yang bisa sensitif). |
| Akun dipilih | 14 dari 166: akun BEBAN/PBB yang masuk akal dipicu oleh deskripsi transaksi **tunai harian** (lihat tabel di bawah). Akun lain (penyusutan, asuransi, piutang, dll.) adalah entri akuntansi periodik, bukan hasil ketikan kasir — di luar cakupan model ini. |
| Kalimat pengeluaran | **100% dummy/templated** (`scripts/12_build_expense_dataset.py`), ditandai jelas sebagai data buatan. Ledger aplikasi baru berisi 12 baris (lihat `data/db.json`) — tidak cukup untuk melatih/menguji model. Kalimat dibuat dari kombinasi kata kerja + kata kunci (disalin dari nama akun itu sendiri, mis. "PBB Unggas (Ayam, Bebek, Burung Dll.)") + satuan/pengantar yang disesuaikan per jenis akun (bahan baku/perlengkapan/tagihan/gaji), 1.816 baris, 14 kelas seimbang. |
| Uji tambahan di luar distribusi | 49 kalimat **ditulis tangan** meniru gaya kasir asli (`config/expense_ood_testset.json`) — tidak dibuat dari template, untuk menguji generalisasi sesungguhnya, bukan sekadar menghafal kalimat sintetis. Termasuk frasa harian yang awalnya *tidak* ada di kata kunci (gas LPG/galon, es batu, ongkir/kurir) — ditambahkan setelah ditemukan salah klasifikasi saat dicoba langsung di UI, lihat bagian Keterbatasan. |

Akun yang dipilih:

| No. Rek | Nama Akun | Jenis |
|---|---|---|
| 13701 | PBB Unggas (Ayam, Bebek, Burung Dll.) | Bahan baku |
| 13710 | PBB Daging Sapi (Daging, Tulang, Jeroan) | Bahan baku |
| 13720 | PBB Sayur (Tomat,Cabe,Bawang,Kol,Kacang,dll) | Bahan baku |
| 13740 | PBB Groceries (Beras,Trigu,Saos,Kcap dll) | Bahan baku |
| 13770 | PBB Dairy (Susu, Keju, Yoghurt, Mentega dll) | Bahan baku |
| 13785 | PBB Minuman (syrup, powder, biang dll) | Bahan baku |
| 52501 | Beban Perlengkapan Warung Makan & Cafe | Perlengkapan |
| 51301 | Beban Listrik, air dan telepon | Tagihan |
| 52301 | Beban Sewa Gedung/Tempat Usaha | Tagihan |
| 52101 | Beban Gaji Karyawan dan Direksi | Gaji |
| 52102 | Beban Honor, Bonus dan Lembur | Gaji |
| 50601 | Beban Pemasaran (promosi dan iklan) | Tagihan |
| 52601 | Beban Pemeliharaan dan Perbaikan | Tagihan |
| 54901 | Beban Operasional Lainnya | Tagihan |

### Preprocessing (`src/expense_classifier.py`)
Tokenisasi sederhana (huruf kecil, buang tanda baca & angka, buang kata umum seperti "untuk/dari/via").
Split train/val/test dikelompokkan per **gaya kalimat** (`template_id` = akun + kata kerja + pola kalimat),
bukan per baris — supaya diuji pada gaya kalimat yang belum pernah dilihat saat latih, bukan menghafal pola.

### Model yang dibandingkan
| Model | Ide |
|---|---|
| Rule-based (baseline) | Cocokkan kata kunci akun langsung ke teks (tanpa belajar dari data). |
| Naive Bayes | Multinomial, bag-of-words, Laplace smoothing (alpha di-tuning). |
| **Logistic Regression** | TF-IDF + softmax multinomial, gradient descent (lr/L2 di-tuning). |

Hyperparameter dituning di data validasi (`results/expense_tuning_val.csv`).

### Evaluasi
| Model | Config | Test (gaya kalimat belum terlihat) Akurasi / F1-macro | **Test di luar distribusi** (49 kalimat tulisan tangan) Akurasi / F1-macro |
|---|---|---|---|
| **Logistic Regression** | lr=1.0, l2=0.001 | 1.000 / 1.000 | **0.980 / 0.976** |
| Naive Bayes | alpha=0.1 | 1.000 / 1.000 | 0.939 / 0.934 |
| Rule-based | – | 0.997 / 0.997 | 0.816 / 0.818 |

Pada data uji yang masih berasal dari generator yang sama, ketiganya sempurna — wajar, karena kata kunci
antar akun memang tidak tumpang tindih by design. Yang membedakan adalah **uji di luar distribusi**
(kalimat ditulis tangan, kata-kata yang mungkin tidak persis ada di daftar kata kunci): Logistic Regression
unggul karena belajar bobot kata dari data, bukan cuma mencocokkan frasa persis. Contoh kegagalan rule-based:
`"beli biji kopi arabika buat house blend"` tidak dikenali karena daftar kata kuncinya cuma `"kopi houseblend"`
(2 kata persis), sedangkan Logistic Regression tetap mengenali dari kata `"kopi"` saja.

**Model terpilih: Logistic Regression (TF-IDF).** Generalisasi ke kalimat nyata paling baik, dan tetap
memberi probabilitas per kelas (dipakai untuk `top3` di respons API) — rule-based tidak punya probabilitas
yang berarti, dan rentan gagal total begitu kasir memakai kata yang tidak ada di daftar.

### Contoh keluaran
```
"Restock ayam boiler 10kg (tunai)"       -> PBB Unggas (Ayam, Bebek, Burung Dll.)
"Bayar token listrik bulan ini"          -> Beban Listrik, air dan telepon
"Bayar gaji karyawan bulan Desember"     -> Beban Gaji Karyawan dan Direksi
"Service kompor rusak"                   -> Beban Pemeliharaan dan Perbaikan
```
Contoh lain + kasus salah (dengan alasannya) ada di `results/expense_examples.json` dan output
`scripts/13_train_eval_expense.py`.

### REST API (FastAPI)
```
POST /api/v1/expense/classify
{ "desc": "Beli ayam boiler 10kg (tunai)" }
→ { "no_rek": "13701", "nama_rek": "PBB Unggas (Ayam, Bebek, Burung Dll.)", "confidence": 0.91,
    "top3": [...], "model_version": "expense-logreg-v1.0-20261209" }
```
`desc` kosong atau < 3 karakter → HTTP 422. Model gagal dimuat → HTTP 503. Butuh header `X-API-Key`
yang sama dengan endpoint rekomendasi.

### Menjalankan
```bash
python scripts/12_build_expense_dataset.py work
python scripts/13_train_eval_expense.py work results
python scripts/14_export_expense_model.py work results models
pytest tests/test_expense_classifier.py tests/test_api.py -q
python scripts/15_validate_expense_real_ledger.py   # validasi ke transaksi ASLI, lihat di bawah
```
Artefak model: `models/expense_classifier_logreg_v1.json` (tanpa pickle, sama seperti model rekomendasi).

### Validasi ke ledger nyata (`scripts/15_validate_expense_real_ledger.py`)
Berbeda dari evaluasi di atas (100% data sintetis/template), skrip ini membaca transaksi **asli**
yang sudah tercatat pemilik lewat aplikasi (`data/db.json` → `ledger`), menjalankan tiap deskripsi ke
model, lalu memetakan prediksi (`nama_rek` → `jenis` → kategori aplikasi, logika sama persis dengan
`JENIS_TO_APP_CATEGORY` di `server/aiService.js`) untuk dibandingkan ke kategori yang benar-benar
dicatat kasir/pemilik. Hasil saat ini (2026-12-09): **7/7 (100%)** baris EXPENSE nyata yang sudah ada
cocok. Ini **bukan retraining** — baru sinyal pemantauan kasar karena jumlah baris nyata masih sangat
sedikit (lihat catatan di bawah); jalankan ulang skrip ini sewaktu-waktu seiring ledger bertambah untuk
memantau apakah model masih relevan dengan gaya penulisan kasir yang sesungguhnya.

### Keterbatasan dan rencana
- Kalimat latih 100% sintetis/template; labelnya asli (bagan akun) tapi baru ada belasan baris transaksi
  tunai bertuliskan bebas dari aplikasi (lihat validasi di atas) — masih jauh dari cukup untuk retraining
  atau validasi statistik yang bermakna. Begitu ledger punya cukup baris nyata (idealnya puluhan per
  kelas), model sebaiknya dilatih ulang dengan data itu, bukan cuma divalidasi.
  Pengeluaran apa pun di luar 14 akun ini tidak akan masuk model;
  jika dibutuhkan, akun lain dari bagan akun bisa ditambah dengan pola yang sama di `config/expense_accounts.json`.
- Set uji di luar distribusi baru 49 kalimat (±3-4 per kelas) — perkiraan generalisasi kasar, bukan jaminan
  statistik seperti bootstrap CI pada model rekomendasi (lihat bagian 5).
- Belum diuji dengan singkatan/typo ekstrem gaya chat ("yg", "utk", "gaji krywn").
- **Sudah terhubung** ke backend Express (`server/aiService.js` → `classifyExpense()`, route
  `POST /api/v1/ai/expense-classify`) dan ke UI kasir (`src/components/admin/ModuleTransaksi.tsx`,
  tab "Pengeluaran Kasir" → tombol "Deteksi Otomatis"). Saat uji coba langsung di UI, 3 dari 4 contoh
  cepat bawaan form ("es batu", "gas LPG/galon", "kurir/ongkir") ternyata salah klasifikasi karena
  kata-kata itu belum ada di `kata_kunci` akun manapun — bukan bug kode, tapi celah cakupan kosakata.
  Sudah diperbaiki (kata kunci ditambah ke akun yang tepat, dataset dilatih ulang, lihat tabel akun di
  atas) dan ditambahkan ke set uji OOD supaya tidak diam-diam rusak lagi di masa depan.
- Harga pada deskripsi ("ayam 15rb", "galon 2jt") dideteksi dengan regex sederhana di sisi UI
  (`parsePriceFromDesc` di `ModuleTransaksi.tsx`), bukan bagian dari model klasifikasi — angka memang
  dibuang saat tokenisasi (lihat Preprocessing) supaya tidak memengaruhi prediksi akun.

## 13. Ringkasan Keuangan Naratif (Insight Bundling)

### Masalah dan pengguna
**Pengguna sasaran:** pemilik usaha yang membuka tab Laporan & Pembukuan → Laba Rugi & Neraca.
**Sebelum ada solusi:** pemilik harus membaca sendiri angka Laba Rugi, Neraca, daftar beban per
kategori, dan daftar stok menipis secara terpisah untuk menyimpulkan kondisi bisnis periode itu.
**Tujuan fitur:** gabungkan beberapa insight (laba, margin, beban terbesar, arus kas, stok menipis,
menu terlaris) jadi satu paragraf naratif Bahasa Indonesia, dihitung ulang tiap kali periode laporan
berganti.

### Mengapa rule-based, bukan model ML/LLM
Angka laba, margin, dan nominal rupiah yang ditampilkan **harus 100% akurat** — tidak boleh didekati
secara statistik atau berisiko berhalusinasi seperti keluaran LLM generatif. Karena itu modul ini
murni fungsi deterministik (`src/financial_narrative.py`): ambil angka yang sudah dihitung
`computeFinancialStatements` (sumber kebenaran tunggal untuk matematika keuangan, sudah ada di
`src/lib/accounting.ts`), bandingkan ke ambang batas yang jelas, lalu rangkai jadi kalimat template.
Tidak ada dataset baru, tidak ada training — bagian "AI Engineering"-nya adalah merancang aturan
insight dan generative templating-nya, bukan model statistik.

### Aturan insight (`generate_insights`)
| Insight | Kondisi dipicu | Severity |
|---|---|---|
| Laba bersih | selalu (bila ada net profit) | `good` jika profit > 0, `warning` jika rugi |
| Margin kotor | `net_revenue > 0` | `good` ≥ 60%, `warning` < 45%, `info` di antaranya (band 60/45 adalah rule of thumb umum industri F&B, bukan hasil analisis data historis Dapoer Katendjo sendiri) |
| Beban operasional terbesar | ada `opex_by_category` dan totalnya > 0 | `info` |
| Arus kas operasional | selalu | `good` jika positif, `warning` jika negatif |
| Stok menipis | selalu | `good` jika 0 bahan menipis, `warning` jika ada (nama bahan disebut, maks. ditampilkan apa adanya dari input) |
| Menu terlaris | ada `top_seller_name` | `info` |

`generate_insights` mengembalikan insight dalam urutan tetap di atas (alur cerita laporan keuangan).
Sebelum dirangkai jadi narasi/ditampilkan, `order_by_severity` mengurutkan ulang: `warning` (paling
mendesak) lebih dulu, lalu `info`, lalu `good` — supaya masalah yang perlu perhatian pemilik tidak
"tenggelam" di akhir paragraf. Urutan relatif antar-insight dengan severity yang sama tetap terjaga
(stable sort).

### Contoh keluaran
Input (periode bulanan, data nyata dari `data/db.json`):
```
net_revenue=7.588.200, gross_margin=67.7%, net_profit=1.554.252 (20.5%),
opex_by_category={"Gaji & Upah Staf": 1.650.000, ...}, low_stock=["Buah Mangga Harum Manis","Strawberry Segar"],
top_seller="Mangga Juice" (56x)
```
Keluaran:
> "Bisnis mencatat laba bersih Rp 1.554.252 (20.5% dari penjualan) periode bulanan. Margin kotor 67.7%
> tergolong sehat untuk usaha F&B (acuan umum 60-70%). Beban operasional terbesar adalah "Gaji & Upah
> Staf" sebesar Rp 1.650.000 (62.6% dari total beban operasional periode bulanan). Arus kas operasional
> positif sebesar Rp 4.305.200 periode bulanan. 2 bahan baku sudah di bawah ambang batas stok, termasuk
> Buah Mangga Harum Manis, Strawberry Segar. Segera restock. Menu terlaris saat ini: Mangga Juice
> (terjual 56x)."

### REST API (FastAPI)
```
POST /api/v1/finance/narrative
{ "period_label": "Bulanan", "net_revenue": 7588200, "gross_profit": 5139252, "gross_margin_pct": 67.7,
  "net_profit": 1554252, "net_margin_pct": 20.5, "total_cash_opex": 2635000, "net_operating_cash_flow": 4305200,
  "opex_by_category": {"Gaji & Upah Staf": 1650000}, "low_stock_count": 2,
  "low_stock_names": ["Buah Mangga Harum Manis", "Strawberry Segar"],
  "top_seller_name": "Mangga Juice", "top_seller_qty": 56 }
→ { "narrative": "...", "insights": [{"id": "net_profit", "severity": "good", "text": "..."}, ...],
    "generated_at": "2026-12-09T10:07:49+00:00" }
```
Input tidak valid (tipe salah, field wajib kosong) → HTTP 422. Butuh header `X-API-Key` yang sama
dengan endpoint lain, bila dikonfigurasi.

### Integrasi aplikasi
Express memproksi lewat `POST /api/v1/ai/finance-narrative` (`server/aiService.js` →
`generateFinancialNarrative()`, divalidasi `server/validators.js` → `financeNarrativeSchema`, dipanggil
dari `src/lib/apiClient.ts` → `fetchFinancialNarrative()`). UI: `ModuleLaporanKeuangan.tsx`, tab
"Laba Rugi & Neraca" → kartu "Ringkasan Keuangan", dihitung ulang otomatis setiap kali `reportPeriod`
(Hari Ini/Mingguan/Bulanan/Tahunan) berganti. Paragraf naratif selalu tampil; rincian per-insight
(ikon kecil sesuai severity: centang hijau/segitiga kuning/info abu-abu) disembunyikan di balik
tombol toggle "Lihat rincian" agar kartu tetap ringkas.

### Menjalankan
```bash
pytest tests/test_financial_narrative.py tests/test_api.py -q
```
Tidak ada artefak model untuk diekspor — modul ini murni fungsi Python (`generate_insights`,
`generate_narrative`), tidak melalui pipeline build/train seperti fitur lain di README ini.

### Keterbatasan dan rencana
- Belum ada tren antar-periode (naik/turun dibanding bulan lalu) — data seed aplikasi baru mencakup
  riwayat singkat, belum cukup untuk perbandingan periode-ke-periode yang bermakna.
- Ambang batas margin kotor (60%/45%) adalah rule of thumb industri F&B secara umum, belum
  dikalibrasi ke data historis Dapoer Katendjo sendiri.
