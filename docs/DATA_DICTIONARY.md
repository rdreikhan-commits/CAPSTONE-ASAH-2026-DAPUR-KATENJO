# Kamus Data (Data Dictionary) — Dapoer Katendjo

Dokumen ini menjelaskan struktur dataset primer UMKM **Dapoer Katendjo** beserta fitur hasil *feature engineering* yang digunakan oleh tim **Data Science** dan **Gen AI**.

---

## 1. Sumber Data & Keterbatasan
- **Data Primer UMKM** (`menus`, `ingredients`, `orders`, `ledger`, `customers`, `etalase`): diambil langsung dari operasional Dapoer Katendjo melalui endpoint `GET /api/v1/state` (atau file `data/db.json`).
- **Data Historis Sintetis (`[SYNTHETIC_HISTORY]`)**: karena jumlah hari transaksi primer pada awal implementasi masih terbatas (< 30 hari), pipeline `data-science/train_and_predict.py` melakukan augmentasi deret waktu harian (*time-series*) 30 hari berbasis pola penjualan aktual (`soldCount` & karakteristik kafe/resto) yang **diberi label eksplisit `is_synthetic = true`**.
- **Keterbatasan**: proyeksi 7 hari ke depan mengasumsikan pola harga & jam operasional normal (09:00–23:00 WIB) dan belum memasukkan variabel eksternal seperti cuaca atau hari libur nasional.

---

## 2. Kamus Dataset Primer

### A. `menus` (Katalog Menu & Resep)
| Kolom | Tipe | Satuan / Format | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `string` | ID unik (`cof_1`, `mkn_1`) | Identifier menu |
| `name` | `string` | Teks | Nama menu (`V.60 Lokal`, `Paket Ayam Bakar Katendjo`) |
| `category` | `enum` | `Coffee`, `Milk Base`, `Juice`, `Mocktail`, `Tea`, `Dessert`, `Makanan` | Kategori produk |
| `stockMode` | `enum` | `DIRECT_BOM` / `ETALASE_BATCH` | Skema pemotongan stok (Kafe vs Etalase Resto) |
| `price` | `number` | `IDR (Rp)` | Harga jual per porsi |
| `soldCount` | `number` | `porsi` | Total kuantitas terjual |

### B. `ingredients` (Bahan Baku Gramasi)
| Kolom | Tipe | Satuan / Format | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `string` | ID unik (`ba004`, `ing_ayam`) | Identifier bahan |
| `unitType` | `enum` | `CAFE` / `RESTO` | Unit operasional pemilik bahan |
| `unit` | `string` | `g`, `ml`, `pcs` | Satuan ukur |
| `initialGram` | `number` | `g / ml / pcs` | Stok awal periode |
| `restockGram` | `number` | `g / ml / pcs` | Akumulasi restock masuk |
| `usedGram` | `number` | `g / ml / pcs` | Akumulasi pemakaian & waste |
| `minGram` | `number` | `g / ml / pcs` | Ambang batas stok minimum |
| `costPerGram` | `number` | `IDR / unit` | Harga pokok rata-rata per satuan |

### C. `orders` (Transaksi Penjualan)
| Kolom | Tipe | Satuan / Format | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `string` | `#ORD-xxx` | Kode order unik |
| `createdAt` | `string` | ISO-8601 | Waktu transaksi dibuat |
| `channel` | `enum` | `Mobile Self-Order` / `POS Walk-in` | Kanal pemesanan |
| `items` | `array` | `{ menuId, name, qty, price }` | Daftar item terjual |
| `subtotal` | `number` | `IDR` | Total sebelum diskon |
| `discount` | `number` | `IDR` | Potongan voucher / poin / member baru |
| `total` | `number` | `IDR` | Total dibayar pelanggan |
| `promoCode` | `string` | Kode promo / `NONE` | Promo yang digunakan |

---

## 3. Fitur Hasil *Feature Engineering* (Dataset Model Forecasting)
Digunakan pada `data-science/train_and_predict.py` dengan **split kronologis 80% Train / 20% Test** untuk mencegah *data leakage*:

| Fitur | Tipe | Rumus / Transformasi | Tujuan |
| :--- | :--- | :--- | :--- |
| `day_index` | `int` | Urutan hari `0..N-1` | Menangkap tren pertumbuhan |
| `day_of_week` | `int` | `0 (Senin) .. 6 (Minggu)` | Menangkap pola mingguan |
| `is_weekend` | `int (0/1)` | `1` jika Sabtu/Minggu | Menangkap lonjakan akhir pekan |
| `lag_1d` | `float` | Penjualan `t - 1` | Autoregresi jangka pendek (tanpa *future leakage*) |
| `rolling_mean_3d` | `float` | Rata-rata `t-3 .. t-1` | Penghalusan fluktuasi harian |
| `is_synthetic` | `bool` | `true` untuk histori sintetis | Transparansi sumber data latih |
| `target_qty` | `int` | Kuantitas terjual pada hari `t` | Variabel target prediksi |
