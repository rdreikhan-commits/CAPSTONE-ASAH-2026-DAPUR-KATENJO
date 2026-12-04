import { formatGram, formatRupiah, getEtalaseRemainingQty, getEtalaseRemainingValue, getRemainingGram } from './accounting';
import type { AppState, PeriodFilter } from '../types';
import type { computeFinancialStatements } from './accounting';

type FinancialReport = ReturnType<typeof computeFinancialStatements>;

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  today: 'Hari Ini',
  week: 'Mingguan',
  month: 'Bulanan',
  year: 'Tahunan',
  all: 'Semua Periode',
};

function escXml(val: string | number): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formalDateLabel() {
  return new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

type ExcelRowKind = 'title' | 'subtitle' | 'head' | 'normal' | 'indent' | 'subtotal' | 'total' | 'spacer';

interface ExcelRowSpec {
  kind: ExcelRowKind;
  cells: Array<string | number>;
}

export function buildExcelWorkbookXml(
  state: AppState,
  fin: FinancialReport,
  period: PeriodFilter
): string {
  const pLabel = PERIOD_LABELS[period] || period;

  const opexByCat: Record<string, number> = {};
  for (const r of fin.opexRows) {
    opexByCat[r.category] = (opexByCat[r.category] || 0) + r.amount;
  }

  const renderSheet = (name: string, colWidths: number[], rows: ExcelRowSpec[]) => {
    const safeName = name.slice(0, 31);
    const colsXml = colWidths.map((w) => `<Column ss:AutoFitWidth="0" ss:Width="${w}"/>`).join('');
    const rowsXml = rows
      .map((row) => {
        if (row.kind === 'spacer') {
          return '<Row ss:Height="10"></Row>';
        }
        const heightAttr =
          row.kind === 'title'
            ? ' ss:Height="24"'
            : row.kind === 'head'
            ? ' ss:Height="22"'
            : row.kind === 'total'
            ? ' ss:Height="21"'
            : ' ss:Height="18"';

        const cellsXml = row.cells
          .map((cell) => {
            const isNum = typeof cell === 'number' && Number.isFinite(cell);
            let styleId = isNum ? 'sNum' : 'sText';
            if (row.kind === 'title') styleId = 'sTitle';
            else if (row.kind === 'subtitle') styleId = 'sSubtitle';
            else if (row.kind === 'head') styleId = isNum ? 'sTableHeadNum' : 'sTableHead';
            else if (row.kind === 'indent') styleId = isNum ? 'sNum' : 'sTextIndent';
            else if (row.kind === 'subtotal') styleId = isNum ? 'sSubtotalNum' : 'sSubtotal';
            else if (row.kind === 'total') styleId = isNum ? 'sTotalNum' : 'sTotal';

            return isNum
              ? `<Cell ss:StyleID="${styleId}"><Data ss:Type="Number">${Math.round(cell)}</Data></Cell>`
              : `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${escXml(cell)}</Data></Cell>`;
          })
          .join('');

        return `<Row${heightAttr}>${cellsXml}</Row>`;
      })
      .join('\n');

    return `<Worksheet ss:Name="${escXml(safeName)}"><Table>${colsXml}${rowsXml}</Table></Worksheet>`;
  };

  const labaRugiRows: ExcelRowSpec[] = [
    { kind: 'title', cells: [`${state.settings.name.toUpperCase()} — LAPORAN LABA RUGI`, '', ''] },
    { kind: 'subtitle', cells: [`Periode: ${pLabel} | Mata Uang: IDR (Rupiah)`, `Tanggal Cetak: ${formalDateLabel()}`, ''] },
    { kind: 'spacer', cells: [] },
    { kind: 'head', cells: ['Kode & Pos Akun', 'Keterangan', 'Nominal (IDR)'] },
    { kind: 'normal', cells: ['4100 · Penjualan Kotor', 'Transaksi POS & Mobile Self-Order', fin.grossRevenue] },
    { kind: 'indent', cells: ['4200 · Diskon Promo & Retur', 'Potongan voucher & retur penjualan', -(fin.promoDiscounts + fin.salesReturn)] },
    { kind: 'subtotal', cells: ['4000 · PENJUALAN BERSIH (NET SALES)', 'Pendapatan usaha bersih', fin.netRevenue] },
    { kind: 'normal', cells: ['5100 · HPP Bahan Terjual', 'Pemakaian bahan kafe (BOM) & porsi etalase resto', -fin.cogsUsed] },
    { kind: 'indent', cells: ['5200 · Beban Susut / Waste', 'Susut bahan baku & sisa etalase akhir shift', -fin.wasteCost] },
    { kind: 'subtotal', cells: ['5000 · TOTAL HARGA POKOK PENJUALAN (HPP)', 'Total beban pokok penjualan', -fin.totalCOGS] },
    { kind: 'subtotal', cells: ['LABA KOTOR (GROSS PROFIT)', `Gross Margin ${fin.grossMarginPct}%`, fin.grossProfit] },
    ...Object.entries(opexByCat).map(([cat, amt]) => ({
      kind: 'indent' as const,
      cells: [`6100 · ${cat}`, 'Beban operasional periode berjalan', -amt],
    })),
    { kind: 'indent', cells: ['6200 · Beban Penyusutan Aset Tetap', 'Depresiasi periodik aset tetap', -fin.depreciationExpense] },
    { kind: 'total', cells: ['LABA BERSIH USAHA (NET INCOME)', `Net Margin ${fin.netMarginPct}%`, fin.netProfit] },
  ];

  const neracaRows: ExcelRowSpec[] = [
    { kind: 'title', cells: [`${state.settings.name.toUpperCase()} — NERACA KEUANGAN (BALANCE SHEET)`, '', ''] },
    { kind: 'subtitle', cells: [`Periode: ${pLabel} | Mata Uang: IDR (Rupiah)`, `Status: ${fin.balanceDifference === 0 ? 'SEIMBANG' : 'SELISIH'}`, ''] },
    { kind: 'spacer', cells: [] },
    { kind: 'head', cells: ['Klasifikasi', 'Pos Akun Neraca', 'Saldo (IDR)'] },
    { kind: 'normal', cells: ['Aset Lancar', '1100 · Kas & Saldo Bank / QRIS', fin.cashBalance] },
    { kind: 'normal', cells: ['Aset Lancar', '1210 · Persediaan Bahan Baku Mentah', fin.invSummary.totalRawAssetValue] },
    { kind: 'normal', cells: ['Aset Lancar', `1220 · Persediaan Etalase Matang (${fin.invSummary.totalEtalaseRemainQty} porsi)`, fin.invSummary.totalEtalaseAssetValue] },
    { kind: 'normal', cells: ['Aset Tetap', '1310 · Harga Perolehan Aset Tetap', fin.fixedAssetsCostTotal] },
    { kind: 'indent', cells: ['Aset Tetap', '1320 · Akumulasi Penyusutan Aset Tetap', -fin.fixedAssetsAccumDepTotal] },
    { kind: 'total', cells: ['TOTAL AKTIVA (ASSETS)', 'Jumlah keseluruhan aset perusahaan', fin.totalAssets] },
    { kind: 'spacer', cells: [] },
    { kind: 'normal', cells: ['Kewajiban', '2100 · Utang Usaha Supplier', fin.totalLiabilities] },
    { kind: 'normal', cells: ['Ekuitas', `3100 · Modal Pemilik (${state.settings.ownerName})`, fin.ownerCapital] },
    { kind: 'normal', cells: ['Ekuitas', '3200 · Laba Ditahan / Berjalan', fin.cumulativeNetProfit] },
    { kind: 'total', cells: ['TOTAL KEWAJIBAN & EKUITAS (PASIVA)', 'Jumlah kewajiban dan ekuitas', fin.totalPasiva] },
    { kind: 'subtotal', cells: ['REKONSILIASI NERACA', 'Selisih Aktiva - Pasiva (Harus 0)', fin.balanceDifference] },
  ];

  const arusKasRows: ExcelRowSpec[] = [
    { kind: 'title', cells: [`${state.settings.name.toUpperCase()} — LAPORAN ARUS KAS`, '', ''] },
    { kind: 'subtitle', cells: [`Periode: ${pLabel}`, `Tanggal Cetak: ${formalDateLabel()}`, ''] },
    { kind: 'spacer', cells: [] },
    { kind: 'head', cells: ['Aktivitas', 'Keterangan Arus Kas', 'Nominal (IDR)'] },
    { kind: 'normal', cells: ['Operasional', 'Penerimaan Kas Penjualan', fin.operatingCashIn] },
    { kind: 'indent', cells: ['Operasional', 'Pengeluaran Kas Belanja & Beban', -fin.operatingCashOut] },
    { kind: 'subtotal', cells: ['Operasional', 'Arus Kas Bersih Operasional', fin.netOperatingCashFlow] },
    { kind: 'normal', cells: ['Investasi', 'Penjualan Aset Tetap', fin.investingCashIn] },
    { kind: 'indent', cells: ['Investasi', 'Pembelian Aset Tetap', -fin.investingCashOut] },
    { kind: 'subtotal', cells: ['Investasi', 'Arus Kas Bersih Investasi', fin.netInvestingCashFlow] },
    { kind: 'normal', cells: ['Pendanaan', 'Setoran Modal / Pendanaan', fin.financingCashIn] },
    { kind: 'indent', cells: ['Pendanaan', 'Penarikan Modal / Prive', -fin.financingCashOut] },
    { kind: 'subtotal', cells: ['Pendanaan', 'Arus Kas Bersih Pendanaan', fin.netFinancingCashFlow] },
    { kind: 'normal', cells: ['Ringkasan', 'Perubahan Kas Bersih Periode Ini', fin.netCashChange] },
    { kind: 'total', cells: ['SALDO KAS AKHIR PERIODE', 'Posisi kas & setara kas akhir', fin.cashBalance] },
  ];

  const bukuKasRows: ExcelRowSpec[] = [
    { kind: 'title', cells: [`${state.settings.name.toUpperCase()} — BUKU KAS & MUTASI`, '', '', '', '', '', ''] },
    { kind: 'subtitle', cells: [`Periode: ${pLabel}`, `Total Entri: ${fin.ledger.length}`, '', '', '', '', ''] },
    { kind: 'spacer', cells: [] },
    { kind: 'head', cells: ['Waktu', 'Kelompok', 'Kategori', 'Keterangan', 'Metode', 'Tipe', 'Nominal (IDR)'] },
    ...fin.ledger.map((l) => ({
      kind: 'normal' as const,
      cells: [
        l.time,
        l.flowGroup,
        l.category,
        l.desc,
        l.method,
        l.type === 'INCOME' ? 'Masuk' : 'Keluar',
        l.type === 'INCOME' ? l.amount : -l.amount,
      ],
    })),
  ];

  const asetRows: ExcelRowSpec[] = [
    { kind: 'title', cells: [`${state.settings.name.toUpperCase()} — DAFTAR ASET TETAP & PENYUSUTAN`, '', '', '', '', '', '', '', ''] },
    { kind: 'subtitle', cells: [`Total Nilai Buku: ${formatRupiah(fin.fixedAssetsBookValueTotal)}`, '', '', '', '', '', '', '', ''] },
    { kind: 'spacer', cells: [] },
    { kind: 'head', cells: ['Kode', 'Nama Aset', 'Kategori', 'Metode', 'Harga Beli (IDR)', 'Residu (IDR)', 'Umur (Thn)', 'Susut/Bln (IDR)', 'Nilai Buku (IDR)'] },
    ...fin.assetComputations.map(({ asset, calc }) => ({
      kind: 'normal' as const,
      cells: [
        asset.code,
        asset.name,
        asset.category,
        asset.method === 'STRAIGHT_LINE' ? 'Garis Lurus' : 'Saldo Menurun Ganda',
        asset.cost,
        asset.residualValue,
        asset.usefulLifeYears,
        calc.currentPeriodMonthlyDep,
        calc.currentBookValue,
      ],
    })),
    {
      kind: 'total',
      cells: [
        'TOTAL',
        `${fin.assetComputations.length} Unit Aset Tetap`,
        '',
        '',
        fin.fixedAssetsCostTotal,
        '',
        '',
        fin.depreciationExpense,
        fin.fixedAssetsBookValueTotal,
      ],
    },
  ];

  const stokRows: ExcelRowSpec[] = [
    { kind: 'title', cells: [`${state.settings.name.toUpperCase()} — POSISI PERSEDIAAN BAHAN & ETALASE`, '', '', '', '', '', ''] },
    { kind: 'subtitle', cells: [`Total Bahan Baku: ${state.ingredients.length} SKU | Total Etalase: ${(state.etalase || []).length} Item`, '', '', '', '', '', ''] },
    { kind: 'spacer', cells: [] },
    { kind: 'head', cells: ['Unit', 'Kode', 'Nama Bahan / Etalase', 'Satuan', 'Sisa Aktual', 'Modal/Unit (IDR)', 'Nilai Aset (IDR)'] },
    ...state.ingredients.map((i) => {
      const rem = getRemainingGram(i);
      return {
        kind: 'normal' as const,
        cells: [
          i.unitType === 'RESTO' ? 'Resto (Bahan Mentah)' : 'Kafe (Bahan Baku)',
          i.code,
          i.name,
          i.unit,
          rem,
          i.costPerGram,
          rem * i.costPerGram,
        ],
      };
    }),
    ...(state.etalase || []).map((e) => ({
      kind: 'normal' as const,
      cells: [
        'Resto (Etalase Matang)',
        e.menuId,
        e.menuName,
        'porsi',
        getEtalaseRemainingQty(e),
        e.unitCostHPP,
        getEtalaseRemainingValue(e),
      ],
    })),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1E293B"/>
    </Style>
    <Style ss:ID="sTitle">
      <Font ss:FontName="Calibri" ss:Size="13" ss:Bold="1" ss:Color="#0F172A"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="sSubtitle">
      <Font ss:FontName="Calibri" ss:Size="9" ss:Italic="1" ss:Color="#475569"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="sTableHead">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F172A"/>
      </Borders>
    </Style>
    <Style ss:ID="sTableHeadNum">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F172A"/>
      </Borders>
    </Style>
    <Style ss:ID="sText">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1E293B"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="sTextIndent">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#475569"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:Indent="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="sNum">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1E293B"/>
      <NumberFormat ss:Format="#,##0;(#,##0);&quot;-&quot;"/>
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="sSubtotal">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
      </Borders>
    </Style>
    <Style ss:ID="sSubtotalNum">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0;(#,##0);&quot;-&quot;"/>
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
      </Borders>
    </Style>
    <Style ss:ID="sTotal">
      <Font ss:FontName="Calibri" ss:Size="10.5" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F172A"/>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#0F172A"/>
      </Borders>
    </Style>
    <Style ss:ID="sTotalNum">
      <Font ss:FontName="Calibri" ss:Size="10.5" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0;(#,##0);&quot;-&quot;"/>
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F172A"/>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#0F172A"/>
      </Borders>
    </Style>
  </Styles>
  ${renderSheet('Laba_Rugi', [250, 260, 140], labaRugiRows)}
  ${renderSheet('Neraca', [150, 310, 140], neracaRows)}
  ${renderSheet('Arus_Kas', [130, 290, 140], arusKasRows)}
  ${renderSheet('Buku_Kas', [95, 110, 130, 250, 90, 80, 120], bukuKasRows)}
  ${renderSheet('Aset_Penyusutan', [85, 190, 115, 130, 115, 100, 75, 110, 120], asetRows)}
  ${renderSheet('Stok_Bahan_Etalase', [145, 90, 220, 70, 95, 115, 125], stokRows)}
</Workbook>`;
}

export function exportExcelWorkbook(
  state: AppState,
  fin: FinancialReport,
  period: PeriodFilter
) {
  const xml = buildExcelWorkbookXml(state, fin, period);
  triggerDownload(
    new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' }),
    `Laporan_Keuangan_Dapoer_Katendjo_${period}_${dateStamp()}.xls`
  );
}

export function exportReportCSV(
  state: AppState,
  fin: FinancialReport,
  period: PeriodFilter,
  activeSubTab: 'laba_neraca' | 'arus_kas' | 'buku_kas' | 'aset'
) {
  const escCsv = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  let rows: Array<Array<string | number>> = [];

  if (activeSubTab === 'buku_kas') {
    rows = [
      ['Waktu', 'Kelompok', 'Kategori', 'Keterangan', 'Metode', 'Tipe', 'Nominal (IDR)'],
      ...fin.ledger.map((l) => [
        l.time,
        l.flowGroup,
        l.category,
        l.desc,
        l.method,
        l.type === 'INCOME' ? 'Masuk' : 'Keluar',
        l.type === 'INCOME' ? l.amount : -l.amount,
      ]),
    ];
  } else if (activeSubTab === 'aset') {
    rows = [
      ['Kode', 'Nama Aset', 'Kategori', 'Metode', 'Harga Perolehan', 'Residu', 'Susut/Bln', 'Nilai Buku'],
      ...fin.assetComputations.map(({ asset, calc }) => [
        asset.code,
        asset.name,
        asset.category,
        asset.method === 'STRAIGHT_LINE' ? 'Garis Lurus' : 'Saldo Menurun Ganda',
        asset.cost,
        asset.residualValue,
        Math.round(calc.currentPeriodMonthlyDep),
        Math.round(calc.currentBookValue),
      ]),
    ];
  } else if (activeSubTab === 'arus_kas') {
    rows = [
      ['Aktivitas', 'Pos', 'Nominal (IDR)'],
      ['Operasional', 'Kas Masuk', fin.operatingCashIn],
      ['Operasional', 'Kas Keluar', -fin.operatingCashOut],
      ['Operasional', 'Bersih Operasional', fin.netOperatingCashFlow],
      ['Investasi', 'Bersih Investasi', fin.netInvestingCashFlow],
      ['Pendanaan', 'Bersih Pendanaan', fin.netFinancingCashFlow],
      ['Total', 'Perubahan Kas Bersih', fin.netCashChange],
      ['Total', 'Saldo Kas Akhir', fin.cashBalance],
    ];
  } else {
    rows = [
      ['Laporan', 'Pos', 'Nilai (IDR)'],
      ['Laba Rugi', 'Penjualan Kotor', fin.grossRevenue],
      ['Laba Rugi', 'Diskon Promo & Retur', -(fin.promoDiscounts + fin.salesReturn)],
      ['Laba Rugi', 'Penjualan Bersih', fin.netRevenue],
      ['Laba Rugi', 'Total HPP', -fin.totalCOGS],
      ['Laba Rugi', 'Laba Kotor', fin.grossProfit],
      ['Laba Rugi', 'Total Beban & Penyusutan', -(fin.totalCashOpex + fin.depreciationExpense)],
      ['Laba Rugi', 'Laba Bersih', fin.netProfit],
      ['Neraca', 'Kas & Bank', fin.cashBalance],
      ['Neraca', 'Persediaan Bahan Mentah', fin.invSummary.totalRawAssetValue],
      ['Neraca', 'Persediaan Etalase Resto', fin.invSummary.totalEtalaseAssetValue],
      ['Neraca', 'Nilai Buku Aset Tetap', fin.fixedAssetsBookValueTotal],
      ['Neraca', 'Total Aktiva', fin.totalAssets],
      ['Neraca', 'Utang Usaha', fin.totalLiabilities],
      ['Neraca', 'Modal Pemilik', fin.ownerCapital],
      ['Neraca', 'Laba Berjalan', fin.cumulativeNetProfit],
      ['Neraca', 'Total Pasiva', fin.totalPasiva],
    ];
  }

  const csvContent = '\uFEFF' + rows.map((r) => r.map(escCsv).join(',')).join('\r\n');
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `Dapoer_Katendjo_${activeSubTab}_${period}_${dateStamp()}.csv`
  );
}

export function exportWordDocument(
  state: AppState,
  fin: FinancialReport,
  period: PeriodFilter
) {
  const pLabel = PERIOD_LABELS[period] || period;
  const opexByCat: Record<string, number> = {};
  for (const r of fin.opexRows) {
    opexByCat[r.category] = (opexByCat[r.category] || 0) + r.amount;
  }

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><title>Laporan Keuangan ${escXml(state.settings.name)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 10pt; line-height: 1.45; margin: 0; }
  .letterhead { border-bottom: 2.5pt solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
  .brand { font-size: 15pt; font-weight: 700; letter-spacing: 0.4px; color: #0f172a; margin: 0; }
  .subbrand { font-size: 8.5pt; color: #475569; margin: 2px 0 0; }
  .doc-title { font-size: 11.5pt; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 0.8px; margin: 10px 0 6px; }
  .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; background: #f8fafc; border: 1px solid #cbd5e1; }
  .meta-table td { padding: 5px 10px; font-size: 8.5pt; color: #334155; border: 1px solid #e2e8f0; }
  h2 { font-size: 10.5pt; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px; margin: 16px 0 6px; border-bottom: 1pt solid #0f172a; padding-bottom: 3px; }
  table.stmt { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  table.stmt th { background: #0f172a; color: #ffffff; font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; padding: 6px 10px; text-align: left; }
  table.stmt th.num { text-align: right; }
  table.stmt td { padding: 5.5px 10px; font-size: 9.5pt; border-bottom: 1px solid #e2e8f0; color: #1e293b; }
  table.stmt td.indent { padding-left: 24px; color: #475569; }
  table.stmt td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.stmt tr.subtotal td { background: #f8fafc; font-weight: 700; color: #0f172a; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8; }
  table.stmt tr.grandtotal td { background: #f1f5f9; font-weight: 700; color: #0f172a; border-top: 1.5px solid #0f172a; border-bottom: 3px double #0f172a; }
  .sig-table { width: 100%; border-collapse: collapse; margin-top: 26px; }
  .sig-table td { width: 50%; text-align: center; font-size: 9pt; color: #334155; vertical-align: top; }
  .sig-space { height: 52px; }
  .sig-name { font-weight: 700; color: #0f172a; text-decoration: underline; }
  .footer-note { margin-top: 18px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 8pt; color: #64748b; text-align: center; }
</style></head>
<body>
  <div class="letterhead">
    <p class="brand">${escXml(state.settings.name.toUpperCase())} — RESTO &amp; CAFE</p>
    <p class="subbrand">${escXml(state.settings.address)} &bull; Telp/WA: ${escXml(state.settings.whatsapp)}</p>
  </div>

  <div class="doc-title">Laporan Keuangan Konsolidasi</div>
  <table class="meta-table">
    <tr>
      <td><strong>Periode Laporan:</strong> ${escXml(pLabel)}</td>
      <td><strong>Mata Uang:</strong> IDR (Rupiah Indonesia)</td>
    </tr>
    <tr>
      <td><strong>Tanggal Terbit:</strong> ${escXml(formalDateLabel())}</td>
      <td><strong>Status Neraca:</strong> ${fin.balanceDifference === 0 ? 'SEIMBANG (Selisih Rp 0)' : `Selisih ${formatRupiah(fin.balanceDifference)}`}</td>
    </tr>
  </table>

  <h2>I. Laporan Laba Rugi (Income Statement)</h2>
  <table class="stmt">
    <tr><th>Pos Akun</th><th class="num">Nominal (IDR)</th></tr>
    <tr><td>4100 &middot; Penjualan Kotor (POS &amp; Mobile Self-Order)</td><td class="num">${formatRupiah(fin.grossRevenue)}</td></tr>
    <tr><td class="indent">4200 &middot; Diskon Promo &amp; Retur Penjualan</td><td class="num">(${formatRupiah(fin.promoDiscounts + fin.salesReturn)})</td></tr>
    <tr class="subtotal"><td>4000 &middot; Penjualan Bersih (Net Sales)</td><td class="num">${formatRupiah(fin.netRevenue)}</td></tr>
    <tr><td class="indent">5100 &middot; HPP Pemakaian Bahan Terjual (${formatGram(fin.invSummary.totalUsedGram)})</td><td class="num">(${formatRupiah(fin.cogsUsed)})</td></tr>
    <tr><td class="indent">5200 &middot; Beban Susut Bahan &amp; Sisa Etalase (Waste)</td><td class="num">(${formatRupiah(fin.wasteCost)})</td></tr>
    <tr class="subtotal"><td>Laba Kotor (Gross Margin ${fin.grossMarginPct}%)</td><td class="num">${formatRupiah(fin.grossProfit)}</td></tr>
    ${Object.entries(opexByCat).map(([k, v]) => `<tr><td class="indent">6100 &middot; ${escXml(k)}</td><td class="num">(${formatRupiah(v)})</td></tr>`).join('')}
    <tr><td class="indent">6200 &middot; Beban Penyusutan Aset Tetap</td><td class="num">(${formatRupiah(fin.depreciationExpense)})</td></tr>
    <tr class="grandtotal"><td>Laba Bersih Usaha (Net Margin ${fin.netMarginPct}%)</td><td class="num">${formatRupiah(fin.netProfit)}</td></tr>
  </table>

  <h2>II. Neraca Keuangan (Balance Sheet)</h2>
  <table class="stmt">
    <tr><th>Pos Aktiva / Kewajiban &amp; Ekuitas</th><th class="num">Saldo (IDR)</th></tr>
    <tr><td>1100 &middot; Kas &amp; Saldo Bank / QRIS</td><td class="num">${formatRupiah(fin.cashBalance)}</td></tr>
    <tr><td>1210 &middot; Persediaan Bahan Baku Mentah</td><td class="num">${formatRupiah(fin.invSummary.totalRawAssetValue)}</td></tr>
    <tr><td>1220 &middot; Persediaan Etalase Matang (${fin.invSummary.totalEtalaseRemainQty} porsi)</td><td class="num">${formatRupiah(fin.invSummary.totalEtalaseAssetValue)}</td></tr>
    <tr><td>1300 &middot; Nilai Buku Aset Tetap (Net)</td><td class="num">${formatRupiah(fin.fixedAssetsBookValueTotal)}</td></tr>
    <tr class="grandtotal"><td>Total Aktiva (Assets)</td><td class="num">${formatRupiah(fin.totalAssets)}</td></tr>
    <tr><td>2100 &middot; Utang Usaha Supplier</td><td class="num">${formatRupiah(fin.totalLiabilities)}</td></tr>
    <tr><td>3100 &middot; Modal Pemilik (${escXml(state.settings.ownerName)})</td><td class="num">${formatRupiah(fin.ownerCapital)}</td></tr>
    <tr><td>3200 &middot; Laba Ditahan / Berjalan</td><td class="num">${formatRupiah(fin.cumulativeNetProfit)}</td></tr>
    <tr class="grandtotal"><td>Total Kewajiban &amp; Ekuitas (Pasiva)</td><td class="num">${formatRupiah(fin.totalPasiva)}</td></tr>
  </table>

  <h2>III. Ringkasan Arus Kas (Cash Flow Statement)</h2>
  <table class="stmt">
    <tr><th>Aktivitas Arus Kas</th><th class="num">Nominal (IDR)</th></tr>
    <tr><td>Arus Kas Bersih Aktivitas Operasional</td><td class="num">${formatRupiah(fin.netOperatingCashFlow)}</td></tr>
    <tr><td>Arus Kas Bersih Aktivitas Investasi Aset</td><td class="num">${formatRupiah(fin.netInvestingCashFlow)}</td></tr>
    <tr><td>Arus Kas Bersih Aktivitas Pendanaan</td><td class="num">${formatRupiah(fin.netFinancingCashFlow)}</td></tr>
    <tr class="grandtotal"><td>Saldo Kas &amp; Setara Kas Akhir Periode</td><td class="num">${formatRupiah(fin.cashBalance)}</td></tr>
  </table>

  <table class="sig-table">
    <tr>
      <td>
        <div>Disiapkan Oleh,</div>
        <div class="sig-space"></div>
        <div class="sig-name">Admin Keuangan</div>
        <div>${escXml(state.settings.name)}</div>
      </td>
      <td>
        <div>Disetujui Oleh,</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escXml(state.settings.ownerName)}</div>
        <div>Pemilik / Direktur</div>
      </td>
    </tr>
  </table>

  <div class="footer-note">
    Dokumen ini diterbitkan secara elektronik oleh Sistem Akuntansi Terpadu ${escXml(state.settings.name)} pada ${escXml(formalDateLabel())}.
  </div>
</body>
</html>`;

  triggerDownload(
    new Blob(['\uFEFF', html], { type: 'application/msword;charset=utf-8' }),
    `Laporan_Keuangan_Dapoer_Katendjo_${period}_${dateStamp()}.doc`
  );
}

export function exportReportJPG(
  state: AppState,
  fin: FinancialReport,
  period: PeriodFilter
) {
  const pLabel = PERIOD_LABELS[period] || period;
  const W = 1240;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const M = 56; // Page margin
  const contentW = W - M * 2;

  // Clean White Paper Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Subtle Bank Header Top Accent
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, 10, W, 3);

  // Letterhead
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px Inter, Arial, sans-serif';
  ctx.fillText(state.settings.name.toUpperCase(), M, 68);
  ctx.fillStyle = '#475569';
  ctx.font = '500 14px Inter, Arial, sans-serif';
  ctx.fillText(`${state.settings.address}  •  Telp/WA: ${state.settings.whatsapp}`, M, 94);

  // Right-aligned Statement Metadata
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 17px Inter, Arial, sans-serif';
  ctx.fillText('LAPORAN KEUANGAN KONSOLIDASI', W - M, 64);
  ctx.fillStyle = '#475569';
  ctx.font = '500 13.5px Inter, Arial, sans-serif';
  ctx.fillText(`Periode: ${pLabel}  |  Mata Uang: IDR (Rupiah)`, W - M, 88);
  ctx.fillStyle = fin.balanceDifference === 0 ? '#065f46' : '#b91c1c';
  ctx.font = 'bold 13px Inter, Arial, sans-serif';
  ctx.fillText(
    `Tanggal: ${formalDateLabel()}  •  Status: ${fin.balanceDifference === 0 ? 'SEIMBANG' : 'SELISIH'}`,
    W - M,
    110
  );
  ctx.textAlign = 'left';

  // Double Rule below Letterhead
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(M, 128, contentW, 2);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(M, 133, contentW, 1);

  // 4-Column Executive Highlights Strip (clean bordered table look)
  const kpiY = 154;
  const kpiH = 82;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(M, kpiY, contentW, kpiH);

  const kpis = [
    { label: 'PENJUALAN BERSIH', val: formatRupiah(fin.netRevenue), sub: `Kotor ${formatRupiah(fin.grossRevenue)}` },
    { label: 'LABA KOTOR', val: formatRupiah(fin.grossProfit), sub: `Gross Margin ${fin.grossMarginPct}%` },
    { label: 'LABA BERSIH USAHA', val: formatRupiah(fin.netProfit), sub: `Net Margin ${fin.netMarginPct}%` },
    { label: 'TOTAL AKTIVA = PASIVA', val: formatRupiah(fin.totalAssets), sub: `Selisih ${formatRupiah(fin.balanceDifference)}` },
  ];
  const kpiColW = contentW / 4;
  kpis.forEach((k, idx) => {
    const x = M + idx * kpiColW;
    if (idx > 0) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x, kpiY + 12, 1, kpiH - 24);
    }
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 11.5px Inter, Arial, sans-serif';
    ctx.fillText(k.label, x + 18, kpiY + 26);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(k.val, x + 18, kpiY + 52);
    ctx.fillStyle = '#475569';
    ctx.font = '500 11.5px Inter, Arial, sans-serif';
    ctx.fillText(k.sub, x + 18, kpiY + 71);
  });

  type BankRow = {
    label: string;
    val: string;
    indent?: boolean;
    subtotal?: boolean;
    total?: boolean;
  };

  const drawBankTable = (
    x: number,
    y: number,
    w: number,
    sectionTitle: string,
    rows: BankRow[]
  ): number => {
    // Section Header
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px Inter, Arial, sans-serif';
    ctx.fillText(sectionTitle, x, y);

    // Table Header Bar
    const headY = y + 12;
    const headH = 32;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, headY, w, headH);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Inter, Arial, sans-serif';
    ctx.fillText('POS / KETERANGAN AKUN', x + 14, headY + 20);
    ctx.textAlign = 'right';
    ctx.fillText('NOMINAL (IDR)', x + w - 14, headY + 20);
    ctx.textAlign = 'left';

    let cy = headY + headH;
    const rowH = 34;

    for (const r of rows) {
      if (r.total) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(x, cy, w, rowH + 2);
      } else if (r.subtotal) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x, cy, w, rowH);
      }

      const textX = x + (r.indent ? 28 : 14);
      ctx.fillStyle = r.total || r.subtotal ? '#0f172a' : r.indent ? '#475569' : '#1e293b';
      ctx.font = `${r.total || r.subtotal ? 'bold' : '500'} 13.5px Inter, Arial, sans-serif`;
      ctx.fillText(r.label, textX, cy + 22);

      ctx.textAlign = 'right';
      ctx.fillText(r.val, x + w - 14, cy + 22);
      ctx.textAlign = 'left';

      if (r.total) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x, cy, w, 1);
        ctx.fillRect(x, cy + rowH - 2, w, 1.2);
        ctx.fillRect(x, cy + rowH + 1, w, 1.2);
        cy += rowH + 2;
      } else if (r.subtotal) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x, cy, w, 1);
        ctx.fillRect(x, cy + rowH - 1, w, 1);
        cy += rowH;
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x, cy + rowH - 1, w, 1);
        cy += rowH;
      }
    }
    return cy;
  };

  const colGap = 28;
  const colW = (contentW - colGap) / 2;

  const endLeft = drawBankTable(M, 276, colW, 'I. LAPORAN LABA RUGI (INCOME STATEMENT)', [
    { label: '4100 · Penjualan Kotor (POS & Mobile)', val: formatRupiah(fin.grossRevenue) },
    { label: '4200 · Diskon Promo & Retur', val: `(${formatRupiah(fin.promoDiscounts + fin.salesReturn)})`, indent: true },
    { label: '4000 · Penjualan Bersih', val: formatRupiah(fin.netRevenue), subtotal: true },
    { label: '5100 · HPP Bahan Terjual', val: `(${formatRupiah(fin.cogsUsed)})`, indent: true },
    { label: '5200 · Beban Susut / Waste', val: `(${formatRupiah(fin.wasteCost)})`, indent: true },
    { label: '5000 · Total HPP', val: `(${formatRupiah(fin.totalCOGS)})`, subtotal: true },
    { label: `Laba Kotor (Margin ${fin.grossMarginPct}%)`, val: formatRupiah(fin.grossProfit), subtotal: true },
    { label: '6100 · Beban Operasional Kas', val: `(${formatRupiah(fin.totalCashOpex)})`, indent: true },
    { label: '6200 · Beban Penyusutan Aset Tetap', val: `(${formatRupiah(fin.depreciationExpense)})`, indent: true },
    { label: `LABA BERSIH (Margin ${fin.netMarginPct}%)`, val: formatRupiah(fin.netProfit), total: true },
  ]);

  const endRight = drawBankTable(M + colW + colGap, 276, colW, 'II. NERACA KEUANGAN (BALANCE SHEET)', [
    { label: '1100 · Kas & Saldo Bank / QRIS', val: formatRupiah(fin.cashBalance) },
    { label: '1210 · Persediaan Bahan Baku', val: formatRupiah(fin.invSummary.totalRawAssetValue) },
    { label: `1220 · Persediaan Etalase (${fin.invSummary.totalEtalaseRemainQty} porsi)`, val: formatRupiah(fin.invSummary.totalEtalaseAssetValue) },
    { label: '1310 · Harga Perolehan Aset Tetap', val: formatRupiah(fin.fixedAssetsCostTotal) },
    { label: '1320 · Akumulasi Penyusutan', val: `(${formatRupiah(fin.fixedAssetsAccumDepTotal)})`, indent: true },
    { label: 'TOTAL AKTIVA (ASSETS)', val: formatRupiah(fin.totalAssets), total: true },
    { label: '2100 · Utang Usaha Supplier', val: formatRupiah(fin.totalLiabilities) },
    { label: '3100 · Modal Pemilik', val: formatRupiah(fin.ownerCapital) },
    { label: '3200 · Laba Ditahan / Berjalan', val: formatRupiah(fin.cumulativeNetProfit) },
    { label: 'TOTAL PASIVA (KEWAJIBAN & EKUITAS)', val: formatRupiah(fin.totalPasiva), total: true },
  ]);

  const cashFlowY = Math.max(endLeft, endRight) + 42;
  const endCash = drawBankTable(M, cashFlowY, contentW, 'III. RINGKASAN ARUS KAS (CASH FLOW STATEMENT)', [
    { label: 'Arus Kas Bersih Aktivitas Operasional (Penerimaan Penjualan - Beban & Belanja)', val: formatRupiah(fin.netOperatingCashFlow) },
    { label: 'Arus Kas Bersih Aktivitas Investasi (Pembelian / Pelepasan Aset Tetap)', val: formatRupiah(fin.netInvestingCashFlow) },
    { label: 'Arus Kas Bersih Aktivitas Pendanaan (Setoran / Penarikan Modal)', val: formatRupiah(fin.netFinancingCashFlow) },
    { label: 'SALDO KAS & SETARA KAS AKHIR PERIODE', val: formatRupiah(fin.cashBalance), total: true },
  ]);

  // Signature / Verification Block
  const sigY = Math.max(endCash + 56, 1280);
  ctx.fillStyle = '#475569';
  ctx.font = '500 13px Inter, Arial, sans-serif';
  ctx.fillText('Disiapkan Oleh,', M + 40, sigY);
  ctx.fillText('Disetujui Oleh,', W - M - 240, sigY);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.fillText('Admin Keuangan', M + 40, sigY + 78);
  ctx.fillText(state.settings.ownerName, W - M - 240, sigY + 78);

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(M + 40, sigY + 84, 180, 1);
  ctx.fillRect(W - M - 240, sigY + 84, 180, 1);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, Arial, sans-serif';
  ctx.fillText(state.settings.name, M + 40, sigY + 102);
  ctx.fillText('Pemilik / Direktur', W - M - 240, sigY + 102);

  // Clean Footer
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(M, H - 56, contentW, 1);
  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, Arial, sans-serif';
  ctx.fillText(
    `Dokumen Resmi Elektronik • Sistem Akuntansi Terpadu ${state.settings.name} • Dicetak ${formalDateLabel()}`,
    M,
    H - 32
  );

  canvas.toBlob(
    (blob) => {
      if (blob) {
        triggerDownload(blob, `Laporan_Keuangan_Dapoer_Katendjo_${period}_${dateStamp()}.jpg`);
      }
    },
    'image/jpeg',
    0.96
  );
}
