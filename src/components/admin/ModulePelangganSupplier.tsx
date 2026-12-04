import React, { useState } from 'react';
import { ShieldCheck, Truck, Users, X } from 'lucide-react';
import { formatGram, formatRupiah } from '../../lib/accounting';
import type { AppState } from '../../types';

interface ModulePelangganSupplierProps {
  state: AppState;
  onPayDebt: (supplierId: string, amount: number, method: string) => void;
}

export function ModulePelangganSupplier({ state, onPayDebt }: ModulePelangganSupplierProps) {
  const [subTab, setSubTab] = useState<'pelanggan' | 'supplier'>('pelanggan');
  const [payModalOpen, setPayModalOpen] = useState(false);

  const [paySupplierId, setPaySupplierId] = useState(
    state.suppliers.find((s) => s.outstandingDebt > 0)?.id || state.suppliers[0]?.id || ''
  );
  const [payAmount, setPayAmount] = useState(100000);
  const [payMethod, setPayMethod] = useState('Transfer Bank');

  const totalDebt = state.suppliers.reduce((s, sup) => s + sup.outstandingDebt, 0);

  return (
    <div className="space-y-5">
      <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('pelanggan')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              subTab === 'pelanggan' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Pelanggan Tetap ({state.customers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('supplier')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              subTab === 'supplier' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
            }`}
          >
            <Truck className="w-3.5 h-3.5" /> Supplier & Pembelian ({state.suppliers.length})
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-stone-500">
            Total Utang Supplier:{' '}
            <strong className="text-red-700 tabular-nums">{formatRupiah(totalDebt)}</strong>
          </span>
          {subTab === 'supplier' && totalDebt > 0 && (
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

      {subTab === 'pelanggan' ? (
        <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
          <div className="px-5 py-3 border-b border-stone-100 flex items-center gap-2 text-[11px] text-stone-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              Privasi terlindungi: kontak disamarkan dan hanya dicatat atas persetujuan pelanggan.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                  <th className="py-3 px-4 font-medium">Nama Pelanggan</th>
                  <th className="py-3 px-3 font-medium">Segmen</th>
                  <th className="py-3 px-3 font-medium">Kontak</th>
                  <th className="py-3 px-3 font-medium text-right">Kunjungan</th>
                  <th className="py-3 px-3 font-medium text-right">Total Belanja</th>
                  <th className="py-3 px-3 font-medium text-right">Poin</th>
                  <th className="py-3 px-3 font-medium text-center">Diskon Member 20%</th>
                  <th className="py-3 px-4 font-medium">Terakhir Berkunjung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {state.customers.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50">
                    <td className="py-3 px-4 font-semibold text-stone-900">{c.name}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px]">
                        {c.segment}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-stone-500">{c.phoneMasked}</td>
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
                    <td className="py-3 px-4 text-stone-500">{c.lastVisit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                    <th className="py-3 px-4 font-medium">Pemasok</th>
                    <th className="py-3 px-3 font-medium">Kategori Bahan</th>
                    <th className="py-3 px-3 font-medium">Termin</th>
                    <th className="py-3 px-3 font-medium text-right">Total Pembelian</th>
                    <th className="py-3 px-4 font-medium text-right">Sisa Utang</th>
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
                      <td className="py-3 px-4 text-right font-bold">
                        <span className={s.outstandingDebt > 0 ? 'text-red-700' : 'text-emerald-700'}>
                          {s.outstandingDebt > 0 ? formatRupiah(s.outstandingDebt) : 'Lunas'}
                        </span>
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
                if (paySupplierId && payAmount > 0) {
                  onPayDebt(paySupplierId, payAmount, payMethod);
                  setPayModalOpen(false);
                }
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Pemasok</label>
                <select
                  value={paySupplierId}
                  onChange={(e) => setPaySupplierId(e.target.value)}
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
                  <label className="block font-semibold text-stone-700 mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    min={1000}
                    step={5000}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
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
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Bayar Utang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
