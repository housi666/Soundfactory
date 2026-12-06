// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Schmale Brücke zwischen Spiel (Renderer) und Electron (Update, Einstellungen, Links).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sfApp', {
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: info => ipcRenderer.invoke('update:download', info),
  cancelUpdate: () => ipcRenderer.invoke('update:cancel'),
  installUpdate: file => ipcRenderer.invoke('update:install', file),
  onProgress: cb => ipcRenderer.on('update:progress', (_e, p) => cb(p)),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: s => ipcRenderer.invoke('settings:set', s),
  openLink: url => ipcRenderer.invoke('link:open', url),
});
