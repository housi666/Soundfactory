// Soundfactory v0.1.5.0 · Build 9 · 2026-12-06
// Weltsimulation: Wald, Forstbetrieb, Foerderbaender, Saegerei und Fabrik (mit Halle), Vertrieb.
// Kennt weder DOM noch Three.js, damit sie headless testbar ist.
// Massstab: 1 Feld = 1 m. Foerderbaender sind 1 × 1 m grosse Weltgebaeude (type 'conveyor').
import {
  MAP_SIZE, START_MONEY, HOUR, DAY, START_HOUR, ITEMS, WORLD_BUILDINGS, ACCEPTS,
  TREE_GROW_TIME, START_FOREST_CLUSTERS, TREE_DENSITY, TREE_AREA, PRICE_DROP_PER_SALE,
  PRICE_MIN_FACTOR, PRICE_RECOVERY_PER_SEC, REFUND_RATE, STAGE1_GOAL, HALL_BUILDINGS,
  CONVEYOR_SPEED, CONVEYOR_SPACING, DIRS, FRONT, beltGap,
} from './defs.js';
import { Hall } from './hall.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = MAP_SIZE;
const idx = (x, z) => z * N + x;
const inBounds = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

export class Sim {
  constructor(seed = Date.now() % 100000) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.money = START_MONEY;
    this.time = START_HOUR * HOUR;             // Spielzeit in Sekunden seit Tag 1, 00:00
    this.occ = new Int32Array(N * N).fill(-1); // Gebaeude-ID pro Meterfeld
    this.trees = new Map();                    // Meterfeld -> { g: Wachstum 0..1 }
    this.buildings = new Map();                // inkl. Foerderbaender
    this.nextId = 1;
    this.prices = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 1]));
    this.sold = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));
    this.produced = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));
    this.today = { income: 0, expenses: 0 };
    this.yesterday = { income: 0, expenses: 0 };
    this.goalReached = false;
    this.events = [];
    this.dirty = true;       // Gebaeude/Baender geaendert (Neuaufbau der Darstellung)
  }

  spend(amount) { this.money -= amount; this.today.expenses += amount; }
  earn(amount) { this.money += amount; this.today.income += amount; }
  get day() { return Math.floor(this.time / DAY) + 1; }
  // Uhrzeit in Stunden (0..24, mit Bruchteil)
  get clock() { return (this.time % DAY) / HOUR; }

  // ---------- Kartenerzeugung ----------
  generate() {
    const r = this.rng;
    // Vertrieb ungefaehr in der Kartenmitte (± 15 m); rundherum 6 m frei, damit der Anschluss erreichbar ist
    const mkt = WORLD_BUILDINGS.market_ext;
    const mx = Math.round(N / 2 - mkt.w / 2 + (r() - 0.5) * 30), mz = Math.round(N / 2 - mkt.d / 2 + (r() - 0.5) * 30);
    this.place('market_ext', mx, mz, 0, true);
    const free = (x, z) => x >= mx - 6 && x < mx + mkt.w + 6 && z >= mz - 6 && z < mz + mkt.d + 6;

    for (let c = 0; c < START_FOREST_CLUSTERS; c++) {
      const cx = 30 + r() * (N - 60), cz = 20 + r() * (N - 40);
      const rad = 14 + r() * 16;
      for (let z = Math.floor(cz - rad); z <= cz + rad; z++) {
        for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
          if (!inBounds(x, z) || this.occ[idx(x, z)] !== -1 || free(x, z)) continue;
          const d = Math.hypot(x - cx, z - cz);
          if (d <= rad && r() < TREE_DENSITY * (1.5 - d / rad) * 1.4 && this.treeSpace(x, z)) {
            this.trees.set(idx(x, z), { g: 1 });
          }
        }
      }
    }
    this.dirty = true;
    return this;
  }

  // Baum braucht 1 m Abstand zum naechsten Baum
  treeSpace(x, z) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (inBounds(x + dx, z + dz) && this.trees.has(idx(x + dx, z + dz))) return false;
    }
    return true;
  }

  // ---------- Bauen ----------
  // Bandanschluss (Feld ausserhalb, Mitte der Rueckseite) fuer Gebaeude mit def.port, sonst null.
  // dir zeigt vom Gebaeude weg (nach hinten).
  static port(type, x, z, rot = 0) {
    if (!WORLD_BUILDINGS[type].port) return null;
    const [w, d] = Sim.dims(type, rot);
    const dir = (FRONT[rot % 4] + 2) % 4;
    const mx = x + Math.floor(w / 2), mz = z + Math.floor(d / 2);
    const [px, pz] = [[x + w, mz], [mx, z + d], [x - 1, mz], [mx, z - 1]][dir];
    return { x: px, z: pz, dir };
  }
  portOf(b) { return Sim.port(b.type, b.x, b.z, b.rot || 0); }

  // Masse einer Grundflaeche; rot = Drehung in 90°-Schritten (ungerade: Breite und Tiefe getauscht)

  static dims(type, rot = 0) {
    const def = WORLD_BUILDINGS[type];
    return rot % 2 ? [def.d, def.w] : [def.w, def.d];
  }

  footprint(type, x, z, rot = 0) {
    const [w, d] = Sim.dims(type, rot);
    const cells = [];
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) cells.push([x + dx, z + dz]);
    return cells;
  }

  canPlace(type, x, z, rot = 0) {
    const def = WORLD_BUILDINGS[type];
    if (!def) return { ok: false, reason: 'Unbekannt' };
    for (const [cx, cz] of this.footprint(type, x, z, type === 'conveyor' ? 0 : rot)) {
      if (!inBounds(cx, cz)) return { ok: false, reason: 'Ausserhalb der Karte' };
      if (this.occ[idx(cx, cz)] !== -1) return { ok: false, reason: 'Belegt' };
    }
    if (this.money < def.cost) return { ok: false, reason: 'Zu wenig Geld' };
    return { ok: true };
  }

  // dir: Laufrichtung (Band) bzw. Drehung in 90°-Schritten (Gebaeude)
  place(type, x, z, dir = 0, free = false) {
    const def = WORLD_BUILDINGS[type];
    if (!free) {
      const chk = this.canPlace(type, x, z, dir);
      if (!chk.ok) return chk;
      this.spend(def.cost);
    }
    const b = this.makeBuilding(this.nextId++, type, x, z, dir);
    for (const [cx, cz] of this.footprint(type, x, z, b.rot)) {
      const i = idx(cx, cz);
      this.occ[i] = b.id;
      this.trees.delete(i);
    }
    if (def.hall) b.hall = new Hall(this, b).init();
    this.buildings.set(b.id, b);
    this.dirty = true;
    return { ok: true, id: b.id };
  }

  makeBuilding(id, type, x, z, dir = 0) {
    const def = WORLD_BUILDINGS[type];
    if (type === 'conveyor') return { id, type, x, z, w: 1, d: 1, size: 1, rot: 0, dir, tier: def.tier, cool: 0, items: [], status: 'leer' };
    const rot = dir % 4;
    const [w, d] = Sim.dims(type, rot);
    return {
      id, type, x, z, w, d, rot, dir: 0,
      inBuf: {}, outBuf: {}, got: {}, progress: 0, working: false, timer: 0, acc: 0, cover: 0,
      status: 'bereit', rr: 0,
    };
  }

  buildingAt(x, z) {
    if (!inBounds(x, z)) return null;
    const id = this.occ[idx(x, z)];
    return id < 0 ? null : this.buildings.get(id);
  }

  beltAt(x, z) {
    const b = this.buildingAt(x, z);
    return b && b.type === 'conveyor' ? b : null;
  }

  rotate(x, z) {
    const c = this.beltAt(x, z);
    if (!c) return false;
    c.dir = (c.dir + 1) % 4;
    this.dirty = true;
    return true;
  }

  remove(x, z) {
    const b = this.buildingAt(x, z);
    if (!b) return { ok: false, reason: 'Nichts zum Abreissen' };
    const def = WORLD_BUILDINGS[b.type];
    if (def.external) return { ok: false, reason: 'Externer Partner – nicht abreissbar' };
    let refund = Math.floor(def.cost * REFUND_RATE);
    if (b.hall) for (const p of b.hall.parts.values()) refund += Math.floor(HALL_BUILDINGS[p.type].cost * REFUND_RATE);
    this.money += refund;
    for (const [cx, cz] of this.footprint(b.type, b.x, b.z, b.rot)) this.occ[idx(cx, cz)] = -1;
    this.buildings.delete(b.id);
    this.dirty = true;
    return { ok: true, refund };
  }

  // ---------- Foerderbaender ----------
  // Baender am Rand eines Gebaeudes, die von ihm wegzeigen
  outputBelts(b) {
    const res = [];
    const inside = (x, z) => x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d;
    const check = (x, z) => {
      const c = this.beltAt(x, z);
      if (!c) return;
      const [dx, dz] = DIRS[c.dir];
      if (!inside(x + dx, z + dz)) res.push(c);
    };
    // Gebaeude mit Anschluss geben nur dort aus
    const port = this.portOf(b);
    if (port) { check(port.x, port.z); return res; }
    for (let k = 0; k < b.w; k++) { check(b.x + k, b.z - 1); check(b.x + k, b.z + b.d); }
    for (let k = 0; k < b.d; k++) { check(b.x - 1, b.z + k); check(b.x + b.w, b.z + k); }
    return res;
  }

  // Platz frei und Stufen-Takt abgewartet (Stufe 1: hoechstens 1 Ware alle 3 s)
  beltCanAccept(c) {
    return c.cool <= 0 && (!c.items.length || c.items[c.items.length - 1].p >= CONVEYOR_SPACING);
  }

  beltPut(c, t) { c.items.push({ t, p: 0 }); c.cool = beltGap(c.tier); }

  // Waren aus dem Ausgangslager auf angrenzende Baender legen (reihum)
  pushOutputs(b) {
    const buf = b.outBuf;
    if (!Object.keys(buf).some(k => buf[k] > 0)) return;
    const outs = this.outputBelts(b);
    b.noOutput = !outs.length;
    for (let n = 0; n < outs.length; n++) {
      const c = outs[(b.rr + n) % outs.length];
      const t = Object.keys(buf).find(k => buf[k] > 0);
      if (!t) break;
      if (this.beltCanAccept(c)) { this.beltPut(c, t); buf[t]--; }
    }
    if (outs.length) b.rr = (b.rr + 1) % outs.length;
  }

  // Band c liegt am Anschluss von b (oder b hat keinen festen Anschluss)
  atPort(b, c) {
    const p = this.portOf(b);
    return !p || (p.x === c.x && p.z === c.z);
  }

  accepts(b, t) {
    if (!(ACCEPTS[b.type] || []).includes(t)) return false;
    if (b.type === 'market_ext') return true;
    const cap = WORLD_BUILDINGS[b.type].inStore ?? Infinity;
    return sum(b.inBuf) < cap;
  }

  deliver(b, t) {
    b.got[t] = true;
    if (b.type === 'market_ext') this.sell(t, 1);
    else b.inBuf[t] = (b.inBuf[t] || 0) + 1;
  }

  tickBelt(c, dt) {
    if (c.cool > 0) c.cool -= dt;
    const items = c.items;
    if (!items.length) { c.status = 'leer'; return; }
    const step = CONVEYOR_SPEED * dt;
    for (let i = 0; i < items.length; i++) {
      const limit = i === 0 ? 1 : items[i - 1].p - CONVEYOR_SPACING;
      items[i].p = Math.max(items[i].p, Math.min(items[i].p + step, limit));
    }
    const head = items[0];
    if (head.p < 1) { c.status = 'läuft'; return; }
    const [dx, dz] = DIRS[c.dir];
    const next = this.buildingAt(c.x + dx, c.z + dz);
    if (!next) { c.status = 'Bandende ohne Ziel'; return; }
    if (next.type === 'conveyor') {
      if ((next.dir + 2) % 4 === c.dir) { c.status = 'Gegenläufig blockiert'; return; }
      if (this.beltCanAccept(next)) { items.shift(); this.beltPut(next, head.t); c.status = 'läuft'; }
      else c.status = 'Stau';
    } else if (!this.atPort(next, c)) c.status = 'Nur am Anschluss hinten';
    else if (this.accepts(next, head.t)) {
      items.shift();
      this.deliver(next, head.t);
      c.status = 'läuft';
    } else c.status = 'Ziel nimmt Ware nicht an';
  }

  sell(item, n) {
    for (let i = 0; i < n; i++) {
      const value = ITEMS[item].price * this.prices[item];
      this.earn(value);
      this.sold[item]++;
      this.prices[item] = Math.max(PRICE_MIN_FACTOR, this.prices[item] - PRICE_DROP_PER_SALE);
      this.events.push({ kind: 'sold', item, value });
    }
    if (!this.goalReached && this.sold[STAGE1_GOAL.item] >= STAGE1_GOAL.count) {
      this.goalReached = true;
      this.events.push({ kind: 'goal' });
    }
  }

  // ---------- Simulation ----------
  tick(dt) {
    const dayBefore = this.day;
    this.time += dt;
    if (this.day !== dayBefore) {
      this.yesterday = this.today;
      this.today = { income: 0, expenses: 0 };
      this.events.push({ kind: 'day', day: this.day });
    }

    for (const t of this.trees.values()) if (t.g < 1) t.g = Math.min(1, t.g + dt / TREE_GROW_TIME);
    for (const k in this.prices) this.prices[k] = Math.min(1, this.prices[k] + PRICE_RECOVERY_PER_SEC * dt);

    let upkeep = 0;
    for (const b of this.buildings.values()) {
      if (b.type === 'conveyor') { this.tickBelt(b, dt); continue; }
      upkeep += WORLD_BUILDINGS[b.type].upkeep;
      if (b.type === 'forestry') this.tickForestry(b, dt);
      else if (b.hall) {
        upkeep += b.hall.upkeep();
        b.hall.tick(dt);
        b.status = 'in Betrieb';
      }
      if (b.type !== 'market_ext') this.pushOutputs(b);
    }
    this.spend(upkeep / HOUR * dt); // Unterhalt pro Spielstunde
  }

  // Anteil der Flaeche im Umkreis, die von ausgewachsenen Baeumen bedeckt ist
  forestCover(b) {
    const def = WORLD_BUILDINGS.forestry;
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2, R = def.radius;
    let trees = 0, area = 0;
    for (let z = Math.floor(cz - R); z <= cz + R; z++) {
      for (let x = Math.floor(cx - R); x <= cx + R; x++) {
        if (!inBounds(x, z) || Math.hypot(x + 0.5 - cx, z + 0.5 - cz) > R) continue;
        if (this.occ[idx(x, z)] !== -1) continue; // bebaute Flaeche zaehlt nicht
        area++;
        const t = this.trees.get(idx(x, z));
        if (t && t.g >= 1) trees++;
      }
    }
    return area ? Math.min(1, trees * TREE_AREA / area) : 0;
  }

  tickForestry(b, dt) {
    const def = WORLD_BUILDINGS.forestry;
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
    // Aufforsten: freie Stellen im Umkreis bepflanzen, Waldanteil neu messen
    b.timer += dt;
    if (b.timer >= def.plantTime) {
      b.timer = 0;
      for (let tries = 0; tries < 30; tries++) {
        const x = Math.floor(cx + (this.rng() * 2 - 1) * def.radius);
        const z = Math.floor(cz + (this.rng() * 2 - 1) * def.radius);
        if (!inBounds(x, z) || Math.hypot(x + 0.5 - cx, z + 0.5 - cz) > def.radius) continue;
        const i = idx(x, z);
        if (this.occ[i] !== -1 || !this.treeSpace(x, z)) continue;
        this.trees.set(i, { g: 0 });
        break;
      }
      b.cover = this.forestCover(b);
    }
    // Baumstaemme: bis 20 pro Minute (bei 1×), volle Leistung ab ~80 % Waldflaeche
    const factor = Math.min(1, b.cover / def.fullCover);
    if ((b.outBuf.log || 0) >= def.store) { b.status = 'Lager voll – Band fehlt?'; return; }
    b.acc += def.rate / 60 * factor * dt;
    while (b.acc >= 1) {
      b.acc -= 1;
      b.outBuf.log = (b.outBuf.log || 0) + 1;
      this.produced.log++;
    }
    b.status = factor >= 1 ? 'volle Leistung' : factor > 0 ? 'Wald wächst' : 'kein Wald im Umkreis';
    if (b.noOutput) b.status += ' · kein Ausgangsband';
  }

  drainEvents() { const e = this.events; this.events = []; return e; }

  // ---------- Speichern / Laden ----------
  serialize() {
    return {
      v: 5, seed: this.seed, money: this.money, time: this.time, nextId: this.nextId,
      prices: this.prices, sold: this.sold, produced: this.produced,
      today: this.today, yesterday: this.yesterday, goalReached: this.goalReached,
      trees: [...this.trees].map(([i, t]) => [i, +t.g.toFixed(3)]),
      buildings: [...this.buildings.values()].map(b => b.type === 'conveyor'
        ? { id: b.id, type: b.type, x: b.x, z: b.z, dir: b.dir, tier: b.tier, items: b.items }
        : {
          id: b.id, type: b.type, x: b.x, z: b.z, rot: b.rot, inBuf: b.inBuf, outBuf: b.outBuf, got: b.got,
          progress: b.progress, working: b.working, timer: b.timer, acc: b.acc,
          hall: b.hall ? b.hall.serialize() : null,
        }),
    };
  }

  static deserialize(d) {
    if (d.v !== 5) throw new Error('Alter Spielstand');
    const s = new Sim(d.seed);
    s.rng = mulberry32(d.seed + Math.floor(d.time));
    Object.assign(s, {
      money: d.money, time: d.time, nextId: d.nextId,
      prices: d.prices, sold: d.sold, produced: d.produced,
      today: d.today, yesterday: d.yesterday, goalReached: d.goalReached,
    });
    for (const [i, g] of d.trees) s.trees.set(i, { g });
    for (const o of d.buildings) {
      const b = s.makeBuilding(o.id, o.type, o.x, o.z, o.type === 'conveyor' ? o.dir : (o.rot || 0));
      if (o.type === 'conveyor') { b.items = o.items; b.tier = o.tier || 1; }
      else Object.assign(b, { inBuf: o.inBuf, outBuf: o.outBuf, got: o.got || {}, progress: o.progress, working: o.working, timer: o.timer, acc: o.acc || 0 });
      if (o.hall) b.hall = Hall.deserialize(s, b, o.hall);
      s.buildings.set(b.id, b);
      for (const [cx, cz] of s.footprint(b.type, b.x, b.z, b.rot)) s.occ[idx(cx, cz)] = b.id;
    }
    for (const b of s.buildings.values()) if (b.type === 'forestry') b.cover = s.forestCover(b);
    s.dirty = true;
    return s;
  }
}
