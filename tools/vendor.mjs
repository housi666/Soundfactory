// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Kopiert die benoetigten Three.js-Dateien nach src/vendor/three,
// damit sie sicher in der EXE landen (electron-builder laesst "examples" weg).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const src = path.join(root, 'node_modules', 'three');
const dst = path.join(root, 'src', 'vendor', 'three');
const files = [
  'build/three.module.js',
  'build/three.core.js',
  'examples/jsm/controls/OrbitControls.js',
  'examples/jsm/controls/MapControls.js',
  'examples/jsm/renderers/CSS2DRenderer.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/utils/SkeletonUtils.js',
  'LICENSE',
];
for (const f of files) {
  const to = path.join(dst, f.replace('examples/jsm/', 'addons/'));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(src, f), to);
}
console.log(`three.js -> ${path.relative(root, dst)} (${files.length} Dateien)`);
