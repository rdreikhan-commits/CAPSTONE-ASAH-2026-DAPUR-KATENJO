/**
 * Pembuat ID berurutan yang tidak pernah kembar.
 *
 * ID lama dihitung dari jumlah data (`105 + orders.length`). Cara itu menghasilkan ID kembar
 * begitu ada data yang dihapus (misalnya Open Bill dibatalkan), dan berbagai pembuat ID jurnal
 * memakai angka dasar berbeda sehingga bisa saling bertabrakan.
 *
 * Di sini ID berikutnya diambil dari angka tertinggi yang sudah ada. Angka dasar (`floor`)
 * hanya menentukan nomor pertama bila belum ada ID sejenis.
 */
export function nextSequentialId(
  items: ReadonlyArray<{ id: string }>,
  prefix: string,
  floor: number
): string {
  const pattern = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`);
  const used = new Set<string>();
  let highest = floor - 1;
  for (const item of items) {
    used.add(item.id);
    const match = pattern.exec(item.id);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  let next = highest + 1;
  while (used.has(`${prefix}-${next}`)) next += 1;
  return `${prefix}-${next}`;
}
