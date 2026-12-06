import type { DiningTable } from '../types';

export const DEFAULT_TABLES: DiningTable[] = [
  { id: 'tbl_1', code: 'QR-M01', name: 'Meja 01 (Lt. 1 Indoor)', zone: 'Lantai 1 (Indoor)', capacity: 4, desc: 'Area keluarga dekat kasir' },
  { id: 'tbl_2', code: 'QR-M02', name: 'Meja 02 (Lt. 1 Indoor)', zone: 'Lantai 1 (Indoor)', capacity: 4, desc: 'Area indoor tengah' },
  { id: 'tbl_3', code: 'QR-M03', name: 'Meja 03 (Lt. 1 Indoor)', zone: 'Lantai 1 (Indoor)', capacity: 2, desc: 'Area jendela depan' },
  { id: 'tbl_4', code: 'QR-M04', name: 'Meja 04 (Lt. 1 Indoor)', zone: 'Lantai 1 (Indoor)', capacity: 6, desc: 'Meja grup keluarga' },
  { id: 'tbl_5', code: 'QR-M05', name: 'Meja 05 (Lt. 2 Area Nugas)', zone: 'Lantai 2 (Area Nugas)', capacity: 2, desc: 'Colokan listrik + Wi-Fi' },
  { id: 'tbl_6', code: 'QR-M06', name: 'Meja 06 (Lt. 2 Area Nugas)', zone: 'Lantai 2 (Area Nugas)', capacity: 4, desc: 'Area belajar mahasiswa' },
  { id: 'tbl_7', code: 'QR-M07', name: 'Meja 07 (Lt. 2 Area Nugas)', zone: 'Lantai 2 (Area Nugas)', capacity: 4, desc: 'Area kerja kelompok' },
  { id: 'tbl_8', code: 'QR-M08', name: 'Meja 08 (Lt. 2 Area Nugas)', zone: 'Lantai 2 (Area Nugas)', capacity: 6, desc: 'Meja panjang komunitas' },
  { id: 'tbl_9', code: 'QR-M09', name: 'Meja 09 (Semi-Outdoor)', zone: 'Semi-Outdoor', capacity: 4, desc: 'Teras santai sore' },
  { id: 'tbl_10', code: 'QR-M10', name: 'Meja 10 (Semi-Outdoor)', zone: 'Semi-Outdoor', capacity: 4, desc: 'Smoking & taman samping' },
  { id: 'tbl_11', code: 'QR-M11', name: 'Meja 11 (Semi-Outdoor)', zone: 'Semi-Outdoor', capacity: 4, desc: 'Area semi-outdoor belakang' },
  { id: 'tbl_12', code: 'QR-M12', name: 'Meja 12 (Semi-Outdoor)', zone: 'Semi-Outdoor', capacity: 6, desc: 'Area kumpul komunitas' },
  { id: 'tbl_ta', code: 'QR-TA', name: 'Takeaway / Bungkus', zone: 'Layanan Cepat', capacity: 0, desc: 'Pesan cepat ambil di kasir' },
  { id: 'tbl_dlv', code: 'QR-DLV', name: 'Delivery / Ojek Online', zone: 'Layanan Cepat', capacity: 0, desc: 'Pesanan antar kurir' },
];
