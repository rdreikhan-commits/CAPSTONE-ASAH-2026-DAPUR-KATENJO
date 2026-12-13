import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

// Teks UTF-8 yang salah dibaca sebagai Windows-1252 muncul sebagai pasangan seperti
// "Ã—", "Â·", "â†’", "â€¦". Itu terjadi saat berkas disimpan ulang dengan encoding keliru
// (misalnya ketika menyelesaikan konflik merge lewat editor atau perintah Windows).
const MOJIBAKE =
  /[\u00C2\u00C3\u00E2][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/;

const ROOTS = ['src', 'server'];
const EXT = /\.(tsx?|jsx?|mjs|css|html)$/;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

test('tidak ada teks rusak (mojibake) di kode sumber', () => {
  const found = [];
  for (const root of ROOTS) {
    for (const file of walk(root).filter((f) => EXT.test(f))) {
      fs.readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .forEach((line, i) => {
          if (MOJIBAKE.test(line)) found.push(`${file}:${i + 1}: ${line.trim().slice(0, 80)}`);
        });
    }
  }
  assert.deepEqual(found, [], `Teks rusak ditemukan:\n${found.join('\n')}`);
});

test('pendeteksi mengenali pola rusak yang diketahui', () => {
  for (const rusak of ['Pesan Sekarang â†’', 'Rp 23.000 Ã— 1', 'a Â· b', 'Mengirimâ€¦']) {
    assert.ok(MOJIBAKE.test(rusak), rusak);
  }
  for (const benar of ['Pesan Sekarang →', 'Rp 23.000 × 1', 'a · b', 'Mengirim…', 'Rp 1.000 — murah']) {
    assert.ok(!MOJIBAKE.test(benar), benar);
  }
});
