import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../server/store.js';

const tempFile = async () => path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'store-')), 'db.json');

test('data awal dibuat hanya bila file belum ada', async () => {
  const file = await tempFile();
  const store = createStore(file, () => ({ menus: ['awal'] }));
  assert.deepEqual((await store.load()).menus, ['awal']);
  await store.save({ menus: ['baru'] });
  assert.deepEqual((await store.load()).menus, ['baru']);
});

test('file rusak tidak ditimpa data awal', async () => {
  const file = await tempFile();
  await fs.writeFile(file, '{"menus": [');
  const store = createStore(file, () => ({ menus: ['awal'] }));
  await assert.rejects(store.load(), /rusak/);
  assert.equal(await fs.readFile(file, 'utf-8'), '{"menus": [');
});

test('penulisan bersamaan tetap menghasilkan JSON utuh tanpa file sisa', async () => {
  const file = await tempFile();
  const store = createStore(file, () => ({}));
  await Promise.all(Array.from({ length: 20 }, (_, i) => store.save({ i, pad: 'x'.repeat(50_000) })));
  assert.equal((await store.load()).pad.length, 50_000);
  assert.deepEqual(await fs.readdir(path.dirname(file)), ['db.json']);
});
