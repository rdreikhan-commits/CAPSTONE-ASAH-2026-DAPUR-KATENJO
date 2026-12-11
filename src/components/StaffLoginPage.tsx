import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck, User } from 'lucide-react';
import type { AppState, Employee } from '../types';

interface StaffLoginPageProps {
  state: AppState;
  onLoginSuccess: (employee: Employee) => void;
  onBackToCatalog: () => void;
}

export function StaffLoginPage({
  state,
  onLoginSuccess,
  onBackToCatalog,
}: StaffLoginPageProps) {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const q = username.trim().toLowerCase();
    const matched = state.employees.find(
      (emp) =>
        ((emp.username || '').toLowerCase() === q ||
          emp.name.toLowerCase() === q) &&
        (emp.pin || '1234') === pin.trim()
    );
    if (!matched) {
      setError('Username atau PIN tidak sesuai. Periksa kembali akun manajemen Anda.');
      return;
    }
    if (matched.status !== 'Aktif') {
      setError(`Akun "${matched.name}" sedang berstatus Libur / Nonaktif.`);
      return;
    }
    onLoginSuccess(matched);
  };

  return (
    <div className="min-h-screen bg-[#f6f3ee] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-stone-200 shadow-xl overflow-hidden">
        <div className="bg-gradient-to-br from-stone-900 via-emerald-950 to-emerald-900 text-white p-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo-dapoer-katendjo.png"
              alt="Logo Dapoer Katendjo"
              className="w-12 h-12 rounded-xl object-cover border border-emerald-400/50 shrink-0"
            />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Portal Manajemen &amp; Staf
              </div>
              <h1 className="text-lg font-extrabold leading-tight">{state.settings.name}</h1>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                Masuk sesuai akun peran untuk akses terproteksi
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-stone-700 mb-1.5">Username Akun</label>
            <div className="relative">
              <User className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: arfiadjie.owner / siti.waiters"
                className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1.5">PIN Keamanan</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN 4 digit"
                className="w-full pl-9 pr-3 py-2.5 border border-stone-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <KeyRound className="w-4 h-4" /> Masuk ke Panel Manajemen
          </button>

          {/* Akses Cepat Demo per Peran */}
          <div className="pt-3 border-t border-stone-100 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Akun Demo per Peran (klik untuk isi cepat):</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {state.employees.slice(0, 6).map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => {
                    setUsername(emp.username || '');
                    setPin(emp.pin || '1234');
                    setError('');
                  }}
                  className="p-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-emerald-50 hover:border-emerald-200 text-left transition"
                >
                  <div className="font-bold text-stone-900 truncate">{emp.name.split(' ')[0]}</div>
                  <div className="text-[10px] text-emerald-800 font-semibold">{emp.role}</div>
                  <div className="text-[10px] text-stone-400 font-mono truncate">
                    @{emp.username} · {emp.pin}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToCatalog}
            className="w-full py-2 rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Katalog Menu Pelanggan
          </button>
        </form>
      </div>
    </div>
  );
}
