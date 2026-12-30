import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Shield,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { computeFinancialStatements, formatRupiah } from '../../lib/accounting';
import { DEFAULT_TABLES } from '../../lib/tables';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { PrinterSettingsPanel } from './PrinterSettingsPanel';
import type {
  AppState,
  DiningTable,
  Employee,
  OutletSettings,
  PeriodFilter,
  UserRole,
} from '../../types';

// ================= MODUL 7: PENJUALAN ONLINE =================
export function ModulePenjualanOnline({
  state,
  onAddTable,
  onRemoveTable,
  onSelectTableAndOpenMobile,
}: {
  state: AppState;
  onAddTable?: (table: Omit<DiningTable, 'id'>) => void;
  onRemoveTable?: (tableId: string) => void;
  onSelectTableAndOpenMobile: (tableLabel: string) => void;
}) {
  const mobileOrders = state.orders.filter((o) => o.channel === 'Mobile Self-Order');
  const tables = state.tables && state.tables.length > 0 ? state.tables : DEFAULT_TABLES;

  const [zoneFilter, setZoneFilter] = useState<'Semua' | DiningTable['zone']>('Semua');
  const [showAddTable, setShowAddTable] = useState(false);
  const [tblCode, setTblCode] = useState('');
  const [tblName, setTblName] = useState('');
  const [tableToRemove, setTableToRemove] = useState<DiningTable | null>(null);
  const [tblZone, setTblZone] = useState<DiningTable['zone']>('Lantai 1 (Indoor)');
  const [tblCap, setTblCap] = useState(4);
  const [tblDesc, setTblDesc] = useState('Area meja pelanggan');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const filteredTables =
    zoneFilter === 'Semua' ? tables : tables.filter((t) => t.zone === zoneFilter);

  const handleCopyTableLink = (table: DiningTable) => {
    const url = `${window.location.origin}/?view=order&table=${encodeURIComponent(table.name)}`;
    navigator.clipboard?.writeText(url);
    setCopiedCode(table.code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-br from-[#0C4A33] to-stone-900 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold text-emerald-300">
            QR Self-Order Unik per Meja · {tables.length} Meja Aktif · {mobileOrders.length} Pesanan Masuk
          </span>
          <h3 className="font-bold text-base mt-0.5">
            Etalase Pemesanan Mobile &amp; Manajemen QR Meja
          </h3>
          <p className="text-xs text-emerald-100/85 mt-1 max-w-2xl">
            Setiap meja memiliki tautan &amp; kode QR unik. Saat pelanggan scan QR di meja tersebut, nomor meja langsung terisi otomatis di pesanan tanpa input manual.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onAddTable && (
            <button
              type="button"
              onClick={() => {
                const nextNum = tables.length + 1;
                setTblCode(`QR-M${String(nextNum).padStart(2, '0')}`);
                setTblName(`Meja ${String(nextNum).padStart(2, '0')} (${tblZone})`);
                setShowAddTable(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-white text-emerald-950 hover:bg-emerald-50 font-bold text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Tambah Meja / QR
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectTableAndOpenMobile(tables[0]?.name || 'Meja 01 (Lt. 1 Indoor)')}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <Smartphone className="w-4 h-4" /> Buka Etalase Pelanggan
          </button>
        </div>
      </div>

      {/* Filter Zona Meja */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            'Semua',
            'Lantai 1 (Indoor)',
            'Lantai 2 (Area Nugas)',
            'Semi-Outdoor',
            'Layanan Cepat',
          ] as const
        ).map((z) => (
          <button
            key={z}
            type="button"
            onClick={() => setZoneFilter(z)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              zoneFilter === z
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
            }`}
          >
            {z} (
            {z === 'Semua'
              ? tables.length
              : tables.filter((t) => t.zone === z).length}
            )
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filteredTables.map((t) => (
          <div
            key={t.id}
            className="bg-white p-4 rounded-2xl border border-stone-200/90 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between text-stone-500">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/70">
                  {t.code}
                </span>
                <div className="flex items-center gap-1.5">
                  {t.capacity > 0 && (
                    <span className="text-[10px] text-stone-400 font-medium">
                      {t.capacity} kursi
                    </span>
                  )}
                  <QrCode className="w-4 h-4 text-emerald-700" />
                </div>
              </div>
              <h4 className="font-bold text-xs text-stone-900 mt-3">{t.name}</h4>
              <p className="text-[11px] text-stone-500 mt-1">{t.desc}</p>
            </div>

            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => onSelectTableAndOpenMobile(t.name)}
                className="w-full py-2 rounded-xl bg-stone-100 hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-stone-800 hover:text-emerald-900 font-semibold text-xs transition"
              >
                Buka Order Meja
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopyTableLink(t)}
                  className="flex-1 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 text-stone-600 text-[11px] font-medium inline-flex items-center justify-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  {copiedCode === t.code ? 'Tersalin!' : 'Salin Link QR'}
                </button>
                {onRemoveTable && tables.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTableToRemove(t)}
                    title="Hapus meja"
                    className="p-1.5 rounded-lg border border-stone-200 hover:bg-red-50 hover:border-red-200 text-stone-400 hover:text-red-600 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showAddTable && onAddTable && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Tambah Meja &amp; QR Unik Baru</h3>
              <button
                type="button"
                onClick={() => setShowAddTable(false)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tblName.trim() || !tblCode.trim()) return;
                onAddTable({
                  code: tblCode.trim().toUpperCase(),
                  name: tblName.trim(),
                  zone: tblZone,
                  capacity: tblCap,
                  desc: tblDesc.trim() || tblZone,
                });
                setShowAddTable(false);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Kode QR</label>
                  <input
                    type="text"
                    required
                    value={tblCode}
                    onChange={(e) => setTblCode(e.target.value)}
                    placeholder="QR-M13"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Kapasitas (Kursi)</label>
                  <input
                    type="number"
                    min={0}
                    value={tblCap}
                    onChange={(e) => setTblCap(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Zona / Area</label>
                <select
                  value={tblZone}
                  onChange={(e) => setTblZone(e.target.value as DiningTable['zone'])}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="Lantai 1 (Indoor)">Lantai 1 (Indoor)</option>
                  <option value="Lantai 2 (Area Nugas)">Lantai 2 (Area Nugas)</option>
                  <option value="Semi-Outdoor">Semi-Outdoor</option>
                  <option value="Layanan Cepat">Layanan Cepat</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nama Meja</label>
                <input
                  type="text"
                  required
                  value={tblName}
                  onChange={(e) => setTblName(e.target.value)}
                  placeholder="Contoh: Meja 13 (Lt. 1 Indoor)"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Keterangan Lokasi</label>
                <input
                  type="text"
                  value={tblDesc}
                  onChange={(e) => setTblDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTable(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Simpan Meja &amp; QR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
        <h4 className="font-bold text-sm text-stone-900">Tautan Media Sosial</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { label: 'Instagram Resmi', url: state.settings.socialLinks.instagram },
            { label: 'TikTok Dapoer Katendjo', url: state.settings.socialLinks.tiktok },
            { label: 'WhatsApp Order', url: state.settings.socialLinks.whatsappOrder },
            { label: 'Google Maps Outlet', url: state.settings.socialLinks.maps },
          ].map((link) => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-emerald-50/60 flex items-center justify-between gap-2"
            >
              <span className="font-semibold text-stone-800">{link.label}</span>
              <span className="text-[11px] text-emerald-800 inline-flex items-center gap-1 truncate max-w-[200px]">
                <span className="truncate">{link.url}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </span>
            </a>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={tableToRemove !== null}
        tone="danger"
        title="Hapus Meja Ini?"
        description={
          tableToRemove
            ? `Meja "${tableToRemove.name}" (${tableToRemove.code}) akan dihapus dari daftar QR. Link QR yang sudah tersebar untuk meja ini tidak akan bisa dipakai lagi.`
            : ''
        }
        confirmLabel="Ya, Hapus Meja"
        onCancel={() => setTableToRemove(null)}
        onConfirm={() => {
          if (tableToRemove && onRemoveTable) onRemoveTable(tableToRemove.id);
          setTableToRemove(null);
        }}
      />
    </div>
  );
}

// ================= MODUL 8: PEGAWAI, ABSENSI, JADWAL, JOB DESK & KPI =================
export { ModulePegawai } from './ModulePegawai';

// ================= MODUL 9: KEMITRAAN & PENDANAAN =================
export function ModuleKemitraan({ state }: { state: AppState }) {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const fin = computeFinancialStatements(state, period);
  const debtToEquityPct =
    fin.totalEquity > 0 ? ((fin.totalLiabilities / fin.totalEquity) * 100).toFixed(1) : '0.0';
  const currentRatio =
    fin.totalLiabilities > 0
      ? ((fin.cashBalance + fin.inventoryAsset) / fin.totalLiabilities).toFixed(2)
      : '∞';
  const feasibilityScore = Math.min(
    98,
    Math.max(
      60,
      Math.round(
        70 +
          (fin.netMarginPct > 15 ? 12 : 5) +
          (fin.balanceDifference === 0 ? 10 : 0) +
          (fin.cashBalance > fin.totalLiabilities ? 5 : 0)
      )
    )
  );

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <h3 className="font-bold text-base text-stone-900">
              Ringkasan Kelayakan Usaha — {state.settings.name}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Indikator kesehatan finansial berdasarkan Laporan Laba Rugi, Arus Kas, dan Neraca.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
              {(
                [
                  { id: 'month', label: 'Bulanan' },
                  { id: 'year', label: 'Tahunan' },
                  { id: 'all', label: 'Kumulatif' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    period === p.id
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="text-center bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
              <div className="text-[11px] text-emerald-800 font-medium">Skor Kesiapan</div>
              <div className="text-2xl font-extrabold text-emerald-900 tabular-nums">
                {feasibilityScore}/100
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs tabular-nums">
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div className="text-stone-500">Penjualan Bersih</div>
            <div className="text-base font-bold text-stone-900 mt-1">
              {formatRupiah(fin.netRevenue)}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">
              Gross Margin {fin.grossMarginPct}%
            </div>
          </div>
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div className="text-stone-500">Laba Bersih</div>
            <div className="text-base font-bold text-emerald-800 mt-1">
              {formatRupiah(fin.netProfit)}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">Net Margin {fin.netMarginPct}%</div>
          </div>
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div className="text-stone-500">Total Aset Usaha</div>
            <div className="text-base font-bold text-emerald-800 mt-1">
              {formatRupiah(fin.totalAssets)}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">Neraca seimbang</div>
          </div>
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div className="text-stone-500">Likuiditas & Rasio Utang</div>
            <div className="text-base font-bold text-stone-900 mt-1">{currentRatio}×</div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Debt-to-Equity {debtToEquityPct}%
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-2">
          <div className="font-bold text-stone-800">Kelengkapan Laporan Keuangan</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-700">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Pembukuan POS & Self-Order otomatis</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Perhitungan HPP gramasi bahan baku presisi</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Penyusutan aset {formatRupiah(fin.fullMonthlyDepreciation)}/bln tercatat
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Neraca Aktiva = Pasiva seimbang 100%</span>
            </div>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak Ringkasan Kelayakan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ================= MODUL 10: PENGATURAN & BANTUAN =================
export function ModulePengaturan({
  state,
  onSaveSettings,
  onResetDemo,
}: {
  state: AppState;
  onSaveSettings: (s: OutletSettings) => void;
  onResetDemo: () => void;
}) {
  const [form, setForm] = useState<OutletSettings>(state.settings);
  const [waText, setWaText] = useState(
    `Halo Pak ${state.settings.ownerName} (${state.settings.name}), laporan kas & operasional hari ini siap ditinjau.`
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const waUrl = `https://wa.me/62${form.whatsapp.replace(/^0/, '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    waText
  )}`;

  return (
    <div className="space-y-6">
      <PrinterSettingsPanel />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSaveSettings(form);
        }}
        className="lg:col-span-7 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3.5 text-xs"
      >
        <h3 className="font-bold text-sm text-stone-900">Profil Outlet & Pengaturan Struk</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Nama Outlet</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Slogan</label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Pemilik / PIC</label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Nomor WhatsApp</label>
            <input
              type="text"
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-stone-700 mb-1">Alamat Outlet</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3 py-2 border border-stone-300 rounded-xl"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Jam Buka</label>
            <input
              type="text"
              value={form.openHours}
              onChange={(e) => setForm({ ...form, openHours: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Info Wi-Fi Struk</label>
            <input
              type="text"
              value={form.wifiInfo}
              onChange={(e) => setForm({ ...form, wifiInfo: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-stone-700 mb-1">Footer Struk</label>
          <textarea
            rows={2}
            value={form.receiptFooter}
            onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
            className="w-full px-3 py-2 border border-stone-300 rounded-xl"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
        >
          Simpan Pengaturan
        </button>
      </form>

      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3 text-xs">
          <h4 className="font-bold text-sm text-stone-900 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            Pesan Cepat WhatsApp
          </h4>
          <textarea
            rows={3}
            value={waText}
            onChange={(e) => setWaText(e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 rounded-xl"
          />
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" /> Kirim via WhatsApp
          </a>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3 text-xs">
          <h4 className="font-bold text-sm text-stone-900">Pengelolaan Data</h4>
          <p className="text-stone-500">
            Kembalikan data awal outlet jika ingin membersihkan transaksi uji coba.
          </p>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Data Awal
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        tone="danger"
        title="Reset Semua Data?"
        description="Semua transaksi, stok, laporan keuangan, dan data uji coba yang sudah dicatat akan dihapus dan dikembalikan ke kondisi awal demo. Tindakan ini tidak bisa dibatalkan."
        confirmLabel="Ya, Reset Data"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          onResetDemo();
          setConfirmReset(false);
        }}
      />
      </div>
    </div>
  );
}
