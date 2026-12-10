import React, { useEffect, useRef, useState } from 'react';
import { Send, ShoppingBag } from 'lucide-react';
import { extractApiError, type ChatCartItem, type ChatResult, type ChatTurn } from '../lib/apiClient';

interface ChatPanelProps {
  greeting: string;
  suggestions: string[];
  send: (message: string, history: ChatTurn[]) => Promise<ChatResult>;
  onAddToCart?: (items: ChatCartItem[]) => void;
}

interface Message extends ChatTurn {
  advice?: string | null;
  items?: ChatCartItem[];
  added?: boolean;
  failed?: boolean;
}

/** Percakapan dengan asisten (model lokal). Dipakai oleh chat pembeli dan chat pemilik. */
export function ChatPanel({ greeting, suggestions, send, onAddToCart }: ChatPanelProps) {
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
    setMessages((prev) => [...prev, { role: 'user', content: message }]);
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
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: extractApiError(err, 'Asisten gagal merespons.'), failed: true },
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
        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-900">{greeting}</div>
        {messages.map((m, i) => (
          <div
            key={i}
            className={`p-2.5 rounded-xl whitespace-pre-line break-words ${
              m.role === 'user'
                ? 'ml-8 bg-[#0B5D3B] text-white'
                : m.failed
                  ? 'mr-4 bg-red-50 border border-red-200 text-red-700'
                  : 'mr-4 bg-stone-100 text-stone-800'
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
        ))}
        {loading && <div className="mr-4 p-2.5 rounded-xl bg-stone-100 text-stone-500">Sedang mengetik…</div>}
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
