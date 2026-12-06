// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Spieleinstellungen (lokal gespeichert). Aenderungen melden sich per Ereignis 'sf-settings'.
const KEY = 'soundfactory.settings';
const DEFAULTS = {
  grid: true,       // Grafik: Raster anzeigen
  gridZoom: true,   // Grafik: Raster passt sich dem Zoom an (1 m / 5 m / 25 m)
};
let data = { ...DEFAULTS };
try { Object.assign(data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* defekt: Standard */ }

export const settings = {
  get: k => data[k],
  set(k, v) {
    data[k] = v;
    localStorage.setItem(KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent('sf-settings', { detail: { key: k, value: v } }));
  },
};
