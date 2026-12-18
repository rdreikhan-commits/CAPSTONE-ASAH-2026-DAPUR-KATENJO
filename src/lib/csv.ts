// Sel CSV yang aman dibuka di Excel/Google Sheets.
// Teks yang diawali = + - @ (atau tab/CR) dijalankan sebagai rumus oleh spreadsheet. Nama pelanggan
// atau keterangan seperti `=HYPERLINK(...)` bisa dipakai untuk menipu pemilik yang membuka file ekspor,
// jadi teks seperti itu diberi awalan petik satu agar dibaca sebagai teks biasa.
const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?[\d.,]+$/;

export function csvCell(value: string | number | null | undefined): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '""';
  let text = String(value ?? '');
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
