import { useState } from 'react';
import { Bot, X } from 'lucide-react';
import { askOwnerChat } from '../../lib/apiClient';
import { ChatPanel } from '../ChatPanel';
import type { AdminModuleKey } from '../../types';

// Pertanyaan cepat: semuanya hal yang dijawab chatbot pemilik dari data penjualan Olsera.
const QUICK_PROMPTS = [
  'Ringkasan penjualan bulan lalu',
  'Menu terlaris bulan lalu',
  'Menu paling sepi bulan lalu',
  'Jam paling ramai',
  'Menu yang naik atau turun',
  'Saran bundling bulan lalu',
  'Promo yang sedang aktif',
];

// Stok dan keuangan tidak ada di data chatbot, jadi diarahkan ke halamannya.
const SHORTCUTS: { label: string; tab: AdminModuleKey }[] = [
  { label: 'Stok bahan', tab: 'produk_inventori' },
  { label: 'Laporan keuangan', tab: 'laporan' },
  { label: 'Kelola promo', tab: 'marketing' },
];

interface AsistenDapoerProps {
  /** Chat hanya untuk PEMILIK (server menolak peran lain). Peran lain tidak melihat asisten. */
  canChat: boolean;
  onNavigate: (tab: AdminModuleKey) => void;
}

/** Asisten Dapoer: chat pemilik (data penjualan Olsera) dengan pertanyaan cepat dan pintasan halaman,
 * tampil sebagai pop-up mengambang di pojok kanan bawah. */
export function AsistenDapoer({ canChat, onNavigate }: AsistenDapoerProps) {
  const [open, setOpen] = useState(false);

  if (!canChat) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Buka Asisten Dapoer"
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-[#0D945B] hover:bg-emerald-800 text-white shadow-xl shadow-emerald-900/25 flex items-center justify-center transition hover:scale-105"
      >
        {open ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-40 w-[22rem] max-w-[calc(100vw-2rem)] h-[30rem] max-h-[calc(100vh-8rem)] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#0D945B] text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">Asisten Dapoer</div>
                <div className="text-[10px] text-emerald-100">Siap bantu bisnis Anda</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup"
              className="text-white/80 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <ChatPanel
              greeting="Tanyakan ringkasan penjualan, menu terlaris atau sepi, tren, jam ramai, promo, atau pasangan menu untuk bundling. Untuk stok dan keuangan, buka halamannya lewat pintasan di bawah."
              suggestions={QUICK_PROMPTS}
              shortcuts={SHORTCUTS.map((s) => ({ label: s.label, onClick: () => onNavigate(s.tab) }))}
              send={askOwnerChat}
            />
          </div>
        </div>
      )}
    </>
  );
}
