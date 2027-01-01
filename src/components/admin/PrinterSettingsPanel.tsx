import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  Loader2,
  Monitor,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Usb,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { getAuthToken } from '../../lib/apiClient';
import {
  getElectronPOS,
  listConnectedDevicesOnHost,
  loadExtraPosSettings,
  loadPrinters,
  playOnlineOrderChime,
  PRINTER_BRANDS,
  printDirectToAddress,
  ROUTABLE_MENU_CATEGORIES,
  saveExtraPosSettings,
  savePrinters,
  scanBluetoothPrinter,
  scanSerialPrinter,
  scanUsbPrinter,
  sendToRawbt,
  triggerCashDrawer,
  type DetectedLocalDevice,
  type ExtraPosSettings,
  type PrinterBrand,
  type PrinterConfig,
  type PrinterConnectionType,
  type PrinterStation,
} from '../../lib/printerManager';

interface DiscoveredDevice {
  kind: PrinterConnectionType;
  name: string;
  address: string;
  detail: string;
}

export function PrinterSettingsPanel() {
  const [printers, setPrinters] = useState<PrinterConfig[]>(() => loadPrinters());
  const [extra, setExtra] = useState<ExtraPosSettings>(() => loadExtraPosSettings());
  const [editingPrinter, setEditingPrinter] = useState<PrinterConfig | null>(null);
  const [showBrandPicker, setShowBrandPicker] = useState(false);
  const [showDiscoveryModal, setShowDiscoveryModal] = useState(false);
  const [isNewPrinter, setIsNewPrinter] = useState(false);
  const [scanningWifi, setScanningWifi] = useState(false);
  const [scanningBt, setScanningBt] = useState(false);
  const [scanningUsb, setScanningUsb] = useState(false);
  const [localDevices, setLocalDevices] = useState<DetectedLocalDevice[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [localTestNotice, setLocalTestNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredDevice[]>([]);
  const [btPendingConfirm, setBtPendingConfirm] = useState<DiscoveredDevice | null>(null);
  const [scannedSubnet, setScannedSubnet] = useState('');
  const [subnetOverride, setSubnetOverride] = useState('');
  const [detectedInterfaces, setDetectedInterfaces] = useState<
    Array<{ name: string; address: string; subnet: string }>
  >([]);
  const [discoveryMsg, setDiscoveryMsg] = useState('');
  const [testingPrint, setTestingPrint] = useState(false);
  const [testPrintMsg, setTestPrintMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<string>('');
  const electronPOS = getElectronPOS();

  const refreshLocalDevices = async () => {
    setLoadingLocal(true);
    try {
      const list = await listConnectedDevicesOnHost(getAuthToken());
      setLocalDevices(list);
    } finally {
      setLoadingLocal(false);
    }
  };

  useEffect(() => {
    void refreshLocalDevices();
  }, []);

  const assignDeviceToStation = (dev: { kind: PrinterConnectionType; name: string; address: string }, station: PrinterStation = 'KASIR') => {
    const existing = printers.find((p) => p.station === station);
    if (existing) {
      persistPrinters(
        printers.map((p) =>
          p.id === existing.id
            ? { ...p, connectionType: dev.kind, address: dev.address, series: dev.name, enabled: true }
            : p
        )
      );
      setLocalTestNotice({
        ok: true,
        text: `${dev.name} (${dev.address}) dipasang ke stasiun ${station} — siap cetak langsung tanpa dialog browser.`,
      });
    }
  };

  const handleWindowsPrintersScan = async () => {
    if (!electronPOS) return;
    setDiscoveryMsg('Memeriksa daftar printer yang terpasang di Windows...');
    try {
      const list = await electronPOS.getPrinters();
      const mapped: DiscoveredDevice[] = list.map((p) => ({
        kind: 'WIFI',
        name: p.displayName || p.name,
        address: `WIN:${p.name}`,
        detail: p.isDefault ? 'Printer Default Windows' : 'Printer Terpasang di Windows',
      }));
      setDiscoveredDevices(mapped);
      setDiscoveryMsg(
        mapped.length > 0
          ? `Ditemukan ${mapped.length} printer Windows. Klik salah satu untuk menghubungkan.`
          : 'Tidak ada printer yang terpasang di Windows.'
      );
    } catch {
      setDiscoveryMsg('Gagal membaca daftar printer Windows.');
    }
  };

  const persistPrinters = (next: PrinterConfig[]) => {
    setPrinters(next);
    savePrinters(next);
  };

  const persistExtra = (next: ExtraPosSettings) => {
    setExtra(next);
    saveExtraPosSettings(next);
  };

  const openAddPrinter = () => {
    setIsNewPrinter(true);
    setTestPrintMsg(null);
    setShowBrandPicker(true);
    setEditingPrinter({
      id: `prt_${Date.now()}`,
      station: 'KASIR',
      label: 'Printer Baru',
      brand: 'Silicon',
      series: 'SP-201',
      connectionType: 'WIFI',
      address: 'TCP:192.168.110.67',
      columns: 46,
      copies: 1,
      printLogo: true,
      autoPrint: true,
      isCashierPrinter: false,
      enabled: true,
    });
  };

  const runWifiDiscovery = async (customSubnet?: string) => {
    const targetSubnet = (customSubnet ?? subnetOverride).trim();
    setScanningWifi(true);
    setDiscoveryMsg(
      targetSubnet
        ? `Sedang memindai jaringan Wi-Fi ${targetSubnet}.x (port 9100 & 631)...`
        : 'Sedang mendeteksi Wi-Fi aktif & memindai printer (port 9100 & 631)...'
    );
    try {
      const token = getAuthToken();
      const res = await fetch('/api/v1/printers/scan-wifi', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(targetSubnet ? { subnet: targetSubnet } : {}),
      });
      const data = await res.json();
      if (res.status === 401) {
        setDiscoveryMsg('Sesi login staf habis. Silakan keluar dan login ulang terlebih dahulu.');
        return;
      }
      setScannedSubnet(data.subnet || '');
      if (Array.isArray(data.interfaces)) {
        setDetectedInterfaces(data.interfaces);
      }
      if (res.ok && Array.isArray(data.printers)) {
        const wifiList: DiscoveredDevice[] = data.printers.map(
          (p: { ip: string; port: number; latencyMs: number }) => ({
            kind: 'WIFI',
            name: `Printer Jaringan (${p.ip})`,
            address: `TCP:${p.ip}`,
            detail: `Port ${p.port} aktif · ${p.latencyMs} ms`,
          })
        );
        setDiscoveredDevices((prev) => [
          ...prev.filter((d) => d.kind === 'BLUETOOTH'),
          ...wifiList,
        ]);
        setDiscoveryMsg(
          wifiList.length > 0
            ? `Ditemukan ${wifiList.length} printer Wi-Fi aktif di subnet ${data.subnet}.`
            : `Pemindaian subnet ${data.subnet} selesai. Belum ada printer port 9100/631 yang merespons — pastikan PC & printer di Wi-Fi yang sama, atau isi subnet manual di bawah.`
        );
      } else {
        setDiscoveryMsg(data.error || 'Gagal memindai jaringan Wi-Fi.');
      }
    } catch {
      setDiscoveryMsg('Tidak dapat menghubungi backend pemindai Wi-Fi.');
    } finally {
      setScanningWifi(false);
    }
  };

  const openDeviceDiscovery = () => {
    setShowDiscoveryModal(true);
    setBtPendingConfirm(null);
    void refreshLocalDevices().then(() => {
      void listConnectedDevicesOnHost(getAuthToken()).then((locals) => {
        if (locals.length > 0) {
          setDiscoveredDevices(
            locals.map((d) => ({
              kind: d.kind,
              name: d.name,
              address: d.address,
              detail: d.detail,
            }))
          );
        }
      });
    });
    void runWifiDiscovery();
  };

  const handleUsbScan = async () => {
    setScanningUsb(true);
    setDiscoveryMsg('Membuka pemilihan printer USB (WebUSB)...');
    const res = await scanUsbPrinter();
    setScanningUsb(false);
    if (res.ok) {
      const dev: DiscoveredDevice = {
        kind: 'USB',
        name: res.name,
        address: res.address,
        detail: 'WebUSB Terhubung · Cetak langsung tanpa dialog browser',
      };
      setDiscoveredDevices((prev) => [dev, ...prev.filter((d) => d.address !== dev.address)]);
      setDiscoveryMsg(`Printer USB "${res.name}" terdeteksi dan siap digunakan.`);
      void refreshLocalDevices();
    } else {
      setDiscoveryMsg(res.error);
    }
  };

  const handleSerialScan = async () => {
    setDiscoveryMsg('Membuka pemilihan port Serial / COM (USB-Serial atau Bluetooth SPP)...');
    const res = await scanSerialPrinter();
    if (res.ok) {
      const dev: DiscoveredDevice = {
        kind: 'USB',
        name: res.name,
        address: res.address,
        detail: 'Port Serial/COM · Cetak langsung tanpa dialog browser',
      };
      setDiscoveredDevices((prev) => [dev, ...prev.filter((d) => d.address !== dev.address)]);
      setDiscoveryMsg(`Port "${res.name}" terhubung dan siap digunakan.`);
      void refreshLocalDevices();
    } else {
      setDiscoveryMsg(res.error);
    }
  };

  const handleBluetoothScan = async () => {
    setScanningBt(true);
    setBtPendingConfirm(null);
    setDiscoveryMsg('Membuka pemindai perangkat Bluetooth terdekat...');
    const res = await scanBluetoothPrinter();
    setScanningBt(false);
    if (res.ok) {
      const dev: DiscoveredDevice = {
        kind: 'BLUETOOTH',
        name: res.name,
        address: res.address,
        detail: 'Perangkat Bluetooth terdeteksi — siap dihubungkan',
      };
      setBtPendingConfirm(dev);
      setDiscoveredDevices((prev) => [
        dev,
        ...prev.filter((d) => d.address !== dev.address),
      ]);
      setDiscoveryMsg(`Perangkat Bluetooth "${res.name}" terdeteksi! Silakan konfirmasi koneksi.`);
    } else {
      setDiscoveryMsg(res.error);
    }
  };

  const confirmUseDevice = (dev: DiscoveredDevice) => {
    if (!editingPrinter) return;
    setEditingPrinter({
      ...editingPrinter,
      connectionType: dev.kind,
      address: dev.address,
      series:
        dev.kind === 'BLUETOOTH' && (!editingPrinter.series || editingPrinter.series === 'SP-201')
          ? dev.name
          : editingPrinter.series,
    });
    setBtPendingConfirm(null);
    setShowDiscoveryModal(false);
  };

  const handleSavePrinter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrinter) return;
    const exists = printers.some((p) => p.id === editingPrinter.id);
    const next = exists
      ? printers.map((p) => (p.id === editingPrinter.id ? editingPrinter : p))
      : [...printers, editingPrinter];
    persistPrinters(next);
    setEditingPrinter(null);
    setIsNewPrinter(false);
  };

  const handleDeletePrinter = (id: string) => {
    persistPrinters(printers.filter((p) => p.id !== id));
    setEditingPrinter(null);
  };

  const handleTestPrint = async () => {
    if (!editingPrinter) return;
    setTestingPrint(true);
    setTestPrintMsg(null);
    const testText = `DAPOER KATENDJO\nTest Cetak ${editingPrinter.station}\n${editingPrinter.brand} ${editingPrinter.series}\n${new Date().toLocaleString('id-ID')}`;
    const token = getAuthToken();
    const res = await printDirectToAddress({
      address: editingPrinter.address,
      text: testText,
      authToken: token,
    });
    setTestPrintMsg({
      ok: res.ok,
      text: res.message,
    });
    setTestingPrint(false);
  };

  return (
    <div className="space-y-5">
      {/* Perangkat Terhubung Langsung di Perangkat Ini (USB / Bluetooth / Serial / Windows) */}
      <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
              <Usb className="w-4 h-4 text-sky-700" />
              Perangkat Printer Terhubung di Perangkat Ini
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Cetak langsung via USB, Bluetooth, Serial COM, atau Wi-Fi/LAN tanpa dialog print browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleUsbScan()}
              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center gap-1"
            >
              <Usb className="w-3.5 h-3.5" /> Hubungkan USB
            </button>
            <button
              type="button"
              onClick={() => void handleBluetoothScan()}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold inline-flex items-center gap-1"
            >
              <Bluetooth className="w-3.5 h-3.5" /> Hubungkan Bluetooth
            </button>
            <button
              type="button"
              onClick={() => void handleSerialScan()}
              className="px-2.5 py-1.5 rounded-lg bg-stone-700 hover:bg-stone-800 text-white font-semibold inline-flex items-center gap-1"
            >
              <Radio className="w-3.5 h-3.5" /> Port Serial/COM
            </button>
            <button
              type="button"
              onClick={() => void refreshLocalDevices()}
              disabled={loadingLocal}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLocal ? 'animate-spin' : ''}`} /> Segarkan
            </button>
          </div>
        </div>

        {localTestNotice && (
          <div
            className={`mx-5 mt-3 px-3 py-2 rounded-xl border text-[11px] flex items-center gap-2 ${
              localTestNotice.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{localTestNotice.text}</span>
          </div>
        )}

        <div className="divide-y divide-stone-100">
          {localDevices.length === 0 ? (
            <div className="px-5 py-4 text-[11px] text-stone-500">
              Belum ada perangkat USB, Bluetooth, atau Port Serial yang dipasangkan ke browser/perangkat ini.
              Klik <b>Hubungkan USB</b>, <b>Hubungkan Bluetooth</b>, atau <b>Port Serial/COM</b> di atas untuk mendaftarkan printer Anda.
            </div>
          ) : (
            localDevices.map((dev) => (
              <div
                key={`${dev.transport}-${dev.address}`}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 font-bold text-[10px]">
                    {dev.transport}
                  </span>
                  <div>
                    <div className="font-bold text-stone-900">{dev.name}</div>
                    <div className="text-[11px] text-stone-500 font-mono">
                      {dev.address} · {dev.detail}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await printDirectToAddress({
                        address: dev.address,
                        text: `DAPOER KATENDJO\nTest Cetak Langsung\n${dev.name}\n${new Date().toLocaleString('id-ID')}`,
                        authToken: getAuthToken(),
                      });
                      setLocalTestNotice({ ok: res.ok, text: res.message });
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold"
                  >
                    Test Cetak
                  </button>
                  <button
                    type="button"
                    onClick={() => assignDeviceToStation(dev, 'KASIR')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                  >
                    Pakai di Kasir
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Daftar Printer gaya Olsera */}
      <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
              <Printer className="w-4 h-4 text-emerald-700" />
              Printer
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Klik stasiun printer untuk mengatur koneksi Wi-Fi / Bluetooth &amp; pencarian perangkat.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddPrinter}
            className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Printer
          </button>
        </div>

        <div className="divide-y divide-stone-100">
          {printers.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setIsNewPrinter(false);
                setShowBrandPicker(false);
                setTestPrintMsg(null);
                setEditingPrinter(p);
              }}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-emerald-50/40 transition"
            >
              <div className="space-y-1">
                <div className="font-bold text-stone-900 text-xs tracking-wide">{p.station}</div>
                <div className="grid grid-cols-[64px_1fr] gap-y-0.5 text-[11px] text-stone-500">
                  <span>Model</span>
                  <span className="text-stone-800 font-medium">
                    {p.brand} {p.series}
                  </span>
                  <span>Koneksi</span>
                  <span className="text-stone-700 font-mono">{p.address}</span>
                  {p.station !== 'KASIR' && p.categories && p.categories.length > 0 && (
                    <>
                      <span>Kategori</span>
                      <span className="text-emerald-700 font-semibold">
                        {p.categories.join(', ')}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-stone-600">
                  {p.enabled ? 'Telah Diaktifkan' : 'Nonaktif'}
                </span>
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    p.enabled ? 'bg-emerald-500' : 'bg-stone-300'
                  }`}
                />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Pengaturan Tambahan POS */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3 text-xs">
        <h4 className="font-bold text-sm text-stone-900 flex items-center gap-2">
          <Monitor className="w-4 h-4 text-emerald-700" />
          Tambahan
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3 rounded-xl border border-stone-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-stone-800">Customer Facing Display</span>
              <input
                type="checkbox"
                checked={extra.customerDisplayEnabled}
                onChange={(e) =>
                  persistExtra({ ...extra, customerDisplayEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-emerald-700"
              />
            </div>
            <input
              type="text"
              value={extra.customerDisplayIp}
              onChange={(e) => persistExtra({ ...extra, customerDisplayIp: e.target.value })}
              placeholder="Alamat IP Display"
              className="w-full px-3 py-1.5 border border-stone-300 rounded-lg font-mono text-[11px]"
            />
          </div>
          <div className="p-3 rounded-xl border border-stone-200 space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-semibold text-stone-800">Layar Kasir Selalu Nyala</span>
              <input
                type="checkbox"
                checked={extra.keepScreenAwake}
                onChange={(e) => persistExtra({ ...extra, keepScreenAwake: e.target.checked })}
                className="w-4 h-4 accent-emerald-700"
              />
            </label>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-stone-800">Buka Laci Kas</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await triggerCashDrawer(getAuthToken());
                    setDrawerNotice(res.message);
                  }}
                  className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-semibold"
                >
                  Buka Laci
                </button>
                <input
                  type="checkbox"
                  checked={extra.openCashDrawer}
                  onChange={(e) => persistExtra({ ...extra, openCashDrawer: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
              </div>
            </div>
            {drawerNotice && (
              <div className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200">
                {drawerNotice}
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-stone-100">
              <div>
                <span className="font-semibold text-stone-800">Mode RawBT (Tablet Android)</span>
                <div className="text-[10px] text-stone-500">
                  Cetak langsung 1-klik dari Vercel/Chrome ke RawBT
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = sendToRawbt('DAPOER KATENDJO\nTest Cetak via RawBT Android\nOK!');
                    setDrawerNotice(res.message);
                  }}
                  className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold"
                >
                  Tes RawBT
                </button>
                <input
                  type="checkbox"
                  checked={Boolean(extra.useRawbtAndroid)}
                  onChange={(e) => persistExtra({ ...extra, useRawbtAndroid: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-stone-800">Suara Notifikasi Pesanan Online</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={playOnlineOrderChime}
                  className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold inline-flex items-center gap-1"
                >
                  <Volume2 className="w-3 h-3" /> Tes
                </button>
                <input
                  type="checkbox"
                  checked={extra.onlineOrderSound}
                  onChange={(e) => persistExtra({ ...extra, onlineOrderSound: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Detail / Edit Printer (Gaya Olsera) */}
      {editingPrinter && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200 max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 bg-sky-700 text-white flex items-center justify-between">
              <div>
                <div className="font-bold text-sm">{editingPrinter.brand}</div>
                <div className="text-[11px] text-sky-100">{editingPrinter.station}</div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPrinter(null)}
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {showBrandPicker ? (
              <div className="p-5 space-y-3 text-xs overflow-y-auto">
                <div className="font-bold text-sm text-stone-900">Merk Printer</div>
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                  {PRINTER_BRANDS.map((brand) => (
                    <label
                      key={brand}
                      className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-sky-50/50"
                    >
                      <input
                        type="radio"
                        name="printer_brand"
                        checked={editingPrinter.brand === brand}
                        onChange={() =>
                          setEditingPrinter({ ...editingPrinter, brand: brand as PrinterBrand })
                        }
                        className="accent-sky-600"
                      />
                      <span className="font-medium text-stone-800">{brand}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowBrandPicker(false)}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold uppercase"
                >
                  PILIH
                </button>
              </div>
            ) : (
              <form onSubmit={handleSavePrinter} className="p-5 space-y-3 text-xs overflow-y-auto">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Stasiun</label>
                    <select
                      value={editingPrinter.station}
                      onChange={(e) =>
                        setEditingPrinter({
                          ...editingPrinter,
                          station: e.target.value as PrinterStation,
                        })
                      }
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white font-semibold"
                    >
                      <option value="KASIR">KASIR</option>
                      <option value="BAR">BAR</option>
                      <option value="KITCHEN">KITCHEN</option>
                      <option value="CHECKER">CHECKER</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Merk Printer</label>
                    <button
                      type="button"
                      onClick={() => setShowBrandPicker(true)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white text-left font-semibold flex items-center justify-between"
                    >
                      <span>{editingPrinter.brand}</span>
                      <span className="text-[10px] text-sky-700">Pilih</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-500 mb-1">Jenis Koneksi</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['WIFI', 'BLUETOOTH', 'USB'] as PrinterConnectionType[]).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() =>
                          setEditingPrinter({ ...editingPrinter, connectionType: type })
                        }
                        className={`py-2 px-2 rounded-xl border font-bold text-[11px] transition ${
                          editingPrinter.connectionType === type
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {type === 'WIFI' ? 'Wi-Fi / LAN' : type === 'BLUETOOTH' ? 'Bluetooth' : 'USB / Serial'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Alamat Printer + Tombol Pencarian 🔍 persis gaya Olsera */}
                <div>
                  <label className="block text-[11px] text-stone-500 mb-1">Alamat Printer</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      value={editingPrinter.address}
                      onChange={(e) =>
                        setEditingPrinter({ ...editingPrinter, address: e.target.value })
                      }
                      className="flex-1 px-3 py-2 border border-stone-300 rounded-xl font-mono text-stone-900"
                    />
                    <button
                      type="button"
                      onClick={openDeviceDiscovery}
                      title="Cari Printer Wi-Fi & Bluetooth"
                      className="w-10 h-9 rounded-full border border-stone-300 bg-stone-50 hover:bg-sky-50 hover:border-sky-400 text-stone-700 hover:text-sky-700 flex items-center justify-center shrink-0 transition"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-stone-500 mb-1">Series Printer</label>
                  <input
                    type="text"
                    value={editingPrinter.series}
                    onChange={(e) =>
                      setEditingPrinter({ ...editingPrinter, series: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Kolom Resi</label>
                    <input
                      type="number"
                      min={32}
                      max={64}
                      value={editingPrinter.columns}
                      onChange={(e) =>
                        setEditingPrinter({
                          ...editingPrinter,
                          columns: Number(e.target.value) || 46,
                        })
                      }
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Jumlah Salinan</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={editingPrinter.copies}
                      onChange={(e) =>
                        setEditingPrinter({
                          ...editingPrinter,
                          copies: Number(e.target.value) || 1,
                        })
                      }
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  {editingPrinter.station !== 'KASIR' && (
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                      <div className="font-semibold text-stone-800">
                        Kategori Menu yang Dicetak ({editingPrinter.station})
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {ROUTABLE_MENU_CATEGORIES.map((cat) => {
                          const selected = (editingPrinter.categories || []).includes(cat);
                          return (
                            <label
                              key={cat}
                              className="flex items-center gap-2 text-[11px] text-stone-700 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={(e) => {
                                  const prevCats = editingPrinter.categories || [];
                                  const nextCats = e.target.checked
                                    ? [...prevCats, cat]
                                    : prevCats.filter((c) => c !== cat);
                                  setEditingPrinter({
                                    ...editingPrinter,
                                    categories: nextCats,
                                  });
                                }}
                                className="w-3.5 h-3.5 accent-emerald-700"
                              />
                              <span>{cat}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-stone-700">Cetak Logo</span>
                    <input
                      type="checkbox"
                      checked={editingPrinter.printLogo}
                      onChange={(e) =>
                        setEditingPrinter({ ...editingPrinter, printLogo: e.target.checked })
                      }
                      className="w-4 h-4 accent-sky-600"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-stone-700">Auto Cetak</span>
                    <input
                      type="checkbox"
                      checked={editingPrinter.autoPrint}
                      onChange={(e) =>
                        setEditingPrinter({ ...editingPrinter, autoPrint: e.target.checked })
                      }
                      className="w-4 h-4 accent-sky-600"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-stone-700">Printer Kasir</span>
                    <input
                      type="checkbox"
                      checked={editingPrinter.isCashierPrinter}
                      onChange={(e) =>
                        setEditingPrinter({
                          ...editingPrinter,
                          isCashierPrinter: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-sky-600"
                    />
                  </label>
                </div>

                {testPrintMsg && (
                  <div
                    className={`p-2.5 rounded-xl border text-[11px] flex items-center gap-1.5 ${
                      testPrintMsg.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{testPrintMsg.text}</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2">
                  {!isNewPrinter ? (
                    <button
                      type="button"
                      onClick={() => handleDeletePrinter(editingPrinter.id)}
                      className="px-4 py-2.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </button>
                  ) : (
                    <div />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={testingPrint}
                      onClick={handleTestPrint}
                      className="px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5"
                    >
                      {testingPrint ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Printer className="w-3.5 h-3.5" />
                      )}
                      Test Cetak
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-full bg-sky-700 hover:bg-sky-800 text-white font-bold"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Pencarian Perangkat Printer (Loading + Bluetooth Confirmation + Wi-Fi LAN Scan) */}
      {showDiscoveryModal && (
        <div className="fixed inset-0 bg-black/65 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200 text-xs">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <div className="font-bold text-sm text-stone-900">
                Pencarian Printer (Wi-Fi &amp; Bluetooth)
              </div>
              <button
                type="button"
                onClick={() => setShowDiscoveryModal(false)}
                className="p-1 text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              {/* Loading state nyata */}
              {(scanningWifi || scanningBt) && (
                <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-sky-600 animate-spin shrink-0" />
                  <div>
                    <div className="font-bold text-sky-900">
                      {scanningBt
                        ? 'Mencari Perangkat Bluetooth...'
                        : 'Mencari Printer di Jaringan Wi-Fi...'}
                    </div>
                    <div className="text-[11px] text-sky-700 mt-0.5">{discoveryMsg}</div>
                  </div>
                </div>
              )}

              {!scanningWifi && !scanningBt && discoveryMsg && (
                <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-700">
                  {discoveryMsg}
                </div>
              )}

              {/* Konfirmasi Perangkat Bluetooth Terdeteksi */}
              {btPendingConfirm && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <Bluetooth className="w-4 h-4 text-emerald-700" />
                      Konfirmasi Perangkat Bluetooth
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 text-[10px] font-bold">
                      Terdeteksi
                    </span>
                  </div>
                  <div className="text-stone-800 font-semibold">{btPendingConfirm.name}</div>
                  <div className="text-[11px] font-mono text-stone-600">
                    {btPendingConfirm.address}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setBtPendingConfirm(null)}
                      className="flex-1 py-2 rounded-lg border border-stone-300 bg-white text-stone-700 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmUseDevice(btPendingConfirm)}
                      className="flex-1 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                    >
                      Hubungkan Printer Ini
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={subnetOverride}
                    onChange={(e) => setSubnetOverride(e.target.value)}
                    placeholder="Subnet manual (opsional, mis. 192.168.1 atau 192.168.110)"
                    className="flex-1 px-3 py-2 border border-stone-300 rounded-xl font-mono text-[11px]"
                  />
                </div>
                {detectedInterfaces.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {detectedInterfaces.slice(0, 4).map((iface) => (
                      <button
                        key={`${iface.name}-${iface.address}`}
                        type="button"
                        onClick={() => {
                          setSubnetOverride(iface.subnet);
                          void runWifiDiscovery(iface.subnet);
                        }}
                        className="px-2 py-0.5 rounded-md bg-stone-100 hover:bg-sky-50 border border-stone-200 text-[10px] text-stone-700 font-mono"
                      >
                        {iface.name}: {iface.subnet}.x
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={scanningWifi}
                  onClick={() => void runWifiDiscovery()}
                  className="py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {scanningWifi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wifi className="w-3.5 h-3.5" />
                  )}
                  Scan Wi-Fi {scannedSubnet ? `(${scannedSubnet})` : ''}
                </button>
                <button
                  type="button"
                  disabled={scanningBt}
                  onClick={handleBluetoothScan}
                  className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {scanningBt ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Radio className="w-3.5 h-3.5" />
                  )}
                  Cari Bluetooth
                </button>
                <button
                  type="button"
                  disabled={scanningUsb}
                  onClick={() => void handleUsbScan()}
                  className="py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {scanningUsb ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Usb className="w-3.5 h-3.5" />
                  )}
                  Cari USB
                </button>
                <button
                  type="button"
                  onClick={() => void handleSerialScan()}
                  className="py-2.5 px-3 rounded-xl bg-stone-700 hover:bg-stone-800 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Radio className="w-3.5 h-3.5" />
                  Port Serial / COM
                </button>
                {electronPOS && (
                  <button
                    type="button"
                    onClick={() => void handleWindowsPrintersScan()}
                    className="col-span-2 py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    Deteksi Printer Windows (USB / Bluetooth / LAN)
                  </button>
                )}
              </div>

              <div className="border border-stone-200 rounded-xl divide-y divide-stone-100 max-h-52 overflow-y-auto">
                {discoveredDevices.length === 0 ? (
                  <div className="p-4 text-center text-stone-400">
                    {scanningWifi || scanningBt
                      ? 'Menunggu hasil pencarian...'
                      : 'Belum ada perangkat terdeteksi. Klik Scan Wi-Fi atau Cari Bluetooth.'}
                  </div>
                ) : (
                  discoveredDevices.map((dev) => (
                    <button
                      key={dev.address}
                      type="button"
                      onClick={() => confirmUseDevice(dev)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-emerald-50/50 transition"
                    >
                      <div className="flex items-center gap-2.5">
                        {dev.kind === 'BLUETOOTH' ? (
                          <Bluetooth className="w-4 h-4 text-indigo-600 shrink-0" />
                        ) : (
                          <Wifi className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                        <div>
                          <div className="font-bold text-stone-900">{dev.name}</div>
                          <div className="text-[10px] font-mono text-stone-500">
                            {dev.address} · {dev.detail}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        Pilih
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
