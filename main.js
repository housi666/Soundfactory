// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const updater = require('./updater');

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: `Soundfactory v${updater.VERSION.version}`,
    backgroundColor: '#1b1f24',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
    if (input.type === 'keyDown' && input.key === 'F12') {
      win.webContents.toggleDevTools();
      e.preventDefault();
    }
  });
  // Keine fremden Seiten im Spielfenster öffnen
  win.webContents.setWindowOpenHandler(({ url }) => { updater.openLink(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  return win;
}

ipcMain.handle('update:check', () => updater.check());
ipcMain.handle('update:download', (e, info) =>
  updater.download(info, p => e.sender.send('update:progress', p)));
ipcMain.handle('update:cancel', () => updater.cancel());
ipcMain.handle('update:install', (_e, file) => updater.install(file));
ipcMain.handle('settings:get', () => updater.getSettings());
ipcMain.handle('settings:set', (_e, s) => updater.setSettings({ autoCheck: !!s.autoCheck }));
ipcMain.handle('link:open', (_e, url) => updater.openLink(String(url)));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
