import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCheck, Send, ShoppingBag } from 'lucide-react';
import { extractApiError, type ChatCartItem, type ChatResult, type ChatTurn } from '../lib/apiClient';

interface ChatPanelProps {
  greeting: string;
  suggestions: string[];
  /** Pintasan ke halaman lain untuk hal yang tidak dijawab asisten (mis. stok, keuangan). */
  shortcuts?: { label: string; onClick: () => void }[];
  send: (message: string, history: ChatTurn[]) => Promise<ChatResult>;
  onAddToCart?: (items: ChatCartItem[]) => void;
}

interface Message extends ChatTurn {
  advice?: string | null;
  items?: ChatCartItem[];
  added?: boolean;
  failed?: boolean;
  time: string;
}

const formatTime = (d: Date) =>
  d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/** Percakapan dengan asisten (model lokal). Dipakai oleh chat pembeli dan chat pemilik. */
export function ChatPanel({ greeting, suggestions, shortcuts, send, onAddToCart }: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, loading]);

  const ask = async (text: string) => {
    const message = text.trim();
    if (!message || loading) return;
    const history = messages
      .filter((m) => !m.failed)
      .slice(-6)
      .map(({ role, content }) => ({ role, content: content.slice(0, 4000) }));
    setMessages((prev) => [...prev, { role: 'user', content: message, time: formatTime(new Date()) }]);
    setInput('');
    setLoading(true);
    try {
      const res = await send(message, history);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          advice: res.advice,
          items: res.actions.find((a) => a.type === 'add_to_cart')?.items,
          time: formatTime(new Date()),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: extractApiError(err, 'Asisten gagal merespons.'),
          failed: true,
          time: formatTime(new Date()),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const addToCart = (index: number, items: ChatCartItem[]) => {
    onAddToCart?.(items);
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, added: true } : m)));
  };

  return (
    <div className="flex flex-col min-h-0 h-full text-xs">
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto space-y-2 p-3">
        <div className="mr-4">
          <div className="p-2.5 rounded-2xl rounded-bl-sm bg-stone-100 text-stone-800">{greeting}</div>
        </div>
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'ml-8 flex flex-col items-end' : 'mr-4'}>
            <div
              className={`p-2.5 whitespace-pre-line break-words ${
                m.role === 'user'
                  ? 'rounded-2xl rounded-br-sm bg-[#0B5D3B] text-white'
                  : m.failed
                    ? 'rounded-2xl rounded-bl-sm bg-red-50 border border-red-200 text-red-700'
                    : 'rounded-2xl rounded-bl-sm bg-stone-100 text-stone-800'
              }`}
            >
              {m.content}
              {m.advice && (
                <div className="mt-2 pt-2 border-t border-stone-300">
                  <div className="font-semibold">Saran asisten (periksa kembali sebelum dijalankan)</div>
                  {m.advice}
                </div>
              )}
              {m.items && onAddToCart && (
                <button
                  type="button"
                  disabled={m.added}
                  onClick={() => addToCart(i, m.items!)}
                  className="mt-2 w-full py-2 rounded-lg bg-emerald-700 disabled:bg-stone-400 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {m.added ? 'Sudah di keranjang' : 'Masukkan ke keranjang'}
                </button>
              )}
            </div>
            <div className="mt-0.5 px-1 flex items-center gap-1 text-[10px] text-stone-400">
              {m.time}
              {m.role === 'user' &&
                (m.failed ? null : <CheckCheck className="w-3 h-3 text-emerald-600" />)}
            </div>
          </div>
        ))}
        {loading && (
          <div className="mr-4 flex items-center gap-2">
            <img src="/logo-dapoer-katendjo.png" alt="" className="w-5 h-5 rounded-full object-cover shrink-0" />
            <div className="px-3 py-2 rounded-2xl rounded-bl-sm bg-stone-100 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce" />
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => ask(s)}
            className="shrink-0 px-2.5 py-1 rounded-full border border-emerald-200 text-emerald-800 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {shortcuts && shortcuts.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-3 pb-2">
          {shortcuts.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={s.onClick}
              className="shrink-0 px-2.5 py-1 rounded-full border border-stone-300 text-stone-600 hover:text-stone-900 inline-flex items-center gap-1"
            >
              {s.label}
              <ArrowUpRight className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex gap-2 p-3 border-t border-stone-200"
      >
        <input
          type="text"
          maxLength={300}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tulis pertanyaan…"
          aria-label="Pertanyaan untuk asisten"
          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0D945B]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Kirim"
          className="px-3.5 rounded-xl bg-[#0D945B] disabled:opacity-50 text-white"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
