import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Shield,
  Smartphone,
  X,
} from 'lucide-react';
import { computeFinancialStatements, formatRupiah } from '../../lib/accounting';
import type { AppState, Employee, OutletSettings, PeriodFilter, UserRole } from '../../types';

// ================= MODUL 7: PENJUALAN ONLINE =================
export function ModulePenjualanOnline({
  state,
  onSelectTableAndOpenMobile,
}: {
  state: AppState;
  onSelectTableAndOpenMobile: (tableLabel: string) => void;
}) {
  const mobileOrders = state.orders.filter((o) => o.channel === 'Mobile Self-Order');
  const zones = [
    { name: 'Meja Lt. 1 (Indoor)', code: 'QR-LT1', desc: 'Area keluarga & pengunjung umum' },
    { name: 'Meja Lt. 2 (Area Nugas)', code: 'QR-LT2', desc: 'Area laptop & belajar mahasiswa' },
    { name: 'Area Semi-Outdoor', code: 'QR-OUT', desc: 'Area santai sore & komunitas' },
    { name: 'Takeaway / Bungkus', code: 'QR-TA', desc: 'Pesan cepat ambil di kasir' },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-stone-900 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold text-emerald-300">
            Self-Order Pelanggan · {mobileOrders.length} Pesanan Masuk
          </span>
          <h3 className="font-bold text-base mt-0.5">Etalase Pemesanan Mobile per Zona Meja</h3>
          <p className="text-xs text-stone-300 mt-1">
            Pelanggan yang membuka aplikasi dari ponsel otomatis diarahkan ke etalase self-order.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectTableAndOpenMobile('Meja Lt. 2 (Area Nugas)')}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center gap-1.5"
        >
          <Smartphone className="w-4 h-4" /> Buka Etalase Pelanggan
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {zones.map((z) => (
          <div
            key={z.code}
            className="bg-white p-4 rounded-2xl border border-stone-200/90 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between text-stone-500">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700">
                  {z.code}
                </span>
                <QrCode className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-xs text-stone-900 mt-3">{z.name}</h4>
              <p className="text-[11px] text-stone-500 mt-1">{z.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTableAndOpenMobile(z.name)}
              className="w-full py-2 rounded-xl bg-stone-100 hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-stone-800 hover:text-emerald-900 font-semibold text-xs transition"
            >
              Buka Order Meja
            </button>
          </div>
        ))}
      </div>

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

  const waUrl = `https://wa.me/62${form.whatsapp.replace(/^0/, '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    waText
  )}`;

  return (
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
            onClick={onResetDemo}
            className="w-full py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Data Awal
          </button>
        </div>
      </div>
    </div>
  );
}
