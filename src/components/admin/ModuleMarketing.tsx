import React, { useState } from 'react';
import { Award, Plus, Tag, X } from 'lucide-react';
import { formatRupiah } from '../../lib/accounting';
import type { AppState, PromoVoucher } from '../../types';

interface ModuleMarketingProps {
  state: AppState;
  onTogglePromo: (code: string) => void;
  onAddPromo: (promo: Omit<PromoVoucher, 'usageCount' | 'totalDiscountGiven'>) => void;
}

export function ModuleMarketing({ state, onTogglePromo, onAddPromo }: ModuleMarketingProps) {
  const [showModal, setShowModal] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [type, setType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [value, setValue] = useState(15);
  const [minSpend, setMinSpend] = useState(25000);
  const [targetSegment, setTargetSegment] = useState('Pelajar & Mahasiswa');

  const totalDiscount = state.promos.reduce((s, p) => s + p.totalDiscountGiven, 0);
  const totalUsage = state.promos.reduce((s, p) => s + p.usageCount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim() || value <= 0) return;
    onAddPromo({
      code: code.toUpperCase().trim(),
      title: title.trim(),
      subtitle: subtitle.trim() || 'Berlaku untuk pesanan meja maupun takeaway.',
      type,
      value,
      minSpend,
      active: true,
      targetSegment,
    });
    setCode('');
    setTitle('');
    setSubtitle('');
    setShowModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
          <div className="text-xs text-stone-500 font-medium">Promo Aktif</div>
          <div className="text-xl font-bold text-stone-900 mt-1">
            {state.promos.filter((p) => p.active).length} dari {state.promos.length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
          <div className="text-xs text-stone-500 font-medium">Total Pemakaian Voucher</div>
          <div className="text-xl font-bold text-stone-900 mt-1">{totalUsage}× Transaksi</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
          <div className="text-xs text-stone-500 font-medium">Total Diskon Diberikan</div>
          <div className="text-xl font-bold text-emerald-800 mt-1">{formatRupiah(totalDiscount)}</div>
        </div>
      </div>

      {/* Voucher List */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
            <Tag className="w-4 h-4 text-emerald-700" />
            Voucher & Promo Pelajar
          </h3>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Voucher
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {state.promos.map((p) => (
            <div
              key={p.code}
              className="p-4 rounded-2xl border border-stone-200 bg-stone-50/70 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-stone-900 text-white font-bold text-xs">
                      {p.code}
                    </span>
                    <span className="text-[11px] bg-white border border-stone-200 text-stone-600 px-2 py-0.5 rounded-full">
                      {p.targetSegment}
                    </span>
                  </div>
                  <h4 className="font-bold text-xs text-stone-900 mt-2">{p.title}</h4>
                  <p className="text-[11px] text-stone-500 mt-0.5">{p.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePromo(p.code)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border shrink-0 ${
                    p.active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-stone-100 border-stone-300 text-stone-500'
                  }`}
                >
                  {p.active ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
              <div className="pt-2.5 border-t border-stone-200 flex items-center justify-between text-[11px] text-stone-600 tabular-nums">
                <span>
                  Potongan:{' '}
                  <strong>
                    {p.type === 'PERCENT' ? `${p.value}%` : formatRupiah(p.value)}
                  </strong>
                  {p.minSpend > 0 ? ` · Min. ${formatRupiah(p.minSpend)}` : ''}
                </span>
                <span>
                  Dipakai <strong>{p.usageCount}×</strong> ({formatRupiah(p.totalDiscountGiven)})
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Loyalty */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-sm text-stone-900 flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-700" />
            Poin Loyalty Pelanggan
          </h4>
          <span className="text-[11px] text-stone-500">1 Poin per Rp 1.000 belanja</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {state.customers.slice(0, 4).map((c) => (
            <div
              key={c.id}
              className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs"
            >
              <div className="min-w-0 pr-2">
                <div className="font-semibold text-stone-800 truncate">{c.name}</div>
                <div className="text-[11px] text-stone-500">{c.segment}</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold shrink-0 tabular-nums">
                {c.loyaltyPoints} pts
              </span>
            </div>
          ))}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Buat Voucher Baru</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Kode Voucher"
                  className="px-3 py-2 border border-stone-300 rounded-xl uppercase"
                />
                <input
                  type="text"
                  value={targetSegment}
                  onChange={(e) => setTargetSegment(e.target.value)}
                  placeholder="Target Segmen"
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul Promo"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Syarat & keterangan singkat"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as 'PERCENT' | 'FIXED')}
                  className="px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="PERCENT">Persen (%)</option>
                  <option value="FIXED">Nominal (Rp)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={value}
                  onChange={(e) => setValue(Number(e.target.value))}
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={minSpend}
                  onChange={(e) => setMinSpend(Number(e.target.value))}
                  placeholder="Min. Belanja"
                  className="px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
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
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Simpan Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
