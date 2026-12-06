import React, { useEffect, useState } from 'react';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { formatRupiah } from '../lib/accounting';
import { fetchMenuRecommendations, type MenuRecommendationResult } from '../lib/apiClient';
import type { MenuItem } from '../types';

interface MenuRecommendationsProps {
  cart: Record<string, number>;
  menus: MenuItem[];
  onAdd: (menuId: string) => void;
  onSwap: (fromMenuId: string, toMenuId: string) => void;
}

/**
 * Saran "Sering dipesan bersama" + "Upgrade pesananmu" di Detail Pesanan.
 * Data berasal dari backend (/api/v1/ai/menu-recommendations) yang memanggil model rekomendasi tim AI.
 * Bila layanan AI tidak tersedia, bagian ini tidak ditampilkan sama sekali (tidak mengganggu checkout).
 */
export function MenuRecommendations({ cart, menus, onAdd, onSwap }: MenuRecommendationsProps) {
  const [result, setResult] = useState<MenuRecommendationResult | null>(null);
  const cartKey = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([id]) => id)
    .sort()
    .join(',');

  useEffect(() => {
    const menuIds = cartKey ? cartKey.split(',') : [];
    if (menuIds.length === 0) {
      setResult(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchMenuRecommendations(menuIds, 3)
        .then((res) => {
          if (!cancelled) setResult(res);
        })
        .catch(() => {
          if (!cancelled) setResult(null);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cartKey]);

  const byId = new Map(menus.map((m) => [m.id, m]));
  const items = (result?.items || []).filter((r) => byId.get(r.menuId)?.available && !cart[r.menuId]);
  const upgrades = (result?.upgrades || []).filter(
    (u) => cart[u.fromMenuId] && byId.get(u.toMenuId)?.available
  );

  if (items.length === 0 && upgrades.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {items.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-stone-800">
            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
            Sering dipesan bersama
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {items.map((r) => {
              const menu = byId.get(r.menuId)!;
              return (
                <div
                  key={r.menuId}
                  className="flex sm:flex-col items-center sm:items-stretch justify-between gap-2 bg-emerald-50/60 border border-emerald-200 rounded-xl p-2.5"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-stone-800 truncate">{menu.name}</div>
                    <div className="text-[11px] text-stone-500 tabular-nums">{formatRupiah(menu.price)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAdd(r.menuId)}
                    className="shrink-0 h-7 px-2.5 rounded-lg bg-emerald-700 text-white flex items-center justify-center gap-1 text-[11px] font-semibold"
                    aria-label={`Tambah ${menu.name}`}
                  >
                    <Plus className="w-3 h-3" /> Tambah
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {upgrades.length > 0 && (
        <div className="space-y-1.5">
          <div className="font-semibold text-stone-800">Upgrade pesananmu</div>
          {upgrades.map((u) => {
            const from = byId.get(u.fromMenuId)!;
            const to = byId.get(u.toMenuId)!;
            const extra = to.price - from.price;
            return (
              <div
                key={`${u.fromMenuId}-${u.toMenuId}`}
                className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-stone-800 flex items-center gap-1 flex-wrap">
                    <span>{from.name}</span>
                    <ArrowRight className="w-3 h-3 text-amber-700" />
                    <span>{to.name}</span>
                  </div>
                  <div className="text-[11px] text-amber-800">+{formatRupiah(extra)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onSwap(u.fromMenuId, u.toMenuId)}
                  className="shrink-0 h-7 px-2.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold"
                >
                  Ganti 1
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
