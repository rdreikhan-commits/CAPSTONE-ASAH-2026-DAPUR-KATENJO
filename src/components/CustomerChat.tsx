import React, { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { askCustomerChat, type ChatCartItem } from '../lib/apiClient';
import { ChatPanel } from './ChatPanel';

interface CustomerChatProps {
  cart: Record<string, number>;
  onAddToCart: (items: ChatCartItem[]) => void;
}

/** Tombol chat mengambang di katalog pelanggan: menu, promo, dan pesanan. */
export function CustomerChat({ cart, onAddToCart }: CustomerChatProps) {
  const [open, setOpen] = useState(false);
  const cartIds = Object.keys(cart).filter((id) => cart[id] > 0);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group fixed bottom-20 right-3 z-30 h-11 px-4 rounded-full bg-white border border-emerald-300 text-[#0B5D3B] shadow-lg flex items-center gap-2 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:border-[#0B5D3B]"
        >
          <MessageCircle className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" /> Tanya
          Asisten
        </button>
      )}
      {/* Disembunyikan, bukan dilepas, supaya riwayat percakapan tidak hilang */}
      <div
        className={`${open ? 'flex' : 'hidden'} fixed bottom-20 right-3 left-3 sm:left-auto sm:w-96 h-[65vh] z-30 flex-col bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-white border-b border-stone-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-dapoer-katendjo.png"
              alt=""
              className="w-9 h-9 rounded-full object-cover border border-emerald-200 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">Asisten Dapoer Katendjo</div>
              <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Online
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup chat"
            className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <ChatPanel
            greeting="Halo! Tanya soal menu, harga, promo, atau langsung pesan, misalnya “pesan 2 es teh manis”."
            suggestions={['Ada promo apa?', 'Rekomendasi dong', 'Minuman di bawah 15 ribu', 'Buka jam berapa?']}
            send={(message, history) => askCustomerChat(message, history, cartIds)}
            onAddToCart={onAddToCart}
          />
        </div>
      </div>
    </>
  );
}
