// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// 3D-Darstellung mit Kenney-Modellen (CC0, www.kenney.nl).
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { MAP_SIZE, ITEMS, WORLD_BUILDINGS, HALL_BUILDINGS, DIRS } from './defs.js';
import { fitted, Instancer } from './models.js';
import { icon, BUILD_ICON } from '../icons.js';
import { Sim } from './sim.js';
import { portsOf } from './ports.js';

const N = MAP_SIZE;
const COLORS = { ground: 0x6f8f4e, hallWall: 0x4a4d6a, sky: 0xa9c4d8, night: 0x0b1530, dusk: 0xe39a6c, hallBg: 0x23252f };
const TREE_H = 9;        // ausgewachsener Baum in Metern
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Richtungsbits fuer Baender: Ost=1, Sued=2, West=4, Nord=8 (passend zu DIRS 0..3)
const BIT = [1, 2, 4, 8];
// Drehung um +90° (three.js rotation.y): Ost→Nord, Sued→Ost, West→Sued, Nord→West
const rot90 = m => ((m & 1) ? 8 : 0) | ((m & 2) ? 1 : 0) | ((m & 4) ? 2 : 0) | ((m & 8) ? 4 : 0);
function matchRotation(base, mask) {
  let m = base;
  for (let k = 0; k < 4; k++) { if (m === mask) return k; m = rot90(m); }
  return -1;
}
// Foerderband-Modell laeuft ohne Drehung entlang +z (Richtung 1)
const DIR_ROT = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];

// Foerderbaender samt Waren in einer Szene (Welt oder Halle)
class BeltLayer {
  constructor(r, scene, cap) {
    this.r = r;
    this.belt = new Instancer(fitted('conveyor', 1, { fill: 1 }), cap);
    this.corner = new Instancer(fitted('conveyorCorner', 1, { fill: 1 }), cap);
    this.top = fitted('conveyor', 1, { fill: 1 }).userData.h;
    scene.add(this.belt.group, this.corner.group);
    const arrowGeo = new THREE.ConeGeometry(0.12, 0.26, 3);
    arrowGeo.rotateX(Math.PI / 2);
    arrowGeo.scale(1, 0.25, 1);
    this.arrows = new THREE.InstancedMesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xc9cde8, transparent: true, opacity: 0.8 }), cap);
    this.arrows.count = 0;
    this.arrows.frustumCulled = false;
    scene.add(this.arrows);
    // Waren
    const icap = cap * 3;
    this.items = {
      board: new Instancer(fitted('planks', 0.5), icap),
      flute: new Instancer(fitted('boxLong', 0.42), icap),
    };
    const sq = new THREE.BoxGeometry(0.16, 0.16, 0.3); sq.translate(0, 0.08, 0);
    const body = new THREE.CylinderGeometry(0.07, 0.07, 0.4, 10); body.rotateX(Math.PI / 2); body.translate(0, 0.07, 0);
    const log = new THREE.CylinderGeometry(0.16, 0.16, 0.8, 9); log.rotateX(Math.PI / 2); log.translate(0, 0.16, 0);
    const peeled = new THREE.CylinderGeometry(0.14, 0.14, 0.8, 9); peeled.rotateX(Math.PI / 2); peeled.translate(0, 0.14, 0);
    for (const [k, geo] of [['square', sq], ['body', body], ['log', log], ['peeled', peeled]]) {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: ITEMS[k].color }), icap);
      im.count = 0; im.castShadow = true; im.frustumCulled = false;
      this.items[k] = { im, n: 0, begin() { this.n = 0; }, add(m) { if (this.n < icap) this.im.setMatrixAt(this.n++, m); }, end() { this.im.count = this.n; this.im.instanceMatrix.needsUpdate = true; } };
      scene.add(im);
    }
    for (const k of ['board', 'flute']) scene.add(this.items[k].group);
  }

  // Liegt ein Lieferant (Band, das hineinzeigt, oder Gebaeude/Maschine) auf Feld (x,z)?
  static feeds(at, x, z, intoX, intoZ) {
    const p = at(x, z);
    if (!p) return false;
    if (p.type !== 'conveyor') return true;
    const [dx, dz] = DIRS[p.dir];
    return x + dx === intoX && z + dz === intoZ;
  }

  // belts: Liste {x, z, dir}; at(x, z): Teil auf dem Feld (Band, Gebaeude) oder null
  sync(belts, at) {
    const r = this.r;
    this.belt.begin(); this.corner.begin();
    let n = 0;
    const am = new THREE.Matrix4();
    for (const p of belts) {
      const [bx, bz] = DIRS[(p.dir + 2) % 4];
      let done = false;
      if (!BeltLayer.feeds(at, p.x + bx, p.z + bz, p.x, p.z)) {
        // Kurve, wenn genau ein seitliches Band hineinfuehrt
        const sides = [(p.dir + 1) % 4, (p.dir + 3) % 4].filter(sd => {
          const [sx, sz] = DIRS[sd];
          const q = at(p.x + sx, p.z + sz);
          return q && q.type === 'conveyor' && BeltLayer.feeds(at, p.x + sx, p.z + sz, p.x, p.z);
        });
        if (sides.length === 1) {
          const k = matchRotation(6, BIT[p.dir] | BIT[sides[0]]);
          if (k >= 0) { this.corner.add(r.mat(p.x + 0.5, 0, p.z + 0.5, k * Math.PI / 2)); done = true; }
        }
      }
      if (!done) this.belt.add(r.mat(p.x + 0.5, 0, p.z + 0.5, DIR_ROT[p.dir]));
      am.copy(r.mat(p.x + 0.5, this.top + 0.01, p.z + 0.5, DIR_ROT[p.dir]));
      this.arrows.setMatrixAt(n++, am);
    }
    this.belt.end(); this.corner.end();
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
  }

  updateItems(belts) {
    for (const k in this.items) this.items[k].begin();
    for (const p of belts) {
      const [dx, dz] = DIRS[p.dir];
      for (const it of p.items) {
        const f = Math.min(1, it.p) - 0.5;
        const inst = this.items[it.t];
        if (inst) inst.add(this.r.mat(p.x + 0.5 + dx * f, this.top, p.z + 0.5 + dz * f, DIR_ROT[p.dir]));
      }
    }
    for (const k in this.items) this.items[k].end();
  }
}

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
    // Hilfsraster 1 m / 5 m / 25 m; welches sichtbar ist, entscheidet updateGrid() je nach Zoom
    this.grids = {};
    for (const [step, op] of [[1, 0.05], [5, 0.07], [25, 0.09]]) {
      const grid = new THREE.GridHelper(N, N / step, 0x000000, 0x000000);
      grid.position.set(N / 2, 0.02 + step * 0.0004, N / 2);
      grid.material.opacity = op; grid.material.transparent = true; grid.material.depthWrite = false;
      grid.visible = step === 5;
      scene.add(grid);
      this.grids[step] = grid;
    }
    this.gridMode = { on: true, zoom: true };

    this.treeBig = new Instancer(fitted('treeLarge', 1, { height: TREE_H }), 20000);
    this.treeYoung = new Instancer(fitted('treeSmall', 1, { height: TREE_H * 0.7 }), 20000);
    scene.add(this.treeBig.group, this.treeYoung.group);

    this.worldBelts = new BeltLayer(this, scene, 12000);

    this.worldBuildings = new THREE.Group();
    scene.add(this.worldBuildings);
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
    // Foerderbaender
    this.belts = [...sim.buildings.values()].filter(b => b.type === 'conveyor');
    this.worldBelts.sync(this.belts, (x, z) => sim.buildingAt(x, z));

    // Gebaeude (w × d Meter)
    this.clearGroup(this.worldBuildings);
    this.lastHighlight = undefined;
    for (const b of sim.buildings.values()) {
      if (b.type === 'conveyor') continue;
      const def = WORLD_BUILDINGS[b.type];
      const g = new THREE.Group();
      const model = ownMaterials(fitted(b.type, 1, { fit: [def.w, def.d], fill: b.type === 'market_ext' ? 0.85 : 0.95 }));
      g.add(model);
      g.userData.h = model.userData.h;
      if (b.type === 'forestry' || b.type === 'sawmill') this.addWoodPile(g, def.w, def.d);
      // Drehung in 90°-Schritten: Modell bleibt def.w × def.d, die Gruppe dreht sich um die Mitte
      g.position.set(b.x + b.w / 2, 0, b.z + b.d / 2);
      g.rotation.y = (b.rot || 0) * Math.PI / 2;
      g.userData.id = b.id;
      this.addPortMarkers(this.worldBuildings, Sim.ports(b.type, b.x, b.z, b.rot || 0));
      const lb = label(icon(BUILD_ICON[b.type]), def.external ? 'lbl ext' : 'lbl');
      lb.position.set(0, g.userData.h + 2, 0);
      g.add(lb);
      this.worldBuildings.add(g);
    }
    sim.dirty = false;
  }

  // Ein- und Ausgang als Markierung in eine Gruppe legen
  addPortMarkers(group, ports, ghost = false, size = 1) {
    if (ports.in) group.add(this.portMarker(ports.in, true, ghost, size));
    if (ports.out) group.add(this.portMarker(ports.out, false, ghost, size));
  }

  // Bandanschluss: Platte mit Pfeil (orange = hinaus, blau = hinein)
  portMarker(port, inward, ghost = false, size = 1) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.96 * size, 0.05, 0.96 * size),
      new THREE.MeshBasicMaterial({ color: inward ? 0x2f6fb0 : 0xd08a2a, transparent: ghost, opacity: ghost ? 0.8 : 1 }));
    plate.position.y = 0.03;
    const a = new THREE.Mesh(new THREE.ConeGeometry(0.28 * size, 0.5 * size, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    a.rotation.x = Math.PI / 2;
    a.position.y = 0.1;
    g.add(plate, a);
    g.rotation.y = DIR_ROT[inward ? (port.dir + 2) % 4 : port.dir];
    g.position.set(port.x + 0.5, 0, port.z + 0.5);
    return g;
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

  // Waren auf den Weltbaendern (jedes Bild)
  updateWorldItems() { if (this.belts) this.worldBelts.updateItems(this.belts); }

  // ---------- Halle ----------
  makeHallScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.hallBg);
    this.hallStatic = new THREE.Group();
    this.hallParts = new THREE.Group();
    scene.add(this.hallStatic, this.hallParts);

    this.floorInst = new Instancer(fitted('floor', 1, { fill: 1 }), 2000, { castShadow: false });
    scene.add(this.floorInst.group);
    this.hallBelts = new BeltLayer(this, scene, 2000);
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

  syncHall() {
    const hall = this.hall;
    if (!hall || !hall.dirty) return;
    this.clearGroup(this.hallParts);
    this.partLabels = new Map();
    this.hallBeltList = [...hall.parts.values()].filter(p => p.type === 'conveyor');
    this.hallBelts.sync(this.hallBeltList, (x, z) => hall.partAt(x, z));
    for (const p of hall.parts.values()) {
      const def = HALL_BUILDINGS[p.type];
      if (p.type === 'conveyor') continue;
      const g = this.machineModel(p.type, def.size);
      g.position.set(p.x + p.size / 2, 0, p.z + p.size / 2);
      g.rotation.y = (p.dir || 0) * Math.PI / 2;
      const lb = label(icon(BUILD_ICON[p.type]), 'lbl small');
      lb.position.set(0, g.userData.h + 0.35, 0);
      g.add(lb);
      this.partLabels.set(p.id, lb);
      g.userData.id = p.id;
      this.hallParts.add(g);
      this.addPortMarkers(this.hallParts, portsOf(def, p.size, p.size, p.x, p.z, p.dir || 0), false, 0.8);
    }
    hall.dirty = false;
  }

  machineModel(type, size) {
    const g = new THREE.Group();
    let main;
    if (type === 'debarker') {
      main = fitted('machineBed', size, { fill: 0.95 });
      const cog = fitted('cog', 0.7);
      cog.rotation.z = Math.PI / 2;
      cog.position.set(0.5, main.userData.h + 0.35, 0);
      g.add(cog);
      g.userData.spin = cog;
    } else if (type === 'gangsaw') {
      main = fitted('machine', size, { fill: 0.95 });
      for (const dx of [-0.45, 0.45]) {
        const cog = fitted('cog', 0.8);
        cog.position.set(dx, main.userData.h + 0.02, 0);
        g.add(cog);
        g.userData.spin = g.userData.spin || cog;
      }
    } else if (type === 'saw') {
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
    if (this.hallBeltList) this.hallBelts.updateItems(this.hallBeltList);
    for (const p of hall.parts.values()) {
      if (p.type === 'conveyor') continue;
      if (this.partLabels) {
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
      if (c.ports) this.addPortMarkers(this.ghost, c.ports, true, this.view === 'hall' ? 0.8 : 1);
      // Vorderseite bei Gebaeuden/Maschinen: Pfeil an der vorderen Kante
      if (c.front !== undefined) {
        const s = Math.max(0.4, Math.min(w, d) / 5);
        const a = new THREE.Mesh(new THREE.ConeGeometry(s * 0.6, s * 1.4, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        a.rotation.x = Math.PI / 2;
        const piv = new THREE.Group();
        piv.add(a);
        piv.rotation.y = DIR_ROT[c.front];
        const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c.front];
        piv.position.set(c.x + w / 2 + dx * (w / 2 + s), h + 0.2, c.z + d / 2 + dz * (d / 2 + s));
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

  // Raster je nach Kamerahoehe: nah 1 m (mit 5-m-Linien), mittel 5 m, fern 25 m
  setGrid(on, zoom) { this.gridMode = { on, zoom }; }
  updateGrid() {
    const { on, zoom } = this.gridMode;
    const h = this.camera.position.y;
    const pick = !zoom ? [5] : h < 45 ? [1, 5] : h < 160 ? [5] : [5, 25];
    for (const step of [1, 5, 25]) this.grids[step].visible = on && pick.includes(step);
    if (zoom && h >= 160) this.grids[5].material.opacity = 0.03; else this.grids[5].material.opacity = 0.07;
  }

  render() {
    if (this.view === 'world') this.updateGrid();
    this.gl.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }
}
