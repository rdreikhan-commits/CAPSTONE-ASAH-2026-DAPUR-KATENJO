# Dapoer Katendjo — Sistem Manajemen UMKM Resto & Cafe Terpadu

Aplikasi web **Full-Stack** untuk operasional **Dapoer Katendjo (Resto & Cafe)** yang menghubungkan katalog *self-order* pelanggan, kasir POS, manajemen stok gramasi (Kafe & Etalase Resto), pembukuan keuangan otomatis, manajemen karyawan, serta integrasi **Gen AI** dan **Data Science**.

---

## Fitur Utama

### 1. Katalog & *Self-Order* Pelanggan (`/`)
- **Desain Responsif**: Menyesuaikan otomatis pada tampilan **Handphone** (2 kolom), **Tablet** (3 kolom), dan **Desktop** (4–5 kolom).
- **Pop-up Promosi PNG & Program Loyalitas**: Poster promo minimalis untuk pengguna baru (**Diskon 20% + Bonus 50 Poin**).
- **Akun Pelanggan & Aturan Promo**:
  - Pendaftaran akun memvalidasi keunikan nomor HP/WhatsApp (diskon member baru 20% hanya berlaku **1×**).
  - Anti-tumpuk promo (Diskon Pengguna Baru 20% tidak dapat digabung dengan voucher promo lain seperti `MAHASISWA20`).
  - Pengumpulan poin otomatis tiap transaksi (`1 poin / Rp 1.000`) yang dapat ditukar langsung menjadi potongan harga di keranjang (`1 poin = Rp 100`).
- **QR Unik per Meja & Status Pesanan**: Mendukung link QR unik per meja (`/?view=order&table=...`) dan tab **Status Pesanan** yang tersaring khusus untuk akun yang sedang login.

### 2. Panel Manajemen Berbasis Peran (`/login` → `/admin`)
- **Kontrol Akses Peran (`PEMILIK`, `KASIR`, `DAPUR`, `WAITERS`)**:
  - **Pemilik**: Akses penuh seluruh modul termasuk keuangan, laporan, dan manajemen pegawai.
  - **Kasir**: Dasbor ringkas, Kasir POS, Pengeluaran Kasir harian, Rekonsiliasi Shift, Pelanggan, dan Penjualan Online.
  - **Staf Dapur**: Stok bahan baku & Etalase Resto, antrean dapur (tanpa data pendapatan/harga).
  - **Waiters**: Jadwal shift, absensi harian, checklist *job desk*, KPI pribadi, dan antrean antar meja (tanpa angka keuangan).
- **Katalog Menu & Foto Produk**: Unggah dan kelola foto produk menu (`POST /api/v1/uploads/menu-image`) yang langsung tampil di etalase pelanggan.
- **Manajemen Meja & QR**: Pengelolaan 14+ titik meja (Lantai 1, Lantai 2 Area Nugas, Semi-Outdoor, Takeaway, Delivery) dengan fitur tambah meja dan salin link QR unik.
- **Pembukuan & Laporan Keuangan**: Laba Rugi, Arus Kas, Neraca seimbang, Buku Kas, serta Penyusutan Aset Tetap (Garis Lurus & Saldo Menurun Ganda) dengan ekspor ke **PDF**, **Excel Multi-Sheet (`.xls`)**, **Word (`.doc`)**, **JPG**, dan **CSV**.

### 3. Integrasi AI & Data Science
- **Chatbot (OpenRouter, `deepseek/deepseek-v4.1-flash-1214`)**: asisten pembeli (menu, promo, pemesanan, pertanyaan umum) dan asisten pemilik (analisis penjualan Olsera; dibuka dari dasbor setelah login sebagai PEMILIK, dengan pertanyaan cepat dan pintasan ke halaman Stok, Laporan Keuangan, dan Promo). Data dihitung kode, model hanya memilih fungsi dan mengobrol; tanpa kunci API chatbot memakai aturan kata kunci. Cara memasang sebagai server ada di [`deploy/README.md`](deploy/README.md).
- **Pipeline & Dasbor Data Science**:
  - `data-science/train_and_predict.py` melakukan *data wrangling*, *feature engineering*, split kronologis 80/20 (anti *data leakage*), perbandingan 2 model (*Moving Average 3D* vs *Multiple Linear Regression OLS*) dengan evaluasi **MAE & RMSE**, lalu mengirim prediksi 7 hari & peringatan restock ke `POST /api/v1/analytics/predictions`.
  - `data-science/streamlit_app.py` menyediakan dasbor analitik interaktif **Streamlit** yang terhubung ke `/api/v1/state` dan mendukung unggah CSV.

---

## Arsitektur & Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Axios, Lucide React |
| **Backend** | Node.js, Express 4, Joi (validasi skema), CORS, Penyimpanan JSON persisten (`data/db.json`) |
| **Data Science** | Python 3, Streamlit, Pandas, Requests |

---

## Struktur Direktori Penting

```text
├── src/
│   ├── App.tsx                     # Routing (/, /login, /admin), session & role access
│   ├── components/
│   │   ├── MobileCustomerApp.tsx   # Katalog pelanggan responsif, login, poin & status order
│   │   ├── StaffLoginPage.tsx      # Halaman /login portal manajemen & staf
│   │   ├── Charts.tsx              # Komponen grafik penjualan & penyusutan aset
│   │   └── admin/                  # Modul Dasbor, POS, Produk, Laporan, Pegawai, dll.
│   ├── hooks/useKatendjoStore.ts   # State management & sinkronisasi lintas tab via Axios
│   └── lib/
│       ├── apiClient.ts            # Konfigurasi Axios (/api/v1/...) & error handling
│       ├── accounting.ts           # Mesin hitung HPP gramasi, Laba Rugi, Neraca & Aset
│       └── exportReports.ts        # Ekspor Excel (.xls), Word (.doc), JPG, CSV
├── server/
│   ├── index.js                    # Express API v1 server & static hosting
│   ├── validators.js               # Skema validasi Joi
│   ├── aiService.js                # Layanan AI (rekomendasi menu, klasifikasi, narasi) & Data Science backend
│   └── defaultState.js             # Data seed awal outlet
├── data-science/
│   ├── train_and_predict.py        # Pipeline ML training, evaluasi & push prediksi
│   ├── streamlit_app.py            # Dasbor interaktif Streamlit
│   └── requirements.txt
├── docs/
│   ├── API_CONTRACT.md             # Kontrak REST API v1 (FE, BE, Gen AI, DS)
│   └── DATA_DICTIONARY.md          # Kamus data dataset primer & fitur engineering
└── tests/
    └── accounting.test.mjs         # Unit test akuntansi & konsistensi seed data
```

---

## Cara Menjalankan Secara Lokal

### 1. Jalankan Aplikasi Web (Frontend + Backend)
```bash
npm install
npm run build
npm start
```
Server berjalan di `http://localhost:3500`:
- **Katalog Pelanggan**: `http://localhost:3500/`
- **Login Manajemen / Staf**: `http://localhost:3500/login`

Untuk mode *development* (Vite HMR + Express dev):
```bash
npm run dev
```

### 2. Jalankan Pipeline & Dasbor Data Science
```bash
# Jalankan training, evaluasi 2 model & kirim prediksi ke API
python data-science/train_and_predict.py

# (Opsional) Jalankan dasbor Streamlit
pip install -r data-science/requirements.txt
streamlit run data-science/streamlit_app.py
```

### 3. Jalankan Pengujian Unit
```bash
node --test tests/accounting.test.mjs
```

---

## Akun Demo Login Manajemen (`/login`)

| Peran | Nama | Username | PIN |
| :--- | :--- | :--- | :--- |
| **Pemilik (`PEMILIK`)** | Arfiadjie Rayina | `arfiadjie.owner` | `1111` |
| **Kasir (`KASIR`)** | Dimas Pratama | `dimas.kasir` | `2026` |
| **Staf Dapur (`DAPUR`)** | Rendi Hermawan | `rendi.dapur` | `4046` |
| **Waiters (`WAITERS`)** | Siti Rahmawati | `siti.waiters` | `5056` |

---

## Variabel Lingkungan (`.env`)
Salin [`.env.example`](.env.example) menjadi `.env`. Layanan AI memakai berkas sendiri:
[`ai-engineering/.env.example`](ai-engineering/.env.example). Variabel yang sudah di-export di shell atau dashboard
hosting selalu menang atas isi `.env`.

| Variabel | Guna |
|---|---|
| `PORT` | Port server Express (bawaan `3500`) |
| `CORS_ORIGIN` | Origin yang diizinkan bila frontend dan backend di-deploy terpisah |
| `VITE_API_BASE_URL` | URL backend untuk build frontend terpisah; kosong bila satu origin |
| `AUTH_SECRET` | Kunci penanda tangan token login staf (acak, minimal 32 karakter). Tanpa ini sesi login hilang setiap server dimulai ulang |
| `REQUIRE_PIN_CHANGE` | `1` = staf wajib mengganti PIN bawaan saat masuk pertama; kosong untuk demo agar akun demo di bawah tetap bisa dipakai |
| `AI_RECOMMENDER_URL` | Alamat layanan AI; kosong = rekomendasi menu, chatbot, dan klasifikasi nonaktif |
| `AI_API_KEY` | Kunci Express ke layanan AI. **Nilainya harus sama** dengan `AI_API_KEY` di `ai-engineering/.env` |
| `DS_INGEST_KEY` | Kunci skrip Data Science (header `x-ds-key`) membaca data lengkap dan mengirim prediksi |
| `KATENJO_API_URL` | Alamat backend untuk dasbor Streamlit |

`AUTH_SECRET`, `DS_INGEST_KEY`, dan `AI_API_KEY` sengaja berbeda: masing-masing dipegang pihak yang berbeda dan
membuka hak yang berbeda, jadi jangan disamakan. (`AI_RECOMMENDER_KEY` adalah nama lama `AI_API_KEY`; masih dibaca
agar pemasangan lama tetap jalan.)

### Pengaturan lanjutan (bawaan sudah cukup)
| Variabel | Bawaan | Guna |
|---|---|---|
| `HOST` | semua antarmuka | Alamat dengar server |
| `DATA_DIR` | `./data` | Folder data (di Vercel selalu `/tmp`) |
| `TRUST_PROXY` | `1` di Vercel | Jumlah proxy di depan server, dipakai batas per-IP |
| `AI_RECOMMENDER_TIMEOUT_MS` | `4000` | Batas waktu rekomendasi, klasifikasi, dan narasi |
| `AI_CHAT_TIMEOUT_MS` | `45000` | Batas waktu chatbot |
| `CHAT_RATE_PER_MIN` | `12` | Pesan chatbot per IP per menit |
| `MENU_REC_PER_MIN` | `30` | Permintaan rekomendasi menu per IP per menit |
| `ANON_WRITE_PER_MIN` | `30` | Tulis tanpa login (pesanan, pendaftaran) per IP per menit |
| `REGISTER_PER_HOUR` | `20` | Pendaftaran pelanggan per IP per jam |

Variabel layanan AI (kunci OpenRouter, batas biaya, model lokal) ada di
[`ai-engineering/README.md`](ai-engineering/README.md), bagian "Pengaturan lanjutan".

### Deploy ke Vercel
`vercel.json` mengarahkan `/api/*` ke fungsi `api/index.js` dan sisanya ke frontend pada domain yang sama, jadi
`VITE_API_BASE_URL` dan `CORS_ORIGIN` tidak perlu diisi. Isi di dashboard Vercel (Settings, Environment Variables):

| Variabel | Nilai |
|---|---|
| `AUTH_SECRET` | acak, minimal 32 karakter |
| `REQUIRE_PIN_CHANGE` | `1` |
| `DS_INGEST_KEY` | acak |
| `AI_RECOMMENDER_URL` | alamat layanan AI (mis. `https://<nama-service>.onrender.com`) |
| `AI_API_KEY` | sama persis dengan `AI_API_KEY` di layanan AI |

Data aplikasi di Vercel disimpan di `/tmp` sehingga tidak permanen antar instance.
