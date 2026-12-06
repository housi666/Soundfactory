// Soundfactory v0.1.2.0 · Build 3 · 2026-12-06
// Kenney-Modelle (CC0, www.kenney.nl) laden, normieren und instanziert zeichnen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = './assets/kenney/';
export const MODEL_FILES = {
  // Welt
  treeLarge: 'suburban/tree-large.glb',
  treeSmall: 'suburban/tree-small.glb',
  forestry: 'industrial/building-h.glb',
  garage: 'industrial/building-j.glb',
  factory: 'industrial/building-m.glb',
  sawmill_ext: 'industrial/building-i.glb',
  market_ext: 'suburban/building-type-p.glb',
  truck: 'car/delivery-flat.glb',
  planks: 'retro/planks.glb',
  pallet: 'retro/pallet.glb',
  roadStraight: 'roads/road-straight.glb',
  roadBend: 'roads/road-bend.glb',
  roadT: 'roads/road-intersection.glb',
  roadCross: 'roads/road-crossroad.glb',
  roadEnd: 'roads/road-end.glb',
  roadSquare: 'roads/road-square.glb',
  // Halle
  floor: 'factory/floor.glb',
  wall: 'factory/structure-wall.glb',
  wallWindow: 'factory/structure-window.glb',
  conveyor: 'factory/conveyor.glb',
  conveyorCorner: 'factory/conveyor-corner.glb',
  machine: 'factory/machine.glb',
  machineBed: 'factory/machine-bed.glb',
  machineWindow: 'factory/machine-window.glb',
  robotArm: 'factory/robot-arm-a.glb',
  cog: 'factory/cog-a.glb',
  hopper: 'factory/hopper-square.glb',
  door: 'factory/door-wide-open.glb',
  boxSmall: 'factory/box-small.glb',
  boxLong: 'factory/box-long.glb',
};

export const models = {};

export async function loadModels(onProgress) {
  const loader = new GLTFLoader();
  const keys = Object.keys(MODEL_FILES);
  let done = 0;
  await Promise.all(keys.map(async k => {
    const gltf = await loader.loadAsync(BASE + MODEL_FILES[k]);
    const scene = gltf.scene;
    scene.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    models[k] = scene;
    onProgress?.(++done / keys.length);
  }));
  return models;
}

// Liefert eine Kopie, deren Grundflaeche auf `footprint` Felder passt (Mitte bei 0, Boden bei y=0).
// opts.rotY dreht vor dem Einpassen, opts.height erzwingt stattdessen eine Hoehe, opts.fill = Anteil der Flaeche.
export function fitted(key, footprint = 1, opts = {}) {
  const src = models[key];
  const inner = src.clone(true);
  inner.rotation.y = opts.rotY || 0;
  const wrap = new THREE.Group();
  wrap.add(inner);
  wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  // opts.fit = [w, d]: in ein Rechteck einpassen (gleichmaessig skaliert)
  const s = opts.scale ?? (opts.height ? opts.height / size.y
    : opts.fit ? Math.min(opts.fit[0] / size.x, opts.fit[1] / size.z) * (opts.fill ?? 0.92)
    : (footprint * (opts.fill ?? 0.92)) / Math.max(size.x, size.z));
  inner.scale.setScalar(s);
  inner.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  wrap.userData.h = size.y * s;
  return wrap;
}

// Zeichnet viele Kopien eines Modells mit InstancedMesh (ein InstancedMesh je Teilnetz).
export class Instancer {
  constructor(template, capacity, opts = {}) {
    this.group = new THREE.Group();
    this.parts = [];
    template.updateMatrixWorld(true);
    template.traverse(o => {
      if (!o.isMesh) return;
      const mat = opts.doubleSide ? o.material.clone() : o.material;
      if (opts.doubleSide) mat.side = THREE.DoubleSide;
      const im = new THREE.InstancedMesh(o.geometry, mat, capacity);
      im.castShadow = opts.castShadow ?? true;
      im.receiveShadow = true;
      im.count = 0;
      im.frustumCulled = false;
      this.parts.push({ im, local: o.matrixWorld.clone() });
      this.group.add(im);
    });
    this.capacity = capacity;
    this.tmp = new THREE.Matrix4();
    this.n = 0;
  }

  begin() { this.n = 0; }

  add(matrix) {
    if (this.n >= this.capacity) return;
    for (const p of this.parts) p.im.setMatrixAt(this.n, this.tmp.multiplyMatrices(matrix, p.local));
    this.n++;
  }

  end() {
    for (const p of this.parts) {
      p.im.count = this.n;
      p.im.instanceMatrix.needsUpdate = true;
    }
  }
}
