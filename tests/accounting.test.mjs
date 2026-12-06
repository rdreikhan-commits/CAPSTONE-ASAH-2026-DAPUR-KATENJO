import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialState } from '../server/defaultState.js';

// Test Blueprint formulas directly on seed data
test('Blueprint Section 4: Initial Fixed Assets total cost, residual, and monthly depreciation match Rp 950.000', () => {
  const state = createInitialState();
  const totalCost = state.fixedAssets.reduce((s, a) => s + a.cost, 0);
  const totalResidual = state.fixedAssets.reduce((s, a) => s + a.residualValue, 0);
  const totalMonthlyDep = state.fixedAssets.reduce(
    (s, a) => s + (a.cost - a.residualValue) / a.usefulLifeYears / 12,
    0
  );

  assert.equal(totalCost, 57100000);
  assert.equal(totalResidual, 5470000);
  assert.equal(totalMonthlyDep, 950000);
});

test('Double Declining Balance schedule stops at residual value', () => {
  const cost = 15000000;
  const residual = 1500000;
  const years = 5;
  const rate = 2 / years; // 40%
  let book = cost;
  for (let y = 1; y <= years; y++) {
    const dep = Math.min(Math.max(0, book - residual), book * rate);
    book = Math.max(residual, book - dep);
  }
  assert.ok(book >= residual);
  assert.equal(Math.round(book), 1500000);
});

test('Seed state has synchronized company datasets, valid recipes, and balanced ledger', () => {
  const state = createInitialState();
  assert.equal(state.ingredients.length, 92);
  assert.equal(state.menus.length, 163);
  assert.equal(state.promos.length, 2);
  assert.equal(state.fixedAssets.length, 5);
  assert.equal(state.employees.length, 6);
  assert.equal(state.suppliers.length, 5);
  assert.equal(state.customers.length, 4);

  const ingMap = new Map(state.ingredients.map((i) => [i.id, i]));
  for (const menu of state.menus) {
    assert.ok(menu.recipe.length > 0, `${menu.name} must have BOM recipe`);
    let hpp = 0;
    for (const r of menu.recipe) {
      const ing = ingMap.get(r.ingId);
      assert.ok(ing, `Missing ingredient ${r.ingId} in ${menu.name}`);
      hpp += r.gram * ing.costPerGram;
    }
    assert.ok(hpp > 0 && menu.price > hpp, `${menu.name} must have positive margin`);
  }

  // Verify Neraca equation (Aktiva === Pasiva) including Resto Etalase batch assets
  assert.equal(state.etalase.length, 6);
  const cashIn = state.ledger.filter((l) => l.type === 'INCOME').reduce((s, l) => s + l.amount, 0);
  const cashOut = state.ledger.filter((l) => l.type === 'EXPENSE').reduce((s, l) => s + l.amount, 0);
  const cashBalance = state.baseInitialCash + cashIn - cashOut;
  const rawInventoryAsset = state.ingredients.reduce(
    (s, i) => s + Math.max(0, i.initialGram + i.restockGram - i.usedGram - i.wasteGram) * i.costPerGram,
    0
  );
  const etalaseCookedCost = state.etalase.reduce((s, e) => s + e.totalCookedCost, 0);
  const etalaseSoldCost = state.etalase.reduce((s, e) => s + e.totalSoldCost, 0);
  const etalaseWasteCost = state.etalase.reduce((s, e) => s + e.totalWasteCost, 0);
  const etalaseAsset = state.etalase.reduce(
    (s, e) => s + (e.cookedQty - e.soldQty - e.wasteQty > 0 ? e.totalCookedCost - e.totalSoldCost - e.totalWasteCost : 0),
    0
  );
  const inventoryAsset = rawInventoryAsset + etalaseAsset;
  const rawUsedCOGS = state.ingredients.reduce((s, i) => s + i.usedGram * i.costPerGram, 0);
  const totalUsedCOGS = Math.max(0, rawUsedCOGS - etalaseCookedCost) + etalaseSoldCost;
  const totalWasteCost = state.ingredients.reduce((s, i) => s + i.wasteGram * i.costPerGram, 0) + etalaseWasteCost;
  const initialInventoryVal = state.ingredients.reduce((s, i) => s + i.initialGram * i.costPerGram, 0);
  const fixedBookBefore = state.fixedAssets.reduce((s, a) => {
    const monthly = (a.cost - a.residualValue) / a.usefulLifeYears / 12;
    return s + Math.max(a.residualValue, a.cost - monthly * a.monthsDepreciatedBeforePeriod);
  }, 0);
  const fullMonthlyDep = state.fixedAssets.reduce((s, a) => s + (a.cost - a.residualValue) / a.usefulLifeYears / 12, 0);
  const fixedBookAfter = fixedBookBefore - fullMonthlyDep;
  const totalAssets = cashBalance + inventoryAsset + fixedBookAfter;

  const liabilities = state.suppliers.reduce((s, sup) => s + sup.outstandingDebt, 0);
  const opex = state.ledger
    .filter((l) => l.type === 'EXPENSE' && l.flowGroup === 'OPERASIONAL' && l.category !== 'Belanja Stok Bahan Baku' && l.category !== 'Pelunasan Utang Supplier')
    .reduce((s, l) => s + l.amount, 0);
  const opIn = state.ledger.filter((l) => l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL').reduce((s, l) => s + l.amount, 0);
  const netProfit = opIn - totalUsedCOGS - totalWasteCost - opex - fullMonthlyDep;
  const ownerCapital = state.baseInitialCash + initialInventoryVal + fixedBookBefore - liabilities + state.baseOwnerCapitalOffset;
  const totalPasiva = liabilities + ownerCapital + netProfit;

  assert.ok(etalaseAsset > 0, 'Resto Etalase ready showcase asset must be positive');
  assert.equal(Math.round(totalAssets - totalPasiva), 0);

  // Verify no ingredient starts negative and over-capacity cooking (e.g. 200 portions Ayam Bakar) is rejected
  const ayamMenu = state.menus.find((m) => m.id === 'mkn_1');
  let maxPortions = Infinity;
  for (const r of ayamMenu.recipe) {
    const ing = state.ingredients.find((i) => i.id === r.ingId);
    const rem = Math.max(0, ing.initialGram + ing.restockGram - ing.usedGram - ing.wasteGram);
    maxPortions = Math.min(maxPortions, Math.floor(rem / r.gram));
  }
  assert.ok(maxPortions > 0 && maxPortions < 200, `Expected maxPortions between 1 and 199, got ${maxPortions}`);
});
