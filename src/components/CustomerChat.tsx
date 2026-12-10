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
          className="fixed bottom-20 right-3 z-30 h-11 px-4 rounded-full bg-white border border-emerald-300 text-[#0B5D3B] shadow-lg flex items-center gap-2 text-xs font-bold"
        >
          <MessageCircle className="w-4 h-4" /> Tanya Asisten
        </button>
      )}
      {/* Disembunyikan, bukan dilepas, supaya riwayat percakapan tidak hilang */}
      <div
        className={`${open ? 'flex' : 'hidden'} fixed bottom-20 right-3 left-3 sm:left-auto sm:w-96 h-[65vh] z-30 flex-col bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-3 py-2 bg-[#0B5D3B] text-white text-xs font-bold">
          Asisten Dapoer Katendjo
          <button type="button" onClick={() => setOpen(false)} aria-label="Tutup chat">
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
