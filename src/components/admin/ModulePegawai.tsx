import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  KeyRound,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatRupiah } from '../../lib/accounting';
import { extractApiError, loginStaff, revokeStaffToken, verifyStaffPin } from '../../lib/apiClient';
import type {
  AppState,
  AttendanceRecord,
  Employee,
  EmployeeDivision,
  UserRole,
} from '../../types';

interface ModulePegawaiProps {
  state: AppState;
  activeRole: UserRole;
  activeEmployeeId: string;
  onSwitchRole: (role: UserRole) => void;
  onSwitchEmployeeAccount: (emp: Employee) => void;
  onAddEmployee: (emp: Omit<Employee, 'id'>) => void;
  onUpdateEmployee: (empId: string, patch: Partial<Employee>) => void;
  onToggleEmployeeStatus: (id: string) => void;
  onClockIn: (
    empId: string,
    status: AttendanceRecord['status'],
    note: string,
    options?: { pinVerified?: boolean; isOwnerOverride?: boolean }
  ) => boolean;
  onClockOut: (
    attendanceId: string,
    options?: { pinVerified?: boolean; isOwnerOverride?: boolean }
  ) => boolean;
  onUpdateAttendanceTasks: (attendanceId: string, tasksDone: number, tasksTotal: number) => void;
  activeSubTab?: 'accounts' | 'attendance' | 'jobdesk' | 'kpi';
  onChangeSubTab?: (tab: 'accounts' | 'attendance' | 'jobdesk' | 'kpi') => void;
}

const DIVISIONS: EmployeeDivision[] = [
  'Waiters & Floor',
  'Kasir & Frontliner',
  'Barista & Kafe',
  'Dapur & Resto',
  'Manajemen',
];

const JOB_DESK_TEMPLATES: Record<EmployeeDivision, string[]> = {
  'Waiters & Floor': [
    'Cek kesiapan meja, nomor QR self-order, tisu & alat makan sebelum buka',
    'Sambut pelanggan, arahkan ke meja & bantu scan QR self-order',
    'Antar pesanan makanan & minuman dari dapur/bar ke meja < 2 menit',
    'Clear-up meja kotor segera setelah tamu selesai & sanitasi permukaan',
    'Jaga kebersihan area floor, cek kondisi toilet & rapikan kursi saat closing',
  ],
  'Kasir & Frontliner': [
    'Buka kasir, hitung modal laci awal shift & cek koneksi printer/QRIS',
    'Layani transaksi tunai, QRIS, Open Bill & verifikasi pesanan meja',
    'Catat pengeluaran kas kecil operasional laci kasir secara real-time',
    'Pastikan seluruh Open Bill sudah dilunasi sebelum pergantian shift',
    'Tutup kasir, hitung uang fisik & rekonsiliasi selisih kas shift',
  ],
  'Barista & Kafe': [
    'Kalibrasi mesin espresso, grinder & cek stok bahan kafe per gram',
    'Racik minuman Coffee, Milk Base & Mocktail sesuai resep BOM',
    'Jaga kecepatan saji minuman < 4 menit & kebersihan meja bar',
    'Catat pemakaian bahan & laporkan stok menipis sebelum jam sibuk',
    'Closing bar, backflush mesin espresso, sanitasi alat & rekap akhir shift',
  ],
  'Dapur & Resto': [
    'Prep bahan baku & masak batch menu etalase Resto sebelum jam makan siang',
    'Pastikan plating & porsi masakan sesuai standar gramasi resep',
    'Kontrol masa simpan etalase (maks 6 jam) & catat waste bila ada sisa',
    'Jaga kebersihan area kompor, chiller & peralatan masak selama shift',
    'Stock opname bahan mentah dapur & matikan gas/peralatan saat closing',
  ],
  Manajemen: [
    'Review laporan Laba Rugi, Arus Kas & Neraca harian',
    'Persetujuan belanja stok supplier & pengadaan aset',
    'Evaluasi KPI mingguan seluruh divisi Kafe, Resto & Waiters',
    'Audit selisih kas rekonsiliasi shift & pantau Open Bill belum lunas',
    'Cek stok bahan kritis & kontrol waste etalase harian',
  ],
};

function detectShiftStatus(shiftStr: string): {
  status: 'Hadir' | 'Terlambat';
  shiftStart: string | null;
  lateMinutes: number;
} {
  const match = shiftStr.match(/(\d{2}):(\d{2})/);
  if (!match) return { status: 'Hadir', shiftStart: null, lateMinutes: 0 };
  const startMins = Number(match[1]) * 60 + Number(match[2]);
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const diff = nowMins - startMins;
  if (diff > 15) {
    return { status: 'Terlambat', shiftStart: `${match[1]}:${match[2]}`, lateMinutes: diff };
  }
  return { status: 'Hadir', shiftStart: `${match[1]}:${match[2]}`, lateMinutes: 0 };
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function ModulePegawai({
  state,
  activeRole,
  activeEmployeeId,
  onSwitchRole,
  onSwitchEmployeeAccount,
  onAddEmployee,
  onUpdateEmployee,
  onToggleEmployeeStatus,
  onClockIn,
  onClockOut,
  onUpdateAttendanceTasks,
  activeSubTab,
  onChangeSubTab,
}: ModulePegawaiProps) {
  const [internalSubTab, setInternalSubTab] = useState<'accounts' | 'attendance' | 'jobdesk' | 'kpi'>('accounts');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: 'accounts' | 'attendance' | 'jobdesk' | 'kpi') => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [divisionFilter, setDivisionFilter] = useState<'Semua' | EmployeeDivision>('Semua');

  // Add / Edit Employee Modal
  const [modalMode, setModalMode] = useState<'add' | 'edit' | 'login' | null>(null);
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('1234');
  const [division, setDivision] = useState<EmployeeDivision>('Waiters & Floor');
  const [role, setRole] = useState<UserRole>('KASIR');
  const [roleLabel, setRoleLabel] = useState('Waiters & Layanan Meja');
  const [shift, setShift] = useState('Shift Pagi-Siang (09:00 - 16:00)');
  const [workDays, setWorkDays] = useState('Senin - Sabtu');
  const [salary, setSalary] = useState(1750000);
  const [phone, setPhone] = useState('0812-0000-0000');
  const [jobDeskText, setJobDeskText] = useState(
    'Sambut pelanggan & bantu scan QR meja\nAntar pesanan ke meja < 2 menit\nJaga kebersihan area & meja'
  );
  const [kpiTarget, setKpiTarget] = useState('Waktu antar < 2 menit & keramahan >= 4.8');
  const [kpiScore, setKpiScore] = useState(90);

  // Login Modal State
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [formError, setFormError] = useState('');

  // Attendance Check-In State
  const [attEmpId, setAttEmpId] = useState(state.employees[1]?.id || state.employees[0]?.id || 'emp_1');
  const [attStatus, setAttStatus] = useState<AttendanceRecord['status']>('Hadir');
  const [attNote, setAttNote] = useState('');
  const [attPin, setAttPin] = useState('');
  const [ownerDirectAtt, setOwnerDirectAtt] = useState(true);

  // Check-Out PIN Modal State (for non-owner verification)
  const [clockOutTarget, setClockOutTarget] = useState<AttendanceRecord | null>(null);
  const [clockOutPin, setClockOutPin] = useState('');

  // Interactive Job Desk checked map per employee for current session
  const [checkedTasks, setCheckedTasks] = useState<Record<string, boolean[]>>({});
  const [newTaskInput, setNewTaskInput] = useState<Record<string, string>>({});

  const isOwner = activeRole === 'PEMILIK';

  const activeEmployee =
    state.employees.find((e) => e.id === activeEmployeeId) || state.employees[0];

  const today = todayIso();
  const attendances = state.attendances || [];
  const todayAttendances = useMemo(() => {
    const byToday = attendances.filter((a) => a.date === today);
    const list = byToday.length > 0 ? byToday : attendances.slice(0, 6);
    if (!isOwner && activeEmployee) {
      return list.filter((a) => a.employeeId === activeEmployee.id);
    }
    return list;
  }, [attendances, today, isOwner, activeEmployee]);

  const filteredEmployees = useMemo(() => {
    if (!isOwner && activeEmployee) {
      return [activeEmployee];
    }
    if (divisionFilter === 'Semua') return state.employees;
    return state.employees.filter((e) => (e.division || 'Manajemen') === divisionFilter);
  }, [state.employees, divisionFilter, isOwner, activeEmployee]);

  const scheduleEmployees = useMemo(() => {
    if (divisionFilter === 'Semua') return state.employees;
    return state.employees.filter((e) => (e.division || 'Manajemen') === divisionFilter);
  }, [state.employees, divisionFilter]);

  const presentCount = todayAttendances.filter((a) => a.status === 'Hadir').length;
  const lateCount = todayAttendances.filter((a) => a.status === 'Terlambat').length;
  const leaveCount = todayAttendances.filter(
    (a) => a.status === 'Izin' || a.status === 'Sakit'
  ).length;
  const checkedInIds = new Set(todayAttendances.map((a) => a.employeeId));
  const notCheckedInCount = state.employees.filter(
    (e) => e.status === 'Aktif' && !checkedInIds.has(e.id)
  ).length;

  const openEditModal = (emp: Employee) => {
    setFormError('');
    setEditingEmpId(emp.id);
    setName(emp.name);
    setUsername(emp.username || emp.name.toLowerCase().replace(/\s+/g, '.'));
    setPin('');
    setDivision(emp.division || 'Kasir & Frontliner');
    setRole(emp.role);
    setRoleLabel(emp.roleLabel);
    setShift(emp.shift);
    setWorkDays(emp.workDays || 'Senin - Sabtu');
    setSalary(emp.monthlySalary);
    setPhone(emp.phone);
    setJobDeskText((emp.jobDesk || []).join('\n'));
    setKpiTarget(emp.kpiTarget || 'Kinerja operasional sesuai standar outlet');
    setKpiScore(emp.kpiScore ?? 90);
    setModalMode('edit');
  };

  const openAddModal = () => {
    setFormError('');
    setEditingEmpId(null);
    setName('');
    setUsername('');
    setPin('');
    setDivision('Waiters & Floor');
    setRole('KASIR');
    setRoleLabel('Waiters & Layanan Meja');
    setShift('Shift Pagi-Siang (09:00 - 16:00)');
    setWorkDays('Senin - Sabtu');
    setSalary(1750000);
    setPhone('0812-0000-0000');
    setJobDeskText(JOB_DESK_TEMPLATES['Waiters & Floor'].join('\n'));
    setKpiTarget('Waktu antar pesanan < 2 menit & zero komplain');
    setKpiScore(90);
    setModalMode('add');
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedJobDesk = jobDeskText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanUsername =
      username.trim().toLowerCase().replace(/\s+/g, '.') ||
      name.trim().toLowerCase().replace(/\s+/g, '.');

    // Username harus unik (tanpa membedakan huruf besar/kecil), karena dipakai untuk login.
    const taken = state.employees.some(
      (x) => x.id !== editingEmpId && (x.username || '').trim().toLowerCase() === cleanUsername
    );
    if (taken) {
      setFormError(`Username "${cleanUsername}" sudah dipakai pegawai lain. Pilih username yang berbeda.`);
      return;
    }
    setFormError('');

    const payload: Omit<Employee, 'id'> = {
      name: name.trim(),
      username: cleanUsername,
      pin: pin.trim() || undefined, // kosong saat ubah = PIN lama dipertahankan
      division,
      role,
      roleLabel: roleLabel.trim() || division,
      shift: shift.trim(),
      workDays: workDays.trim(),
      status: 'Aktif',
      monthlySalary: salary,
      phone: phone.trim(),
      jobDesk: parsedJobDesk,
      kpiTarget: kpiTarget.trim(),
      kpiScore: Math.max(0, Math.min(100, Number(kpiScore) || 0)),
    };

    if (modalMode === 'edit' && editingEmpId) {
      onUpdateEmployee(editingEmpId, payload);
    } else {
      onAddEmployee(payload);
    }
    setModalMode(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      // Masuk ke akun lain diperiksa di server dan mengganti token sesi.
      const { employee: target, pinChangeRequired, pinChangeToken } = await loginStaff(
        loginUsername.trim(),
        loginPin.trim()
      );
      if (pinChangeRequired) {
        // Sesi yang sekarang tetap dipakai; PIN bawaan hanya bisa diganti dari halaman login.
        revokeStaffToken(pinChangeToken);
        setLoginError('PIN akun ini masih PIN bawaan. Keluar, lalu masuk lewat halaman login untuk menggantinya.');
        return;
      }
      onSwitchEmployeeAccount(target);
      setModalMode(null);
      setLoginUsername('');
      setLoginPin('');
    } catch (err) {
      setLoginError(extractApiError(err, 'Username atau PIN tidak cocok. Periksa daftar akun di tabel.'));
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Akun Aktif & Kontrol Akses */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-stone-900">
                Akun Aktif: {activeEmployee?.name}{' '}
                <span className="text-xs font-medium text-emerald-700">
                  (@{activeEmployee?.username || 'owner'})
                </span>
              </div>
              <div className="text-[11px] text-stone-500">
                {activeEmployee?.roleLabel} · {activeEmployee?.shift} ·{' '}
                {activeEmployee?.workDays || 'Senin - Sabtu'}
              </div>
            </div>
          </div>

          {isOwner && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLoginError('');
                  setLoginUsername(state.employees[4]?.username || 'siti.waiters');
                  setLoginPin('');
                  setModalMode('login');
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" /> Ganti Akun Pegawai
              </button>
              <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
                {(['PEMILIK', 'KASIR', 'DAPUR', 'WAITERS'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onSwitchRole(r)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      activeRole === r
                        ? 'bg-stone-900 text-white'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {r === 'PEMILIK'
                      ? 'Pemilik'
                      : r === 'KASIR'
                      ? 'Kasir'
                      : r === 'WAITERS'
                      ? 'Waiters'
                      : 'Dapur'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Filter & Aksi Modul Pegawai */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-stone-100">
            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value as 'Semua' | EmployeeDivision)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-700"
            >
              <option value="Semua">Semua Divisi ({state.employees.length})</option>
              {DIVISIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            {isOwner && (
              <button
                type="button"
                onClick={openAddModal}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Pegawai
              </button>
            )}
        </div>
      </div>

      {/* TAB 1: AKUN, JADWAL & SHIFT */}
      {subTab === 'accounts' && (
        <div className="space-y-4">
          <div className={`grid grid-cols-2 ${isOwner ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3.5 tabular-nums`}>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Pegawai Aktif</div>
              <div className="text-xl font-extrabold text-emerald-700 mt-1">
                {state.employees.filter((e) => e.status === 'Aktif').length} / {state.employees.length} Staf
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Divisi Operasional</div>
              <div className="text-xl font-extrabold text-stone-900 mt-1">
                {new Set(state.employees.map((e) => e.division || 'Manajemen')).size} Divisi
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Sudah Absen Hari Ini</div>
              <div className="text-xl font-extrabold text-stone-900 mt-1">
                {checkedInIds.size} Staf
              </div>
            </div>
            {isOwner && (
              <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
                <div className="text-[11px] text-stone-500 font-medium">Estimasi Payroll / Bln</div>
                <div className="text-xl font-extrabold text-stone-900 mt-1">
                  {formatRupiah(
                    state.employees
                      .filter((e) => e.status === 'Aktif')
                      .reduce((s, e) => s + e.monthlySalary, 0)
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-sm text-stone-900">
                Daftar Akun Pegawai, Divisi &amp; Jadwal Kerja
              </h4>
              <p className="text-[11px] text-stone-500">
                Setiap pegawai memiliki akun login (username + PIN), jadwal shift, serta akses peran masing-masing.
              </p>
            </div>
            {isOwner && (
              <span className="px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-500 text-[11px] font-medium">
                PIN tersimpan terenkripsi. Untuk mengganti, pilih Edit pada pegawai.
              </span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                  <th className="py-3 px-4 font-medium">Nama &amp; Kontak</th>
                  {isOwner && <th className="py-3 px-3 font-medium">Akun &amp; PIN</th>}
                  <th className="py-3 px-3 font-medium">Divisi &amp; Jabatan</th>
                  <th className="py-3 px-3 font-medium">Jadwal Shift &amp; Hari</th>
                  {isOwner && <th className="py-3 px-3 font-medium text-right">Gaji / Bln</th>}
                  <th className="py-3 px-3 font-medium text-center">Status</th>
                  {isOwner && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {scheduleEmployees.map((emp) => {
                  const isCurrent = emp.id === activeEmployeeId;
                  const initials = emp.name
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join('');
                  return (
                    <tr key={emp.id} className={isCurrent ? 'bg-emerald-50/40' : 'hover:bg-stone-50'}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 font-bold text-[11px] flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                              <span>{emp.name}</span>
                              {isCurrent && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  Saya
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-400">{emp.phone}</div>
                          </div>
                        </div>
                      </td>
                      {isOwner && (
                        <td className="py-3 px-3">
                          <div className="font-mono text-[11px] font-semibold text-stone-800">
                            @{emp.username || emp.name.toLowerCase().replace(/\s+/g, '.')}
                          </div>
                          <div className="text-[10px] text-stone-400 font-mono">
                            PIN: ••••
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/70 font-semibold text-[10px]">
                          {emp.division || 'Manajemen'}
                        </span>
                        <div className="text-[11px] text-stone-600 mt-1">{emp.roleLabel}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-stone-800 flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>{emp.shift}</span>
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5">
                          {emp.workDays || 'Senin - Sabtu'}
                        </div>
                      </td>
                      {isOwner && (
                        <td className="py-3 px-3 text-right font-semibold">
                          {formatRupiah(emp.monthlySalary)}
                        </td>
                      )}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          disabled={!isOwner}
                          onClick={() => isOwner && onToggleEmployeeStatus(emp.id)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            emp.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {emp.status}
                        </button>
                      </td>
                      {isOwner && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onSwitchEmployeeAccount(emp)}
                              className="px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <LogIn className="w-3 h-3" /> Masuk
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* TAB 2: ABSENSI HARIAN */}
      {subTab === 'attendance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Hadir Shift Ini</div>
              <div className="text-xl font-extrabold text-emerald-700 mt-1">{presentCount} Staf</div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Terlambat</div>
              <div className="text-xl font-extrabold text-stone-900 mt-1">{lateCount} Staf</div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Izin / Sakit</div>
              <div className="text-xl font-extrabold text-stone-700 mt-1">{leaveCount} Staf</div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-stone-200/90">
              <div className="text-[11px] text-stone-500 font-medium">Belum Absen</div>
              <div className="text-xl font-extrabold text-red-700 mt-1">{notCheckedInCount} Staf</div>
            </div>
          </div>

          {/* Form Check-In Cepat Anti-Manipulasi */}
          {(() => {
            const targetEmpId = isOwner ? attEmpId : activeEmployee?.id || attEmpId;
            const selectedAttEmp = state.employees.find((e) => e.id === targetEmpId);
            const alreadyToday = attendances.find(
              (a) => a.employeeId === targetEmpId && a.date === today
            );
            const liveShift = selectedAttEmp
              ? detectShiftStatus(selectedAttEmp.shift)
              : { status: 'Hadir' as const, shiftStart: null, lateMinutes: 0 };
            const needPin = !(isOwner && ownerDirectAtt);

            return (
              <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <h4 className="font-bold text-sm text-stone-900">
                      Absensi Masuk Terverifikasi (Anti-Manipulasi)
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {liveShift.shiftStart && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          liveShift.status === 'Hadir'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        Jadwal {liveShift.shiftStart} · Otomatis:{' '}
                        {liveShift.status === 'Hadir'
                          ? 'Hadir'
                          : `Terlambat (+${liveShift.lateMinutes} mnt)`}
                      </span>
                    )}
                    {isOwner && (
                      <label className="inline-flex items-center gap-1.5 text-stone-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ownerDirectAtt}
                          onChange={(e) => setOwnerDirectAtt(e.target.checked)}
                          className="accent-emerald-700 rounded"
                        />
                        <span>Catat langsung (Pemilik)</span>
                      </label>
                    )}
                  </div>
                </div>

                {alreadyToday ? (
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
                    <span>
                      <strong>{selectedAttEmp?.name}</strong> sudah absen hari ini pukul{' '}
                      <strong>{alreadyToday.checkIn}</strong> ({alreadyToday.status}). Tidak bisa absen ganda.
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const override = isOwner && ownerDirectAtt;
                      const pinVerified = override
                        ? false
                        : await verifyStaffPin(targetEmpId, attPin).catch(() => false);
                      const ok = onClockIn(targetEmpId, attStatus, attNote, {
                        pinVerified,
                        isOwnerOverride: override,
                      });
                      if (ok) {
                        setAttNote('');
                        setAttPin('');
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs"
                  >
                    {isOwner ? (
                      <select
                        value={attEmpId}
                        onChange={(e) => setAttEmpId(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-stone-300 bg-white font-medium"
                      >
                        {state.employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} — {emp.division || emp.roleLabel}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 font-semibold text-stone-800 flex items-center">
                        {activeEmployee?.name}
                      </div>
                    )}
                    <select
                      value={attStatus}
                      onChange={(e) => setAttStatus(e.target.value as AttendanceRecord['status'])}
                      className="px-3 py-2 rounded-xl border border-stone-300 bg-white font-medium"
                    >
                      <option value="Hadir">
                        Masuk Kerja ({isOwner && ownerDirectAtt ? 'Hadir' : `Auto: ${liveShift.status}`})
                      </option>
                      {isOwner && ownerDirectAtt && (
                        <option value="Terlambat">Terlambat</option>
                      )}
                      <option value="Izin">Izin (Wajib catatan)</option>
                      <option value="Sakit">Sakit (Wajib catatan)</option>
                      {isOwner && <option value="Alpha">Alpha</option>}
                    </select>
                    <input
                      type="text"
                      value={attNote}
                      onChange={(e) => setAttNote(e.target.value)}
                      required={attStatus === 'Izin' || attStatus === 'Sakit'}
                      placeholder={
                        attStatus === 'Izin' || attStatus === 'Sakit'
                          ? 'Alasan izin/sakit (wajib)...'
                          : 'Catatan shift (opsional)...'
                      }
                      className="px-3 py-2 rounded-xl border border-stone-300"
                    />
                    {needPin ? (
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={attPin}
                        onChange={(e) => setAttPin(e.target.value)}
                        placeholder="PIN 4-digit..."
                        className="px-3 py-2 rounded-xl border border-stone-300 font-mono"
                      />
                    ) : (
                      <div className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-[11px] text-stone-500 flex items-center">
                        Otorisasi Pemilik aktif
                      </div>
                    )}
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <UserCheck className="w-4 h-4" /> Absen Masuk
                    </button>
                  </form>
                )}
              </div>
            );
          })()}

          {/* Tabel Riwayat Absensi */}
          <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
              <h4 className="font-bold text-sm text-stone-900">Rekap Kehadiran Shift</h4>
              <span className="text-[11px] text-stone-500">Tanggal: {today}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 bg-stone-50/80">
                    <th className="py-3 px-4 font-medium">Pegawai</th>
                    <th className="py-3 px-3 font-medium">Tanggal</th>
                    <th className="py-3 px-3 font-medium">Jam Masuk</th>
                    <th className="py-3 px-3 font-medium">Jam Pulang</th>
                    <th className="py-3 px-3 font-medium">Progres Tugas</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {todayAttendances.map((att) => (
                    <tr key={att.id} className="hover:bg-stone-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900">{att.employeeName}</div>
                        <div className="text-[11px] text-stone-400">
                          {att.roleLabel}
                          {att.note ? ` · ${att.note}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-stone-600">{att.date}</td>
                      <td className="py-3 px-3 font-semibold text-stone-900">{att.checkIn}</td>
                      <td className="py-3 px-3 text-stone-700">{att.checkOut || 'Belum pulang'}</td>
                      <td className="py-3 px-3 text-stone-700">
                        {att.tasksDone ?? 0}/{att.tasksTotal ?? 0} tugas
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            att.status === 'Hadir'
                              ? 'bg-emerald-50 text-emerald-700'
                              : att.status === 'Terlambat'
                              ? 'bg-yellow-50 text-yellow-800'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {att.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!att.checkOut ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (isOwner) {
                                onClockOut(att.id, { isOwnerOverride: true });
                              } else {
                                setClockOutPin('');
                                setClockOutTarget(att);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <LogOut className="w-3 h-3" /> Pulang
                          </button>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-semibold">Selesai</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: JOB DESK & TUGAS HARIAN */}
      {subTab === 'jobdesk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredEmployees.map((emp) => {
            const tasks = emp.jobDesk || [];
            const empChecks = checkedTasks[emp.id] || tasks.map(() => false);
            const doneCount = empChecks.filter(Boolean).length;
            const latestAtt = todayAttendances.find((a) => a.employeeId === emp.id);

            return (
              <div
                key={emp.id}
                className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-stone-900">{emp.name}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                        {emp.division || emp.roleLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      {emp.shift} · {emp.workDays || 'Senin - Sabtu'}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-stone-100 text-stone-800 text-[11px] font-bold tabular-nums">
                    {doneCount}/{tasks.length} Selesai
                  </span>
                </div>

                <div className="space-y-1.5">
                  {tasks.length === 0 ? (
                    <div className="text-xs text-stone-400 italic py-2">
                      Belum ada job desk tertulis untuk pegawai ini.
                    </div>
                  ) : (
                    tasks.map((task, idx) => {
                      const isDone = !!empChecks[idx];
                      return (
                        <div
                          key={`${emp.id}-task-${idx}`}
                          className={`flex items-start justify-between gap-2 p-2.5 rounded-xl border text-xs transition ${
                            isDone
                              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                              : 'bg-stone-50/70 border-stone-200/80 text-stone-700 hover:bg-stone-100/70'
                          }`}
                        >
                          <label className="flex items-start gap-2.5 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isDone}
                              onChange={() => {
                                const next = tasks.map((_, i) =>
                                  i === idx ? !empChecks[i] : !!empChecks[i]
                                );
                                setCheckedTasks((prev) => ({ ...prev, [emp.id]: next }));
                                if (latestAtt) {
                                  onUpdateAttendanceTasks(
                                    latestAtt.id,
                                    next.filter(Boolean).length,
                                    tasks.length
                                  );
                                }
                              }}
                              className="mt-0.5 accent-emerald-700 rounded"
                            />
                            <span className={isDone ? 'line-through' : ''}>{task}</span>
                          </label>
                          {isOwner && (
                            <button
                              type="button"
                              title="Hapus tugas"
                              onClick={() =>
                                onUpdateEmployee(emp.id, {
                                  jobDesk: tasks.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1 text-stone-400 hover:text-rose-600 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Tambah Tugas Job Desk Cepat (Khusus Pemilik) */}
                {isOwner && (
                  <div className="space-y-2 pt-2 border-t border-stone-100">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const txt = (newTaskInput[emp.id] || '').trim();
                        if (!txt) return;
                        onUpdateEmployee(emp.id, { jobDesk: [...tasks, txt] });
                        setNewTaskInput((prev) => ({ ...prev, [emp.id]: '' }));
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newTaskInput[emp.id] || ''}
                        onChange={(e) =>
                          setNewTaskInput((prev) => ({ ...prev, [emp.id]: e.target.value }))
                        }
                        placeholder="Tambah tugas job desk baru..."
                        className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold"
                      >
                        + Tugas
                      </button>
                    </form>
                    <button
                      type="button"
                      onClick={() => {
                        const div = (emp.division || 'Waiters & Floor') as EmployeeDivision;
                        const tpl = JOB_DESK_TEMPLATES[div] || [];
                        const merged = Array.from(new Set([...tasks, ...tpl]));
                        onUpdateEmployee(emp.id, { jobDesk: merged });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      <Sparkles className="w-3 h-3" /> + Lengkapi dari Template {emp.division || 'Divisi'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: KPI KARYAWAN */}
      {subTab === 'kpi' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredEmployees.map((emp) => {
            const score = emp.kpiScore ?? 90;
            const empAttCount = attendances.filter((a) => a.employeeId === emp.id).length;
            return (
              <div
                key={emp.id}
                className="bg-white p-5 rounded-2xl border border-stone-200/90 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-stone-900">{emp.name}</div>
                      <div className="text-[11px] text-stone-500">
                        {emp.division || 'Manajemen'} · {emp.roleLabel}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-xs font-extrabold tabular-nums ${
                        score >= 90
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : score >= 75
                          ? 'bg-stone-100 text-stone-800'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {score} / 100
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2.5 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        score >= 90
                          ? 'bg-emerald-600'
                          : score >= 75
                          ? 'bg-emerald-400'
                          : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 text-xs space-y-1">
                    <div className="font-semibold text-stone-800 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-emerald-700" /> Target KPI
                    </div>
                    <p className="text-[11px] text-stone-600">
                      {emp.kpiTarget || 'Kinerja operasional sesuai standar outlet'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-[11px]">
                  <span className="text-stone-500">
                    Kehadiran tercatat: <strong className="text-stone-800">{empAttCount}x</strong>
                  </span>
                  {isOwner && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEmployee(emp.id, { kpiScore: Math.max(0, score - 2) })
                        }
                        className="px-2 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 font-bold"
                      >
                        -2
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEmployee(emp.id, { kpiScore: Math.min(100, score + 2) })
                        }
                        className="px-2 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                      >
                        +2
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        className="px-2 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 font-semibold"
                      >
                        Atur
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Log Aktivitas (Khusus Pemilik) */}
      {isOwner && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-2.5">
        <h4 className="font-bold text-sm text-stone-900">Log Aktivitas & Absensi Terbaru</h4>
        <div className="space-y-2 max-h-52 overflow-y-auto">
          {state.activityLogs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl border border-stone-200/80 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-semibold text-stone-900">{log.actor}</span>{' '}
                <span className="text-stone-600">— {log.action}</span>
              </div>
              <span className="text-[11px] text-stone-400">
                {log.module} · {log.time}
              </span>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Modal Tambah / Edit Pegawai */}
      {(modalMode === 'add' || modalMode === 'edit') && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200 max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">
                {modalMode === 'edit' ? 'Edit Akun, Jadwal & KPI Pegawai' : 'Tambah Pegawai Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="p-5 space-y-3 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Siti Rahmawati"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Nomor HP / WA</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Username Akun</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="siti.waiters"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">PIN Login (4 digit)</label>
                  <input
                    type="text"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder={modalMode === 'edit' ? 'Kosongkan bila tidak diganti' : '4 angka'}
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    required={modalMode === 'add'}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Divisi</label>
                  <select
                    value={division}
                    onChange={(e) => setDivision(e.target.value as EmployeeDivision)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Hak Akses</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="KASIR">Kasir / Waiters</option>
                    <option value="DAPUR">Staf Dapur</option>
                    <option value="PEMILIK">Pemilik</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Jadwal Shift</label>
                  <input
                    type="text"
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Hari Kerja</label>
                  <input
                    type="text"
                    value={workDays}
                    onChange={(e) => setWorkDays(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Gaji / Bulan</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={salary}
                    onChange={(e) => setSalary(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block font-semibold text-stone-700 mb-1">Target KPI</label>
                  <input
                    type="text"
                    value={kpiTarget}
                    onChange={(e) => setKpiTarget(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Skor KPI (0-100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kpiScore}
                    onChange={(e) => setKpiScore(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Job Desk / Tugas Harian (1 baris = 1 tugas)
                </label>
                <textarea
                  rows={3}
                  value={jobDeskText}
                  onChange={(e) => setJobDeskText(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>

              {formError && (
                <p role="alert" className="text-red-600 font-semibold">
                  {formError}
                </p>
              )}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  {modalMode === 'edit' ? 'Simpan Perubahan' : 'Simpan Pegawai'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Login Akun Pegawai */}
      {modalMode === 'login' && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="font-bold text-sm text-stone-900">Login Akun Pegawai</h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleLoginSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Username Pegawai</label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Contoh: siti.waiters"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">PIN Login</label>
                <input
                  type="password"
                  required
                  value={loginPin}
                  onChange={(e) => setLoginPin(e.target.value)}
                  placeholder="Masukkan PIN akun tersebut"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
                />
              </div>
              {loginError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px]">
                  {loginError}
                </div>
              )}
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900">
                Masuk memakai username dan PIN akun tujuan. PIN diperiksa di server.
              </div>
              <div className="pt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Masuk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Verifikasi PIN Check-Out */}
      {clockOutTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xs w-full p-5 shadow-2xl border border-stone-200 space-y-3 text-xs">
            <h3 className="font-bold text-sm text-stone-900">Konfirmasi Pulang (Check-Out)</h3>
            <p className="text-[11px] text-stone-500">
              Masukkan PIN 4-digit milik <strong>{clockOutTarget.employeeName}</strong> untuk mencatat jam pulang.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const pinVerified = await verifyStaffPin(clockOutTarget.employeeId, clockOutPin).catch(() => false);
                const ok = onClockOut(clockOutTarget.id, { pinVerified });
                if (ok) {
                  setClockOutTarget(null);
                  setClockOutPin('');
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                required
                autoFocus
                value={clockOutPin}
                onChange={(e) => setClockOutPin(e.target.value)}
                placeholder="PIN 4-digit..."
                className="w-full px-3 py-2 border border-stone-300 rounded-xl font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClockOutTarget(null)}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl bg-stone-900 text-white font-semibold"
                >
                  Catat Pulang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
