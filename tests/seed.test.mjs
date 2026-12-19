import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { createInitialState } from '../server/defaultState.js';
import { checkStateIntegrity } from '../server/stateRules.js';
import { DEFAULT_TABLES } from '../src/lib/tables.ts';

async function loadAccounting() {
  const out = await build({
    entryPoints: ['src/lib/accounting.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = out.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

const seeds = {
  'server/defaultState.js': () => ({ ...createInitialState(), aiHistory: [] }),
};

for (const [name, load] of Object.entries(seeds)) {
  test(`data awal ${name}: neraca seimbang (selisih 0) di semua periode`, async () => {
    const { computeFinancialStatements } = await loadAccounting();
    const state = load();
    for (const period of ['today', 'week', 'month', 'year']) {
      assert.equal(computeFinancialStatements(state, period).balanceDifference, 0, `periode ${period}`);
    }
  });

  test(`data awal ${name}: lolos pemeriksaan isi dan memakai nama meja yang valid`, () => {
    const state = load();
    assert.deepEqual(checkStateIntegrity(state), []);
    const valid = new Set([...DEFAULT_TABLES.map((t) => t.name), 'Rekap Sistem POS']);
    for (const o of state.orders) {
      assert.ok(valid.has(o.table), `${o.id}: meja "${o.table}" tidak ada di daftar meja`);
    }
  });
}
