// Soundfactory v0.1.5.0 · Build 9 · 2026-12-06
// Innenleben eines Gebaeudes mit Halle (Saegerei, Instrumentenfabrik): Raster mit Maschinen und Foerderbaendern.
// Groesse, Baumenue und angenommene Waren kommen aus WORLD_BUILDINGS[typ].hall.
import {
  HALL_BUILDINGS, CONVEYOR_SPEED, CONVEYOR_SPACING, WORLD_BUILDINGS, REFUND_RATE, DIRS, beltGap,
} from './defs.js';

export class Hall {
  constructor(sim, factory) {
    this.sim = sim;
    this.factory = factory;
    const def = WORLD_BUILDINGS[factory.type];
    this.cfg = def.hall;
    this.W = def.w;
    this.H = def.d;
    this.occ = new Int32Array(this.W * this.H).fill(-1);
    this.parts = new Map();
    this.nextId = 1;
    this.dirty = true;
  }

  init() {
    const mid = Math.floor(this.H / 2) - 1;
    this.place('dock_in', 0, mid, 0, true);
    this.place('dock_out', this.W - 2, mid, 0, true);
    return this;
  }

  idx(x, z) { return z * this.W + x; }
  inBounds(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.H; }

  footprint(type, x, z) {
    const s = HALL_BUILDINGS[type].size, cells = [];
    for (let dz = 0; dz < s; dz++) for (let dx = 0; dx < s; dx++) cells.push([x + dx, z + dz]);
    return cells;
  }

  partAt(x, z) {
    if (!this.inBounds(x, z)) return null;
    const id = this.occ[this.idx(x, z)];
    return id === -1 ? null : this.parts.get(id);
  }

  canPlace(type, x, z) {
    const def = HALL_BUILDINGS[type];
    for (const [cx, cz] of this.footprint(type, x, z)) {
      if (!this.inBounds(cx, cz)) return { ok: false, reason: 'Ausserhalb der Halle' };
      if (this.occ[this.idx(cx, cz)] !== -1) return { ok: false, reason: 'Belegt' };
    }
    if (this.sim.money < def.cost) return { ok: false, reason: 'Zu wenig Geld' };
    return { ok: true };
  }

  place(type, x, z, dir = 0, free = false) {
    const def = HALL_BUILDINGS[type];
    if (!free) {
      const chk = this.canPlace(type, x, z);
      if (!chk.ok) return chk;
      this.sim.spend(def.cost);
    }
    const p = {
      id: this.nextId++, type, x, z, size: def.size, dir,
      items: [], inBuf: {}, outBuf: {}, progress: 0, working: false, status: 'bereit', rr: 0,
      tier: def.tier, cool: 0,
    };
    for (const [cx, cz] of this.footprint(type, x, z)) this.occ[this.idx(cx, cz)] = p.id;
    this.parts.set(p.id, p);
    this.dirty = true;
    return { ok: true, id: p.id };
  }

  remove(x, z) {
    const p = this.partAt(x, z);
    if (!p) return { ok: false, reason: 'Nichts zum Abreissen' };
    if (HALL_BUILDINGS[p.type].fixed) return { ok: false, reason: 'Fest eingebaut' };
    const refund = Math.floor(HALL_BUILDINGS[p.type].cost * REFUND_RATE);
    this.sim.money += refund;
    for (const [cx, cz] of this.footprint(p.type, p.x, p.z)) this.occ[this.idx(cx, cz)] = -1;
    this.parts.delete(p.id);
    this.dirty = true;
    return { ok: true, refund };
  }

  rotate(x, z) {
    const p = this.partAt(x, z);
    if (!p || p.type !== 'conveyor') return false;
    p.dir = (p.dir + 1) % 4;
    this.dirty = true;
    return true;
  }

  upkeep() {
    let u = 0;
    for (const p of this.parts.values()) u += HALL_BUILDINGS[p.type].upkeep;
    return u;
  }

  tick(dt) {
    for (const p of this.parts.values()) {
      if (p.type === 'conveyor') this.tickConveyor(p, dt);
      else if (HALL_BUILDINGS[p.type].recipe) this.tickRecipe(p, dt);
      if (p.type !== 'conveyor' && p.type !== 'dock_out') this.pushOutputs(p);
    }
  }

  outBufOf(p) { return p.type === 'dock_in' ? this.factory.inBuf : p.outBuf; }

  tickRecipe(p, dt) {
    const def = HALL_BUILDINGS[p.type], rec = def.recipe;
    if (!p.working) {
      const hasInput = Object.entries(rec.in).every(([k, n]) => (p.inBuf[k] || 0) >= n);
      const hasSpace = Object.entries(rec.out).every(([k, n]) => (p.outBuf[k] || 0) + n <= def.outCap);
      if (!hasInput) { p.status = 'wartet auf Teile'; return; }
      if (!hasSpace) { p.status = 'Ausgang voll'; return; }
      for (const [k, n] of Object.entries(rec.in)) p.inBuf[k] -= n;
      p.working = true;
      p.progress = 0;
    }
    p.status = 'arbeitet';
    p.progress += dt;
    if (p.progress >= rec.time) {
      for (const [k, n] of Object.entries(rec.out)) {
        p.outBuf[k] = (p.outBuf[k] || 0) + n;
        this.sim.produced[k] = (this.sim.produced[k] || 0) + n;
      }
      p.working = false;
      p.progress = 0;
    }
  }

  // Foerderbaender am Rand eines Teils, die von ihm wegzeigen
  outputConveyors(p) {
    const res = [], s = p.size;
    const inside = (x, z) => x >= p.x && x < p.x + s && z >= p.z && z < p.z + s;
    for (let k = 0; k < s; k++) {
      for (const [x, z] of [[p.x + k, p.z - 1], [p.x + k, p.z + s], [p.x - 1, p.z + k], [p.x + s, p.z + k]]) {
        const c = this.partAt(x, z);
        if (!c || c.type !== 'conveyor') continue;
        const [dx, dz] = DIRS[c.dir];
        if (inside(x + dx, z + dz)) continue;
        res.push(c);
      }
    }
    return res;
  }

  pushOutputs(p) {
    const buf = this.outBufOf(p);
    if (!Object.keys(buf).some(k => buf[k] > 0)) return;
    const outs = this.outputConveyors(p);
    if (!outs.length) { if (p.type !== 'dock_in') p.status = p.status === 'arbeitet' ? p.status : 'kein Ausgangsband'; return; }
    for (let n = 0; n < outs.length; n++) {
      const c = outs[(p.rr + n) % outs.length];
      const t = Object.keys(buf).find(k => buf[k] > 0);
      if (!t) break;
      if (this.conveyorCanAccept(c)) { this.put(c, t); buf[t]--; }
    }
    p.rr = (p.rr + 1) % outs.length;
  }

  // Platz frei und Stufen-Takt abgewartet (Stufe 1: hoechstens 1 Teil alle 3 s)
  conveyorCanAccept(c) {
    return c.cool <= 0 && (!c.items.length || c.items[c.items.length - 1].p >= CONVEYOR_SPACING);
  }

  put(c, t) { c.items.push({ t, p: 0 }); c.cool = beltGap(c.tier); }

  accepts(p, t) {
    if (p.type === 'dock_out') {
      if (!this.cfg.outputs.includes(t)) return false;
      const total = Object.values(this.factory.outBuf).reduce((a, b) => a + b, 0);
      return total < WORLD_BUILDINGS[this.factory.type].outStore;
    }
    const def = HALL_BUILDINGS[p.type];
    if (!def.recipe || !(t in def.recipe.in)) return false;
    return (p.inBuf[t] || 0) < def.inCap;
  }

  deliver(p, t) {
    const buf = p.type === 'dock_out' ? this.factory.outBuf : p.inBuf;
    buf[t] = (buf[t] || 0) + 1;
  }

  tickConveyor(c, dt) {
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
    const next = this.partAt(c.x + dx, c.z + dz);
    if (!next) { c.status = 'Bandende ohne Ziel'; return; }
    if (next.type === 'conveyor') {
      if ((next.dir + 2) % 4 === c.dir) { c.status = 'Gegenläufig blockiert'; return; }
      if (this.conveyorCanAccept(next)) {
        items.shift();
        this.put(next, head.t);
        c.status = 'läuft';
      } else c.status = 'Stau';
    } else if (this.accepts(next, head.t)) {
      items.shift();
      this.deliver(next, head.t);
      c.status = 'läuft';
    } else c.status = 'Ziel nimmt Teil nicht an';
  }

  serialize() {
    return {
      nextId: this.nextId,
      parts: [...this.parts.values()].map(p => ({
        id: p.id, type: p.type, x: p.x, z: p.z, dir: p.dir, tier: p.tier, items: p.items,
        inBuf: p.inBuf, outBuf: p.outBuf, progress: p.progress, working: p.working,
      })),
    };
  }

  static deserialize(sim, factory, d) {
    const h = new Hall(sim, factory);
    h.nextId = d.nextId;
    for (const o of d.parts) {
      const p = { ...o, size: HALL_BUILDINGS[o.type].size, tier: o.tier ?? HALL_BUILDINGS[o.type].tier, cool: 0, status: 'bereit', rr: 0 };
      h.parts.set(p.id, p);
      for (const [cx, cz] of h.footprint(p.type, p.x, p.z)) h.occ[h.idx(cx, cz)] = p.id;
    }
    return h;
  }
}
