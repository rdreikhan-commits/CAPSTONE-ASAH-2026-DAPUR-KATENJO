// Aturan pendaftaran pelanggan (murni, tanpa React) supaya mudah diuji.

export const PIN_PATTERN = /^\d{4}$/;

export function isValidCustomerPin(pin: string): boolean {
  return PIN_PATTERN.test(pin.trim());
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** Nomor HP adalah identitas pelanggan; nama boleh kembar (dua orang bisa bernama sama). */
export function hasDuplicatePhone(
  customers: ReadonlyArray<{ phoneNormalized?: string }>,
  normalizedPhone: string
): boolean {
  return customers.some((c) => !!c.phoneNormalized && c.phoneNormalized === normalizedPhone);
}

/** Username unik: bila sudah dipakai, tambahkan akhiran angka. */
export function uniqueUsername(
  customers: ReadonlyArray<{ username?: string }>,
  name: string
): string {
  const base = name.trim().toLowerCase().replace(/\s+/g, '.');
  const used = new Set(customers.map((c) => (c.username || '').toLowerCase()));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}.${n}`)) n += 1;
  return `${base}.${n}`;
}

const ANONYMOUS_NAMES = new Set([
  'pelanggan meja',
  'pelanggan walk-in',
  'pelanggan dapoer katendjo',
  'tamu',
  'guest',
]);

/** Nama umum (tamu tanpa akun) tidak boleh menumpuk poin atau jadi satu "pelanggan" bersama. */
export function isAnonymousCustomerName(name: string): boolean {
  const n = name.trim().toLowerCase();
  return n === '' || ANONYMOUS_NAMES.has(n);
}
