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

export type PrinterConnectionType = 'WIFI' | 'BLUETOOTH';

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
      optionalServices: [
        '000018f0-0000-1000-8000-00805f9b34fb',
        '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
      ],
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

  const electronPOS = getElectronPOS();
  const printers = loadPrinters().filter(
    (p) =>
      p.enabled &&
      (p.connectionType === 'WIFI' ||
        (Boolean(electronPOS) && p.address.toUpperCase().startsWith('WIN:')))
  );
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

    if (electronPOS) {
      try {
        const res = await electronPOS.printEscPos({
          address: prt.address,
          text,
          openDrawer: shouldOpenDrawer,
        });
        if (res.ok) {
          sent.push(`${prt.station} (${prt.address})`);
        } else {
          failed.push(`${prt.station} (${prt.address}): ${res.error || 'gagal mencetak'}`);
        }
      } catch {
        failed.push(`${prt.station} (${prt.address}): gagal terhubung lewat Windows`);
      }
      continue;
    }

    try {
      const res = await fetch('/api/v1/printers/print-escpos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(params.authToken ? { Authorization: `Bearer ${params.authToken}` } : {}),
        },
        body: JSON.stringify({
          address: prt.address,
          text,
          openDrawer: shouldOpenDrawer,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        sent.push(`${prt.station} (${prt.address})`);
      } else {
        failed.push(`${prt.station} (${prt.address}): ${data.error || 'tidak merespons'}`);
      }
    } catch {
      failed.push(`${prt.station} (${prt.address}): gagal terhubung`);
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
