// Soundfactory v0.1.1.0 · Build 2 · 2026-12-06
// Erzeugt aus Icons\SoundFactory.svg (Housis Vorlage) die Logo-Dateien:
//   src/assets/logo-wordmark.svg  Schriftzug SOUNDFACTORY (Farbe über CSS currentColor)
//   src/assets/logo-sf.svg        Monogramm SF
//   build/icon.png                App-Icon 512×512 (SF auf dunklem Grund)
// Aufruf: npx electron tools/logo.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const SRC = path.join(root, '..', 'Icons', 'SoundFactory.svg');
const BG = '#1b1f24', FG = '#f2c84b';

app.whenReady().then(async () => {
  const svg = fs.readFileSync(SRC, 'utf8');
  const paths = [...svg.matchAll(/<path[\s\S]*?\sd="([^"]+)"[\s\S]*?id="(path\d+)"/g)].map(m => ({ id: m[2], d: m[1] }));
  const win = new BrowserWindow({ show: false, width: 600, height: 600, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<html><body style="margin:0;background:transparent"></body></html>');
  // Begrenzungsrahmen im Browser messen
  const boxes = await win.webContents.executeJavaScript(`(() => {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg'); document.body.appendChild(s);
    return ${JSON.stringify(paths)}.map(p => { const e = document.createElementNS(ns, 'path'); e.setAttribute('d', p.d); s.appendChild(e); const b = e.getBBox(); return { id: p.id, x: b.x, y: b.y, w: b.width, h: b.height }; });
  })()`);
  const out = (p, b, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(b.x - pad).toFixed(2)} ${(b.y - pad).toFixed(2)} ${(b.w + 2 * pad).toFixed(2)} ${(b.h + 2 * pad).toFixed(2)}"><path fill="currentColor" d="${p.d}"/></svg>\n`;
  const word = paths[0], sf = paths[1];
  const bw = boxes[0], bs = boxes[1];
  fs.mkdirSync(path.join(root, 'src', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'assets', 'logo-wordmark.svg'), out(word, bw, 1));
  fs.writeFileSync(path.join(root, 'src', 'assets', 'logo-sf.svg'), out(sf, bs, 1));

  // App-Icon rendern
  const size = 512, pad = size * 0.16;
  const scale = (size - 2 * pad) / Math.max(bs.w, bs.h);
  const tx = (size - bs.w * scale) / 2 - bs.x * scale, ty = (size - bs.h * scale) / 2 - bs.y * scale;
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.2}" fill="${BG}"/><path fill="${FG}" transform="translate(${tx} ${ty}) scale(${scale})" d="${sf.d}"/></svg>`;
  const iwin = new BrowserWindow({ show: false, width: size, height: size, useContentSize: true, transparent: true, frame: false, webPreferences: { offscreen: true } });
  await iwin.loadURL('data:text/html,' + encodeURIComponent(`<html><body style="margin:0;background:transparent;overflow:hidden">${iconSvg}</body></html>`));
  await new Promise(r => setTimeout(r, 400));
  const img = await iwin.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
  fs.mkdirSync(path.join(root, 'build'), { recursive: true });
  fs.writeFileSync(path.join(root, 'build', 'icon.png'), img.resize({ width: 512, height: 512 }).toPNG());
  console.log('LOGO-OK', JSON.stringify(boxes));
  app.quit();
});
