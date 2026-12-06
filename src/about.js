// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Info-Fenster (P19): Tipps, Changelog, Update (P29), Rechtstexte, Support. Kopf nach P15.
import { VERSION } from './version.js';
import { icon } from './icons.js';
import { settings } from './settings.js';

const $ = s => document.querySelector(s);
const app = window.sfApp || null; // nur in der Desktop-App vorhanden
const creditText = `<span>v${VERSION.version} · Build ${VERSION.build}</span> <span>Made by Housi</span> <span>Coded with Claude</span>`;
const credit = `<i class="wordmark" role="img" aria-label="${VERSION.product}"></i> ${creditText}`;

const TABS = [
  ['settings', 'gear', 'Einstellungen'],
  ['tips', 'info', 'Tipps'],
  ['changelog', 'roadmap', 'Changelog'],
  ['update', 'update', 'Update'],
  ['legal', 'full', 'Rechtstexte'],
  ['support', 'person', 'Support'],
];
let current = 'tips';
let updateInfo = null, downloaded = null;

const TIPS = `
<h4>${icon('select')} Bedienung</h4>
<table class="keys">
<tr><td>Linksklick</td><td>bauen / auswählen</td></tr>
<tr><td>Ziehen</td><td>${icon('conveyor')} Band in L-Form</td></tr>
<tr><td>R</td><td>${icon('rotate')} Band oder Gebäude drehen (90°)</td></tr>
<tr><td>Rechts ziehen · WASD</td><td>Karte verschieben</td></tr>
<tr><td>Mitte ziehen · Q / E</td><td>Kamera drehen</td></tr>
<tr><td>Mausrad</td><td>zoomen</td></tr>
<tr><td>1–9 · X · Esc</td><td>Bauen · ${icon('demolish')} · ${icon('select')}</td></tr>
<tr><td>Tab</td><td>${icon('world')} ⇄ ${icon('hall')}</td></tr>
<tr><td>Leertaste</td><td>${icon('pause')} Pause</td></tr>
<tr><td>+ / −</td><td>${icon('fast')} Tempo 0,5× bis 8× (1× = 1 Spielstunde pro Minute)</td></tr>
<tr><td>F11</td><td>Vollbild</td></tr>
</table>
<h4>${icon('tree')} Spiel</h4>
<ul>
<li>${icon('forestry')} Der Forstbetrieb liefert bis 20 ${icon('log')} Baumstämme pro Minute, wenn rund 80 % der Fläche im Kreis bewaldet sind. Er forstet selbst auf.</li>
<li>${icon('conveyor')} Alles läuft über Förderbänder: ${icon('log')} → ${icon('sawmill')}, ${icon('board')} → ${icon('factory')}, ${icon('flute')} → ${icon('market')}. Ein Band der Stufe 1 trägt bis 20 Waren pro Minute.</li>
<li>${icon('sawmill')} In der Sägerei-Halle: ${icon('log')} → ${icon('debarker')} Entrindung → ${icon('gangsaw')} Gattersäge → 2 ${icon('board')}. Eine Gattersäge schafft 10 Stämme pro Minute, für 20 Baumstämme braucht es zwei.</li>
<li>${icon('conveyor')} Jedes Gebäude und jede Maschine hat genau einen Eingang (blau) und einen Ausgang (orange), dort wo das Modell eine Öffnung hat. Die Markierungen sieht man schon beim Bauen; sie drehen mit (R).</li>
<li>${icon('forestry')} Forst: Ausgang hinten · ${icon('sawmill')} Sägerei: Rolltor ein, Glastür aus (beide vorne) · ${icon('factory')} Fabrik: hinten ein, vorne aus · ${icon('market')} Vertrieb: hinten ein.</li>
<li>${icon('gear')} Unter Einstellungen → Grafik lässt sich das Raster ein- und ausschalten, auch das Raster, das sich dem Zoom anpasst.</li>
<li>${icon('hall')} In der Halle laufen die Teile über ${icon('conveyor')} von Maschine zu Maschine. Säge, Gattersäge und Bohrstation laufen gerade durch, Entrindung und Drechselbank machen eine Kurve.</li>
<li>${icon('wait')} Die Maschinen sind verschieden schnell: mehrere ${icon('lathe')} und ${icon('drill')} hinter einer ${icon('saw')} lohnen sich.</li>
<li>${icon('money')} Viele Verkäufe drücken den Preis, er erholt sich mit der Zeit.</li>
</ul>
<p class="dim small">Soundfactory wurde mit Claude (KI von Anthropic) programmiert.</p>`;

const LEGAL = `
<h4>Nutzung</h4>
<p>Soundfactory ist kostenlos. Das Spiel wurde von Housi mit Hilfe von Claude, einer KI von Anthropic, programmiert. Spielstände bleiben nur auf diesem Rechner; es werden keine Daten gesammelt oder verschickt. Die Update-Prüfung fragt nur auf Wunsch bei GitHub nach der neuesten Version.</p>
<h4>3D-Modelle</h4>
<p>Kenney – City Kit Industrial, City Kit Suburban, City Kit Roads, Factory Kit, Car Kit, Retro Urban Kit. Lizenz CC0 (Public Domain). <a data-link="https://www.kenney.nl">www.kenney.nl</a></p>
<h4>Programmbibliotheken</h4>
<p>three.js – MIT-Lizenz, © three.js authors. <a data-link="https://threejs.org">threejs.org</a><br>Electron – MIT-Lizenz.</p>
<h4>Schriften</h4>
<p>Logo-Schrift: Hypik von Matt Cole Wilson, <a data-link="https://mattcolewilson.com/resources">https://mattcolewilson.com/resources</a></p>`;

const SUPPORT = `
<p>Fragen, Fehler, Ideen? Melde dich bei Housi:</p>
<p class="links">
<a class="btn" data-link="https://www.instagram.com/housi_666">${icon('link')} Instagram @housi_666</a>
<a class="btn" data-link="https://www.tiktok.com/@housi_666">${icon('link')} TikTok @housi_666</a>
</p>`;

function changelogHtml(text) {
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return '<pre class="changelog">' + esc(text) + '</pre>';
}

async function renderTab() {
  const body = $('#about .body');
  for (const b of document.querySelectorAll('#about .tabs button')) b.classList.toggle('on', b.dataset.tab === current);
  if (current === 'tips') body.innerHTML = TIPS;
  else if (current === 'settings') renderSettings();
  else if (current === 'legal') body.innerHTML = LEGAL;
  else if (current === 'support') body.innerHTML = SUPPORT;
  else if (current === 'changelog') {
    body.innerHTML = '…';
    try { body.innerHTML = changelogHtml(await (await fetch('../Changelog.txt')).text()); }
    catch { body.innerHTML = '<p class="dim">Changelog nicht gefunden.</p>'; }
  } else if (current === 'update') renderUpdate();
}

// Einstellungen: Abschnitt Grafik (Schalter wirken sofort und bleiben gespeichert)
const SWITCHES = {
  Grafik: [
    ['grid', 'grid', 'Raster anzeigen'],
    ['gridZoom', 'zoom', 'Raster passt sich dem Zoom an (1 m / 5 m / 25 m)'],
  ],
};
function renderSettings() {
  const body = $('#about .body');
  body.innerHTML = Object.entries(SWITCHES).map(([sec, rows]) => `<h3>${sec}</h3>` + rows.map(([k, ic, txt]) =>
    `<label class="switch"><input type="checkbox" data-set="${k}" ${settings.get(k) ? 'checked' : ''}> ${icon(ic)} ${txt}</label>`).join('')).join('');
  for (const cb of body.querySelectorAll('[data-set]')) cb.onchange = () => { settings.set(cb.dataset.set, cb.checked); renderSettings(); };
  // Zoom-Raster nur wählbar, wenn das Raster sichtbar ist
  const z = body.querySelector('[data-set="gridZoom"]');
  z.disabled = !settings.get('grid');
  z.closest('label').classList.toggle('dim', z.disabled);
}

async function renderUpdate(msg = '') {
  const body = $('#about .body');
  if (!app) {
    body.innerHTML = `<p class="dim">${icon('warn')} Updates gibt es nur in der installierten Desktop-App.</p>`;
    return;
  }
  const s = await app.getSettings();
  let html = `<p>Installiert: <b>v${VERSION.version} · Build ${VERSION.build}</b> (${VERSION.phase})</p>`;
  html += `<label class="switch"><input type="checkbox" id="autoCheck" ${s.autoCheck ? 'checked' : ''}> Beim Start automatisch nach Updates suchen (lädt nichts herunter)</label>`;
  html += `<p><button class="primary" id="btnCheck">${icon('update')} Nach Updates suchen</button></p>`;
  if (updateInfo) {
    if (!updateInfo.available) html += `<p class="good">${icon('ok')} Aktuell – neueste Version ist v${updateInfo.latest.version} · Build ${updateInfo.latest.build}.</p>`;
    else {
      html += `<p class="good">${icon('update')} Neu: <b>v${updateInfo.latest.version} · Build ${updateInfo.latest.build}</b> (${(updateInfo.size / 1048576).toFixed(1)} MB)</p>`;
      if (updateInfo.notes) html += `<pre class="changelog small">${updateInfo.notes.replace(/[&<>]/g, '')}</pre>`;
      if (!updateInfo.sha256) html += `<p class="warn">${icon('warn')} Im Release fehlt die Prüfsumme – Installation nicht möglich.</p>`;
      else if (downloaded) html += `<p class="good">${icon('ok')} Heruntergeladen, Prüfsumme stimmt.</p><button class="primary" id="btnInstall">${icon('update')} Jetzt installieren (Spiel wird beendet)</button>`;
      else html += `<div class="bar big" id="dlbar" hidden><span id="dltext"></span><i></i></div><p><button id="btnDownload">${icon('update')} Herunterladen</button> <button id="btnCancel" hidden>${icon('close')} Abbrechen</button></p>`;
    }
  }
  if (msg) html += `<p class="warn">${icon('warn')} ${msg}</p>`;
  body.innerHTML = html;

  $('#autoCheck').onchange = e => app.setSettings({ autoCheck: e.target.checked });
  $('#btnCheck').onclick = async () => {
    $('#btnCheck').disabled = true;
    try { updateInfo = await app.checkUpdate(); downloaded = null; renderUpdate(); }
    catch (e) { renderUpdate(cleanErr(e)); }
  };
  const dl = $('#btnDownload');
  if (dl) dl.onclick = async () => {
    dl.disabled = true;
    $('#btnCancel').hidden = false;
    $('#dlbar').hidden = false;
    try { downloaded = await app.downloadUpdate(updateInfo); renderUpdate(); }
    catch (e) { renderUpdate(cleanErr(e)); }
  };
  const cancel = $('#btnCancel');
  if (cancel) cancel.onclick = () => app.cancelUpdate();
  const inst = $('#btnInstall');
  if (inst) inst.onclick = () => {
    window.dispatchEvent(new Event('beforeunload')); // Spielstand sichern
    app.installUpdate(downloaded.file);
  };
}

const cleanErr = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

export function openAbout(tab) {
  if (tab) current = tab;
  $('#about').hidden = false;
  renderTab();
}

export function initAbout() {
  $('#credit').innerHTML = credit;
  const el = $('#about');
  el.innerHTML = `<div class="win">
    <header><i class="wordmark2" role="img" aria-label="${VERSION.product}"></i>${creditText}<button class="close" title="Schliessen (Esc)">${icon('close')}</button></header>
    <nav class="tabs">${TABS.map(([id, ic, name]) => `<button data-tab="${id}" title="${name}">${icon(ic)}<span>${name}</span></button>`).join('')}</nav>
    <div class="body"></div></div>`;
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('.close')) { el.hidden = true; return; }
    const t = e.target.closest('[data-tab]');
    if (t) { current = t.dataset.tab; renderTab(); return; }
    const l = e.target.closest('[data-link]');
    if (l) { if (app) app.openLink(l.dataset.link); else window.open(l.dataset.link, '_blank', 'noopener'); }
  });
  window.addEventListener('keydown', e => { if (e.code === 'Escape' && !el.hidden) { el.hidden = true; e.stopImmediatePropagation(); } }, true);
  if (app) {
    app.onProgress(({ got, total }) => {
      const bar = $('#dlbar');
      if (!bar) return;
      const f = total ? got / total : 0;
      bar.querySelector('i').style.width = `${f * 100}%`;
      $('#dltext').textContent = `${(got / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`;
    });
    // Automatische Pruefung nur, wenn eingeschaltet (Standard: aus)
    app.getSettings().then(async s => {
      if (!s.autoCheck) return;
      try {
        updateInfo = await app.checkUpdate();
        if (updateInfo.available) $('#infobtn').classList.add('badge');
      } catch { /* still */ }
    });
  }
}
