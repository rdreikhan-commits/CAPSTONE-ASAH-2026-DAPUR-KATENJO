import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Info,
  KeyRound,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { formatGram, formatRupiah } from '../../lib/accounting';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import type { AppState } from '../../types';
import { csvCell } from '../../lib/csv';
import { extractApiError, resetCustomerPin } from '../../lib/apiClient';

interface ModulePelangganSupplierProps {
  state: AppState;
  /** Tampilkan tombol Reset PIN pelanggan (server tetap memeriksa peran). */
  canResetCustomerPin?: boolean;
  onAddSupplier: (sup: {
    name: string;
    category: string;
    contact: string;
    paymentTerm: string;
  }) => void;
  onPayDebt: (supplierId: string, amount: number, method: string) => void;
  activeSubTab?: 'pelanggan' | 'supplier';
  onChangeSubTab?: (tab: 'pelanggan' | 'supplier') => void;
}

export function ModulePelangganSupplier({
  state,
  canResetCustomerPin = false,
  onAddSupplier,
  onPayDebt,
  activeSubTab,
  onChangeSubTab,
}: ModulePelangganSupplierProps) {
  const [pinTarget, setPinTarget] = useState<{ id: string; name: string } | null>(null);
  const [newPin, setNewPin] = useState('');
  const [newPinAgain, setNewPinAgain] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinDoneFor, setPinDoneFor] = useState('');

  const openPinReset = (id: string, name: string) => {
    setPinTarget({ id, name });
    setNewPin('');
    setNewPinAgain('');
    setPinError('');
    setPinDoneFor('');
  };

  const submitPinReset = async () => {
    if (!pinTarget) return;
    if (!/^\d{4}$/.test(newPin)) return setPinError('PIN harus tepat 4 angka.');
    if (newPin !== newPinAgain) return setPinError('Kedua PIN tidak sama.');
    setPinSaving(true);
    setPinError('');
    try {
      await resetCustomerPin(pinTarget.id, newPin);
      setPinDoneFor(pinTarget.name);
      setPinTarget(null);
      setNewPin('');
      setNewPinAgain('');
    } catch (err) {
      setPinError(extractApiError(err, 'PIN gagal direset.'));
    } finally {
      setPinSaving(false);
    }
  };

  const [internalSubTab, setInternalSubTab] = useState<'pelanggan' | 'supplier'>('pelanggan');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: 'pelanggan' | 'supplier') => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [addSupOpen, setAddSupOpen] = useState(false);

  const [custSearch, setCustSearch] = useState('');
  const [custSegment, setCustSegment] = useState('Semua');

  const [supName, setSupName] = useState('');
  const [supCategory, setSupCategory] = useState('Bahan Baku & Sembako');
  const [supContact, setSupContact] = useState('');
  const [supTerm, setSupTerm] = useState('Tempo 7 Hari');

  const [paySupplierId, setPaySupplierId] = useState(
    state.suppliers.find((s) => s.outstandingDebt > 0)?.id || state.suppliers[0]?.id || ''
  );
  const [payAmount, setPayAmount] = useState(100000);
  const [payMethod, setPayMethod] = useState('Transfer Bank');
  const [confirmPayDebt, setConfirmPayDebt] = useState<
    { supplierId: string; amount: number; method: string } | null
  >(null);

  const paySupplier = state.suppliers.find((s) => s.id === paySupplierId);

  const totalDebt = state.suppliers.reduce((s, sup) => s + sup.outstandingDebt, 0);

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    return state.customers.filter((c) => {
      if (custSegment !== 'Semua' && c.segment !== custSegment) return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.segment || '').toLowerCase().includes(q) ||
        (c.phoneMasked || '').toLowerCase().includes(q)
      );
    });
  }, [state.customers, custSearch, custSegment]);

  const exportCustomersExcelCsv = () => {
    const headers = [
      'Nama Pelanggan',
      'Segmen',
      'Kontak / Telepon',
      'Jumlah Kunjungan',
      'Total Belanja (Rp)',
      'Poin Loyalitas',
      'Status Diskon Member 20%',
      'Terakhir Berkunjung',
    ];
    const rows = filteredCustomers.map((c) => [
      csvCell(c.name),
      csvCell(c.segment),
      csvCell(c.phoneMasked),
      c.visits,
      c.totalSpent,
      c.loyaltyPoints,
      c.welcomeDiscountUsed ? 'Sudah Dipakai' : 'Tersedia',
      csvCell(c.lastVisit),
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-pelanggan-dapoer-katendjo-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openWaFollowUp = (name: string, phoneMasked: string) => {
    const digits = phoneMasked.replace(/[^0-9]/g, '');
    const waPhone = digits.startsWith('0')
      ? `62${digits.slice(1)}`
      : digits.startsWith('62')
      ? digits
      : '';
    const msg = encodeURIComponent(
      `Halo Kak ${name}, terima kasih sudah berkunjung ke Dapoer Katendjo! Ada promo spesial untuk kunjungan berikutnya, yuk mampir lagi!`
    );
    const url =
      waPhone.length >= 9 && !phoneMasked.includes('*')
        ? `https://wa.me/${waPhone}?text=${msg}`
        : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-5">
      {subTab === 'supplier' && (
        <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-500">
            Total Utang Supplier:{' '}
            <strong className="text-red-700 tabular-nums">{formatRupiah(totalDebt)}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-2.5 text-xs no-print">
            <button
              type="button"
              onClick={() => setAddSupOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Supplier
            </button>
            {totalDebt > 0 && (
              <button
                type="button"
                onClick={() => setPayModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
              >
                Bayar Utang Supplier
              </button>
            )}
          </div>
        </div>
      )}

      {subTab === 'pelanggan' && pinDoneFor && (
        <div className="no-print bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-start justify-between gap-3 text-xs text-emerald-900">
          <span>
            PIN baru untuk <strong>{pinDoneFor}</strong> sudah tersimpan. Sampaikan PIN itu langsung ke pelanggan.
            Login lama pelanggan ini di perangkat lain otomatis keluar.
          </span>
          <button type="button" onClick={() => setPinDoneFor('')} className="p-0.5 text-emerald-700 hover:text-emerald-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'pelanggan' ? (
        <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden print-clean">
          <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                  placeholder="Cari nama atau no. HP..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs w-48 sm:w-56"
                />
              </div>
              <select
                value={custSegment}
                onChange={(e) => setCustSegment(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-medium text-stone-700"
              >
                <option value="Semua">Semua Segmen</option>
                <option value="Umum">Umum</option>
                <option value="Pelajar/Mahasiswa">Pelajar/Mahasiswa</option>
                <option value="Komunitas">Komunitas</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportCustomersExcelCsv}
                className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Download Excel (.csv)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Download PDF / Cetak
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                  <th className="py-3 px-4 font-medium">Nama Pelanggan</th>
                  <th className="py-3 px-3 font-medium">Segmen</th>
                  <th className="py-3 px-3 font-medium">Kontak / No. HP</th>
                  <th className="py-3 px-3 font-medium text-right">Kunjungan</th>
                  <th className="py-3 px-3 font-medium text-right">Total Belanja</th>
                  <th className="py-3 px-3 font-medium text-right">Poin</th>
                  <th className="py-3 px-3 font-medium text-center">Diskon Member 20%</th>
                  <th className="py-3 px-3 font-medium">Terakhir Berkunjung</th>
                  <th className="py-3 px-4 font-medium text-right no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={9}>
                      <EmptyState
                        icon={Users}
                        title="Pelanggan tidak ditemukan"
                        description="Tidak ada pelanggan yang cocok dengan pencarian atau filter segmen ini."
                      />
                    </td>
                  </tr>
                )}
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50">
                    <td className="py-3 px-4 font-semibold text-stone-900">{c.name}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px]">
                        {c.segment}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-stone-700">{c.phoneMasked}</td>
                    <td className="py-3 px-3 text-right font-medium">{c.visits}×</td>
                    <td className="py-3 px-3 text-right font-bold">{formatRupiah(c.totalSpent)}</td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-800">
                      {c.loyaltyPoints} pts
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          c.welcomeDiscountUsed
                            ? 'bg-stone-100 text-stone-500'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {c.welcomeDiscountUsed ? 'Sudah Dipakai (1x)' : 'Tersedia'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-stone-500">{c.lastVisit}</td>
                    <td className="py-3 px-4 text-right no-print">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                      {canResetCustomerPin && (
                        <button
                          type="button"
                          onClick={() => openPinReset(c.id, c.name)}
                          title="Atur PIN baru untuk pelanggan yang lupa PIN"
                          className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <KeyRound className="w-3 h-3" /> Reset PIN
                        </button>
                      )}
                      {!c.phoneMasked || c.phoneMasked.includes('*') ? (
                        <button
                          type="button"
                          disabled
                          title="Nomor pelanggan disamarkan untuk privasi. Follow-up WA langsung tidak tersedia untuk kontak ini."
                          className="px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-stone-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-not-allowed"
                        >
                          <MessageCircle className="w-3 h-3" /> Nomor Disamarkan
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openWaFollowUp(c.name, c.phoneMasked || '')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" /> Follow-up WA
                        </button>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-emerald-950">
            <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">Cara Kerja Supplier, Pembelian Stok &amp; Utang</div>
              <p className="text-[11px] text-emerald-900/90 leading-relaxed">
                <strong>1. Tambah Supplier:</strong> Daftarkan pemasok bahan baku lewat tombol <em>+ Tambah Supplier</em>.{' '}
                <strong>2. Belanja Bahan Baku:</strong> Input stok masuk dilakukan di menu <em>Produk &amp; Inventori → Restock</em>. Jika pembayaran dipilih <em>Tempo / Utang Supplier</em>, nominalnya otomatis tercatat sebagai <strong>Sisa Utang</strong>.{' '}
                <strong>3. Pelunasan:</strong> Klik <em>Bayar</em> pada baris supplier atau tombol <em>Bayar Utang Supplier</em> untuk melunasi &amp; memotong saldo kas.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                    <th className="py-3 px-4 font-medium">Pemasok</th>
                    <th className="py-3 px-3 font-medium">Kategori Bahan</th>
                    <th className="py-3 px-3 font-medium">Termin</th>
                    <th className="py-3 px-3 font-medium text-right">Total Pembelian</th>
                    <th className="py-3 px-3 font-medium text-right">Sisa Utang</th>
                    <th className="py-3 px-4 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {state.suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-stone-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900">
                          {s.code} · {s.name}
                        </div>
                        <div className="text-[11px] text-stone-400">{s.contact}</div>
                      </td>
                      <td className="py-3 px-3 text-stone-600">{s.category}</td>
                      <td className="py-3 px-3 text-stone-500">{s.paymentTerm}</td>
                      <td className="py-3 px-3 text-right font-semibold">
                        {formatRupiah(s.totalPurchased)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold">
                        <span className={s.outstandingDebt > 0 ? 'text-red-700' : 'text-emerald-700'}>
                          {s.outstandingDebt > 0 ? formatRupiah(s.outstandingDebt) : 'Lunas'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {s.outstandingDebt > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPaySupplierId(s.id);
                              setPayAmount(s.outstandingDebt);
                              setPayModalOpen(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold"
                          >
                            Bayar
                          </button>
                        ) : (
                          <span className="text-[11px] text-stone-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
            <h4 className="font-bold text-sm text-stone-900">Riwayat Pembelian Bahan Baku</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 px-3 font-medium">PO</th>
                    <th className="py-2 px-3 font-medium">Supplier</th>
                    <th className="py-2 px-3 font-medium">Bahan</th>
                    <th className="py-2 px-3 font-medium text-right">Qty</th>
                    <th className="py-2 px-3 font-medium">Metode</th>
                    <th className="py-2 px-3 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {state.purchases.map((po) => (
                    <tr key={po.id} className="hover:bg-stone-50">
                      <td className="py-2.5 px-3 font-semibold text-stone-800">
                        {po.id} <span className="font-normal text-stone-400">· {po.time}</span>
                      </td>
                      <td className="py-2.5 px-3">{po.supplierName}</td>
                      <td className="py-2.5 px-3">{po.ingName}</td>
                      <td className="py-2.5 px-3 text-right font-medium">{formatGram(po.qtyGram)}</td>
                      <td className="py-2.5 px-3 text-stone-500">{po.payMethod}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-800">
                        {formatRupiah(po.totalCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {payModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Pelunasan Utang Supplier</h3>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!paySupplierId || payAmount <= 0) return;
                setPayModalOpen(false);
                setConfirmPayDebt({ supplierId: paySupplierId, amount: payAmount, method: payMethod });
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Pemasok</label>
                <select
                  value={paySupplierId}
                  onChange={(e) => {
                    setPaySupplierId(e.target.value);
                    const sup = state.suppliers.find((s) => s.id === e.target.value);
                    if (sup) setPayAmount(sup.outstandingDebt);
                  }}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  {state.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatRupiah(s.outstandingDebt)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="flex items-center justify-between font-semibold text-stone-700 mb-1">
                    <span>Nominal (Rp)</span>
                    {paySupplier && (
                      <span className="text-[10px] font-normal text-stone-400">
                        Maks. {formatRupiah(paySupplier.outstandingDebt)}
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    min={1000}
                    max={paySupplier?.outstandingDebt || undefined}
                    step={5000}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className={`w-full px-3 py-2 border rounded-xl ${
                      paySupplier && payAmount > paySupplier.outstandingDebt
                        ? 'border-red-400 bg-red-50/40'
                        : 'border-stone-300'
                    }`}
                  />
                  {paySupplier && payAmount > paySupplier.outstandingDebt && (
                    <p className="text-[11px] text-red-600 mt-1">
                      Nominal melebihi sisa utang {formatRupiah(paySupplier.outstandingDebt)}.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Metode</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Tunai / Kas">Tunai / Kas</option>
                  </select>
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={Boolean(paySupplier && payAmount > paySupplier.outstandingDebt)}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold"
                >
                  Bayar Utang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pinTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Reset PIN Pelanggan</h3>
              <button
                type="button"
                onClick={() => setPinTarget(null)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPinReset();
              }}
              className="p-5 space-y-3 text-xs"
            >
              <p className="text-stone-600 leading-relaxed">
                PIN baru untuk <strong className="text-stone-900">{pinTarget.name}</strong>. Pastikan yang meminta
                memang pelanggan ini (cek nama dan nomor HP-nya).
              </p>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">PIN Baru (4 angka)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={4}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl tracking-widest"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Ulangi PIN Baru</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={4}
                  required
                  value={newPinAgain}
                  onChange={(e) => setNewPinAgain(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl tracking-widest"
                />
              </div>
              {pinError && <p className="text-[11px] text-red-600">{pinError}</p>}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPinTarget(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pinSaving}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white font-semibold"
                >
                  {pinSaving ? 'Menyimpan…' : 'Simpan PIN Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmPayDebt !== null}
        title="Konfirmasi Pelunasan Utang?"
        description={
          confirmPayDebt
            ? `Utang "${state.suppliers.find((s) => s.id === confirmPayDebt.supplierId)?.name || ''}" akan dibayar ${formatRupiah(confirmPayDebt.amount)} via ${confirmPayDebt.method}. Saldo kas akan terpotong sesuai nominal ini.`
            : ''
        }
        confirmLabel="Ya, Bayar Utang"
        onCancel={() => setConfirmPayDebt(null)}
        onConfirm={() => {
          if (confirmPayDebt) onPayDebt(confirmPayDebt.supplierId, confirmPayDebt.amount, confirmPayDebt.method);
          setConfirmPayDebt(null);
        }}
      />

      {addSupOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Tambah Supplier Baru</h3>
              <button
                type="button"
                onClick={() => setAddSupOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!supName.trim()) return;
                onAddSupplier({
                  name: supName,
                  category: supCategory,
                  contact: supContact,
                  paymentTerm: supTerm,
                });
                setSupName('');
                setSupContact('');
                setAddSupOpen(false);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nama Pemasok / Toko</label>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Contoh: CV Kopi Garut Mandiri"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Kategori Bahan</label>
                <input
                  type="text"
                  value={supCategory}
                  onChange={(e) => setSupCategory(e.target.value)}
                  placeholder="Contoh: Biji Kopi, Susu, Ayam & Sembako"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">No. HP / Kontak</label>
                  <input
                    type="text"
                    value={supContact}
                    onChange={(e) => setSupContact(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Termin Pembayaran</label>
                  <select
                    value={supTerm}
                    onChange={(e) => setSupTerm(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="Tunai (COD)">Tunai (COD)</option>
                    <option value="Tempo 7 Hari">Tempo 7 Hari</option>
                    <option value="Tempo 14 Hari">Tempo 14 Hari</option>
                    <option value="Tempo 30 Hari">Tempo 30 Hari</option>
                  </select>
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddSupOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Simpan Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
