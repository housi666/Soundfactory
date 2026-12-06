// Soundfactory v0.1.2.0 · Build 3 · 2026-12-06
// 3D-Darstellung mit Kenney-Modellen (CC0, www.kenney.nl).
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { MAP_SIZE, ROAD, ROAD_N, LANE, ITEMS, WORLD_BUILDINGS, HALL_BUILDINGS, DIRS } from './defs.js';
import { fitted, Instancer } from './models.js';
import { icon, BUILD_ICON } from '../icons.js';

const N = MAP_SIZE, RN = ROAD_N;
const COLORS = { ground: 0x6f8f4e, hallWall: 0x4a4d6a, sky: 0xa9c4d8, night: 0x0b1530, dusk: 0xe39a6c, hallBg: 0x23252f };
const TRUCK_W = 2.5;     // LKW-Breite in Metern (Spur 2,5 m, PKW waere 2 m)
const TREE_H = 9;        // ausgewachsener Baum in Metern
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Richtungsbits fuer Strassen/Baender: Ost=1, Sued=2, West=4, Nord=8 (passend zu DIRS 0..3)
const BIT = [1, 2, 4, 8];
// Drehung um +90° (three.js rotation.y): Ost→Nord, Sued→Ost, West→Sued, Nord→West
const rot90 = m => ((m & 1) ? 8 : 0) | ((m & 2) ? 1 : 0) | ((m & 4) ? 2 : 0) | ((m & 8) ? 4 : 0);
// Grundmaske der Modelle ohne Drehung (aus den Kenney-Dateien ausgemessen)
const ROAD_VARIANTS = [
  ['roadSquare', 0], ['roadEnd', 1], ['roadStraight', 5], ['roadBend', 3], ['roadT', 7], ['roadCross', 15],
];
function matchRotation(base, mask) {
  let m = base;
  for (let k = 0; k < 4; k++) { if (m === mask) return k; m = rot90(m); }
  return -1;
}
// Foerderband-Modell laeuft ohne Drehung entlang +z (Richtung 1)
const DIR_ROT = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];

function label(html, cls = 'lbl') {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  return new CSS2DObject(el);
}

// Materialien kopieren, damit Hervorheben nur dieses Gebaeude trifft
function ownMaterials(obj) {
  obj.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
  return obj;
}

export class Renderer {
  constructor(container) {
    this.container = container;
    this.gl = new THREE.WebGLRenderer({ antialias: true });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.gl.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    container.appendChild(this.labels.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.5, 2000);
    this.view = 'world';
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.world = this.makeWorldScene();
    this.hallScene = this.makeHallScene();
    this.hall = null;
    this.ghost = new THREE.Group();
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.gl.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  lights(scene, size) {
    scene.add(new THREE.HemisphereLight(0xeef4ff, 0x5a4a3a, 1.6));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
    sun.position.set(size * 0.8, size, size * 0.3);
    sun.target.position.set(size / 2, 0, size / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    const c = sun.shadow.camera;
    c.left = c.bottom = -size * 0.8; c.right = c.top = size * 0.8; c.far = size * 3;
    scene.add(sun, sun.target);
  }

  // Matrix fuer eine Instanz: Position, Drehung um y, gleichmaessige Skalierung
  mat(x, y, z, rotY = 0, scale = 1) {
    this.q.setFromAxisAngle(this.up, rotY);
    return this.m4.compose(this.v.set(x, y, z), this.q, this.s.setScalar(scale));
  }

  // ---------- Welt ----------
  makeWorldScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.sky);
    scene.fog = new THREE.Fog(COLORS.sky, 350, 900);
    // Himmel: Sonne (mit Schatten), Mond, Himmelslicht – gesteuert ueber setTime()
    this.hemi = new THREE.HemisphereLight(0xeef4ff, 0x5a4a3a, 1.6);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -90; c.right = c.top = 90; c.near = 1; c.far = 600;
    this.moon = new THREE.DirectionalLight(0x9fb4ff, 0);
    this.moon.position.set(-100, 200, -60);
    this.moon.target.position.set(0, 0, 0);
    scene.add(this.hemi, this.sun, this.sun.target, this.moon, this.moon.target);
    this.skyCol = new THREE.Color();
    this.focus = new THREE.Vector3(N / 2, 0, N / 2);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(N, N), new THREE.MeshLambertMaterial({ color: COLORS.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(N / 2, 0, N / 2);
    ground.receiveShadow = true;
    scene.add(ground);
    // Raster im Strassenmass (5 m)
    const grid = new THREE.GridHelper(N, RN, 0x000000, 0x000000);
    grid.position.set(N / 2, 0.02, N / 2);
    grid.material.opacity = 0.06; grid.material.transparent = true;
    scene.add(grid);

    this.treeBig = new Instancer(fitted('treeLarge', 1, { height: TREE_H }), 20000);
    this.treeYoung = new Instancer(fitted('treeSmall', 1, { height: TREE_H * 0.7 }), 20000);
    scene.add(this.treeBig.group, this.treeYoung.group);

    this.roadInst = {};
    for (const [key] of ROAD_VARIANTS) {
      this.roadInst[key] = new Instancer(fitted(key, ROAD, { fill: 1 }), RN * RN, { castShadow: false });
      scene.add(this.roadInst[key].group);
    }

    this.worldBuildings = new THREE.Group();
    this.truckGroup = new THREE.Group();
    scene.add(this.worldBuildings, this.truckGroup);
    this.truckMeshes = new Map();
    this.truckTemplate = fitted('truck', 1, { fit: [TRUCK_W, 1e6], fill: 1 });
    this.truckLen = new THREE.Box3().setFromObject(this.truckTemplate).getSize(new THREE.Vector3()).z;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.08; this.ring.visible = false;
    scene.add(this.ring);
    return scene;
  }

  // Tageszeit (Stunden 0..24) → Sonnenstand, Licht- und Himmelsfarbe.
  // Sonnenaufgang 6 Uhr im Osten (+x), Untergang 20 Uhr im Westen.
  setTime(hours) {
    const a = (hours - 6) / 14 * Math.PI;       // 0 = Aufgang, π = Untergang
    const elev = Math.sin(a) * (a > 0 && a < Math.PI ? 1 : 0.6);
    const dayF = smooth(-0.12, 0.25, elev);
    const dir = this.v.set(Math.cos(a), Math.max(0.08, Math.sin(a)) * 0.9, 0.45).normalize();
    this.sun.position.copy(this.focus).addScaledVector(dir, 300);
    this.sun.target.position.copy(this.focus);
    this.sun.intensity = 2.3 * smooth(0, 0.18, elev);
    this.sun.color.setHex(0xfff0d8).lerp(new THREE.Color(COLORS.dusk), 1 - smooth(0.05, 0.4, elev));
    this.moon.intensity = 0.45 * (1 - dayF);
    this.moon.target.position.copy(this.focus);
    this.moon.position.copy(this.focus).add(new THREE.Vector3(-120, 220, -80));
    this.hemi.intensity = 0.35 + 1.25 * dayF;
    const sky = this.skyCol.setHex(COLORS.night).lerp(new THREE.Color(COLORS.sky), dayF);
    sky.lerp(new THREE.Color(COLORS.dusk), Math.max(0, 1 - Math.abs(elev) / 0.22) * 0.55);
    this.world.background.copy(sky);
    this.world.fog.color.copy(sky);
    this.night = 1 - dayF;
  }

  // Schattenbereich folgt dem Blickpunkt der Kamera
  setFocus(x, z) { this.focus.set(x, 0, z); }

  syncWorld(sim) {
    // Baeume: ausgewachsen gross, junge wachsen sichtbar
    this.treeBig.begin(); this.treeYoung.begin();
    for (const [i, t] of sim.trees) {
      const x = i % N + 0.5, z = Math.floor(i / N) + 0.5;
      const rot = (i * 2.399) % (Math.PI * 2); // feste "Zufalls"-Drehung je Feld
      if (t.g >= 1) this.treeBig.add(this.mat(x, 0, z, rot, 0.85 + ((i * 7) % 5) * 0.06));
      else this.treeYoung.add(this.mat(x, 0, z, rot, 0.15 + 0.85 * t.g));
    }
    this.treeBig.end(); this.treeYoung.end();

    if (!sim.dirty) return;
    // Strassen (5-m-Raster): Teil und Drehung nach Nachbarn
    for (const k in this.roadInst) this.roadInst[k].begin();
    for (let i = 0; i < RN * RN; i++) {
      if (!sim.roads[i]) continue;
      const rx = i % RN, rz = Math.floor(i / RN);
      let mask = 0;
      DIRS.forEach(([dx, dz], d) => { if (sim.isRoadCell(rx + dx, rz + dz)) mask |= BIT[d]; });
      for (const [key, base] of ROAD_VARIANTS) {
        const k = matchRotation(base, mask);
        if (k < 0) continue;
        this.roadInst[key].add(this.mat(rx * ROAD + ROAD / 2, 0, rz * ROAD + ROAD / 2, k * Math.PI / 2));
        break;
      }
    }
    for (const k in this.roadInst) this.roadInst[k].end();

    // Gebaeude (w × d Meter)
    this.clearGroup(this.worldBuildings);
    this.lastHighlight = undefined;
    for (const b of sim.buildings.values()) {
      const def = WORLD_BUILDINGS[b.type];
      const g = new THREE.Group();
      const model = ownMaterials(fitted(b.type, 1, { fit: [def.w, def.d], fill: b.type === 'market_ext' ? 0.85 : 0.95 }));
      g.add(model);
      g.userData.h = model.userData.h;
      if (b.type === 'forestry' || b.type === 'sawmill_ext') this.addWoodPile(g, def.w, def.d);
      g.position.set(b.x + def.w / 2, 0, b.z + def.d / 2);
      g.userData.id = b.id;
      const lb = label(icon(BUILD_ICON[b.type]), def.external ? 'lbl ext' : 'lbl');
      lb.position.set(0, g.userData.h + 2, 0);
      g.add(lb);
      this.worldBuildings.add(g);
    }
    sim.dirty = false;
  }

  // Holzstapel auf Paletten (Palette ~1,2 m) in einer Ecke des Gelaendes
  addWoodPile(g, w, d) {
    for (let k = 0; k < 3; k++) {
      const pal = ownMaterials(fitted('pallet', 1.3));
      const pl = fitted('planks', 1.3);
      const x = w / 2 - 1 - k * 1.6, z = d / 2 - 1;
      pal.position.set(x, 0, z);
      pl.position.set(x, pal.userData.h, z);
      g.add(pal, pl);
    }
  }

  clearGroup(g) {
    for (const c of [...g.children]) {
      g.remove(c);
      c.traverse(o => { if (o.element) o.element.remove(); });
    }
  }

  updateTrucks(sim) {
    const alive = new Set();
    for (const t of sim.trucks) {
      alive.add(t.id);
      let g = this.truckMeshes.get(t.id);
      if (!g) {
        g = new THREE.Group();
        g.add(this.truckTemplate.clone(true));
        const s = this.truckLen / 0.9; // Ladung im Verhaeltnis zum Modell
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 0.16 * s, 0.36 * s), new THREE.MeshLambertMaterial({ color: 0xffffff }));
        cargo.position.set(0, 0.24 * s, -0.16 * s);
        cargo.castShadow = true;
        g.add(cargo);
        g.userData.cargo = cargo;
        this.truckGroup.add(g);
        this.truckMeshes.set(t.id, g);
      }
      // Rechtsverkehr: Spurmitte 1,25 m rechts der Strassenmitte
      const off = LANE / 2;
      g.position.set(t.x - Math.cos(t.heading) * off, 0.05, t.z + Math.sin(t.heading) * off);
      g.rotation.y = t.heading;
      const cargo = g.userData.cargo;
      cargo.visible = !!t.cargo;
      if (t.cargo) cargo.material.color.setHex(ITEMS[t.cargo.item].color);
    }
    for (const [id, g] of this.truckMeshes) {
      if (!alive.has(id)) { this.truckGroup.remove(g); this.truckMeshes.delete(id); }
    }
  }

  // ---------- Halle ----------
  makeHallScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.hallBg);
    this.hallStatic = new THREE.Group();
    this.hallParts = new THREE.Group();
    scene.add(this.hallStatic, this.hallParts);

    this.floorInst = new Instancer(fitted('floor', 1, { fill: 1 }), 2000, { castShadow: false });
    this.beltInst = new Instancer(fitted('conveyor', 1, { fill: 1 }), 2000);
    this.cornerInst = new Instancer(fitted('conveyorCorner', 1, { fill: 1 }), 2000);
    this.beltTop = fitted('conveyor', 1, { fill: 1 }).userData.h;
    scene.add(this.floorInst.group, this.beltInst.group, this.cornerInst.group);

    const arrowGeo = new THREE.ConeGeometry(0.12, 0.26, 3);
    arrowGeo.rotateX(Math.PI / 2);
    arrowGeo.scale(1, 0.25, 1);
    this.arrowMesh = new THREE.InstancedMesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xc9cde8, transparent: true, opacity: 0.8 }), 2000);
    this.arrowMesh.count = 0;
    this.arrowMesh.frustumCulled = false;
    scene.add(this.arrowMesh);

    // Waren auf den Baendern
    this.itemInst = {
      board: new Instancer(fitted('planks', 0.5), 4000),
      flute: new Instancer(fitted('boxLong', 0.42), 4000),
    };
    const sq = new THREE.BoxGeometry(0.16, 0.16, 0.3); sq.translate(0, 0.08, 0);
    const body = new THREE.CylinderGeometry(0.07, 0.07, 0.4, 10); body.rotateX(Math.PI / 2); body.translate(0, 0.07, 0);
    const log = new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8); log.rotateX(Math.PI / 2); log.translate(0, 0.1, 0);
    for (const [k, geo] of [['square', sq], ['body', body], ['log', log]]) {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: ITEMS[k].color }), 4000);
      im.count = 0; im.castShadow = true; im.frustumCulled = false;
      this.itemInst[k] = { im, n: 0, begin() { this.n = 0; }, add(m) { this.im.setMatrixAt(this.n++, m); }, end() { this.im.count = this.n; this.im.instanceMatrix.needsUpdate = true; } };
      scene.add(im);
    }
    for (const k of ['board', 'flute']) scene.add(this.itemInst[k].group);
    return scene;
  }

  setHall(hall) {
    this.hall = hall;
    this.clearGroup(this.hallStatic);
    for (const c of [...this.hallScene.children]) if (c.isLight) this.hallScene.remove(c);
    if (!hall) return;
    const W = hall.W, H = hall.H;
    this.lights(this.hallScene, Math.max(W, H));
    this.floorInst.begin();
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) this.floorInst.add(this.mat(x + 0.5, 0, z + 0.5));
    this.floorInst.end();
    // Wandsockel (vorne offen, damit die Kamera hineinsieht)
    const wallMat = new THREE.MeshLambertMaterial({ color: COLORS.hallWall });
    for (const [w, h, d, x, z] of [[W + 0.4, 4, 0.2, W / 2, -0.1], [0.2, 4, H, -0.1, H / 2], [0.2, 4, H, W + 0.1, H / 2], [W + 0.4, 0.3, 0.2, W / 2, H + 0.1]]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, h / 2, z);
      wall.castShadow = wall.receiveShadow = true;
      this.hallStatic.add(wall);
    }
    // Fensterband an der Rueckwand
    const glass = new THREE.MeshLambertMaterial({ color: 0xbfe3ff, emissive: 0x334455 });
    for (let x = 1.5; x < W - 1; x += 3) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 0.05), glass);
      win.position.set(x + 0.5, 2.6, 0.01);
      this.hallStatic.add(win);
    }
    hall.dirty = true;
  }

  // Liegt ein Lieferant (Band, das hineinzeigt, oder Maschine) auf Feld (x,z) Richtung Band?
  feeds(hall, x, z, intoX, intoZ) {
    const p = hall.partAt(x, z);
    if (!p) return false;
    if (p.type !== 'conveyor') return true;
    const [dx, dz] = DIRS[p.dir];
    return x + dx === intoX && z + dz === intoZ;
  }

  syncHall() {
    const hall = this.hall;
    if (!hall || !hall.dirty) return;
    this.clearGroup(this.hallParts);
    this.partLabels = new Map();
    this.beltInst.begin(); this.cornerInst.begin();
    let arrows = 0;
    const am = new THREE.Matrix4();
    for (const p of hall.parts.values()) {
      const def = HALL_BUILDINGS[p.type];
      if (p.type === 'conveyor') {
        const back = (p.dir + 2) % 4;
        const [bx, bz] = DIRS[back];
        let mat = null;
        if (!this.feeds(hall, p.x + bx, p.z + bz, p.x, p.z)) {
          // Kurve, wenn genau ein seitliches Band hineinfuehrt
          const sides = [(p.dir + 1) % 4, (p.dir + 3) % 4].filter(sd => {
            const [sx, sz] = DIRS[sd];
            const n = hall.partAt(p.x + sx, p.z + sz);
            return n && n.type === 'conveyor' && this.feeds(hall, p.x + sx, p.z + sz, p.x, p.z);
          });
          if (sides.length === 1) {
            const k = matchRotation(6, BIT[p.dir] | BIT[sides[0]]);
            if (k >= 0) { this.cornerInst.add(this.mat(p.x + 0.5, 0, p.z + 0.5, k * Math.PI / 2)); mat = true; }
          }
        }
        if (!mat) this.beltInst.add(this.mat(p.x + 0.5, 0, p.z + 0.5, DIR_ROT[p.dir]));
        am.copy(this.mat(p.x + 0.5, this.beltTop + 0.01, p.z + 0.5, DIR_ROT[p.dir]));
        this.arrowMesh.setMatrixAt(arrows++, am);
        continue;
      }
      const g = this.machineModel(p.type, def.size);
      g.position.set(p.x + p.size / 2, 0, p.z + p.size / 2);
      const lb = label(icon(BUILD_ICON[p.type]), 'lbl small');
      lb.position.set(0, g.userData.h + 0.35, 0);
      g.add(lb);
      this.partLabels.set(p.id, lb);
      g.userData.id = p.id;
      this.hallParts.add(g);
    }
    this.beltInst.end(); this.cornerInst.end();
    this.arrowMesh.count = arrows;
    this.arrowMesh.instanceMatrix.needsUpdate = true;
    hall.dirty = false;
  }

  machineModel(type, size) {
    const g = new THREE.Group();
    let main;
    if (type === 'saw') {
      main = fitted('machine', size, { fill: 0.9 });
      const cog = fitted('cog', 0.9);
      cog.position.y = main.userData.h + 0.02;
      g.add(cog);
      g.userData.spin = cog;
    } else if (type === 'lathe') {
      main = fitted('machineBed', size, { fill: 0.95 });
    } else if (type === 'drill') {
      main = fitted('machineWindow', size, { fill: 0.9 });
      const arm = fitted('robotArm', 0.5, { height: 1.1 });
      arm.position.set(0.6, main.userData.h, 0.6);
      g.add(arm);
    } else {
      // Wareneingang / -ausgang
      main = fitted('hopper', size, { fill: 0.85 });
      const box = fitted('boxSmall', 0.5);
      box.position.set(type === 'dock_in' ? 0.55 : -0.55, 0, 0.75);
      g.add(box);
    }
    g.add(ownMaterials(main));
    g.userData.h = main.userData.h;
    return g;
  }

  updateHallDynamic(dt = 0) {
    const hall = this.hall;
    if (!hall) return;
    for (const k in this.itemInst) this.itemInst[k].begin();
    const y = this.beltTop;
    for (const p of hall.parts.values()) {
      if (p.type === 'conveyor') {
        const [dx, dz] = DIRS[p.dir];
        for (const it of p.items) {
          const f = Math.min(1, it.p) - 0.5;
          const inst = this.itemInst[it.t];
          if (inst) inst.add(this.mat(p.x + 0.5 + dx * f, y, p.z + 0.5 + dz * f, DIR_ROT[p.dir]));
        }
      } else if (this.partLabels) {
        const lb = this.partLabels.get(p.id);
        const def = HALL_BUILDINGS[p.type];
        if (lb && def.recipe) {
          const pct = p.working ? Math.floor(p.progress / def.recipe.time * 100) : 0;
          const st = p.working ? `${pct}%` : /voll/.test(p.status) ? icon('full', 'warn') : /wartet/.test(p.status) ? icon('wait', 'dim') : icon('warn', 'warn');
          const txt = `<span class="line">${icon(BUILD_ICON[p.type])}${st}</span>`;
          if (lb.element.dataset.t !== txt) { lb.element.innerHTML = txt; lb.element.dataset.t = txt; }
          lb.element.classList.toggle('warn', !p.working);
          // Saegeblatt dreht sich, solange die Saege arbeitet
          const spin = lb.parent?.userData.spin;
          if (spin && p.working) spin.rotation.y += dt * 6;
        } else if (lb) {
          const buf = p.type === 'dock_in' ? hall.factory.inBuf : hall.factory.outBuf;
          const n = Object.entries(buf).filter(([, v]) => v > 0).map(([k, v]) => `${icon(k)}${v}`).join(' ') || '–';
          const txt = `<span class="line">${icon(BUILD_ICON[p.type])}${n}</span>`;
          if (lb.element.dataset.t !== txt) { lb.element.innerHTML = txt; lb.element.dataset.t = txt; }
        }
      }
    }
    for (const k in this.itemInst) this.itemInst[k].end();
  }

  // ---------- Allgemein ----------
  setView(view) {
    this.view = view;
    this.labels.domElement.replaceChildren();
  }

  get scene() { return this.view === 'world' ? this.world : this.hallScene; }

  pickTile(clientX, clientY) {
    const r = this.gl.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, p)) return null;
    return { x: Math.floor(p.x), z: Math.floor(p.z), fx: p.x, fz: p.z };
  }

  // Vorschau beim Bauen: Liste von {x,z,size,ok,dir}
  showGhost(cells) {
    this.clearGroup(this.ghost);
    this.ghost.removeFromParent();
    if (!cells || !cells.length) return;
    for (const c of cells) {
      const w = c.w ?? c.size, d = c.d ?? c.size;
      const h = c.h ?? (w > 1 ? 1 : 0.15);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.08, h, d - 0.08),
        new THREE.MeshBasicMaterial({ color: c.ok ? 0x5ad17a : 0xe0524b, transparent: true, opacity: 0.45, depthWrite: false }));
      mesh.position.set(c.x + w / 2, h / 2, c.z + d / 2);
      this.ghost.add(mesh);
      if (c.dir !== undefined) {
        const a = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        a.rotation.x = Math.PI / 2;
        const piv = new THREE.Group();
        piv.add(a);
        piv.rotation.y = DIR_ROT[c.dir];
        piv.position.set(c.x + 0.5, 0.45, c.z + 0.5);
        this.ghost.add(piv);
      }
    }
    this.scene.add(this.ghost);
  }

  showRing(x, z, radius) {
    if (radius == null) { this.ring.visible = false; return; }
    this.ring.visible = true;
    this.ring.position.set(x, 0.06, z);
    this.ring.scale.set(radius, radius, 1);
  }

  highlight(group, id) {
    if (this.lastHighlight === id) return;
    this.lastHighlight = id;
    for (const g of group.children) {
      const on = g.userData.id === id;
      g.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(on ? 0x2a2a2a : 0x000000); });
    }
  }

  render() {
    this.gl.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }
}
