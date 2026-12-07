import React, { useState } from 'react';
import { Bot } from 'lucide-react';
import { askOwnerChat } from '../../lib/apiClient';
import { ChatPanel } from '../ChatPanel';

const STORAGE_KEY = 'katendjo-owner-chat-key';

/** Asisten pemilik: analisis penjualan dari data Olsera. Server menolak tanpa OWNER_CHAT_KEY yang benar. */
export function OwnerChat() {
  const [ownerKey, setOwnerKey] = useState(() => sessionStorage.getItem(STORAGE_KEY) || '');
  const [draft, setDraft] = useState('');

  const saveKey = (value: string) => {
    sessionStorage.setItem(STORAGE_KEY, value);
    setOwnerKey(value);
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/75 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <span className="w-7 h-7 rounded-xl bg-emerald-50 text-[#0D945B] flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </span>
          Asisten Penjualan (model lokal, data Olsera)
        </h3>
        {ownerKey && (
          <button type="button" onClick={() => saveKey('')} className="text-[11px] text-slate-500 underline">
            Ganti kunci
          </button>
        )}
      </div>

      {ownerKey ? (
        <div className="h-[26rem] border border-slate-200 rounded-xl overflow-hidden">
          <ChatPanel
            greeting="Tanyakan ringkasan penjualan, menu terlaris atau sepi, tren, jam ramai, atau pasangan menu untuk bundling."
            suggestions={[
              'Ringkasan penjualan bulan lalu',
              'Menu paling sepi bulan lalu',
              'Jam paling ramai',
              'Saran bundling bulan lalu',
            ]}
            send={(message, history) => askOwnerChat(message, history, ownerKey)}
          />
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveKey(draft.trim());
            setDraft('');
          }}
          className="flex flex-wrap gap-2 text-xs"
        >
          <input
            type="password"
            required
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Masukkan kunci pemilik (OWNER_CHAT_KEY)"
            aria-label="Kunci pemilik"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0D945B]"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D945B] text-white font-semibold">
            Buka asisten
          </button>
        </form>
      )}
    </div>
  );
}
