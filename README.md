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

### 3. Integrasi Gen AI & Data Science
- **Asisten Bisnis Gen AI (via Backend)**: Diakses melalui `POST /api/v1/ai/recommendations` (mendukung `GEMINI_API_KEY` maupun layanan AI lokal berbasis data outlet), dengan riwayat tersimpan persisten di database (`GET /api/v1/ai/history`).
- **Chatbot (OpenRouter, `deepseek/deepseek-v4.1-flash-1214`)**: asisten pembeli (menu, promo, pemesanan, pertanyaan umum) dan asisten pemilik (analisis penjualan Olsera). Data dihitung kode, model hanya memilih fungsi dan mengobrol; tanpa kunci API chatbot memakai aturan kata kunci. Cara memasang sebagai server ada di [`deploy/README.md`](deploy/README.md).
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
│   ├── aiService.js                # Layanan Gen AI & Data Science backend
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
Lihat contoh konfigurasi pada [`.env.example`](.env.example):
- `PORT`: Port server Express (default `3500`)
- `CORS_ORIGIN`: Daftar origin yang diizinkan saat FE & BE di-deploy terpisah
- `GEMINI_API_KEY`: API key Gemini untuk layanan Gen AI backend *(opsional; tersedia fallback lokal berbasis data outlet)*
- `VITE_API_BASE_URL`: URL base API backend untuk build frontend *decoupled*
- `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`: kunci dan model chatbot (layanan Python `ai-engineering`, lihat [`ai-engineering/.env.example`](ai-engineering/.env.example)); kosong = chatbot memakai aturan kata kunci
- `CHAT_RATE_PER_MIN`: batas pesan chatbot per IP per menit (default `12`)
