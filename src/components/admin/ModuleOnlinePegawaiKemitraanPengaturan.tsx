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
          <span className="text-[11px] font-semibold text-amber-300">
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
          className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs inline-flex items-center gap-1.5"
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
              className="w-full py-2 rounded-xl bg-stone-100 hover:bg-amber-50 border border-stone-200 hover:border-amber-300 text-stone-800 hover:text-amber-900 font-semibold text-xs transition"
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
              className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-amber-50/60 flex items-center justify-between gap-2"
            >
              <span className="font-semibold text-stone-800">{link.label}</span>
              <span className="text-[11px] text-amber-800 inline-flex items-center gap-1 truncate max-w-[200px]">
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

// ================= MODUL 8: PEGAWAI & KONTROL AKSES =================
export function ModulePegawai({
  state,
  activeRole,
  onSwitchRole,
  onAddEmployee,
  onToggleEmployeeStatus,
}: {
  state: AppState;
  activeRole: UserRole;
  onSwitchRole: (role: UserRole) => void;
  onAddEmployee: (emp: Omit<Employee, 'id'>) => void;
  onToggleEmployeeStatus: (id: string) => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('KASIR');
  const [roleLabel, setRoleLabel] = useState('Kasir Shift');
  const [shift, setShift] = useState('09:00 – 16:00');
  const [salary, setSalary] = useState(1900000);
  const [phone, setPhone] = useState('0812-0000-0000');

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-700" />
            <h3 className="font-bold text-sm text-stone-900">Kontrol Akses Peran</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {(['PEMILIK', 'KASIR', 'DAPUR'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onSwitchRole(r)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  activeRole === r
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {r === 'PEMILIK' ? 'Pemilik' : r === 'KASIR' ? 'Kasir' : 'Staf Dapur'}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50">
            <div className="font-bold text-stone-900">Pemilik</div>
            <p className="text-[11px] text-stone-500 mt-1">
              Akses penuh seluruh modul termasuk Laba Rugi, Neraca, Aset Tetap, dan Pegawai.
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50">
            <div className="font-bold text-stone-900">Kasir</div>
            <p className="text-[11px] text-stone-500 mt-1">
              Dasbor ringkas, Transaksi POS, Rekonsiliasi Shift, Pelanggan & Penjualan Online.
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50">
            <div className="font-bold text-stone-900">Staf Dapur</div>
            <p className="text-[11px] text-stone-500 mt-1">
              Antrean pesanan dapur serta stok bahan baku, opname, dan status ketersediaan menu.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
          <h4 className="font-bold text-sm text-stone-900">Daftar Staf & Jadwal Shift</h4>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Pegawai
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                <th className="py-3 px-4 font-medium">Nama Staf</th>
                <th className="py-3 px-3 font-medium">Peran</th>
                <th className="py-3 px-3 font-medium">Jadwal Shift</th>
                <th className="py-3 px-3 font-medium text-right">Gaji / Bulan</th>
                <th className="py-3 px-4 font-medium text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {state.employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-stone-50">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-stone-900">{emp.name}</div>
                    <div className="text-[11px] text-stone-400">{emp.phone}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-800 font-semibold text-[11px]">
                      {emp.role}
                    </span>
                    <span className="ml-2 text-[11px] text-stone-500">{emp.roleLabel}</span>
                  </td>
                  <td className="py-3 px-3 text-stone-700">{emp.shift}</td>
                  <td className="py-3 px-3 text-right font-semibold">
                    {formatRupiah(emp.monthlySalary)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => onToggleEmployeeStatus(emp.id)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        emp.status === 'Aktif'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {emp.status}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-2.5">
        <h4 className="font-bold text-sm text-stone-900">Log Aktivitas Terbaru</h4>
        <div className="space-y-2 max-h-56 overflow-y-auto">
          {state.activityLogs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl border border-stone-200/80 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-semibold text-stone-900">{log.actor}</span>{' '}
                <span className="text-stone-600">— {log.action}</span>
              </div>
              <span className="text-[11px] text-stone-400">
                {log.module} · {log.time}
              </span>
            </div>
          ))}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Tambah Pegawai Baru</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                onAddEmployee({
                  name: name.trim(),
                  role,
                  roleLabel,
                  shift,
                  status: 'Aktif',
                  monthlySalary: salary,
                  phone,
                });
                setName('');
                setShowModal(false);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Lengkap"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="KASIR">Kasir</option>
                  <option value="DAPUR">Staf Dapur</option>
                  <option value="PEMILIK">Pemilik</option>
                </select>
                <input
                  type="text"
                  value={roleLabel}
                  onChange={(e) => setRoleLabel(e.target.value)}
                  placeholder="Jabatan"
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                  placeholder="Jadwal Shift"
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
                <input
                  type="number"
                  min={500000}
                  step={100000}
                  value={salary}
                  onChange={(e) => setSalary(Number(e.target.value))}
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Nomor HP"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-semibold"
                >
                  Simpan Pegawai
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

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
            <div className="text-center bg-amber-50 border border-amber-200 px-4 py-2 rounded-xl">
              <div className="text-[11px] text-amber-800 font-medium">Skor Kesiapan</div>
              <div className="text-2xl font-extrabold text-amber-900 tabular-nums">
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
            <div className="text-base font-bold text-amber-800 mt-1">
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
          className="px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-semibold"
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
