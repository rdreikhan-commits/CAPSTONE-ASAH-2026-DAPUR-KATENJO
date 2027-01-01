export interface ElectronPrinterInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
  status?: number;
}

export interface ElectronPOSBridge {
  isElectron: boolean;
  platform: string;
  getPrinters: () => Promise<ElectronPrinterInfo[]>;
  printSilent: (payload: {
    html: string;
    deviceName?: string;
    copies?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  printEscPos: (payload: {
    address: string;
    text: string;
    openDrawer?: boolean;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  openDrawer: (payload: {
    address: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
}

export function getElectronPOS(): ElectronPOSBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { electronPOS?: ElectronPOSBridge };
  return w.electronPOS?.isElectron ? w.electronPOS : null;
}

export type PrinterStation = 'KASIR' | 'BAR' | 'KITCHEN' | 'CHECKER';

export type PrinterConnectionType = 'WIFI' | 'BLUETOOTH' | 'USB';

export const PRINTER_BRANDS = [
  'Star Micronics',
  'Epson',
  'GPrinter',
  'ZoneRich',
  'Sunmi',
  'Silicon',
  'Enibit',
  'ZJiang',
] as const;

export type PrinterBrand = (typeof PRINTER_BRANDS)[number];

export const ROUTABLE_MENU_CATEGORIES = [
  'Coffee',
  'Milk Base',
  'Mocktail & Non-Kopi',
  'Makanan',
  'Camilan',
  'Custom',
] as const;

export interface PrinterConfig {
  id: string;
  station: PrinterStation;
  label: string;
  brand: PrinterBrand;
  series: string;
  connectionType: PrinterConnectionType;
  address: string;
  columns: number;
  copies: number;
  printLogo: boolean;
  autoPrint: boolean;
  isCashierPrinter: boolean;
  enabled: boolean;
  categories?: string[];
  lastTestedAt?: string;
}

export interface ExtraPosSettings {
  customerDisplayEnabled: boolean;
  customerDisplayIp: string;
  keepScreenAwake: boolean;
  openCashDrawer: boolean;
  onlineOrderSound: boolean;
  useRawbtAndroid?: boolean;
}

const PRINTERS_KEY = 'katendjo_printers_v1';
const EXTRA_POS_KEY = 'katendjo_pos_extra_v1';

export const DEFAULT_PRINTERS: PrinterConfig[] = [
  {
    id: 'prt_kasir',
    station: 'KASIR',
    label: 'KASIR',
    brand: 'Silicon',
    series: 'SP-201',
    connectionType: 'WIFI',
    address: 'TCP:192.168.110.67',
    columns: 46,
    copies: 1,
    printLogo: true,
    autoPrint: true,
    isCashierPrinter: true,
    enabled: true,
    categories: [],
  },
  {
    id: 'prt_bar',
    station: 'BAR',
    label: 'BAR',
    brand: 'Epson',
    series: 'TM-T82',
    connectionType: 'WIFI',
    address: 'TCP:192.168.110.68',
    columns: 46,
    copies: 1,
    printLogo: false,
    autoPrint: true,
    isCashierPrinter: false,
    enabled: true,
    categories: ['Coffee', 'Milk Base', 'Mocktail & Non-Kopi'],
  },
  {
    id: 'prt_kitchen',
    station: 'KITCHEN',
    label: 'KITCHEN',
    brand: 'Silicon',
    series: 'SP-201',
    connectionType: 'WIFI',
    address: 'TCP:192.168.110.67',
    columns: 46,
    copies: 1,
    printLogo: false,
    autoPrint: true,
    isCashierPrinter: false,
    enabled: true,
    categories: ['Makanan', 'Camilan', 'Custom'],
  },
  {
    id: 'prt_checker',
    station: 'CHECKER',
    label: 'CHECKER',
    brand: 'Silicon',
    series: 'SP-201',
    connectionType: 'WIFI',
    address: 'TCP:192.168.110.67',
    columns: 46,
    copies: 1,
    printLogo: false,
    autoPrint: true,
    isCashierPrinter: false,
    enabled: true,
    categories: ['Coffee', 'Milk Base', 'Mocktail & Non-Kopi', 'Makanan', 'Camilan', 'Custom'],
  },
];

export const DEFAULT_EXTRA_POS_SETTINGS: ExtraPosSettings = {
  customerDisplayEnabled: false,
  customerDisplayIp: '192.168.110.70',
  keepScreenAwake: true,
  openCashDrawer: false,
  onlineOrderSound: true,
  useRawbtAndroid: false,
};

export function loadPrinters(): PrinterConfig[] {
  try {
    const raw = localStorage.getItem(PRINTERS_KEY);
    if (!raw) return DEFAULT_PRINTERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PRINTERS;
  } catch {
    return DEFAULT_PRINTERS;
  }
}

export function savePrinters(printers: PrinterConfig[]): void {
  try {
    localStorage.setItem(PRINTERS_KEY, JSON.stringify(printers));
  } catch {
    // ignore storage errors
  }
}

export function loadExtraPosSettings(): ExtraPosSettings {
  try {
    const raw = localStorage.getItem(EXTRA_POS_KEY);
    if (!raw) return DEFAULT_EXTRA_POS_SETTINGS;
    return { ...DEFAULT_EXTRA_POS_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_EXTRA_POS_SETTINGS;
  }
}

export function saveExtraPosSettings(settings: ExtraPosSettings): void {
  try {
    localStorage.setItem(EXTRA_POS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

const btDeviceCache = new Map<string, unknown>();
const usbDeviceCache = new Map<string, unknown>();
const serialPortCache = new Map<string, unknown>();

const BT_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

export interface DetectedLocalDevice {
  kind: PrinterConnectionType;
  transport: 'WINDOWS' | 'USB' | 'BLUETOOTH' | 'SERIAL' | 'WIFI';
  name: string;
  address: string;
  detail: string;
  connected: boolean;
}

export function buildEscPosBytes(text: string, openDrawer = false): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  if (text && text.length > 0) {
    parts.push(new Uint8Array([0x1b, 0x40])); // ESC @
    parts.push(encoder.encode(text));
    parts.push(new Uint8Array([0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00])); // feed + cut
  }
  if (openDrawer) {
    parts.push(new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa])); // ESC p 0 25 250
  }
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export async function listConnectedDevicesOnHost(authToken?: string | null): Promise<DetectedLocalDevice[]> {
  const results: DetectedLocalDevice[] = [];
  const electronPOS = getElectronPOS();

  if (electronPOS) {
    try {
      const winPrinters = await electronPOS.getPrinters();
      for (const p of winPrinters) {
        results.push({
          kind: 'USB',
          transport: 'WINDOWS',
          name: p.displayName || p.name,
          address: `WIN:${p.name}`,
          detail: p.isDefault ? 'Printer Default Windows (Siap Cetak Langsung)' : 'Printer Terpasang di Windows',
          connected: true,
        });
      }
    } catch {
      // ignore
    }
  } else if (authToken) {
    try {
      const res = await fetch('/api/v1/printers/windows', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.printers)) {
          for (const p of data.printers as Array<{ name: string; portName?: string; isDefault?: boolean }>) {
            results.push({
              kind: 'USB',
              transport: 'WINDOWS',
              name: p.name,
              address: `WIN:${p.name}`,
              detail: `${p.isDefault ? 'Default Windows · ' : ''}Port ${p.portName || 'USB/Lokal'} (Siap Cetak Langsung)`,
              connected: true,
            });
          }
        }
      }
    } catch {
      // ignore when running on remote/cloud host
    }
  }

  const nav = navigator as Navigator & {
    usb?: {
      getDevices: () => Promise<Array<{
        vendorId: number;
        productId: number;
        productName?: string;
        manufacturerName?: string;
        opened?: boolean;
      }>>;
    };
    serial?: {
      getPorts: () => Promise<Array<{ getInfo?: () => { usbVendorId?: number; usbProductId?: number } }>>;
    };
    bluetooth?: {
      getDevices?: () => Promise<Array<{ id: string; name?: string; gatt?: { connected?: boolean } }>>;
    };
  };

  if (nav.usb?.getDevices) {
    try {
      const usbList = await nav.usb.getDevices();
      for (const dev of usbList) {
        const vid = dev.vendorId.toString(16).padStart(4, '0');
        const pid = dev.productId.toString(16).padStart(4, '0');
        const addr = `USB:${vid}:${pid}`;
        usbDeviceCache.set(addr, dev);
        results.push({
          kind: 'USB',
          transport: 'USB',
          name: dev.productName || `Printer USB (${vid}:${pid})`,
          address: addr,
          detail: `${dev.manufacturerName || 'WebUSB'} · Langsung tanpa dialog browser`,
          connected: true,
        });
      }
    } catch {
      // ignore
    }
  }

  if (nav.serial?.getPorts) {
    try {
      const ports = await nav.serial.getPorts();
      ports.forEach((port, idx) => {
        const info = port.getInfo?.() || {};
        const addr = `SERIAL:${idx}`;
        serialPortCache.set(addr, port);
        const label = info.usbVendorId
          ? `Port Serial/COM (${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)})`
          : `Port Serial / Bluetooth SPP #${idx + 1}`;
        results.push({
          kind: 'USB',
          transport: 'SERIAL',
          name: label,
          address: addr,
          detail: 'Web Serial COM · USB / Bluetooth SPP langsung',
          connected: true,
        });
      });
    } catch {
      // ignore
    }
  }

  if (nav.bluetooth?.getDevices) {
    try {
      const btList = await nav.bluetooth.getDevices();
      for (const dev of btList) {
        const addr = `BT:${dev.id.slice(0, 14)}`;
        btDeviceCache.set(addr, dev);
        results.push({
          kind: 'BLUETOOTH',
          transport: 'BLUETOOTH',
          name: dev.name || 'Bluetooth Thermal Printer',
          address: addr,
          detail: dev.gatt?.connected ? 'Bluetooth GATT Terhubung' : 'Bluetooth Terpasang (Siap Hubungkan)',
          connected: Boolean(dev.gatt?.connected),
        });
      }
    } catch {
      // ignore
    }
  }

  return results;
}

export async function scanUsbPrinter(): Promise<
  { ok: true; name: string; address: string } | { ok: false; error: string }
> {
  const nav = navigator as Navigator & {
    usb?: {
      requestDevice: (opts: { filters: Array<Record<string, unknown>> }) => Promise<{
        vendorId: number;
        productId: number;
        productName?: string;
        manufacturerName?: string;
      }>;
    };
  };
  if (!nav.usb) {
    return {
      ok: false,
      error:
        'WebUSB tidak didukung di browser ini. Gunakan Chrome/Edge atau jalankan aplikasi Desktop Windows (.exe).',
    };
  }
  try {
    const dev = await nav.usb.requestDevice({ filters: [] });
    const vid = dev.vendorId.toString(16).padStart(4, '0');
    const pid = dev.productId.toString(16).padStart(4, '0');
    const addr = `USB:${vid}:${pid}`;
    usbDeviceCache.set(addr, dev);
    return {
      ok: true,
      name: dev.productName || `Printer USB (${vid}:${pid})`,
      address: addr,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Pemilihan printer USB dibatalkan.',
    };
  }
}

export async function scanSerialPrinter(): Promise<
  { ok: true; name: string; address: string } | { ok: false; error: string }
> {
  const nav = navigator as Navigator & {
    serial?: {
      requestPort: () => Promise<{ getInfo?: () => { usbVendorId?: number; usbProductId?: number } }>;
      getPorts: () => Promise<unknown[]>;
    };
  };
  if (!nav.serial) {
    return {
      ok: false,
      error: 'Web Serial tidak didukung di browser ini. Gunakan Chrome/Edge di desktop atau Android.',
    };
  }
  try {
    const port = await nav.serial.requestPort();
    const allPorts = await nav.serial.getPorts();
    const idx = Math.max(0, allPorts.indexOf(port));
    const addr = `SERIAL:${idx}`;
    serialPortCache.set(addr, port);
    const info = port.getInfo?.() || {};
    const name = info.usbVendorId
      ? `Printer Serial (${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)})`
      : `Port Serial / Bluetooth SPP #${idx + 1}`;
    return { ok: true, name, address: addr };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Pemilihan port Serial/COM dibatalkan.',
    };
  }
}

export async function scanBluetoothPrinter(): Promise<
  { ok: true; name: string; address: string } | { ok: false; error: string }
> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: unknown) => Promise<{
        id: string;
        name?: string;
        gatt?: { connect: () => Promise<unknown> };
      }>;
    };
  };
  if (!nav.bluetooth) {
    return {
      ok: false,
      error:
        'Web Bluetooth belum didukung di browser ini. Gunakan Chrome/Edge pada Android atau Desktop HTTPS/localhost.',
    };
  }
  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BT_PRINTER_SERVICES,
    });
    const addr = `BT:${device.id.slice(0, 14)}`;
    btDeviceCache.set(addr, device);
    return {
      ok: true,
      name: device.name || 'Bluetooth Thermal Printer',
      address: addr,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Pencarian Bluetooth dibatalkan.';
    return { ok: false, error: msg };
  }
}

async function sendViaWebUsb(address: string, bytes: Uint8Array): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as Navigator & {
    usb?: {
      getDevices: () => Promise<Array<{
        vendorId: number;
        productId: number;
        opened: boolean;
        configuration: {
          interfaces: Array<{
            interfaceNumber: number;
            alternates: Array<{
              interfaceClass: number;
              endpoints: Array<{ direction: string; type: string; endpointNumber: number }>;
            }>;
          }>;
        } | null;
        open: () => Promise<void>;
        selectConfiguration: (n: number) => Promise<void>;
        claimInterface: (n: number) => Promise<void>;
        transferOut: (ep: number, data: BufferSource) => Promise<{ status: string }>;
      }>>;
    };
  };
  type UsbDev = NonNullable<typeof nav.usb> extends { getDevices: () => Promise<Array<infer T>> } ? T : never;
  let device = usbDeviceCache.get(address) as UsbDev | undefined;
  if (!device && nav.usb?.getDevices) {
    const list = await nav.usb.getDevices();
    device = list.find((d) => {
      const vid = d.vendorId.toString(16).padStart(4, '0');
      const pid = d.productId.toString(16).padStart(4, '0');
      return `USB:${vid}:${pid}` === address;
    });
  }
  if (!device) {
    return { ok: false, message: `Printer ${address} belum dipasangkan di browser. Klik Cari USB terlebih dahulu.` };
  }
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  const ifaces = device.configuration?.interfaces || [];
  let targetIface = ifaces.find((i) => i.alternates.some((a) => a.interfaceClass === 7));
  if (!targetIface) {
    targetIface = ifaces.find((i) =>
      i.alternates.some((a) => a.endpoints.some((e) => e.direction === 'out'))
    );
  }
  if (!targetIface) {
    return { ok: false, message: `Endpoint cetak USB tidak ditemukan pada ${address}.` };
  }
  await device.claimInterface(targetIface.interfaceNumber);
  const alt = targetIface.alternates.find((a) => a.endpoints.some((e) => e.direction === 'out'));
  const ep = alt?.endpoints.find((e) => e.direction === 'out');
  if (!ep) {
    return { ok: false, message: `Endpoint output USB tidak tersedia pada ${address}.` };
  }
  await device.transferOut(ep.endpointNumber, bytes as unknown as BufferSource);
  return { ok: true, message: `Terkirim langsung ke ${address} (WebUSB).` };
}

async function sendViaWebSerial(address: string, bytes: Uint8Array): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as Navigator & {
    serial?: {
      getPorts: () => Promise<Array<{
        readable: unknown;
        writable: WritableStream<Uint8Array> | null;
        open: (opts: { baudRate: number }) => Promise<void>;
      }>>;
    };
  };
  type SerPort = NonNullable<typeof nav.serial> extends { getPorts: () => Promise<Array<infer T>> } ? T : never;
  let port = serialPortCache.get(address) as SerPort | undefined;
  if (!port && nav.serial?.getPorts) {
    const ports = await nav.serial.getPorts();
    const idx = Number(address.replace(/^SERIAL:/i, '')) || 0;
    port = ports[idx];
  }
  if (!port) {
    return { ok: false, message: `Port ${address} belum terhubung. Pilih port Serial/COM terlebih dahulu.` };
  }
  if (!port.writable) {
    await port.open({ baudRate: 9600 });
  }
  const writer = port.writable?.getWriter();
  if (!writer) {
    return { ok: false, message: `Port ${address} tidak bisa ditulis.` };
  }
  try {
    await writer.write(bytes);
  } finally {
    writer.releaseLock();
  }
  return { ok: true, message: `Terkirim langsung ke ${address} (Web Serial).` };
}

async function sendViaWebBluetooth(address: string, bytes: Uint8Array): Promise<{ ok: boolean; message: string }> {
  type BtChar = {
    properties?: { write?: boolean; writeWithoutResponse?: boolean };
    writeValue?: (v: BufferSource) => Promise<void>;
    writeValueWithoutResponse?: (v: BufferSource) => Promise<void>;
  };
  type BtDevice = {
    id: string;
    name?: string;
    gatt?: {
      connected?: boolean;
      connect: () => Promise<{
        getPrimaryServices: () => Promise<Array<{ getCharacteristics: () => Promise<BtChar[]> }>>;
      }>;
    };
  };
  let device = btDeviceCache.get(address) as BtDevice | undefined;
  const nav = navigator as Navigator & {
    bluetooth?: { getDevices?: () => Promise<BtDevice[]> };
  };
  if (!device && nav.bluetooth?.getDevices) {
    const list = await nav.bluetooth.getDevices();
    device = list.find((d) => `BT:${d.id.slice(0, 14)}` === address);
  }
  if (!device?.gatt) {
    return { ok: false, message: `Printer Bluetooth ${address} belum terhubung. Klik Cari Bluetooth terlebih dahulu.` };
  }
  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  let writableChar: BtChar | null = null;
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const found = chars.find((c) => c.properties?.writeWithoutResponse || c.properties?.write);
    if (found) {
      writableChar = found;
      break;
    }
  }
  if (!writableChar) {
    return { ok: false, message: `Karakteristik cetak Bluetooth GATT tidak ditemukan pada ${device.name || address}.` };
  }
  const chunkSize = 20;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (writableChar.writeValueWithoutResponse) {
      await writableChar.writeValueWithoutResponse(chunk);
    } else if (writableChar.writeValue) {
      await writableChar.writeValue(chunk);
    }
  }
  return { ok: true, message: `Terkirim langsung ke ${device.name || address} (Bluetooth).` };
}

export async function printDirectToAddress(params: {
  address: string;
  text: string;
  openDrawer?: boolean;
  authToken?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const addr = String(params.address || '').trim();
  const upper = addr.toUpperCase();
  const electronPOS = getElectronPOS();

  if (electronPOS && (upper.startsWith('WIN:') || upper.startsWith('TCP:') || !upper.includes(':'))) {
    try {
      const res = await electronPOS.printEscPos({
        address: addr,
        text: params.text,
        openDrawer: Boolean(params.openDrawer),
      });
      return {
        ok: Boolean(res.ok),
        message: res.ok ? res.message || `Terkirim ke ${addr}` : res.error || 'Gagal mencetak di Windows.',
      };
    } catch {
      return { ok: false, message: `Gagal mencetak ke ${addr} lewat aplikasi Windows.` };
    }
  }

  const bytes = buildEscPosBytes(params.text, Boolean(params.openDrawer));

  if (upper.startsWith('USB:')) {
    try {
      return await sendViaWebUsb(addr, bytes);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.toLowerCase().includes('access denied') || rawMsg.toLowerCase().includes('claimed')) {
        const usbDev = usbDeviceCache.get(addr) as { productName?: string } | undefined;
        let winName = usbDev?.productName || '';
        if (params.authToken) {
          try {
            const winListRes = await fetch('/api/v1/printers/windows', {
              headers: { Authorization: `Bearer ${params.authToken}` },
            });
            if (winListRes.ok) {
              const winListData = await winListRes.json();
              const winPrinters = (winListData.printers || []) as Array<{ name: string; isDefault?: boolean }>;
              const matched =
                winPrinters.find((p) =>
                  winName ? p.name.toLowerCase().includes(winName.toLowerCase()) || winName.toLowerCase().includes(p.name.toLowerCase()) : false
                ) || winPrinters.find((p) => p.isDefault);
              if (matched) winName = matched.name;
            }
          } catch {
            // abaikan
          }
        }
        if (winName && params.authToken) {
          try {
            const fallbackRes = await fetch('/api/v1/printers/print-escpos', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${params.authToken}`,
              },
              body: JSON.stringify({
                address: `WIN:${winName}`,
                text: params.text,
                openDrawer: Boolean(params.openDrawer),
              }),
            });
            const fallbackData = await fallbackRes.json();
            if (fallbackRes.ok && fallbackData.ok) {
              return { ok: true, message: `Terkirim lewat driver Windows "${winName}".` };
            }
          } catch {
            // lanjut ke pesan panduan
          }
        }
        return {
          ok: false,
          message: `Printer USB (${winName || addr}) dikunci driver Windows. Buka Pengaturan -> Segarkan -> pilih "WIN:${winName || 'Nama Printer'}" dengan klik "Pakai di Kasir".`,
        };
      }
      return { ok: false, message: rawMsg || `Gagal cetak USB (${addr}).` };
    }
  }

  if (upper.startsWith('SERIAL:')) {
    try {
      return await sendViaWebSerial(addr, bytes);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : `Gagal cetak Serial (${addr}).` };
    }
  }

  if (upper.startsWith('BT:')) {
    try {
      return await sendViaWebBluetooth(addr, bytes);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : `Gagal cetak Bluetooth (${addr}).` };
    }
  }

  try {
    const res = await fetch('/api/v1/printers/print-escpos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.authToken ? { Authorization: `Bearer ${params.authToken}` } : {}),
      },
      body: JSON.stringify({
        address: addr,
        text: params.text,
        openDrawer: Boolean(params.openDrawer),
      }),
    });
    const data = await res.json();
    return {
      ok: Boolean(res.ok && data.ok),
      message: data.ok ? data.message || `Terkirim ke ${addr}` : data.error || 'Printer tidak merespons.',
    };
  } catch {
    return { ok: false, message: `Gagal terhubung ke printer ${addr}.` };
  }
}

export async function probeWifiIp(rawAddress: string): Promise<{
  reachable: boolean;
  ip: string;
  latencyMs: number;
}> {
  const ip = rawAddress.replace(/^TCP:/i, '').split(':')[0].trim();
  const started = performance.now();
  if (!ip) return { reachable: false, ip: '', latencyMs: 0 };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1400);
  try {
    await fetch(`http://${ip}:9100/`, { mode: 'no-cors', signal: ctrl.signal });
    clearTimeout(timer);
    return { reachable: true, ip, latencyMs: Math.round(performance.now() - started) };
  } catch {
    clearTimeout(timer);
    return { reachable: false, ip, latencyMs: Math.round(performance.now() - started) };
  }
}

export async function scanWifiSubnet(
  prefix = '192.168.110',
  candidates = [65, 66, 67, 68, 69, 70, 100, 101, 200]
): Promise<string[]> {
  const results = await Promise.all(
    candidates.map(async (host) => {
      const res = await probeWifiIp(`${prefix}.${host}`);
      return res.reachable ? `TCP:${res.ip}` : null;
    })
  );
  return results.filter((x): x is string => Boolean(x));
}

export function playOnlineOrderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.26);
    });
  } catch {
    // ignore audio block
  }
}

export interface PrintableOrderPayload {
  id: string;
  time: string;
  customer: string;
  table: string;
  payment: string;
  notes?: string;
  subtotal: number;
  discount: number;
  total: number;
  items: Array<{ menuId?: string; name: string; qty: number; price: number }>;
}

function padLine(left: string, right: string, width = 42): string {
  const l = left.slice(0, Math.max(1, width - right.length - 1));
  const spaces = Math.max(1, width - l.length - right.length);
  return `${l}${' '.repeat(spaces)}${right}`;
}

export function formatEscPosOrderText(
  order: PrintableOrderPayload,
  outletName: string,
  outletAddress: string,
  receiptFooter: string,
  isKitchenTicket: boolean,
  columns = 42
): string {
  const sep = '-'.repeat(Math.min(48, Math.max(32, columns)));
  const lines: string[] = [];
  lines.push(isKitchenTicket ? '=== TIKET DAPUR / BAR ===' : outletName.toUpperCase());
  if (!isKitchenTicket && outletAddress) lines.push(outletAddress);
  lines.push(sep);
  lines.push(`Order     : #${order.id}`);
  lines.push(`Waktu     : ${order.time}`);
  lines.push(`Pelanggan : ${order.customer}`);
  lines.push(`Meja      : ${order.table}`);
  lines.push(sep);
  for (const it of order.items) {
    if (isKitchenTicket) {
      lines.push(`${it.qty}x ${it.name}`);
    } else {
      lines.push(it.name);
      lines.push(padLine(`  ${it.qty} x Rp ${it.price.toLocaleString('id-ID')}`, `Rp ${(it.qty * it.price).toLocaleString('id-ID')}`, columns));
    }
  }
  if (order.notes) {
    lines.push(sep);
    lines.push(`Catatan: ${order.notes}`);
  }
  if (!isKitchenTicket) {
    lines.push(sep);
    lines.push(padLine('Subtotal', `Rp ${order.subtotal.toLocaleString('id-ID')}`, columns));
    if (order.discount > 0) {
      lines.push(padLine('Diskon', `-Rp ${order.discount.toLocaleString('id-ID')}`, columns));
    }
    lines.push(padLine('TOTAL', `Rp ${order.total.toLocaleString('id-ID')}`, columns));
    lines.push(`Metode: ${order.payment}`);
    lines.push(sep);
    if (receiptFooter) lines.push(receiptFooter);
  }
  return lines.join('\n');
}

export function sendToRawbt(text: string, openDrawer = false): { ok: boolean; message: string } {
  try {
    // ESC @ (init) + text + GS V 66 0 (partial cut) + optional ESC p (kick drawer)
    const header = '\x1B\x40';
    const cut = '\x1D\x56\x42\x00';
    const drawer = openDrawer ? '\x1B\x70\x00\x19\xFA' : '';
    const raw = `${header}${text}\n\n\n${cut}${drawer}`;
    const bytes = new TextEncoder().encode(raw);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);
    window.location.href = `rawbt:base64,${base64}`;
    return { ok: true, message: 'Perintah cetak dikirim ke aplikasi RawBT (Android).' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal membuka RawBT.',
    };
  }
}

export async function printOrderViaWifi(params: {
  order: PrintableOrderPayload;
  outletName: string;
  outletAddress: string;
  receiptFooter: string;
  isKitchenTicket: boolean;
  stations?: PrinterStation[];
  menuCategoriesById?: Record<string, string>;
  respectStationCategories?: boolean;
  authToken?: string | null;
}): Promise<{ ok: boolean; sent: string[]; failed: string[]; skipped: string[] }> {
  const extraSettings = loadExtraPosSettings();
  if (extraSettings.useRawbtAndroid) {
    const text = formatEscPosOrderText(
      params.order,
      params.outletName,
      params.outletAddress,
      params.receiptFooter,
      params.isKitchenTicket,
      42
    );
    const shouldKick =
      !params.isKitchenTicket &&
      extraSettings.openCashDrawer &&
      params.order.payment.toLowerCase().includes('tunai');
    const res = sendToRawbt(text, shouldKick);
    return res.ok
      ? { ok: true, sent: ['RawBT Android'], failed: [], skipped: [] }
      : { ok: false, sent: [], failed: [`RawBT: ${res.message}`], skipped: [] };
  }

  const printers = loadPrinters().filter((p) => p.enabled);
  const wantedStations: PrinterStation[] =
    params.stations && params.stations.length > 0
      ? params.stations
      : params.isKitchenTicket
      ? ['BAR', 'KITCHEN', 'CHECKER']
      : ['KASIR'];

  let targets = printers.filter((p) => wantedStations.includes(p.station));
  if (targets.length === 0 && !params.isKitchenTicket) {
    const fallback = printers.find((p) => p.isCashierPrinter) || printers[0];
    if (fallback) targets = [fallback];
  }

  const sent: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];

  const respectCategories = params.respectStationCategories !== false;

  for (const prt of targets) {
    let stationOrder = params.order;
    if (
      params.isKitchenTicket &&
      respectCategories &&
      prt.categories &&
      prt.categories.length > 0
    ) {
      const filteredItems = params.order.items.filter((it) => {
        const cat =
          (it.menuId && params.menuCategoriesById?.[it.menuId]) ||
          (it.menuId?.startsWith('custom_') ? 'Custom' : '');
        if (!cat) return true;
        return prt.categories!.includes(cat);
      });
      if (filteredItems.length === 0) {
        skipped.push(prt.station);
        continue;
      }
      stationOrder = { ...params.order, items: filteredItems };
    }

    const text = formatEscPosOrderText(
      stationOrder,
      params.outletName,
      params.outletAddress,
      params.receiptFooter,
      params.isKitchenTicket,
      prt.columns || 42
    );
    const shouldOpenDrawer =
      !params.isKitchenTicket &&
      extraSettings.openCashDrawer &&
      params.order.payment.toLowerCase().includes('tunai');

    const res = await printDirectToAddress({
      address: prt.address,
      text,
      openDrawer: shouldOpenDrawer,
      authToken: params.authToken,
    });
    if (res.ok) {
      sent.push(`${prt.station} (${prt.address})`);
    } else {
      failed.push(`${prt.station} (${prt.address}): ${res.message}`);
    }
  }

  return { ok: sent.length > 0, sent, failed, skipped };
}

export async function triggerCashDrawer(
  authToken?: string | null
): Promise<{ ok: boolean; message: string }> {
  const extraSettings = loadExtraPosSettings();
  if (extraSettings.useRawbtAndroid) {
    return sendToRawbt('', true);
  }
  const printers = loadPrinters();
  const cashierPrinter =
    printers.find((p) => p.enabled && p.isCashierPrinter) ||
    printers.find((p) => p.enabled && p.station === 'KASIR') ||
    printers[0];

  if (!cashierPrinter) {
    return { ok: false, message: 'Printer kasir belum dikonfigurasi.' };
  }

  const addrUpper = cashierPrinter.address.toUpperCase();
  const electronPOS = getElectronPOS();
  if (electronPOS) {
    try {
      const res = await electronPOS.openDrawer({ address: cashierPrinter.address });
      return {
        ok: Boolean(res.ok),
        message: res.message || res.error || 'Gagal membuka laci kas.',
      };
    } catch {
      return {
        ok: false,
        message: `Gagal membuka laci kas via Windows (${cashierPrinter.address}).`,
      };
    }
  }

  if (addrUpper.startsWith('USB:') || addrUpper.startsWith('SERIAL:') || addrUpper.startsWith('BT:')) {
    return printDirectToAddress({
      address: cashierPrinter.address,
      text: '',
      openDrawer: true,
      authToken,
    });
  }

  try {
    const res = await fetch('/api/v1/printers/open-drawer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ address: cashierPrinter.address }),
    });
    const data = await res.json();
    return {
      ok: Boolean(res.ok && data.ok),
      message: data.message || data.error || 'Gagal membuka laci kas.',
    };
  } catch {
    return {
      ok: false,
      message: `Tidak dapat menghubungi printer kasir (${cashierPrinter.address}).`,
    };
  }
}
