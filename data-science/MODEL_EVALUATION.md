# Dokumentasi Metodologi & Evaluasi Model Forecasting - Dapur Katenjo

## 1. Tujuan Pemodelan
Memproyeksikan permintaan penjualan dan kebutuhan bahan baku untuk **7 hari ke depan** berdasarkan data historis operasional (jam kerja normal 08.00–22.00 WIB) guna mencegah *stockout* maupun *overstock*.

## 2. Alur Pemrosesan Data (*Data Pipeline*)
1. **Ekstraksi Data Primer (`data/db.json`):**
   - `orders`: Mengambil histori transaksi harian (`createdAt`, `items`, `total`).
   - `menus`: Memetakan setiap item terjual ke skema pemotongan stok (`DIRECT_BOM` vs `STAGING_BATCH`).
   - `ingredients`: Menghitung kebutuhan bahan baku mentah dan membandingkannya dengan batas `minStock`.
2. **Feature Engineering (`train_and_predict.py`):**
   - `day_index`: Menangkap tren pertumbuhan penjualan dari waktu ke waktu.
   - `day_of_week`: Menangkap pola musiman mingguan (Senin–Minggu).
   - `is_weekend`: Menangkap lonjakan transaksi khusus pada akhir pekan (Sabtu & Minggu).

## 3. Strategi Validasi Model
- **Chronological Split (80% Train / 20% Test):** Data dibagi secara berurutan berdasarkan waktu (bukan acak) untuk mencegah *data leakage* dan mensimulasikan kondisi prediksi masa depan yang sesungguhnya.
- **Metrik Evaluasi:** Mengukur selisih kesalahan prediksi harian pada data uji 20% terakhir sebelum menghasilkan proyeksi 7 hari ke depan.

## 4. Limitasi & Pengembangan Selanjutnya
- Model saat ini mengasumsikan pola operasional normal dan belum memperhitungkan variabel eksternal seperti cuaca ekstrem atau hari libur nasional.
