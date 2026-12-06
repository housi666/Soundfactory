// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Prüft die Update-Abfrage gegen GitHub ohne Fenster: npx electron tests/updater-check.js
const { app } = require('electron');
const updater = require('../updater');

app.whenReady().then(async () => {
  try {
    const info = await updater.check();
    console.log('UPDATE-INFO', JSON.stringify({ ...info, notes: undefined }));
  } catch (e) {
    console.log('UPDATE-FEHLER', e.message);
  }
  app.quit();
});
