// Soundfactory v0.1.2.0 · Build 4 · 2026-12-06
// Weltsimulation: Wald, Forstbetrieb, Strassen, LKW, externe Partner, Fabriken.
// Kennt weder DOM noch Three.js, damit sie headless testbar ist.
// Massstab: 1 Feld = 1 m. Strassen liegen auf einem eigenen 5-m-Raster (Strassenzellen).
import {
  MAP_SIZE, ROAD, ROAD_N, START_MONEY, HOUR, DAY, START_HOUR, ITEMS, WORLD_BUILDINGS,
  TREE_GROW_TIME, START_FOREST_CLUSTERS, TREE_DENSITY, PRICE_DROP_PER_SALE, PRICE_MIN_FACTOR,
  PRICE_RECOVERY_PER_SEC, REFUND_RATE, STAGE1_GOAL, ROUTING, TRUCK, HALL_BUILDINGS,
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

const N = MAP_SIZE, RN = ROAD_N;
const idx = (x, z) => z * N + x;
const inBounds = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
const ridx = (rx, rz) => rz * RN + rx;
const rInBounds = (rx, rz) => rx >= 0 && rz >= 0 && rx < RN && rz < RN;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const ROAD_OCC = -2; // occ-Wert fuer Meterfelder unter einer Strasse

// Mittelpunkt einer Strassenzelle in Metern
export const roadCenter = ri => [(ri % RN) * ROAD + ROAD / 2, Math.floor(ri / RN) * ROAD + ROAD / 2];

export class Sim {
  constructor(seed = Date.now() % 100000) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.money = START_MONEY;
    this.time = START_HOUR * HOUR;             // Spielzeit in Sekunden seit Tag 1, 00:00
    this.occ = new Int32Array(N * N).fill(-1); // Gebaeude-ID pro Meterfeld, -2 = Strasse
    this.roads = new Uint8Array(RN * RN);      // pro Strassenzelle
    this.roadVer = 0;
    this.trees = new Map();                    // Meterfeld -> { g: Wachstum 0..1, r: reserviert }
    this.buildings = new Map();
    this.trucks = [];
    this.nextId = 1;
    this.nextTruckId = 1;
    this.prices = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 1]));
    this.sold = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));
    this.produced = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));
    this.today = { income: 0, expenses: 0 };
    this.yesterday = { income: 0, expenses: 0 };
    this.goalReached = false;
    this.events = [];
    this.dispatchTimer = 0;
    this.dirty = true;
  }

  spend(amount) { this.money -= amount; this.today.expenses += amount; }
  earn(amount) { this.money += amount; this.today.income += amount; }
  get day() { return Math.floor(this.time / DAY) + 1; }
  // Uhrzeit in Stunden (0..24, mit Bruchteil)
  get clock() { return (this.time % DAY) / HOUR; }

  // ---------- Kartenerzeugung ----------
  generate() {
    const r = this.rng;
    // Externe Partner an den Kartenraendern mit Strassenanschluss
    const saw = WORLD_BUILDINGS.sawmill_ext, mkt = WORLD_BUILDINGS.market_ext;
    const sawRz = 3 + Math.floor(r() * 6);
    this.place('sawmill_ext', 0, sawRz * ROAD, true);
    for (let rx = saw.w / ROAD; rx < saw.w / ROAD + 4; rx++) this.setRoad(rx, sawRz + 1);
    const mktRz = RN - 10 + Math.floor(r() * 5);
    this.place('market_ext', N - mkt.w, mktRz * ROAD, true);
    for (let rx = (N - mkt.w) / ROAD - 4; rx < (N - mkt.w) / ROAD; rx++) this.setRoad(rx, mktRz + 1);

    for (let c = 0; c < START_FOREST_CLUSTERS; c++) {
      const cx = 30 + r() * (N - 60), cz = 20 + r() * (N - 40);
      const rad = 14 + r() * 16;
      for (let z = Math.floor(cz - rad); z <= cz + rad; z++) {
        for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
          if (!inBounds(x, z) || this.occ[idx(x, z)] !== -1) continue;
          const d = Math.hypot(x - cx, z - cz);
          if (d <= rad && r() < TREE_DENSITY * (1.4 - d / rad * 0.8) && this.treeSpace(x, z)) {
            this.trees.set(idx(x, z), { g: 1, r: 0 });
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

  // ---------- Strassen ----------
  isRoadCell(rx, rz) { return rInBounds(rx, rz) && this.roads[ridx(rx, rz)] === 1; }
  roadAt(x, z) { return this.isRoadCell(Math.floor(x / ROAD), Math.floor(z / ROAD)); }

  setRoad(rx, rz) {
    this.roads[ridx(rx, rz)] = 1;
    for (let z = rz * ROAD; z < rz * ROAD + ROAD; z++) for (let x = rx * ROAD; x < rx * ROAD + ROAD; x++) {
      const i = idx(x, z);
      if (this.trees.has(i)) { this.releaseTree(i); this.trees.delete(i); }
      this.occ[i] = ROAD_OCC;
    }
    this.roadVer++;
    this.dirty = true;
  }

  // ---------- Bauen ----------
  // Strassen: x/z in Metern, werden auf das 5-m-Raster gelegt
  footprint(type, x, z) {
    const def = WORLD_BUILDINGS[type];
    if (type === 'road') { x = Math.floor(x / ROAD) * ROAD; z = Math.floor(z / ROAD) * ROAD; }
    const cells = [];
    for (let dz = 0; dz < def.d; dz++) for (let dx = 0; dx < def.w; dx++) cells.push([x + dx, z + dz]);
    return cells;
  }

  canPlace(type, x, z) {
    const def = WORLD_BUILDINGS[type];
    if (!def) return { ok: false, reason: 'Unbekannt' };
    for (const [cx, cz] of this.footprint(type, x, z)) {
      if (!inBounds(cx, cz)) return { ok: false, reason: 'Ausserhalb der Karte' };
      if (this.occ[idx(cx, cz)] !== -1) return { ok: false, reason: 'Belegt' };
    }
    if (this.money < def.cost) return { ok: false, reason: 'Zu wenig Geld' };
    return { ok: true };
  }

  place(type, x, z, free = false) {
    const def = WORLD_BUILDINGS[type];
    if (!free) {
      const chk = this.canPlace(type, x, z);
      if (!chk.ok) return chk;
      this.spend(def.cost);
    }
    if (type === 'road') {
      this.setRoad(Math.floor(x / ROAD), Math.floor(z / ROAD));
      return { ok: true };
    }
    const b = {
      id: this.nextId++, type, x, z, w: def.w, d: def.d,
      inBuf: {}, outBuf: {}, reserved: {}, incoming: {},
      progress: 0, working: false, timer: 0, status: 'bereit',
      workers: type === 'forestry' ? Array.from({ length: def.workers }, () => ({ target: -1, progress: 0 })) : null,
    };
    for (const [cx, cz] of this.footprint(type, x, z)) {
      const i = idx(cx, cz);
      this.occ[i] = b.id;
      if (this.trees.has(i)) { this.releaseTree(i); this.trees.delete(i); }
    }
    if (type === 'factory') b.hall = new Hall(this, b).init();
    this.buildings.set(b.id, b);
    this.roadVer++;
    this.dirty = true;
    return { ok: true, id: b.id };
  }

  releaseTree(i) {
    for (const b of this.buildings.values()) {
      if (!b.workers) continue;
      for (const w of b.workers) if (w.target === i) { w.target = -1; w.progress = 0; }
    }
  }

  buildingAt(x, z) {
    if (!inBounds(x, z)) return null;
    const id = this.occ[idx(x, z)];
    return id < 0 ? null : this.buildings.get(id);
  }

  remove(x, z) {
    if (this.roadAt(x, z)) {
      const rx = Math.floor(x / ROAD), rz = Math.floor(z / ROAD);
      this.roads[ridx(rx, rz)] = 0;
      for (let mz = rz * ROAD; mz < rz * ROAD + ROAD; mz++) for (let mx = rx * ROAD; mx < rx * ROAD + ROAD; mx++) this.occ[idx(mx, mz)] = -1;
      this.money += Math.floor(WORLD_BUILDINGS.road.cost * REFUND_RATE);
      for (const t of this.trucks) t.path = null; // Routen neu berechnen
      this.roadVer++;
      this.dirty = true;
      return { ok: true };
    }
    const b = this.buildingAt(x, z);
    if (!b) return { ok: false, reason: 'Nichts zum Abreissen' };
    const def = WORLD_BUILDINGS[b.type];
    if (def.external) return { ok: false, reason: 'Externer Partner – nicht abreissbar' };
    let refund = Math.floor(def.cost * REFUND_RATE);
    if (b.hall) for (const p of b.hall.parts.values()) refund += Math.floor(HALL_BUILDINGS[p.type].cost * REFUND_RATE);
    if (b.type === 'garage') {
      const own = this.trucks.filter(t => t.garage === b.id);
      refund += own.length * Math.floor(TRUCK.cost * REFUND_RATE);
      for (const t of own) this.cancelJob(t);
      this.trucks = this.trucks.filter(t => t.garage !== b.id);
    }
    this.money += refund;
    if (b.workers) for (const w of b.workers) { const t = this.trees.get(w.target); if (t) t.r = 0; }
    for (const [cx, cz] of this.footprint(b.type, b.x, b.z)) this.occ[idx(cx, cz)] = -1;
    this.buildings.delete(b.id);
    for (const t of this.trucks) if (t.job && (t.job.src === b.id || t.job.dst === b.id)) this.cancelJob(t);
    this.roadVer++;
    this.dirty = true;
    return { ok: true, refund };
  }

  // ---------- Wegfindung ----------
  // Strassenzellen, die direkt an die Grundflaeche grenzen (Laderampen)
  docks(b) {
    if (b._dv === this.roadVer) return b._docks;
    const set = new Set();
    const add = (x, z) => {
      if (!inBounds(x, z)) return;
      const rx = Math.floor(x / ROAD), rz = Math.floor(z / ROAD);
      if (this.isRoadCell(rx, rz)) set.add(ridx(rx, rz));
    };
    for (let k = 0; k < b.w; k++) { add(b.x + k, b.z - 1); add(b.x + k, b.z + b.d); }
    for (let k = 0; k < b.d; k++) { add(b.x - 1, b.z + k); add(b.x + b.w, b.z + k); }
    b._docks = [...set];
    b._dv = this.roadVer;
    return b._docks;
  }

  // Breitensuche auf dem Strassenraster von Zelle start zu einer der Zielzellen
  findPath(start, targets) {
    if (!targets.length || !this.roads[start]) return null;
    const goal = new Set(targets);
    if (goal.has(start)) return [start];
    const prev = new Int32Array(RN * RN).fill(-2);
    prev[start] = -1;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      const cx = cur % RN, cz = Math.floor(cur / RN);
      for (const [dx, dz] of N4) {
        const nx = cx + dx, nz = cz + dz;
        if (!rInBounds(nx, nz)) continue;
        const ni = ridx(nx, nz);
        if (!this.roads[ni] || prev[ni] !== -2) continue;
        prev[ni] = cur;
        if (goal.has(ni)) {
          const path = [ni];
          for (let p = cur; p !== -1; p = prev[p]) path.push(p);
          return path.reverse();
        }
        q.push(ni);
      }
    }
    return null;
  }

  isConnected(b) { return this.docks(b).length > 0; }

  // ---------- LKW ----------
  newTruck(id, garage, cell) {
    const [x, z] = roadCenter(cell);
    return {
      id, garage, tile: cell, x, z,
      heading: 0, state: 'idle', path: null, pi: 0, job: null, cargo: null, timer: 0,
    };
  }

  buyTruck(garageId) {
    const g = this.buildings.get(garageId);
    if (!g || g.type !== 'garage') return { ok: false, reason: 'Kein Fuhrpark' };
    const docks = this.docks(g);
    if (!docks.length) return { ok: false, reason: 'Fuhrpark hat keinen Strassenanschluss' };
    if (this.money < TRUCK.cost) return { ok: false, reason: 'Zu wenig Geld' };
    this.spend(TRUCK.cost);
    this.trucks.push(this.newTruck(this.nextTruckId++, g.id, docks[0]));
    return { ok: true };
  }

  cancelJob(t) {
    const j = t.job;
    if (j) {
      const s = this.buildings.get(j.src), d = this.buildings.get(j.dst);
      if (s && t.state === 'toSrc') s.reserved[j.item] = Math.max(0, (s.reserved[j.item] || 0) - j.n);
      if (d) d.incoming[j.item] = Math.max(0, (d.incoming[j.item] || 0) - j.n);
    }
    t.job = null;
    t.cargo = null;
    t.state = 'return';
    t.path = null;
  }

  storeCap(b, which) {
    const def = WORLD_BUILDINGS[b.type];
    if (b.type === 'forestry') return def.store;
    return which === 'in' ? (def.inStore ?? Infinity) : (def.outStore ?? Infinity);
  }

  freeSpace(b) {
    if (b.type === 'market_ext') return Infinity;
    return this.storeCap(b, 'in') - sum(b.inBuf) - sum(b.incoming);
  }

  dispatch() {
    for (const t of this.trucks) {
      if (t.state !== 'idle' && t.state !== 'return') continue;
      let best = null;
      for (const src of this.buildings.values()) {
        for (const item of Object.keys(src.outBuf)) {
          const avail = (src.outBuf[item] || 0) - (src.reserved[item] || 0);
          if (avail <= 0) continue;
          const full = sum(src.outBuf) >= this.storeCap(src, 'out') - 1;
          if (avail < TRUCK.minLoad && !full) continue;
          const srcDocks = this.docks(src);
          if (!srcDocks.length) continue;
          const p1 = this.findPath(t.tile, srcDocks);
          if (!p1) continue;
          for (const dst of this.buildings.values()) {
            if (!(ROUTING[item] || []).includes(dst.type)) continue;
            const space = this.freeSpace(dst);
            if (space <= 0) continue;
            const p2 = this.findPath(p1[p1.length - 1], this.docks(dst));
            if (!p2) continue;
            const cost = p1.length + p2.length;
            if (!best || cost < best.cost) {
              best = { cost, src, dst, item, path: p1, n: Math.min(TRUCK.capacity, avail, space) };
            }
          }
        }
      }
      if (best) {
        best.src.reserved[best.item] = (best.src.reserved[best.item] || 0) + best.n;
        best.dst.incoming[best.item] = (best.dst.incoming[best.item] || 0) + best.n;
        t.job = { src: best.src.id, dst: best.dst.id, item: best.item, n: best.n };
        t.state = 'toSrc';
        t.path = best.path;
        t.pi = 0;
      }
    }
  }

  tickTruck(t, dt) {
    const job = t.job;
    if (job && (!this.buildings.has(job.src) || !this.buildings.has(job.dst))) this.cancelJob(t);

    if (t.state === 'loading' || t.state === 'unloading') {
      t.timer += dt;
      if (t.timer < TRUCK.loadTime) return;
      t.timer = 0;
      if (t.state === 'loading') {
        const s = this.buildings.get(job.src);
        const n = Math.min(job.n, s.outBuf[job.item] || 0);
        s.outBuf[job.item] -= n;
        s.reserved[job.item] = Math.max(0, (s.reserved[job.item] || 0) - job.n);
        t.cargo = { item: job.item, n };
        if (n < job.n) {
          const d = this.buildings.get(job.dst);
          d.incoming[job.item] = Math.max(0, (d.incoming[job.item] || 0) - (job.n - n));
          job.n = n;
        }
        t.state = 'toDst';
        t.path = null;
      } else {
        const d = this.buildings.get(job.dst);
        this.unload(d, t.cargo.item, t.cargo.n);
        d.incoming[job.item] = Math.max(0, (d.incoming[job.item] || 0) - job.n);
        t.cargo = null;
        t.job = null;
        t.state = 'return';
        t.path = null;
      }
      return;
    }

    // Ziel bestimmen, falls noch kein Pfad
    if (!t.path) {
      let targets = null;
      if (t.state === 'toSrc') targets = this.docks(this.buildings.get(job.src));
      else if (t.state === 'toDst') targets = this.docks(this.buildings.get(job.dst));
      else if (t.state === 'return') {
        const g = this.buildings.get(t.garage);
        targets = g ? this.docks(g) : [];
      }
      if (!targets) return;
      t.path = this.findPath(t.tile, targets);
      t.pi = 0;
      if (!t.path) { t.status = 'keine Route'; return; }
    }
    t.status = null;

    // Entlang des Pfads fahren (Strassenzellen-Mitten)
    let move = TRUCK.speed * dt;
    while (move > 0 && t.path) {
      if (t.pi >= t.path.length - 1) { this.arrive(t); break; }
      const nxt = t.path[t.pi + 1];
      if (!this.roads[nxt]) { t.path = null; break; }
      const [tx, tz] = roadCenter(nxt);
      const dx = tx - t.x, dz = tz - t.z, d = Math.hypot(dx, dz);
      if (d > 1e-6) t.heading = Math.atan2(dx, dz);
      if (d <= move) {
        t.x = tx; t.z = tz; move -= d; t.pi++; t.tile = nxt;
      } else {
        t.x += dx / d * move; t.z += dz / d * move; move = 0;
      }
    }
  }

  arrive(t) {
    t.path = null;
    if (t.state === 'toSrc') { t.state = 'loading'; t.timer = 0; }
    else if (t.state === 'toDst') { t.state = 'unloading'; t.timer = 0; }
    else if (t.state === 'return') t.state = 'idle';
  }

  unload(d, item, n) {
    if (d.type === 'market_ext') {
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
    } else {
      d.inBuf[item] = (d.inBuf[item] || 0) + n;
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

    let upkeep = this.trucks.length * TRUCK.upkeep;
    for (const b of this.buildings.values()) {
      upkeep += WORLD_BUILDINGS[b.type].upkeep;
      if (b.type === 'forestry') this.tickForestry(b, dt);
      else if (b.type === 'sawmill_ext') this.tickExternal(b, dt);
      else if (b.type === 'factory') {
        upkeep += b.hall.upkeep();
        b.hall.tick(dt);
        b.status = this.docks(b).length ? 'in Betrieb' : 'kein Strassenanschluss';
      } else if (b.type === 'garage') {
        b.status = this.docks(b).length ? `${this.trucks.filter(t => t.garage === b.id).length} LKW` : 'kein Strassenanschluss';
      }
    }
    this.spend(upkeep / HOUR * dt); // Unterhalt pro Spielstunde

    this.dispatchTimer += dt;
    if (this.dispatchTimer >= 0.5) { this.dispatchTimer = 0; this.dispatch(); }
    for (const t of this.trucks) this.tickTruck(t, dt);
  }

  tickForestry(b, dt) {
    const def = WORLD_BUILDINGS.forestry;
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
    // Aufforsten
    b.timer += dt;
    if (b.timer >= def.plantTime) {
      b.timer = 0;
      for (let tries = 0; tries < 25; tries++) {
        const x = Math.floor(cx + (this.rng() * 2 - 1) * def.radius);
        const z = Math.floor(cz + (this.rng() * 2 - 1) * def.radius);
        if (!inBounds(x, z) || Math.hypot(x + 0.5 - cx, z + 0.5 - cz) > def.radius) continue;
        const i = idx(x, z);
        if (this.occ[i] !== -1 || !this.treeSpace(x, z)) continue;
        this.trees.set(i, { g: 0, r: 0 });
        this.dirty = true;
        break;
      }
    }
    // Faellen
    if ((b.outBuf.log || 0) >= def.store) { b.status = 'Lager voll – LKW fehlt?'; return; }
    let busy = 0;
    for (const w of b.workers) {
      if (w.target < 0 || !this.trees.has(w.target)) {
        w.target = this.findTree(cx, cz, def.radius);
        w.progress = 0;
        if (w.target < 0) continue;
        this.trees.get(w.target).r = b.id;
      }
      busy++;
      w.progress += dt;
      if (w.progress >= def.chopTime) {
        this.trees.delete(w.target);
        w.target = -1;
        w.progress = 0;
        b.outBuf.log = (b.outBuf.log || 0) + 1;
        this.produced.log++;
        this.dirty = true;
      }
    }
    b.status = busy ? `${busy} Holzfäller arbeiten` : 'keine schlagreifen Bäume';
    if (!this.docks(b).length) b.status += ' · kein Strassenanschluss';
  }

  findTree(cx, cz, radius) {
    let best = -1, bestD = Infinity;
    for (let z = Math.floor(cz - radius); z <= cz + radius; z++) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
        if (!inBounds(x, z)) continue;
        const t = this.trees.get(idx(x, z));
        if (!t || t.g < 1 || t.r) continue;
        const dist = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
        if (dist <= radius && dist < bestD) { bestD = dist; best = idx(x, z); }
      }
    }
    return best;
  }

  tickExternal(b, dt) {
    const def = WORLD_BUILDINGS[b.type], rec = def.recipe;
    if (!b.working) {
      const hasIn = Object.entries(rec.in).every(([k, n]) => (b.inBuf[k] || 0) >= n);
      const hasSpace = sum(b.outBuf) + sum(rec.out) <= def.outStore;
      if (!hasIn) { b.status = 'wartet auf Rundholz'; return; }
      if (!hasSpace) { b.status = 'Lager voll – LKW fehlt?'; return; }
      for (const [k, n] of Object.entries(rec.in)) b.inBuf[k] -= n;
      b.working = true;
      b.progress = 0;
    }
    b.status = 'sägt';
    b.progress += dt;
    if (b.progress >= rec.time) {
      for (const [k, n] of Object.entries(rec.out)) {
        b.outBuf[k] = (b.outBuf[k] || 0) + n;
        this.produced[k] += n;
        this.spend(def.fee * n);
      }
      b.working = false;
      b.progress = 0;
    }
  }

  drainEvents() { const e = this.events; this.events = []; return e; }

  // ---------- Speichern / Laden ----------
  serialize() {
    return {
      v: 3, seed: this.seed, money: this.money, time: this.time,
      nextId: this.nextId, nextTruckId: this.nextTruckId,
      prices: this.prices, sold: this.sold, produced: this.produced,
      today: this.today, yesterday: this.yesterday, goalReached: this.goalReached,
      roads: [...this.roads.keys()].filter(i => this.roads[i]),
      trees: [...this.trees].map(([i, t]) => [i, +t.g.toFixed(3)]),
      buildings: [...this.buildings.values()].map(b => ({
        id: b.id, type: b.type, x: b.x, z: b.z, inBuf: b.inBuf, outBuf: b.outBuf,
        progress: b.progress, working: b.working, timer: b.timer,
        hall: b.hall ? b.hall.serialize() : null,
      })),
      // LKW werden beim Laden leer in ihren Fuhrpark zurueckgesetzt
      trucks: this.trucks.map(t => ({ id: t.id, garage: t.garage })),
    };
  }

  static deserialize(d) {
    if (d.v !== 3) throw new Error('Alter Spielstand');
    const s = new Sim(d.seed);
    s.rng = mulberry32(d.seed + Math.floor(d.time));
    Object.assign(s, {
      money: d.money, time: d.time, nextId: d.nextId, nextTruckId: d.nextTruckId,
      prices: d.prices, sold: d.sold, produced: d.produced,
      today: d.today, yesterday: d.yesterday, goalReached: d.goalReached,
    });
    for (const i of d.roads) s.setRoad(i % RN, Math.floor(i / RN));
    for (const [i, g] of d.trees) s.trees.set(i, { g, r: 0 });
    for (const o of d.buildings) {
      const def = WORLD_BUILDINGS[o.type];
      const b = {
        id: o.id, type: o.type, x: o.x, z: o.z, w: def.w, d: def.d,
        inBuf: o.inBuf, outBuf: o.outBuf, reserved: {}, incoming: {},
        progress: o.progress, working: o.working, timer: o.timer, status: 'bereit',
        workers: o.type === 'forestry' ? Array.from({ length: def.workers }, () => ({ target: -1, progress: 0 })) : null,
      };
      if (o.hall) b.hall = Hall.deserialize(s, b, o.hall);
      s.buildings.set(b.id, b);
      for (const [cx, cz] of s.footprint(b.type, b.x, b.z)) s.occ[idx(cx, cz)] = b.id;
    }
    s.roadVer++;
    for (const o of d.trucks) {
      const g = s.buildings.get(o.garage);
      const docks = g ? s.docks(g) : [];
      s.trucks.push(s.newTruck(o.id, o.garage, docks.length ? docks[0] : 0));
    }
    s.dirty = true;
    return s;
  }
}
