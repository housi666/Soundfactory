// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Band-Anschluesse: jedes Gebaeude bzw. jede Maschine hat hoechstens einen Eingang und einen Ausgang.
// Festgelegt in den Daten als { side, at } im ungedrehten Modell:
//   side = Seite (0 Ost, 1 Sued, 2 West, 3 Nord), at = Feld entlang der Seite (Standard: Mitte).
// Ergebnis: das Feld ausserhalb des Gebaeudes vor der Oeffnung und die Richtung nach aussen.

// Drehung um k × 90° (wie das Modell): Ost → Nord → West → Sued
export const turnDir = (d, k) => (((d - k) % 4) + 4) % 4;

// w, d = ungedrehte Masse; x, z = Ecke der (gedrehten) Grundflaeche; rot = Drehung
export function portTile(spec, w, d, x, z, rot = 0) {
  if (!spec) return null;
  const len = spec.side % 2 ? w : d;            // Nord/Sued laufen entlang x, Ost/West entlang z
  const at = spec.at ?? Math.floor(len / 2);
  // Feld im ungedrehten Modell (ausserhalb der Grundflaeche)
  const [lx, lz] = [[w, at], [at, d], [-1, at], [at, -1]][spec.side];
  // Feldmitte relativ zur Modellmitte drehen: (vx, vz) → (vz, −vx) je Schritt
  let vx = lx + 0.5 - w / 2, vz = lz + 0.5 - d / 2;
  for (let i = 0; i < rot % 4; i++) [vx, vz] = [vz, -vx];
  const [W, D] = rot % 2 ? [d, w] : [w, d];
  return { x: x + Math.floor(W / 2 + vx), z: z + Math.floor(D / 2 + vz), dir: turnDir(spec.side, rot) };
}

// Beide Anschluesse eines Gebaeudes/einer Maschine (def.ports = { in, out })
export function portsOf(def, w, d, x, z, rot = 0) {
  const p = def.ports || {};
  return { in: portTile(p.in, w, d, x, z, rot), out: portTile(p.out, w, d, x, z, rot) };
}
