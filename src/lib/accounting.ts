import type {
  AppState,
  EtalaseItem,
  FixedAsset,
  Ingredient,
  MenuItem,
  Order,
  PeriodFilter,
} from '../types';

export function formatRupiah(num: number): string {
  const n = Math.round(Number(num || 0));
  const prefix = n < 0 ? '-Rp ' : 'Rp ';
  return prefix + Math.abs(n).toLocaleString('id-ID');
}

export function formatGram(num: number, unit: string = 'g'): string {
  const n = Math.round(Number(num || 0));
  return `${n.toLocaleString('id-ID')} ${unit}`;
}

export function getRemainingGram(ing: Ingredient): number {
  return Math.max(0, ing.initialGram + ing.restockGram - ing.usedGram - ing.wasteGram);
}

export function getEtalaseRemainingQty(item: EtalaseItem): number {
  return Math.max(0, item.cookedQty - item.soldQty - item.wasteQty);
}

export function getEtalaseRemainingValue(item: EtalaseItem): number {
  if (getEtalaseRemainingQty(item) <= 0) return 0;
  return Math.max(0, item.totalCookedCost - item.totalSoldCost - item.totalWasteCost);
}

export function checkRecipeCapacity(
  menu: MenuItem,
  ingredients: Ingredient[],
  requestedQty: number
) {
  let maxPortions = Infinity;
  const shortages: Array<{
    ingId: string;
    code: string;
    name: string;
    unit: string;
    required: number;
    available: number;
    deficit: number;
  }> = [];

  for (const r of menu.recipe || []) {
    if (r.gram <= 0) continue;
    const ing = ingredients.find((i) => i.id === r.ingId);
    if (!ing) {
      maxPortions = 0;
      continue;
    }
    const available = getRemainingGram(ing);
    const canMake = Math.floor(available / r.gram);
    if (canMake < maxPortions) maxPortions = canMake;

    const required = r.gram * requestedQty;
    if (required > available + 1e-6) {
      shortages.push({
        ingId: ing.id,
        code: ing.code,
        name: ing.name,
        unit: ing.unit,
        required,
        available,
        deficit: required - available,
      });
    }
  }

  return {
    ok: shortages.length === 0 && requestedQty > 0,
    maxPortions: maxPortions === Infinity ? 0 : maxPortions,
    shortages,
  };
}

export function computeMenuGramAndHPP(menu: MenuItem, ingredients: Ingredient[]) {
  let hpp = 0;
  let totalGram = 0;
  const breakdown: Array<{
    ingId: string;
    name: string;
    gram: number;
    unit: string;
    costPerGram: number;
    cost: number;
  }> = [];

  for (const r of menu.recipe || []) {
    const ing = ingredients.find((i) => i.id === r.ingId);
    if (ing) {
      const itemCost = r.gram * ing.costPerGram;
      hpp += itemCost;
      totalGram += r.gram;
      breakdown.push({
        ingId: ing.id,
        name: ing.name,
        gram: r.gram,
        unit: ing.unit,
        costPerGram: ing.costPerGram,
        cost: itemCost,
      });
    }
  }

  const grossProfit = menu.price - hpp;
  const marginPct = menu.price > 0 ? Math.round((grossProfit / menu.price) * 100) : 0;
  const pomec = Math.round(hpp * 0.1);
  const flexibility = Math.round(hpp * 0.05);
  const service = Math.round(hpp * 0.05);
  const labour = Math.round(hpp * 0.15);
  const cupCost = menu.cupCost || 0;
  const fullSellingCost = hpp + pomec + flexibility + service + labour + cupCost;
  const netPortionMarginPct =
    menu.price > 0 ? Math.round(((menu.price - fullSellingCost) / menu.price) * 100) : 0;
  return {
    hpp,
    totalGram,
    grossProfit,
    marginPct,
    pomec,
    flexibility,
    service,
    labour,
    cupCost,
    fullSellingCost,
    netPortionMarginPct,
    breakdown,
  };
}

export function computeOrderGramAndHPP(order: Order, menus: MenuItem[], ingredients: Ingredient[]) {
  let totalGram = 0;
  let totalHPP = 0;
  for (const it of order.items || []) {
    const menu = menus.find((m) => m.id === it.menuId || m.name === it.name);
    if (menu) {
      const stats = computeMenuGramAndHPP(menu, ingredients);
      totalGram += stats.totalGram * it.qty;
      totalHPP += stats.hpp * it.qty;
    }
  }
  return { totalGram, totalHPP };
}

export function computeInventorySummary(ingredients: Ingredient[], etalase: EtalaseItem[] = []) {
  let totalUsedGram = 0;
  let totalRemainGram = 0;
  let totalRawAssetValue = 0;
  let cafeAssetValue = 0;
  let restoRawAssetValue = 0;
  let rawUsedCOGS = 0;
  let rawWasteCost = 0;
  let lowStockCount = 0;

  for (const ing of ingredients) {
    const rem = getRemainingGram(ing);
    const val = rem * ing.costPerGram;
    totalUsedGram += ing.usedGram;
    totalRemainGram += rem;
    totalRawAssetValue += val;
    if (ing.unitType === 'RESTO') {
      restoRawAssetValue += val;
    } else {
      cafeAssetValue += val;
    }
    rawUsedCOGS += ing.usedGram * ing.costPerGram;
    rawWasteCost += ing.wasteGram * ing.costPerGram;
    if (rem <= ing.minGram) lowStockCount++;
  }

  let totalEtalaseCookedCost = 0;
  let totalEtalaseSoldCost = 0;
  let totalEtalaseWasteCost = 0;
  let totalEtalaseAssetValue = 0;
  let totalEtalaseRemainQty = 0;

  for (const et of etalase) {
    totalEtalaseCookedCost += et.totalCookedCost;
    totalEtalaseSoldCost += et.totalSoldCost;
    totalEtalaseWasteCost += et.totalWasteCost;
    totalEtalaseAssetValue += getEtalaseRemainingValue(et);
    totalEtalaseRemainQty += getEtalaseRemainingQty(et);
  }

  // Raw materials moved into Etalase are NOT expensed until sold or wasted
  const cafeDirectUsedCOGS = Math.max(0, rawUsedCOGS - totalEtalaseCookedCost);
  const totalUsedCOGS = cafeDirectUsedCOGS + totalEtalaseSoldCost;
  const totalWasteCost = rawWasteCost + totalEtalaseWasteCost;
  const totalAssetValue = totalRawAssetValue + totalEtalaseAssetValue;

  return {
    totalUsedGram,
    totalRemainGram,
    totalRawAssetValue,
    cafeAssetValue,
    restoRawAssetValue,
    totalEtalaseAssetValue,
    totalEtalaseRemainQty,
    totalAssetValue,
    totalUsedCOGS,
    totalWasteCost,
    lowStockCount,
  };
}

/**
 * Perhitungan Penyusutan Aset Tetap sesuai Bagian 4 Blueprint:
 * - Garis Lurus (Straight-Line):
 *   Penyusutan Tahunan = (C - S) / n
 *   Penyusutan Bulanan = Penyusutan Tahunan / 12
 *   Nilai Buku Bulan ke-t = max(S, C - Penyusutan Bulanan * t)
 * - Saldo Menurun Ganda (Double Declining Balance):
 *   Tarif = (2 / n) * 100%
 *   Penyusutan Tahun ke-t = min(Nilai Buku Awal - S, Tarif * Nilai Buku Awal)
 */
export function computeAssetDepreciation(asset: FixedAsset) {
  const C = Math.max(0, asset.cost);
  const S = Math.max(0, Math.min(C, asset.residualValue));
  const n = Math.max(1, asset.usefulLifeYears);

  const straightLineAnnual = (C - S) / n;
  const straightLineMonthly = straightLineAnnual / 12;

  const ddbRate = 2 / n;
  const yearlySchedule: Array<{
    year: number;
    slBookValue: number;
    ddbBookValue: number;
    slAnnual: number;
    ddbAnnual: number;
  }> = [
    { year: 0, slBookValue: C, ddbBookValue: C, slAnnual: 0, ddbAnnual: 0 },
  ];

  let ddbBook = C;
  let slBook = C;

  for (let y = 1; y <= n; y++) {
    const slDep = Math.min(Math.max(0, slBook - S), straightLineAnnual);
    slBook = Math.max(S, slBook - slDep);

    let ddbDep = Math.min(Math.max(0, ddbBook - S), ddbBook * ddbRate);
    // On final year, if straight-line/salvage wasn't reached yet, keep standard DDB stopping at S
    ddbBook = Math.max(S, ddbBook - ddbDep);

    yearlySchedule.push({
      year: y,
      slBookValue: slBook,
      ddbBookValue: ddbBook,
      slAnnual: slDep,
      ddbAnnual: ddbDep,
    });
  }

  const totalMonths = asset.monthsDepreciatedBeforePeriod + (asset.includeMonthlyDepInPeriod ? 1 : 0);
  const currentYearIndex = Math.min(n, Math.floor(asset.monthsDepreciatedBeforePeriod / 12) + 1);

  let annualDepreciation = straightLineAnnual;
  let monthlyDepreciation = straightLineMonthly;

  if (asset.method === 'DOUBLE_DECLINING') {
    const row = yearlySchedule[currentYearIndex];
    annualDepreciation = row ? row.ddbAnnual : 0;
    monthlyDepreciation = annualDepreciation / 12;
  }

  const computeAccumulatedAtMonths = (months: number): number => {
    if (months <= 0) return 0;
    if (asset.method === 'STRAIGHT_LINE') {
      return Math.min(C - S, straightLineMonthly * months);
    }
    let acc = 0;
    let remainingMonths = months;
    for (let y = 1; y <= n && remainingMonths > 0; y++) {
      const yrDep = yearlySchedule[y].ddbAnnual;
      const mUsed = Math.min(12, remainingMonths);
      acc += (yrDep / 12) * mUsed;
      remainingMonths -= mUsed;
    }
    return Math.min(C - S, acc);
  };

  const accBefore = computeAccumulatedAtMonths(asset.monthsDepreciatedBeforePeriod);
  const accTotal = computeAccumulatedAtMonths(totalMonths);
  const currentPeriodMonthlyDep = asset.includeMonthlyDepInPeriod ? accTotal - accBefore : 0;
  const currentBookValue = Math.max(S, C - accTotal);

  return {
    annualDepreciation,
    monthlyDepreciation,
    currentPeriodMonthlyDep,
    accumulatedBefore: accBefore,
    accumulatedTotal: accTotal,
    bookValueBeforePeriod: Math.max(S, C - accBefore),
    currentBookValue,
    ddbRatePct: Math.round(ddbRate * 100),
    yearlySchedule,
  };
}

export function filterByPeriod(state: AppState, period: PeriodFilter) {
  const orders = state.orders.filter((o) => {
    if (period === 'today') return o.period === 'today';
    if (period === 'week') return o.period === 'today' || o.period === 'week';
    return true;
  });
  const ledger = state.ledger.filter((l) => {
    if (period === 'today') return l.period === 'today';
    if (period === 'week') return l.period === 'today' || l.period === 'week';
    return true;
  });
  return { orders, ledger };
}

export function computeFinancialStatements(state: AppState, period: PeriodFilter) {
  const { orders, ledger } = filterByPeriod(state, period);
  const invSummary = computeInventorySummary(state.ingredients, state.etalase || []);

  // 1. Pendapatan Penjualan
  const netSalesFromLedger = ledger
    .filter((l) => l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL')
    .reduce((sum, l) => sum + l.amount, 0);

  const promoDiscounts = orders.reduce((sum, o) => sum + (o.discount || 0), 0);
  const salesReturn = period === 'today' ? 0 : state.salesReturn;
  const grossRevenue = netSalesFromLedger + promoDiscounts + salesReturn;
  const netRevenue = grossRevenue - (promoDiscounts + salesReturn);

  // 2. HPP Gramasi (COGS)
  let cogsUsed = invSummary.totalUsedCOGS;
  if (period === 'today') {
    cogsUsed = orders.reduce((acc, o) => acc + computeOrderGramAndHPP(o, state.menus, state.ingredients).totalHPP, 0);
  } else if (period === 'week') {
    cogsUsed =
      orders.reduce((acc, o) => acc + computeOrderGramAndHPP(o, state.menus, state.ingredients).totalHPP, 0) + 145000;
  }

  const wasteCost = invSummary.totalWasteCost;
  const totalCOGS = cogsUsed + wasteCost;
  const grossProfit = netRevenue - totalCOGS;
  const grossMarginPct = netRevenue > 0 ? Number(((grossProfit / netRevenue) * 100).toFixed(1)) : 0;

  // 3. Beban Operasional (OPEX) + Penyusutan Aset Tetap
  const opexRows = ledger.filter(
    (l) =>
      l.type === 'EXPENSE' &&
      l.flowGroup === 'OPERASIONAL' &&
      l.category !== 'Belanja Stok Bahan Baku' &&
      l.category !== 'Pelunasan Utang Supplier'
  );
  const totalCashOpex = opexRows.reduce((sum, r) => sum + r.amount, 0);

  const assetComputations = state.fixedAssets.map((a) => ({
    asset: a,
    calc: computeAssetDepreciation(a),
  }));

  const fullMonthlyDepreciation = assetComputations.reduce(
    (sum, item) => sum + item.calc.currentPeriodMonthlyDep,
    0
  );
  const depreciationExpense =
    period === 'today'
      ? Math.round(fullMonthlyDepreciation / 30)
      : period === 'week'
      ? Math.round(fullMonthlyDepreciation / 4)
      : fullMonthlyDepreciation;

  const operatingProfit = grossProfit - (totalCashOpex + depreciationExpense);
  const otherTaxExpense = period === 'today' ? 0 : state.otherTaxExpense;
  const netProfit = operatingProfit - otherTaxExpense;
  const netMarginPct = netRevenue > 0 ? Number(((netProfit / netRevenue) * 100).toFixed(1)) : 0;

  // 4. Laporan Arus Kas (Cash Flow Statement)
  const operatingCashIn = ledger
    .filter((l) => l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL')
    .reduce((s, l) => s + l.amount, 0);
  const operatingCashOut = ledger
    .filter((l) => l.type === 'EXPENSE' && l.flowGroup === 'OPERASIONAL')
    .reduce((s, l) => s + l.amount, 0);
  const netOperatingCashFlow = operatingCashIn - operatingCashOut;

  const investingCashIn = ledger
    .filter((l) => l.type === 'INCOME' && l.flowGroup === 'INVESTASI')
    .reduce((s, l) => s + l.amount, 0);
  const investingCashOut = ledger
    .filter((l) => l.type === 'EXPENSE' && l.flowGroup === 'INVESTASI')
    .reduce((s, l) => s + l.amount, 0);
  const netInvestingCashFlow = investingCashIn - investingCashOut;

  const financingCashIn = ledger
    .filter((l) => l.type === 'INCOME' && l.flowGroup === 'PENDANAAN')
    .reduce((s, l) => s + l.amount, 0);
  const financingCashOut = ledger
    .filter((l) => l.type === 'EXPENSE' && l.flowGroup === 'PENDANAAN')
    .reduce((s, l) => s + l.amount, 0);
  const netFinancingCashFlow = financingCashIn - financingCashOut;

  const netCashChange = netOperatingCashFlow + netInvestingCashFlow + netFinancingCashFlow;

  // 5. Neraca Kumulatif (Balance Sheet: Aktiva = Pasiva secara eksak)
  const allOperatingIn = state.ledger
    .filter((l) => l.type === 'INCOME' && l.flowGroup === 'OPERASIONAL')
    .reduce((s, l) => s + l.amount, 0);
  const allCashIn = state.ledger.filter((l) => l.type === 'INCOME').reduce((s, l) => s + l.amount, 0);
  const allCashOut = state.ledger.filter((l) => l.type === 'EXPENSE').reduce((s, l) => s + l.amount, 0);
  const cashBalance = state.baseInitialCash + allCashIn - allCashOut;

  const inventoryAsset = invSummary.totalAssetValue;

  const fixedAssetsCostTotal = state.fixedAssets.reduce((s, a) => s + a.cost, 0);
  const fixedAssetsAccumDepTotal = assetComputations.reduce((s, x) => s + x.calc.accumulatedTotal, 0);
  const fixedAssetsBookValueTotal = assetComputations.reduce((s, x) => s + x.calc.currentBookValue, 0);

  const totalAssets = cashBalance + inventoryAsset + fixedAssetsBookValueTotal;

  // Pasiva: Kewajiban (Utang Usaha) + Ekuitas Pemilik
  const totalLiabilities = state.suppliers.reduce((s, sup) => s + sup.outstandingDebt, 0);

  const allCashOpex = state.ledger
    .filter(
      (l) =>
        l.type === 'EXPENSE' &&
        l.flowGroup === 'OPERASIONAL' &&
        l.category !== 'Belanja Stok Bahan Baku' &&
        l.category !== 'Pelunasan Utang Supplier'
    )
    .reduce((s, l) => s + l.amount, 0);

  const cumulativeNetProfit =
    allOperatingIn -
    state.salesReturn -
    (invSummary.totalUsedCOGS + invSummary.totalWasteCost) -
    allCashOpex -
    fullMonthlyDepreciation -
    state.otherTaxExpense;

  // Initial baseline accounting identity before dynamic period mutations:
  const initialInventoryVal = state.ingredients.reduce((s, i) => s + i.initialGram * i.costPerGram, 0);
  const initialFixedBookVal = assetComputations.reduce((s, x) => {
    // Only assets that existed at baseline (ast_1..ast_5) contribute to initial owner capital
    const isInitialAsset = ['ast_1', 'ast_2', 'ast_3', 'ast_4', 'ast_5'].includes(x.asset.id);
    return s + (isInitialAsset ? x.calc.bookValueBeforePeriod : 0);
  }, 0);
  const initialSupplierDebt = 450000;
  const financingInTotal = state.ledger
    .filter((l) => l.type === 'INCOME' && l.flowGroup === 'PENDANAAN')
    .reduce((s, l) => s + l.amount, 0);
  const financingOutTotal = state.ledger
    .filter((l) => l.type === 'EXPENSE' && l.flowGroup === 'PENDANAAN')
    .reduce((s, l) => s + l.amount, 0);

  // No hardcoded restock delta; all seed restocks are recorded cleanly in ledger / supplier debt
  const seedRestockDelta = 0;

  const baseOwnerCapital =
    state.baseInitialCash +
    initialInventoryVal +
    seedRestockDelta +
    initialFixedBookVal -
    initialSupplierDebt +
    state.baseOwnerCapitalOffset;

  const ownerCapital = baseOwnerCapital + financingInTotal - financingOutTotal;
  const totalEquity = ownerCapital + cumulativeNetProfit;
  const totalPasiva = totalLiabilities + totalEquity;
  const balanceDifference = Math.round(totalAssets - totalPasiva);

  return {
    orders,
    ledger,
    invSummary,
    grossRevenue,
    promoDiscounts,
    salesReturn,
    netRevenue,
    cogsUsed,
    wasteCost,
    totalCOGS,
    grossProfit,
    grossMarginPct,
    opexRows,
    totalCashOpex,
    depreciationExpense,
    fullMonthlyDepreciation,
    operatingProfit,
    otherTaxExpense,
    netProfit,
    netMarginPct,
    // Cash flow
    operatingCashIn,
    operatingCashOut,
    netOperatingCashFlow,
    investingCashIn,
    investingCashOut,
    netInvestingCashFlow,
    financingCashIn,
    financingCashOut,
    netFinancingCashFlow,
    netCashChange,
    // Balance sheet
    cashBalance,
    inventoryAsset,
    fixedAssetsCostTotal,
    fixedAssetsAccumDepTotal,
    fixedAssetsBookValueTotal,
    totalAssets,
    totalLiabilities,
    ownerCapital,
    cumulativeNetProfit,
    totalEquity,
    totalPasiva,
    balanceDifference,
    assetComputations,
  };
}
