// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Update-Funktion nach P29: Quelle ist das neueste GitHub-Release (housi666/Soundfactory).
// Prüfen nur auf Knopfdruck oder bei eingeschalteter automatischer Prüfung (Standard: aus).
// Nie automatisch herunterladen oder installieren. Download mit Fortschritt und Abbruch,
// danach SHA-256-Prüfung; installiert wird erst nach geprüfter Summe.
const { app, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const VERSION = require('./version.json');
const API = `https://api.github.com/repos/${VERSION.repo}/releases/latest`;
const SETUP_RE = /^Soundfactory-Setup-v(\d+(?:\.\d+){3})-Build(\d+)\.exe$/;

function compare(a, b) {
  const pa = a.version.split('.').map(Number), pb = b.version.split('.').map(Number);
  for (let i = 0; i < 4; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return (a.build || 0) - (b.build || 0);
}

async function getJson(url) {
  // no-store: nie eine zwischengespeicherte Antwort verwenden (sonst meldet die App ein altes Release)
  const res = await net.fetch(url, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Soundfactory-Updater' } });
  if (res.status === 404) throw new Error('Noch kein Release auf GitHub gefunden.');
  if (!res.ok) throw new Error(`GitHub antwortet mit ${res.status}.`);
  return res.json();
}

async function check() {
  const rel = await getJson(API);
  const asset = (rel.assets || []).find(a => SETUP_RE.test(a.name));
  if (!asset) throw new Error('Im neuesten Release liegt keine Setup-Datei.');
  const m = asset.name.match(SETUP_RE);
  let version = m[1], build = +m[2];
  if (!version && rel.tag_name) version = rel.tag_name.replace(/^v/i, '');
  // Erwartete Prüfsumme: Datei <setup>.sha256 im Release, sonst Zeile "SHA256: …" im Text
  let sha256 = null;
  const shaAsset = (rel.assets || []).find(a => a.name === asset.name + '.sha256');
  if (shaAsset) {
    const res = await net.fetch(shaAsset.browser_download_url, { headers: { 'User-Agent': 'Soundfactory-Updater' } });
    if (res.ok) sha256 = (await res.text()).trim().split(/\s+/)[0].toLowerCase();
  }
  if (!sha256) {
    const mm = (rel.body || '').match(/SHA-?256:\s*([a-f0-9]{64})/i);
    if (mm) sha256 = mm[1].toLowerCase();
  }
  const latest = { version, build };
  return {
    current: { version: VERSION.version, build: VERSION.build },
    latest,
    available: compare(latest, VERSION) > 0,
    name: asset.name,
    url: asset.browser_download_url,
    size: asset.size,
    sha256,
    notes: rel.body || '',
    page: rel.html_url,
  };
}

let controller = null;

async function download(info, onProgress) {
  if (!info.sha256) throw new Error('Keine Prüfsumme im Release – Update wird aus Sicherheitsgründen nicht geladen.');
  const dir = path.join(app.getPath('temp'), 'soundfactory-update');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, path.basename(info.name));
  controller = new AbortController();
  const res = await net.fetch(info.url, { signal: controller.signal, headers: { 'User-Agent': 'Soundfactory-Updater' } });
  if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status}).`);
  const total = +res.headers.get('content-length') || info.size || 0;
  const hash = crypto.createHash('sha256');
  const out = fs.createWriteStream(file);
  let got = 0;
  try {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      if (!out.write(Buffer.from(value))) await new Promise(r => out.once('drain', r));
      got += value.length;
      onProgress({ got, total });
    }
  } catch (e) {
    out.destroy();
    fs.rmSync(file, { force: true });
    throw controller.signal.aborted ? new Error('Download abgebrochen.') : e;
  } finally {
    controller = null;
  }
  await new Promise(r => out.end(r));
  const sum = hash.digest('hex');
  if (sum !== info.sha256) {
    fs.rmSync(file, { force: true });
    throw new Error('Prüfsumme stimmt nicht – Datei verworfen.');
  }
  return { file, sha256: sum };
}

function cancel() { if (controller) controller.abort(); }

function install(file) {
  // Nur eine zuvor geprüfte Datei aus dem eigenen Update-Ordner starten
  const dir = path.join(app.getPath('temp'), 'soundfactory-update');
  if (path.dirname(path.resolve(file)) !== dir || !SETUP_RE.test(path.basename(file))) throw new Error('Ungültige Update-Datei.');
  spawn(file, [], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 300);
}

// ---------- Einstellungen ----------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function getSettings() {
  try { return { autoCheck: false, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; }
  catch { return { autoCheck: false }; }
}
function setSettings(s) {
  const merged = { ...getSettings(), ...s };
  fs.writeFileSync(settingsFile(), JSON.stringify(merged, null, 2));
  return merged;
}

const ALLOWED_LINKS = [
  'https://www.instagram.com/housi_666', 'https://www.tiktok.com/@housi_666',
  'https://www.kenney.nl', 'https://mattcolewilson.com/resources', 'https://threejs.org',
  `https://github.com/${VERSION.repo}`,
];
function openLink(url) {
  if (ALLOWED_LINKS.some(a => url === a || url.startsWith(a + '/'))) shell.openExternal(url);
}

module.exports = { check, download, cancel, install, getSettings, setSettings, openLink, VERSION };
