const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { execFile } = require('node:child_process');

let mainWindow = null;

function buildEscPosBuffer(text, openDrawer = false) {
  const chunks = [];
  if (text && text.length > 0) {
    chunks.push(Buffer.from([0x1b, 0x40])); // ESC @ (init)
    chunks.push(Buffer.from(text, 'utf8'));
    chunks.push(Buffer.from([0x0a, 0x0a, 0x0a]));
    chunks.push(Buffer.from([0x1d, 0x56, 0x42, 0x00])); // GS V B 0 (partial cut)
  }
  if (openDrawer) {
    chunks.push(Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa])); // ESC p 0 25 250 (kick drawer)
  }
  return Buffer.concat(chunks);
}

function parseTcpTarget(address) {
  const clean = String(address || '').replace(/^TCP:/i, '').trim();
  const [host, portStr] = clean.split(':');
  const port = Number(portStr) || 9100;
  return { host, port };
}

function sendTcpBuffer(host, port, buffer) {
  return new Promise((resolve, reject) => {
    if (!host) return reject(new Error('Alamat IP printer kosong.'));
    const socket = new net.Socket();
    socket.setTimeout(5000);
    socket.connect(port, host, () => {
      socket.write(buffer, () => {
        socket.end();
        resolve({ ok: true });
      });
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error(`Timeout menghubungi ${host}:${port}`));
    });
    socket.on('error', (err) => {
      socket.destroy();
      reject(err);
    });
  });
}

function sendRawBytesToWindowsPrinter(printerName, buffer) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      return reject(new Error('Raw Windows spooler hanya tersedia di Windows.'));
    }
    const b64 = buffer.toString('base64');
    const safeName = String(printerName).replace(/'/g, "''");
    const psScript = `
$code = @"
using System;
using System.Runtime.InteropServices;
public class RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
  }
  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);
  public static bool SendBytes(string printerName, byte[] bytes) {
    IntPtr hPrinter;
    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) return false;
    var di = new DOCINFOA { pDocName = "Dapoer Katendjo POS", pDataType = "RAW" };
    bool ok = false;
    if (StartDocPrinter(hPrinter, 1, di)) {
      if (StartPagePrinter(hPrinter)) {
        IntPtr pUnmanaged = Marshal.AllocCoTaskMem(bytes.Length);
        Marshal.Copy(bytes, 0, pUnmanaged, bytes.Length);
        int written = 0;
        ok = WritePrinter(hPrinter, pUnmanaged, bytes.Length, out written);
        Marshal.FreeCoTaskMem(pUnmanaged);
        EndPagePrinter(hPrinter);
      }
      EndDocPrinter(hPrinter);
    }
    ClosePrinter(hPrinter);
    return ok;
  }
}
"@
Add-Type -TypeDefinition $code -Language CSharp
$bytes = [Convert]::FromBase64String('${b64}')
$ok = [RawPrinter]::SendBytes('${safeName}', $bytes)
if (-not $ok) { exit 1 }
`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { timeout: 8000 }, (err) => {
      if (err) return reject(err);
      resolve({ ok: true });
    });
  });
}

function createWindow() {
  const iconCandidate = path.join(__dirname, '../public/logo.png');
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: 'Dapoer Katendjo POS',
    autoHideMenuBar: true,
    ...(fs.existsSync(iconCandidate) ? { icon: iconCandidate } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);

  const serverUrl = process.env.ELECTRON_SERVER_URL;
  if (serverUrl) {
    win.loadURL(serverUrl);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow = win;
}

app.whenReady().then(() => {
  ipcMain.handle('pos:get-printers', async () => {
    if (!mainWindow) return [];
    const list = await mainWindow.webContents.getPrintersAsync();
    return list.map((p) => ({
      name: p.name,
      displayName: p.displayName || p.name,
      isDefault: Boolean(p.isDefault),
      status: p.status,
    }));
  });

  ipcMain.handle('pos:print-silent', async (_event, payload) => {
    const { html, deviceName, copies = 1 } = payload || {};
    if (!html) return { ok: false, error: 'Konten cetak kosong.' };

    const printWin = new BrowserWindow({
      show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    });

    try {
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const result = await new Promise((resolve) => {
        printWin.webContents.print(
          {
            silent: true,
            printBackground: true,
            ...(deviceName ? { deviceName } : {}),
            copies: Math.max(1, Number(copies) || 1),
          },
          (success, failureReason) => {
            resolve(success ? { ok: true } : { ok: false, error: failureReason || 'Gagal mencetak' });
          }
        );
      });
      return result;
    } finally {
      printWin.close();
    }
  });

  ipcMain.handle('pos:print-escpos', async (_event, payload) => {
    const { address, text, openDrawer } = payload || {};
    try {
      const buf = buildEscPosBuffer(text || '', Boolean(openDrawer));
      if (String(address || '').toUpperCase().startsWith('WIN:')) {
        const printerName = String(address).slice(4).trim();
        await sendRawBytesToWindowsPrinter(printerName, buf);
        return { ok: true, message: `Terkirim ke printer Windows ${printerName}` };
      }
      const { host, port } = parseTcpTarget(address);
      await sendTcpBuffer(host, port, buf);
      return { ok: true, message: `Terkirim ke ${host}:${port}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Gagal mencetak ESC/POS' };
    }
  });

  ipcMain.handle('pos:open-drawer', async (_event, payload) => {
    const { address } = payload || {};
    try {
      const buf = buildEscPosBuffer('', true);
      if (String(address || '').toUpperCase().startsWith('WIN:')) {
        const printerName = String(address).slice(4).trim();
        await sendRawBytesToWindowsPrinter(printerName, buf);
        return { ok: true, message: `Laci kas dibuka lewat ${printerName}` };
      }
      const { host, port } = parseTcpTarget(address);
      await sendTcpBuffer(host, port, buf);
      return { ok: true, message: `Laci kas dibuka lewat ${host}:${port}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Gagal membuka laci kas' };
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
