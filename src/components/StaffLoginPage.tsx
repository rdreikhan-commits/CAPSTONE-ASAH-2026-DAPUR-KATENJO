import React, { useEffect, useState } from 'react';
import { ArrowLeft, Flame } from 'lucide-react';
import type { AppState, Employee } from '../types';
import { extractApiError, loginStaff, revokeStaffToken, setStaffPin } from '../lib/apiClient';

interface StaffLoginPageProps {
  state: AppState;
  onLoginSuccess: (employee: Employee) => void | Promise<void>;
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
  const [submitting, setSubmitting] = useState(false);
  // Langkah wajib ganti PIN bawaan (hanya bila server mewajibkannya, lihat REQUIRE_PIN_CHANGE).
  const [pinChange, setPinChange] = useState<{ employee: Employee; currentPin: string; token: string } | null>(null);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  useEffect(() => {
    if (!error) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setError('');
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [error]);

  // Username & PIN diperiksa di server; PIN tidak pernah ada di browser.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const result = await loginStaff(username.trim(), pin.trim());
      if (result.pinChangeRequired && result.pinChangeToken) {
        setPinChange({ employee: result.employee, currentPin: pin.trim(), token: result.pinChangeToken });
        setPin('');
        return;
      }
      await onLoginSuccess(result.employee);
    } catch (err) {
      setError(extractApiError(err, 'Gagal masuk. Coba lagi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !pinChange) return;
    if (!/^\d{4}$/.test(newPin)) return setError('PIN baru harus tepat 4 angka.');
    if (newPin !== confirmPin) return setError('Konfirmasi PIN tidak sama.');
    if (newPin === pinChange.currentPin) return setError('PIN baru harus berbeda dari PIN lama.');
    setError('');
    setSubmitting(true);
    try {
      await setStaffPin(pinChange.employee.id, newPin, pinChange.currentPin, pinChange.token);
      await onLoginSuccess(pinChange.employee);
    } catch (err) {
      setError(extractApiError(err, 'PIN belum berhasil diganti. Coba lagi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const pinInputClass = `w-full pb-2.5 bg-transparent border-0 border-b-2 font-mono text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none transition-colors ${
    error ? 'border-red-400' : 'border-stone-200 focus:border-emerald-600'
  }`;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-white">
      {/* Left: brand visual panel */}
      <div className="relative md:w-[46%] min-h-[280px] md:min-h-screen text-white overflow-hidden flex flex-col">
        <img
          src="/login-storefront.png"
          alt="Gerai Dapoer Katendjo"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/45 to-black/85" />

        <div className="absolute z-10 top-0 left-0 flex items-center gap-3 p-6 md:p-8">
          <img
            src="/logo-dapoer-katendjo.png"
            alt="Logo Dapoer Katendjo"
            className="w-11 h-11 rounded-xl object-cover border border-emerald-400/50 shrink-0 shadow-lg"
          />
          <div className="drop-shadow-md">
            <div className="text-sm font-extrabold leading-tight">{state.settings.name}</div>
            <div className="text-[11px] text-emerald-200/90">Murah tapi Gak Murahan</div>
          </div>
        </div>

        <div className="absolute z-10 inset-0 flex flex-col justify-center px-6 md:px-10">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-2">
            <Flame className="w-3.5 h-3.5" /> Portal Manajemen &amp; Staf
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold leading-tight max-w-sm drop-shadow-md">
            Satu panel, semua operasional.
          </h1>
          <p className="text-sm text-emerald-100/90 mt-2 max-w-sm leading-relaxed drop-shadow-md">
            Kasir POS, stok gramasi, hingga pembukuan — dalam satu sistem.
          </p>
        </div>
      </div>

      {/* Right: login form panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-10 bg-white">
        <div className="w-full max-w-sm">
          {pinChange ? (
            <>
              <div className="mb-8">
                <h2 className="text-xl font-extrabold text-stone-900">Ganti PIN Bawaan</h2>
                <p className="text-xs text-stone-500 mt-1">
                  Halo {pinChange.employee.name}, PIN Anda masih PIN bawaan yang tercantum di dokumentasi. Buat PIN
                  baru sebelum masuk.
                </p>
              </div>
              <form onSubmit={handlePinChange} className="space-y-5 text-xs">
                <div>
                  <label htmlFor="staff-new-pin" className="block font-semibold text-stone-500 mb-1.5">
                    PIN Baru
                  </label>
                  <input
                    id="staff-new-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    autoFocus
                    value={newPin}
                    onChange={(e) => {
                      setNewPin(e.target.value);
                      setError('');
                    }}
                    placeholder="4 angka"
                    className={pinInputClass}
                  />
                </div>
                <div>
                  <label htmlFor="staff-confirm-pin" className="block font-semibold text-stone-500 mb-1.5">
                    Ulangi PIN Baru
                  </label>
                  <input
                    id="staff-confirm-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value);
                      setError('');
                    }}
                    placeholder="4 angka"
                    className={pinInputClass}
                  />
                </div>
                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-700/20"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan PIN & Masuk'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    revokeStaffToken(pinChange?.token ?? null); // token sementara dari PIN bawaan dicabut
                    setPinChange(null);
                    setNewPin('');
                    setConfirmPin('');
                    setError('');
                  }}
                  className="w-full py-2 rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Batal
                </button>
              </form>
            </>
          ) : (
          <>
          <div className="mb-8">
            <h2 className="text-xl font-extrabold text-stone-900">Masuk ke Panel Manajemen</h2>
            <p className="text-xs text-stone-500 mt-1">
              Gunakan akun peran Anda untuk mengakses sistem.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 text-xs">
            <div>
              <label htmlFor="staff-login-username" className="block font-semibold text-stone-500 mb-1.5">
                Username Akun
              </label>
              <input
                id="staff-login-username"
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setError('');
                }}
                placeholder="Contoh: arfiadjie.owner"
                className={`w-full pb-2.5 bg-transparent border-0 border-b-2 font-mono text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none transition-colors ${
                  error ? 'border-red-400' : 'border-stone-200 focus:border-emerald-600'
                }`}
              />
            </div>

            <div>
              <label htmlFor="staff-login-pin" className="block font-semibold text-stone-500 mb-1.5">
                PIN Keamanan
              </label>
              <input
                id="staff-login-pin"
                type="password"
                required
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  setError('');
                }}
                placeholder="Masukkan PIN 4 digit"
                className={`w-full pb-2.5 bg-transparent border-0 border-b-2 font-mono text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none transition-colors ${
                  error ? 'border-red-400' : 'border-stone-200 focus:border-emerald-600'
                }`}
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-700/20"
            >
              {submitting ? 'Memeriksa...' : 'Masuk Sekarang'}
            </button>

            <button
              type="button"
              onClick={onBackToCatalog}
              className="w-full py-2 rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Katalog Menu Pelanggan
            </button>
          </form>
          </>
          )}
        </div>
      </div>
    </div>
  );
}
