const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronPOS', {
  isElectron: true,
  platform: process.platform,
  getPrinters: () => ipcRenderer.invoke('pos:get-printers'),
  printSilent: (payload) => ipcRenderer.invoke('pos:print-silent', payload),
  printEscPos: (payload) => ipcRenderer.invoke('pos:print-escpos', payload),
  openDrawer: (payload) => ipcRenderer.invoke('pos:open-drawer', payload),
});
