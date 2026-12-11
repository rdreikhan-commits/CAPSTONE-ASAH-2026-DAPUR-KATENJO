import React, { useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { askOwnerChat } from '../../lib/apiClient';
import { ChatPanel } from '../ChatPanel';
import type { AiInsightRecord } from '../../types';

const STORAGE_KEY = 'katendjo-owner-chat-key';

type AiFocus = 'sales' | 'stock' | 'promo' | 'finance';

interface AsistenDapoerProps {
  canChatBebas: boolean;
  aiHistory: AiInsightRecord[];
  aiPrompt: string;
  aiFocus: AiFocus;
  aiLoading: boolean;
  aiError: string;
  setAiPrompt: (value: string) => void;
  setAiFocus: (value: AiFocus) => void;
  onAskGenAi: (e: React.FormEvent) => void;
}

/** Asisten Dapoer: gabungan chat bebas (model lokal, data Olsera) & rekomendasi fokus (Gen AI),
 * tampil sebagai pop-up mengambang di pojok kanan bawah. */
export function AsistenDapoer({
  canChatBebas,
  aiHistory,
  aiPrompt,
  aiFocus,
  aiLoading,
  aiError,
  setAiPrompt,
  setAiFocus,
  onAskGenAi,
}: AsistenDapoerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'chat' | 'rekomendasi'>(canChatBebas ? 'chat' : 'rekomendasi');
  const [ownerKey, setOwnerKey] = useState(() => sessionStorage.getItem(STORAGE_KEY) || '');
  const [draft, setDraft] = useState('');

  const saveKey = (value: string) => {
    sessionStorage.setItem(STORAGE_KEY, value);
    setOwnerKey(value);
  };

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

          {canChatBebas && (
            <div className="flex items-center gap-1 px-3 pt-2.5 shrink-0 border-b border-slate-100 pb-2.5">
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  tab === 'chat'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Chat Bebas
              </button>
              <button
                type="button"
                onClick={() => setTab('rekomendasi')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  tab === 'rekomendasi'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Rekomendasi Fokus
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {tab === 'chat' && canChatBebas ? (
              ownerKey ? (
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
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveKey(draft.trim());
                    setDraft('');
                  }}
                  className="p-4 space-y-2 text-xs"
                >
                  <p className="text-slate-500">
                    Masukkan kunci pemilik (OWNER_CHAT_KEY) untuk membuka chat bebas dengan data Olsera.
                  </p>
                  <input
                    type="password"
                    required
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Masukkan kunci pemilik"
                    aria-label="Kunci pemilik"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0D945B]"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-[#0D945B] hover:bg-emerald-800 text-white font-semibold"
                  >
                    Buka Chat
                  </button>
                </form>
              )
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Rekomendasi Fokus (Gen AI)
                </div>

                <form onSubmit={onAskGenAi} className="space-y-2">
                  <select
                    value={aiFocus}
                    onChange={(e) => setAiFocus(e.target.value as AiFocus)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-700"
                  >
                    <option value="sales">Fokus: Penjualan</option>
                    <option value="stock">Fokus: Stok</option>
                    <option value="promo">Fokus: Promo</option>
                    <option value="finance">Fokus: Keuangan</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="Tanya insight bisnis..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0D945B]"
                    />
                    <button
                      type="submit"
                      disabled={aiLoading}
                      aria-label="Tanya AI"
                      className="px-3.5 rounded-xl bg-[#0D945B] hover:bg-emerald-800 disabled:opacity-50 text-white"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>

                {aiError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700">
                    {aiError}
                  </div>
                )}

                <div className="divide-y divide-slate-100">
                  {aiHistory.length === 0 ? (
                    <div className="text-slate-400 italic py-3">
                      Belum ada riwayat konsultasi. Kirim pertanyaan pertama Anda di atas.
                    </div>
                  ) : (
                    aiHistory.slice(0, 4).map((item) => (
                      <div key={item.id} className="py-2.5 first:pt-0 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                          <span className="font-bold text-emerald-700 uppercase">{item.focus}</span>
                          <span>{item.provider}</span>
                        </div>
                        <div className="font-semibold text-slate-900">Q: {item.prompt}</div>
                        <p className="text-slate-600 leading-relaxed">{item.answer}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
