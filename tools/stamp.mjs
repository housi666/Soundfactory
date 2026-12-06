// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Versionsregel (P9, P26, O5): version.json ist die einzige Quelle.
//   node tools/stamp.mjs           -> nur Kopfzeilen und src/version.js aktualisieren
//   node tools/stamp.mjs --build   -> Build-Nummer +1 und Datum auf heute (macht bauen.ps1)
//   node tools/stamp.mjs --patch   -> vierte Zahl +1 (kleine Änderung)
//   node tools/stamp.mjs --minor   -> dritte Zahl +1, vierte auf 0 (grössere Änderung)
// Die ersten beiden Zahlen bestimmt Housi und werden von Hand in version.json gesetzt.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const vfile = path.join(root, 'version.json');
const v = JSON.parse(fs.readFileSync(vfile, 'utf8'));
const args = process.argv.slice(2);
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' }); // JJJJ-MM-TT

const parts = v.version.split('.').map(Number);
if (args.includes('--minor')) { parts[2]++; parts[3] = 0; }
if (args.includes('--patch')) parts[3]++;
if (args.includes('--build')) v.build++;
if (args.some(a => ['--build', '--patch', '--minor'].includes(a))) v.date = today;
v.version = parts.join('.');
fs.writeFileSync(vfile, JSON.stringify(v, null, 2) + '\n');

const head = `${v.product} v${v.version} · Build ${v.build} · ${v.date}`;

// package.json braucht drei Zahlen; die volle Version steht in buildVersion
const pkgFile = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
pkg.version = parts.slice(0, 3).join('.');
pkg.build.buildVersion = v.version;
pkg.build.nsis.artifactName = `${v.product}-Setup-v${v.version}-Build${v.build}.exe`;
fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');

fs.writeFileSync(path.join(root, 'src', 'version.js'),
  `// ${head}\n// Automatisch erzeugt aus version.json (tools/stamp.mjs). Nicht von Hand ändern.\n` +
  `export const VERSION = ${JSON.stringify(v, null, 2)};\n`);

// Erste Zeile jeder eigenen Datei
const files = [];
const walk = dir => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'dist', 'vendor', 'assets', '.git', '.claude'].includes(e.name)) walk(p); }
    else if (/\.(m?js|css|html|ps1|bat)$/.test(e.name)) files.push(p);
  }
};
walk(root);
const styles = {
  '.js': [`// ${head}`, /^\/\/ \S+ v[\d.]+ · Build \d+ · [\d-]+$/],
  '.mjs': [`// ${head}`, /^\/\/ \S+ v[\d.]+ · Build \d+ · [\d-]+$/],
  '.css': [`/* ${head} */`, /^\/\* \S+ v[\d.]+ · Build \d+ · [\d-]+ \*\/$/],
  '.html': [`<!-- ${head} -->`, /^<!-- \S+ v[\d.]+ · Build \d+ · [\d-]+ -->$/],
  '.ps1': [`# ${head}`, /^# \S+ v[\d.]+ · Build \d+ · [\d-]+$/],
  '.bat': [`@rem ${head}`, /^@rem \S+ v[\d.]+ · Build \d+ · [\d-]+$/],
};
let changed = 0;
for (const f of files) {
  const [line, re] = styles[path.extname(f)];
  let text = fs.readFileSync(f, 'utf8').replace(/^﻿/, '');
  const lines = text.split('\n');
  if (re.test(lines[0].replace(/\r$/, ''))) lines[0] = line;
  else if (path.extname(f) === '.bat' && /^@echo off/i.test(lines[0])) {
    // .bat: Kopfzeile in Zeile 2, weil @echo off zuerst kommen muss
    if (re.test((lines[1] || '').replace(/\r$/, ''))) lines[1] = line; else lines.splice(1, 0, line);
  } else lines.unshift(line);
  const out = lines.join('\n');
  const bom = path.extname(f) === '.ps1' ? '﻿' : ''; // PowerShell 5.1 liest UTF-8 nur mit BOM richtig
  if (out !== text || (bom && !fs.readFileSync(f, 'utf8').startsWith(bom))) { fs.writeFileSync(f, bom + out); changed++; }
}
console.log(`${head} (${changed} Kopfzeilen aktualisiert)`);
