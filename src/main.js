// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { Sim } from './game/sim.js';
import { Renderer } from './game/render.js';
import { Audio } from './game/audio.js';
import { loadModels } from './game/models.js';
import { icon, BUILD_ICON } from './icons.js';
import { initAbout, openAbout } from './about.js';
import { settings } from './settings.js';
import { portsOf } from './game/ports.js';
import {
  MAP_SIZE, ITEMS, WORLD_BUILDINGS, HALL_BUILDINGS, WORLD_MENU,
  STAGE1_GOAL, SPEEDS, DAY, CONVEYOR_TIERS, FRONT,
} from './game/defs.js';

const SAVE_KEY = 'soundfactory.save.v7';
// Aeltere Spielstaende (LKW/Strassen, externe Saegerei, Vertrieb am Rand, Anschluesse ueberall) sind nicht mehr ladbar
for (const k of ['soundfactory.save.v2', 'soundfactory.save.v3', 'soundfactory.save.v4', 'soundfactory.save.v5', 'soundfactory.save.v6']) localStorage.removeItem(k);
const $ = s => document.querySelector(s);
const fmt = n => Math.round(n).toLocaleString('de-CH');
const money = n => `Fr. ${fmt(n)}`;

// ---------- Spielstand ----------
let sim;
try {
  const raw = localStorage.getItem(SAVE_KEY);
  sim = raw ? Sim.deserialize(JSON.parse(raw)) : new Sim().generate();
} catch (e) {
  console.warn('Spielstand nicht ladbar, neues Spiel', e);
  sim = new Sim().generate();
}
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(sim.serialize()));

await loadModels(p => { $('#loading b').style.width = `${Math.round(p * 100)}%`; });
$('#loading').remove();
const renderer = new Renderer($('#view'));
// Grafik-Einstellungen: Raster an/aus und Zoom-Raster
const applyGrid = () => renderer.setGrid(settings.get('grid'), settings.get('gridZoom'));
applyGrid();
window.addEventListener('sf-settings', applyGrid);
const audio = new Audio();
const controls = new MapControls(renderer.camera, renderer.gl.domElement);
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.maxPolarAngle = 1.35;
controls.minDistance = 12;
controls.maxDistance = 420;
controls.screenSpacePanning = false;

const cams = {
  world: { target: new THREE.Vector3(MAP_SIZE / 2, 0, MAP_SIZE / 2), offset: new THREE.Vector3(0, 130, 110) },
  hall: null,
};
function applyCam(c) {
  const hall = state.view === 'hall';
  controls.minDistance = hall ? 4 : 12;
  controls.maxDistance = hall ? 70 : 420;
  controls.target.copy(c.target);
  renderer.camera.position.copy(c.target).add(c.offset);
  controls.update();
}
function storeCam(view) {
  if (!cams[view]) return;
  cams[view].target.copy(controls.target);
  cams[view].offset.copy(renderer.camera.position).sub(controls.target);
}
// ---------- Zustand der Bedienung ----------
const state = {
  view: 'world',
  factory: null,          // betretene Fabrik
  tool: { kind: 'select' },
  dir: 0,                 // Foerderband-Richtung fuer Einzelklick
  rot: 0,                 // Drehung beim Bauen von Gebaeuden/Maschinen (90°-Schritte)
  selected: null,         // { view, id }
  hover: null,
  drag: null,             // Startfeld beim Linienbau
  speed: 1,
  prevSpeed: 1,
};
applyCam(cams.world);

function ctx() {
  if (state.view === 'world') {
    return {
      defs: WORLD_BUILDINGS, menu: WORLD_MENU, line: 'conveyor', step: 1,
      canPlace: (t, x, z, rot) => sim.canPlace(t, x, z, rot),
      place: (t, x, z, dir) => sim.place(t, x, z, dir),
      rotate: (x, z) => sim.rotate(x, z),
      touch: () => { sim.dirty = true; },
      remove: (x, z) => sim.remove(x, z),
      at: (x, z) => sim.buildingAt(x, z),
      get: id => sim.buildings.get(id),
      existsLine: (x, z) => !!sim.beltAt(x, z),
    };
  }
  const h = state.factory.hall;
  return {
    defs: HALL_BUILDINGS, menu: h.cfg.menu, line: 'conveyor', step: 1,
    canPlace: (t, x, z) => h.canPlace(t, x, z),
    place: (t, x, z, dir) => h.place(t, x, z, dir),
    remove: (x, z) => h.remove(x, z),
    at: (x, z) => h.partAt(x, z),
    get: id => h.parts.get(id),
    existsLine: (x, z) => h.partAt(x, z)?.type === 'conveyor',
    rotate: (x, z) => h.rotate(x, z),
    touch: () => { h.dirty = true; },
    hall: h,
  };
}

// ---------- Ansicht wechseln ----------
function enterHall(factory) {
  storeCam(state.view);
  state.view = 'hall';
  state.factory = factory;
  state.selected = null;
  setTool({ kind: 'select' });
  renderer.setHall(factory.hall);
  renderer.setView('hall');
  const h = factory.hall;
  cams.hall = cams.hall && cams.hall.id === factory.id ? cams.hall
    : { id: factory.id, target: new THREE.Vector3(h.W / 2, 0, h.H / 2), offset: new THREE.Vector3(0, 24, 19) };
  applyCam(cams.hall);
  buildMenu();
  updateTabs();
}
function enterWorld() {
  storeCam(state.view);
  state.view = 'world';
  state.selected = null;
  setTool({ kind: 'select' });
  renderer.setView('world');
  sim.dirty = true;
  applyCam(cams.world);
  buildMenu();
  updateTabs();
}

const hallBuildings = () => [...sim.buildings.values()].filter(b => b.hall);

function updateTabs() {
  const tabs = $('#tabs');
  tabs.replaceChildren();
  const w = document.createElement('button');
  w.innerHTML = icon('world');
  w.title = 'Welt (Tab)';
  w.className = state.view === 'world' ? 'on' : '';
  w.onclick = () => state.view !== 'world' && enterWorld();
  tabs.append(w);
  // Ein Knopf je Gebaeude mit Halle (Saegerei, Fabrik), nummeriert je Typ
  const halls = hallBuildings();
  halls.forEach(f => {
    const same = halls.filter(o => o.type === f.type);
    const nr = same.length > 1 ? same.indexOf(f) + 1 : 0;
    const b = document.createElement('button');
    b.innerHTML = icon(BUILD_ICON[f.type]) + (nr ? `<sub>${nr}</sub>` : '');
    b.title = `${WORLD_BUILDINGS[f.type].name}${nr ? ' ' + nr : ''} – Halle (Tab)`;
    b.className = state.view === 'hall' && state.factory === f ? 'on' : '';
    b.onclick = () => enterHall(f);
    tabs.append(b);
  });
}

// ---------- Werkzeuge & Baumenue ----------
function setTool(tool) {
  state.tool = tool;
  state.drag = null;
  renderer.showGhost(null);
  renderer.showRing(null);
  for (const el of document.querySelectorAll('#build button')) {
    el.classList.toggle('on', el.dataset.tool === (tool.kind === 'build' ? tool.type : tool.kind));
  }
  $('#view').dataset.tool = tool.kind;
}

function buildMenu() {
  const c = ctx();
  const nav = $('#build');
  nav.replaceChildren();
  const mk = (key, ic, sub, title, onclick, tool) => {
    const b = document.createElement('button');
    b.innerHTML = `<kbd>${key}</kbd>${icon(ic)}<small>${sub}</small>`;
    b.title = `${title} [${key}]`;
    b.dataset.tool = tool;
    b.onclick = () => { audio.click(); onclick(); };
    nav.append(b);
  };
  mk('Esc', 'select', '', 'Auswählen – Gebäude anklicken für Details', () => setTool({ kind: 'select' }), 'select');
  c.menu.forEach((type, i) => {
    const d = c.defs[type];
    mk(i + 1, BUILD_ICON[type], fmt(d.cost), `${d.name}: ${d.desc}`, () => setTool({ kind: 'build', type }), type);
  });
  mk('X', 'demolish', '−50 %', 'Abreissen – 50 % der Kosten zurück', () => setTool({ kind: 'demolish' }), 'demolish');
  setTool(state.tool);
}

// Felder einer L-foermigen Linie (erst x, dann z) mit Richtung je Feld.
// Strassen: Schrittweite 5 m, Felder auf das Strassenraster gelegt.
const snap = (t, step) => ({ x: Math.floor(t.x / step) * step, z: Math.floor(t.z / step) * step });
function linePath(a, b, step = 1) {
  const cells = [];
  const sx = Math.sign(b.x - a.x) * step, sz = Math.sign(b.z - a.z) * step;
  const dirX = sx > 0 ? 0 : 2, dirZ = sz > 0 ? 1 : 3;
  for (let x = a.x; x !== b.x; x += sx) cells.push({ x, z: a.z, dir: dirX });
  if (sz === 0) cells.push({ x: b.x, z: a.z, dir: sx === 0 ? state.dir : dirX });
  else for (let z = a.z; z !== b.z + sz; z += sz) cells.push({ x: b.x, z, dir: dirZ });
  return cells;
}

const dims = d => [d.w ?? d.size, d.d ?? d.size];
// Masse beim Bauen mit Drehung: ungerade Drehung tauscht Breite und Tiefe
const rotDims = (def, rot) => { const [w, d] = dims(def); return rot % 2 ? [d, w] : [w, d]; };
// Gebaeude/Maschine vor dem Setzen um 90° drehen (Taste R)
function rotateBuild() {
  state.rot = (state.rot + 1) % 4;
  audio.click();
  updateGhost();
}
function buildOrigin(type, tile) {
  const [w, d] = rotDims(ctx().defs[type], state.rot);
  return { x: Math.round(tile.fx - w / 2), z: Math.round(tile.fz - d / 2) };
}

function updateGhost() {
  const t = state.hover;
  if (!t || state.tool.kind === 'select') { renderer.showGhost(null); renderer.showRing(null); return; }
  const c = ctx();
  if (state.tool.kind === 'demolish') {
    const b = c.at(t.x, t.z);
    if (b) { const [w, d] = dims(b); renderer.showGhost([{ x: b.x, z: b.z, w, d, ok: false }]); }
    else if (c.existsLine(t.x, t.z)) { const p = snap(t, c.step); renderer.showGhost([{ ...p, w: c.step, d: c.step, h: 0.3, ok: false }]); }
    else renderer.showGhost(null);
    return;
  }
  const type = state.tool.type;
  if (type === c.line) {
    const p = snap(t, c.step);
    const cells = state.drag ? linePath(state.drag, p, c.step) : [{ ...p, dir: state.dir }];
    let budget = sim.money;
    renderer.showGhost(cells.map(cell => {
      const exists = c.existsLine(cell.x, cell.z);
      const chk = exists ? { ok: true } : c.canPlace(type, cell.x, cell.z);
      const ok = chk.ok && (exists || budget >= c.defs[type].cost);
      if (ok && !exists) budget -= c.defs[type].cost;
      return { x: cell.x, z: cell.z, w: c.step, d: c.step, h: c.step > 1 ? 0.3 : 0.15, ok, dir: type === 'conveyor' ? cell.dir : undefined };
    }));
    return;
  }
  const o = buildOrigin(type, t);
  const [w, d] = rotDims(c.defs[type], state.rot);
  renderer.showGhost([{ x: o.x, z: o.z, w, d, h: state.view === 'world' ? 4 : 1, front: FRONT[state.rot], ok: c.canPlace(type, o.x, o.z, state.rot).ok,
    ports: portsOf(c.defs[type], ...dims(c.defs[type]), o.x, o.z, state.rot) }]);
  if (state.view === 'world' && c.defs[type].radius) renderer.showRing(o.x + w / 2, o.z + d / 2, c.defs[type].radius);
}

function toast(msg, kind = '') {
  const el = $('#toast');
  el.innerHTML = msg;
  el.className = 'show ' + kind;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.className = ''; }, 2200);
}

// ---------- Maus ----------
const canvas = renderer.gl.domElement;
let rightDown = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointermove', e => {
  const t = renderer.pickTile(e.clientX, e.clientY);
  const key = t ? `${t.x},${t.z},${Math.round(t.fx * 2)},${Math.round(t.fz * 2)}` : '';
  if (key !== state.hoverKey) { state.hoverKey = key; state.hover = t; updateGhost(); }
});
canvas.addEventListener('pointerleave', () => { state.hover = null; updateGhost(); });
canvas.addEventListener('pointerdown', e => {
  audio.ensure();
  if (e.button === 2) { rightDown = { x: e.clientX, y: e.clientY }; return; }
  if (e.button !== 0) return;
  const t = renderer.pickTile(e.clientX, e.clientY);
  if (!t) return;
  const c = ctx();
  if (state.tool.kind === 'build' && state.tool.type === c.line) { state.drag = snap(t, c.step); updateGhost(); }
});
canvas.addEventListener('pointerup', e => {
  if (e.button === 2) {
    if (rightDown && Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y) < 5) {
      if (state.tool.kind !== 'select') setTool({ kind: 'select' });
      else { state.selected = null; renderInfo(); }
    }
    rightDown = null;
    return;
  }
  if (e.button !== 0) return;
  const t = renderer.pickTile(e.clientX, e.clientY);
  if (!t) { state.drag = null; return; }
  click(t, e);
});
canvas.addEventListener('dblclick', e => {
  if (state.view !== 'world') return;
  const t = renderer.pickTile(e.clientX, e.clientY);
  const b = t && sim.buildingAt(t.x, t.z);
  if (b && b.hall) enterHall(b);
});

function click(t) {
  const c = ctx();
  const tool = state.tool;
  if (tool.kind === 'select') {
    const b = c.at(t.x, t.z);
    state.selected = b ? { view: state.view, id: b.id } : null;
    renderInfo();
    return;
  }
  if (tool.kind === 'demolish') {
    const r = c.remove(t.x, t.z);
    if (r.ok) { audio.click(); if (state.selected && !c.get(state.selected.id)) state.selected = null; updateTabs(); }
    else toast(r.reason, 'err');
    updateGhost();
    return;
  }
  const type = tool.type;
  if (type === c.line) {
    const p = snap(t, c.step);
    const cells = state.drag ? linePath(state.drag, p, c.step) : [{ ...p, dir: state.dir }];
    state.drag = null;
    let placed = 0, err = null;
    for (const cell of cells) {
      if (c.existsLine(cell.x, cell.z)) {
        if (type === 'conveyor') { c.at(cell.x, cell.z).dir = cell.dir; c.touch(); }
        continue;
      }
      const r = c.place(type, cell.x, cell.z, cell.dir);
      if (r.ok) placed++; else err = r.reason;
    }
    if (placed) audio.click();
    if (err && !placed) toast(err, 'err');
    if (cells.length > 1 && type === 'conveyor') state.dir = cells[cells.length - 1].dir;
    updateGhost();
    return;
  }
  const o = buildOrigin(type, t);
  const r = c.place(type, o.x, o.z, state.rot);
  if (r.ok) {
    audio.click();
    state.selected = { view: state.view, id: r.id };
    if (c.defs[type].hall) { updateTabs(); toast(icon(BUILD_ICON[type]) + ' → ' + icon('hall')); }
    renderInfo();
  } else toast(r.reason, 'err');
  updateGhost();
}

// ---------- Tastatur ----------
const keys = new Set();
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  const c = ctx();
  if (e.code === 'Escape') {
    if (state.tool.kind !== 'select') setTool({ kind: 'select' });
    else if (state.selected) { state.selected = null; renderInfo(); }
    else if (state.view === 'hall') enterWorld();
  } else if (e.code === 'KeyR') {
    if (state.tool.kind === 'build' && state.tool.type === 'conveyor') { state.dir = (state.dir + 1) % 4; updateGhost(); }
    else if (state.tool.kind === 'build') rotateBuild();
    else if (state.hover) { if (c.rotate(state.hover.x, state.hover.z)) audio.click(); }
  } else if (e.code === 'KeyX' || e.code === 'Delete') setTool({ kind: 'demolish' });
  else if (e.code === 'Space') { setSpeed(state.speed ? 0 : state.prevSpeed || 1); e.preventDefault(); }
  else if (['NumpadAdd', 'Equal', 'BracketRight'].includes(e.code)) stepSpeed(1);
  else if (['NumpadSubtract', 'Minus', 'Slash'].includes(e.code)) stepSpeed(-1);
  else if (e.code === 'Tab') {
    e.preventDefault();
    // Tab: Welt → Halle 1 → Halle 2 → … → Welt
    const hb = hallBuildings();
    const i = state.view === 'hall' ? hb.indexOf(state.factory) : -1;
    if (i + 1 < hb.length) enterHall(hb[i + 1]);
    else if (state.view === 'hall') enterWorld();
  } else if (/^Digit[1-9]$/.test(e.code)) {
    const type = c.menu[+e.code.slice(5) - 1];
    if (type) setTool({ kind: 'build', type });
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function panKeys(dt) {
  let fx = 0, fz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
  let rot = 0;
  if (keys.has('KeyQ')) rot += 1;
  if (keys.has('KeyE')) rot -= 1;
  const cam = renderer.camera;
  if (rot) {
    const off = cam.position.clone().sub(controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot * dt * 1.5);
    cam.position.copy(controls.target).add(off);
  }
  if (!fx && !fz) return;
  const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
  const dist = cam.position.distanceTo(controls.target);
  const move = fwd.multiplyScalar(-fz).add(right.multiplyScalar(fx)).multiplyScalar(dt * dist * 0.9);
  controls.target.add(move);
  cam.position.add(move);
}

// ---------- Kopfzeile ----------
function setSpeed(s) {
  if (s) state.prevSpeed = s;
  state.speed = s;
  for (const b of document.querySelectorAll('#speed button')) b.classList.toggle('on', +b.dataset.s === s);
}
function stepSpeed(d) {
  const i = Math.max(1, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(state.speed || state.prevSpeed) + d));
  setSpeed(SPEEDS[i]);
}
// Tempo-Knoepfe: Pause, 0,5×, 1×, 2×, 4×, 8×
for (const s of SPEEDS) {
  const b = document.createElement('button');
  b.dataset.s = s;
  b.innerHTML = s === 0 ? icon('pause') : s === 1 ? icon('play') : s < 1 ? icon('play') + '<sub>½</sub>' : icon('fast') + `<sub>${s}</sub>`;
  b.title = s === 0 ? 'Pause (Leertaste)' : `Tempo ${String(s).replace('.', ',')}× – 1 Spielstunde = ${String(60 / s).replace('.', ',')} s (+/−)`;
  b.onclick = () => setSpeed(s);
  $('#speed').append(b);
}
$('#sound').innerHTML = icon('soundOn');
$('#savebtn').innerHTML = icon('save');
$('#newgame').innerHTML = icon('newgame');
$('#infobtn').innerHTML = icon('info');
$('#infobtn').onclick = () => openAbout('tips');
$('#setbtn').innerHTML = icon('gear');
$('#setbtn').onclick = () => openAbout('settings');
$('#sound').onclick = () => {
  audio.enabled = !audio.enabled;
  $('#sound').innerHTML = icon(audio.enabled ? 'soundOn' : 'soundOff');
  $('#sound').classList.toggle('off', !audio.enabled);
};
$('#newgame').onclick = () => {
  if (!confirm('Neues Spiel starten? Der aktuelle Spielstand geht verloren.')) return;
  localStorage.removeItem(SAVE_KEY);
  sim = new Sim().generate();
  state.factory = null;
  enterWorld();
  cams.world.target.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  cams.world.offset.set(0, 130, 110);
  applyCam(cams.world);
};
$('#savebtn').onclick = () => { save(); toast(icon('ok') + ' ' + icon('save')); };

function updateTop() {
  $('#money').innerHTML = icon('money') + money(sim.money);
  $('#money').classList.toggle('neg', sim.money < 0);
  $('#day').innerHTML = icon('day') + sim.day;
  const y = sim.yesterday;
  const bal = y.income - y.expenses;
  $('#balance').innerHTML = icon('trend', bal < 0 ? 'down' : '') + `${bal >= 0 ? '+' : '−'}${fmt(Math.abs(bal))}`;
  $('#balance').className = bal >= 0 ? 'pos' : 'neg';
  const h = sim.clock;
  const hh = String(Math.floor(h)).padStart(2, '0'), mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
  const isDay = h >= 6 && h < 20;
  $('#clock').innerHTML = icon(isDay ? 'sun' : 'moon', isDay ? 'sun' : 'night') + `${hh}:${mm}`;
  $('#dayprog').style.width = `${(sim.time % DAY) / DAY * 100}%`;
}

// ---------- Infofenster ----------
const hex = c => '#' + c.toString(16).padStart(6, '0');
const chip = (k, v) => `<span class="chip" title="${ITEMS[k].name}" style="--c:${hex(ITEMS[k].color)}">${icon(k)}${v}</span>`;
const bufList = buf => Object.entries(buf).filter(([, v]) => v > 0).map(([k, v]) => chip(k, v)).join(' ') || '<span class="dim">–</span>';
const recipeHtml = r => Object.entries(r.in).map(([k, n]) => chip(k, n)).join(' ') + ' <span class="arrow">→</span> ' +
  Object.entries(r.out).map(([k, n]) => chip(k, n)).join(' ') + ` <span class="dim" title="Taktzeit">${icon('wait')}${r.time}s</span>`;
function statusIcon(st = '') {
  if (/produziert|arbeitet|sägt|läuft|volle Leistung|in Betrieb/.test(st)) return icon('ok', 'good');
  if (/wartet|leer|bereit/.test(st)) return icon('wait', 'dim');
  if (/voll/.test(st)) return icon('full', 'warn');
  return icon('warn', 'warn');
}
const bar = (ic, frac, title) => `<div class="bar" title="${title}"><span>${icon(ic)}</span><i style="width:${Math.round(frac * 100)}%"></i></div>`;

function renderInfo() {
  const el = $('#info');
  const sel = state.selected;
  if (!sel || sel.view !== state.view) { el.hidden = true; return; }
  const c = ctx();
  const b = c.get(sel.id);
  if (!b) { state.selected = null; el.hidden = true; return; }
  const def = c.defs[b.type];
  const rows = [];
  rows.push(`<h3>${icon(BUILD_ICON[b.type])}${def.name}</h3>`);
  if (def.recipe) rows.push(`<p class="recipe">${recipeHtml(def.recipe)}</p>`);
  else if (b.type !== 'conveyor') rows.push(`<p class="desc">${def.desc}</p>`);
  if (b.status && b.type !== 'market_ext') rows.push(`<p class="status">${statusIcon(b.status)}<span>${b.status}</span></p>`);

  if (b.type === 'conveyor') {
    rows.push(`<p class="row" title="Richtung · Waren auf dem Band · Stufe">${['→', '↓', '←', '↑'][b.dir]} · ${b.items.length} ${icon('square')} · <span class="dim">Stufe ${b.tier} · ${CONVEYOR_TIERS[b.tier].rate}/min</span></p><button data-act="rotate" title="Drehen (R)">${icon('rotate')}</button>`);
  } else if (state.view === 'world') {
    if (b.type === 'forestry') {
      const rate = def.rate * Math.min(1, b.cover / def.fullCover);
      rows.push(bar('tree', b.cover, `Waldfläche im Umkreis: ${Math.round(b.cover * 100)} % (volle Leistung ab ${def.fullCover * 100} %)`));
      rows.push(`<p class="row" title="Baumstämme pro Minute (bei 1×) · Lager">${chip('log', Math.round(rate) + '/min')} · ${icon('full')}${bufList(b.outBuf)}<span class="dim">/ ${def.store}</span></p>`);
    } else if (b.hall) {
      rows.push(`<p class="row" title="Wareneingang">${icon('dock_in')}${bufList(b.inBuf)}</p><p class="row" title="Warenausgang">${icon('dock_out')}${bufList(b.outBuf)}</p>`);
      rows.push(`<button class="primary" data-act="hall" title="Halle betreten (Tab)">${icon('hall')}</button>`);
    } else if (b.type === 'market_ext') {
      rows.push(`<p class="row" title="Preis · Preisniveau · verkauft">${chip('flute', '')}${money(ITEMS.flute.price * sim.prices.flute)} · ${Math.round(sim.prices.flute * 100)} % · ${icon('ok')}${sim.sold.flute}</p>`);
    }
  } else {
    if (def.recipe) {
      rows.push(`<p class="row" title="Eingang">${icon('dock_in')}${bufList(b.inBuf)}</p><p class="row" title="Ausgang">${icon('dock_out')}${bufList(b.outBuf)}</p>`);
      rows.push(bar('wait', b.working ? b.progress / def.recipe.time : 0, 'Fortschritt'));
      rows.push(`<p class="dim small" title="Unterhalt pro Spielstunde">${icon('money')}${def.upkeep}/h</p>`);
    } else {
      const buf = b.type === 'dock_in' ? state.factory.inBuf : state.factory.outBuf;
      rows.push(`<p class="row">${bufList(buf)}</p>`);
    }
  }
  if (!def.external && !def.fixed) rows.push(`<button class="danger" data-act="remove" title="Abreissen (50 % zurück)">${icon('demolish')}+ ${money(def.cost / 2)}</button>`);
  const html = rows.join('');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  el.hidden = false;
}

$('#info').addEventListener('click', e => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  audio.click();
  const c = ctx();
  const b = c.get(state.selected.id);
  if (act === 'hall') enterHall(b);
  else if (act === 'rotate') { c.rotate(b.x, b.z); }
  else if (act === 'remove') { const r = c.remove(b.x, b.z); if (r.ok) { state.selected = null; updateTabs(); } else toast(r.reason, 'err'); }
  renderInfo();
});

// ---------- Roadmap Stufe 1 ----------
function roadmap() {
  const all = [...sim.buildings.values()];
  const of = t => all.filter(b => b.type === t);
  // Verbunden = Ware ist ueber ein Band angekommen
  const got = (bs, item) => bs.some(b => b.got && b.got[item]);
  const saw = of('sawmill'), mkt = of('market_ext'), fo = of('forestry'), fa = of('factory');
  const machines = new Set([...saw, ...fa].flatMap(f => [...f.hall.parts.values()].map(p => p.type)));
  const sold = sim.sold[STAGE1_GOAL.item];
  const steps = [
    [[icon('forestry')], 'Forstbetrieb am Wald bauen', fo.length > 0],
    [[icon('forestry'), icon('conveyor'), icon('sawmill')], 'Sägerei bauen und per Band mit dem Forstbetrieb verbinden (Anschluss hinten)', got(saw, 'log')],
    [[icon('sawmill'), icon('debarker'), icon('gangsaw')], 'Sägerei-Halle: Entrindungsanlage und Gattersäge', machines.has('debarker') && machines.has('gangsaw')],
    [[icon('sawmill'), icon('conveyor'), icon('factory')], 'Instrumentenfabrik bauen und per Band mit der Sägerei verbinden', got(fa, 'board')],
    [[icon('hall'), icon('saw')], 'Halle: Zuschnittsäge (Stufe 1)', machines.has('saw')],
    [[icon('hall'), icon('lathe')], 'Halle: Drechselbank (Stufe 2)', machines.has('lathe')],
    [[icon('hall'), icon('drill')], 'Halle: Bohr- & Stimmstation (Stufe 3)', machines.has('drill')],
    [[icon('factory'), icon('conveyor'), icon('market')], 'Fabrik per Band mit dem Vertrieb verbinden (Anschluss hinten)', got(mkt, 'flute')],
    [[icon('flute'), `${Math.min(sold, STAGE1_GOAL.count)}/${STAGE1_GOAL.count}`], `${STAGE1_GOAL.count} Blockflöten verkaufen`, sold >= STAGE1_GOAL.count],
  ];
  const firstOpen = steps.findIndex(s => !s[2]);
  const html = `<h4>${icon('roadmap')}1 ${icon('tree')}→${icon('flute')}</h4><ol>` +
    steps.map(([ics, t, done], i) => `<li class="${done ? 'done' : i === firstOpen ? 'next' : ''}" title="${t}">${done ? icon('ok', 'good') : `<span class="num">${i + 1}</span>`}${ics.join('')}</li>`).join('') + '</ol>';
  const el = $('#roadmap');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
$('#roadmap').addEventListener('click', () => $('#roadmap').classList.toggle('min'));

// ---------- Spielschleife ----------
const STEP = 0.05;
let acc = 0, last = performance.now(), slow = 0, saveT = 0, seenFactory = null;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt * state.speed;
  let steps = 0;
  while (acc >= STEP && steps < 40) { sim.tick(STEP); acc -= STEP; steps++; }
  if (steps >= 40) acc = 0;

  for (const ev of sim.drainEvents()) {
    if (ev.kind === 'sold' && ev.item === 'flute') audio.flute();
    if (ev.kind === 'goal') {
      setSpeed(0);
      $('#modal').hidden = false;
      $('#modal').innerHTML = `<div><h2>${icon('ok', 'good')} Stufe 1</h2><p class="row center">${icon('tree')} → ${icon('flute')} × ${STAGE1_GOAL.count}</p><button class="primary" title="Weiterspielen">${icon('play')}</button></div>`;
      $('#modal button').onclick = () => { $('#modal').hidden = true; setSpeed(1); };
    }
  }
  // Fabrik abgerissen, waehrend man drin war
  if (state.view === 'hall' && !sim.buildings.has(state.factory.id)) enterWorld();
  const factoryCount = hallBuildings().length;
  if (factoryCount !== seenFactory) { seenFactory = factoryCount; updateTabs(); }

  panKeys(dt);
  controls.update();
  if (state.view === 'world') {
    slow += dt;
    if (sim.dirty || slow > 0.5) { renderer.syncWorld(sim); slow = 0; }
    renderer.setFocus(controls.target.x, controls.target.z);
    renderer.setTime(sim.clock);
    renderer.updateWorldItems();
    const sel = state.selected && state.selected.view === 'world' ? state.selected.id : null;
    renderer.highlight(renderer.worldBuildings, sel);
    const b = sel && sim.buildings.get(sel);
    if (state.tool.kind === 'select') {
      const r = b && WORLD_BUILDINGS[b.type].radius;
      renderer.showRing(r ? b.x + b.w / 2 : null, b ? b.z + b.d / 2 : 0, r || null);
    }
  } else {
    renderer.syncHall();
    renderer.updateHallDynamic(dt * state.speed);
  }
  renderer.render();

  frame.ui = (frame.ui || 0) + dt;
  if (frame.ui > 0.2) { frame.ui = 0; updateTop(); renderInfo(); }
  frame.rm = (frame.rm || 0) + dt;
  if (frame.rm > 1) { frame.rm = 0; roadmap(); }
  saveT += dt;
  if (saveT > 20) { saveT = 0; save(); }
  requestAnimationFrame(frame);
}

window.addEventListener('beforeunload', save);
initAbout();
buildMenu();
updateTabs();
setSpeed(1);
roadmap();
requestAnimationFrame(frame);

// Fuer Tests und Fehlersuche
window.__sf = { get sim() { return sim; }, state, renderer, controls, enterHall, enterWorld };
