// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Erzeugt aus Icons\SoundFactory.svg (Housis Vorlage) die Logo-Dateien.
// Vorlage (Stand 06.12.2026 22:59): Konturen-Stil. Wortmarke = text5, text2, g10, path7-3;
// Monogramm S◦F = path1, path1-2, path7-39, path7-3-7.
//   src/assets/logo-sf.svg            Monogramm (Farbe über CSS-Maske)
//   src/assets/logo-wordmark2.svg     Wortmarke zweizeilig (nur mit --wordmark)
//   build/icon.png                    App-Icon 512×512 (Monogramm auf dunklem Grund)
// Aufruf: npx electron tools/logo.js [--wordmark]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const SRC = path.join(root, '..', 'Icons', 'SoundFactory.svg');
const BG = '#1b1f24', FG = '#f2c84b';
const withWordmark = process.argv.includes('--wordmark');

app.whenReady().then(async () => {
  const svg = fs.readFileSync(SRC, 'utf8').replace(/<\?xml[^>]*>/, '');
  const win = new BrowserWindow({ show: false, width: 600, height: 600, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<html><body style="margin:0"></body></html>');
  // Teile herausloesen: alle Formen als Kontur in currentColor, Strichstaerke bleibt
  const parts = await win.webContents.executeJavaScript(`(() => {
    document.body.innerHTML = ${JSON.stringify(svg)};
    const swOf = e => { for (let n = e; n && n.getAttribute; n = n.parentNode) { const m = (n.getAttribute('style') || '').match(/stroke-width:([0-9.]+)/); if (m) return +m[1]; } return 0.5; };
    const pick = ids => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      for (const id of ids) g.appendChild(document.getElementById(id).cloneNode(true));
      document.querySelector('#layer1').appendChild(g);
      const b = g.getBBox();
      const shapes = [...g.querySelectorAll('path, ellipse')];
      const sws = shapes.map(swOf);
      shapes.forEach((e, i) => {
        e.removeAttribute('style');
        e.setAttribute('fill', 'none');
        e.setAttribute('stroke', 'currentColor');
        e.setAttribute('stroke-width', sws[i]);
        e.setAttribute('stroke-linejoin', 'round');
      });
      g.querySelectorAll('g').forEach(e => { e.removeAttribute('style'); e.removeAttribute('aria-label'); });
      const html = g.innerHTML.replace(/ (id|sodipodi:[a-z]+|inkscape:[a-z]+)="[^"]*"/g, '');
      g.remove();
      return { html, b: { x: b.x, y: b.y, w: b.width, h: b.height } };
    };
    return {
      word: pick(['text5', 'text2', 'g10', 'path7-3']),            // SOUND, ACTORY, F mit Kreis
      sf: pick(['path1', 'path1-2', 'path7-39', 'path7-3-7']),     // S, F, Kreis
    };
  })()`);
  const out = (p, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(p.b.x - pad).toFixed(2)} ${(p.b.y - pad).toFixed(2)} ${(p.b.w + 2 * pad).toFixed(2)} ${(p.b.h + 2 * pad).toFixed(2)}">${p.html}</svg>\n`;
  fs.writeFileSync(path.join(root, 'src', 'assets', 'logo-sf.svg'), out(parts.sf, 0.6));
  if (withWordmark) fs.writeFileSync(path.join(root, 'src', 'assets', 'logo-wordmark2.svg'), out(parts.word, 0.6));

  // App-Icon rendern
  const size = 512, pad = size * 0.12, bs = parts.sf.b;
  const scale = (size - 2 * pad) / Math.max(bs.w, bs.h);
  const tx = (size - bs.w * scale) / 2 - bs.x * scale, ty = (size - bs.h * scale) / 2 - bs.y * scale;
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" style="color:${FG}"><rect width="${size}" height="${size}" rx="${size * 0.2}" fill="${BG}"/><g transform="translate(${tx} ${ty}) scale(${scale})">${parts.sf.html}</g></svg>`;
  const iwin = new BrowserWindow({ show: false, width: size, height: size, useContentSize: true, transparent: true, frame: false, webPreferences: { offscreen: true } });
  await iwin.loadURL('data:text/html,' + encodeURIComponent(`<html><body style="margin:0;background:transparent;overflow:hidden">${iconSvg}</body></html>`));
  await new Promise(r => setTimeout(r, 400));
  const img = await iwin.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
  fs.writeFileSync(path.join(root, 'build', 'icon.png'), img.resize({ width: 512, height: 512 }).toPNG());
  console.log('LOGO-OK', JSON.stringify({ sf: parts.sf.b, word: parts.word.b }));
  app.quit();
});
