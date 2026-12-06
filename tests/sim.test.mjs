// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Headless-Test: baut die komplette Kette Wald -> Floete mit Foerderbaendern und prueft den Verkauf.
import { Sim } from '../src/game/sim.js';
import { MAP_SIZE } from '../src/game/defs.js';

let failed = 0;
const check = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) failed++; };

const sim = new Sim(1234);
check(sim.clock === 6 && sim.day === 1, 'Spielbeginn Tag 1, 06:00');
sim.money = 50000;
// Ohne generate(): kontrollierte Karte, alles in Metern
sim.place('market_ext', MAP_SIZE - 15, 50, 0, true);  // 15x12, x 285..299, z 50..61

const fo = sim.place('forestry', 50, 50);    // 12x10, x 50..61, z 50..59
const sm = sim.place('sawmill', 10, 45);     // 24x16, x 10..33, z 45..60
const fa = sim.place('factory', 100, 40);    // 30x20, x 100..129, z 40..59
check(fo.ok && sm.ok && fa.ok, 'Gebäude gebaut (Forst, Sägerei, Fabrik)');

// Wald um den Forstbetrieb (Baum alle 2 m = volle Flaeche), danach Baender
const forest = sim.buildings.get(fo.id);
const fcx = 56, fcz = 55;
for (let z = fcz - 20; z <= fcz + 20; z += 2) for (let x = fcx - 20; x <= fcx + 20; x += 2) {
  if (x < 0 || z < 0 || sim.buildingAt(x, z)) continue;
  sim.trees.set(z * MAP_SIZE + x, { g: 1 });
}
// Baender entlang von Eckpunkten verlegen: jedes Feld zeigt zum naechsten, das letzte in Richtung last
const DIRV = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function route(target, pts, last) {
  const cells = [];
  for (let i = 0; i < pts.length - 1; i++) {
    let [x, z] = pts[i]; const [x1, z1] = pts[i + 1];
    const dir = DIRV.findIndex(([dx, dz]) => dx === Math.sign(x1 - x) && dz === Math.sign(z1 - z));
    while (x !== x1 || z !== z1) { cells.push([x, z, dir]); x += DIRV[dir][0]; z += DIRV[dir][1]; }
  }
  cells.push([...pts[pts.length - 1], last]);
  return cells.every(([x, z, d]) => target.place('conveyor', x, z, d).ok);
}
// Anschluesse laut Modell (ungedreht): Forst aus Sued (56,60); Saegerei ein Nord (24,44), aus Nord (20,44);
// Fabrik ein Sued (115,60), aus Nord (115,39); Vertrieb ein Sued (292,62)
const P = (t, x, z, r = 0) => Sim.ports(t, x, z, r);
check(P('forestry', 50, 50).out.x === 56 && P('forestry', 50, 50).out.z === 60, 'Forst: Ausgang hinten Mitte');
const smP = P('sawmill', 10, 45), faP = P('factory', 100, 40), mkP = P('market_ext', MAP_SIZE - 15, 50);
check(smP.in.x === 24 && smP.in.z === 44 && smP.out.x === 20 && smP.out.z === 44, 'Sägerei: Rolltor ein, Glastür aus');
check(faP.in.x === 115 && faP.in.z === 60 && faP.out.x === 115 && faP.out.z === 39, 'Fabrik: hinten ein, vorne aus');
check(mkP.in.x === 292 && mkP.in.z === 62 && !mkP.out, 'Vertrieb: Eingang hinten');
check(route(sim, [[56, 60], [34, 60], [34, 43], [24, 43], [24, 44]], 1), 'Band Forst → Sägerei');
check(route(sim, [[20, 44], [20, 42], [98, 42], [98, 61], [115, 61], [115, 60]], 3), 'Band Sägerei → Fabrik');
check(route(sim, [[115, 39], [115, 37], [283, 37], [283, 63], [292, 63], [292, 62]], 3), 'Band Fabrik → Vertrieb');
// Band an einer anderen Stelle liefert nicht
const side = new Sim(1); side.money = 1e5; side.place('market_ext', 100, 100, 0, true); side.place('conveyor', 99, 105, 0);
side.buildingAt(99, 105).items.push({ t: 'flute', p: 1 }); side.tick(0.1);
check(side.sold.flute === 0 && side.buildingAt(99, 105).status === 'Nur am markierten Eingang', 'Band neben dem Eingang wird abgewiesen');
// Gedreht: Anschluss wandert mit (Forst Drehung 1: Rueckseite Ost)
const rp = P('forestry', 50, 50, 1).out;
check(rp.dir === 0 && rp.x === 60 && rp.z === 55, 'Anschluss dreht mit');
forest.cover = sim.forestCover(forest);
check(forest.cover >= 0.8, `Waldanteil ${Math.round(forest.cover * 100)} %`);

// Saegerei-Halle 24x16: Wareneingang innen am Rolltor (14,0) gibt bei (14,2) ab, Warenausgang (10,0) nimmt bei (10,2) an
const sh = sim.buildings.get(sm.id).hall;
const shIn = sh.portsOfPart(sh.partAt(14, 0)).out, shOut = sh.portsOfPart(sh.partAt(10, 0)).in;
check(shIn.x === 14 && shIn.z === 2 && shOut.x === 10 && shOut.z === 2, 'Sägerei-Halle: Docks an den Toren');
check(route(sh, [[14, 2], [14, 6], [15, 6]], 0), 'Band Eingang → Entrindung');
check(sh.place('debarker', 16, 6).ok, 'Entrindungsanlage');          // Kurve: ein West (15,6), aus Sued (17,8)
check(route(sh, [[17, 8], [17, 10], [18, 10]], 0), 'Band Entrindung → Gattersäge');
check(sh.place('gangsaw', 19, 10).ok, 'Gattersäge');                 // Durchlauf: ein (18,10), aus (21,10)
check(route(sh, [[21, 10], [21, 12], [10, 12], [10, 2]], 3), 'Band Gattersäge → Ausgang');

// Fabrik-Halle 30x20: Wareneingang innen hinten (15,18) gibt bei (16,17) ab, Warenausgang vorne (15,0) nimmt bei (15,2) an
const factory = sim.buildings.get(fa.id);
const hall = factory.hall;
const fIn = hall.portsOfPart(hall.partAt(15, 18)).out, fOut = hall.portsOfPart(hall.partAt(15, 0)).in;
check(fIn.x === 16 && fIn.z === 17 && fOut.x === 15 && fOut.z === 2, 'Fabrik-Halle: Docks an den Türen');
check(route(hall, [[16, 17], [16, 13], [17, 13]], 0), 'Band Eingang → Säge');
check(hall.place('saw', 18, 13).ok, 'Säge');                        // ein (17,13), aus (20,13)
check(route(hall, [[20, 13], [20, 12], [21, 12]], 0), 'Band Säge → Drechselbank');
check(hall.place('lathe', 22, 12).ok, 'Drechselbank');               // ein (21,12), aus (23,14)
check(route(hall, [[23, 14], [23, 16], [24, 16]], 0), 'Band Drechselbank → Bohrstation');
check(hall.place('drill', 25, 16).ok, 'Bohr-/Stimmstation');         // ein (24,16), aus (27,16)
check(route(hall, [[27, 16], [27, 8], [15, 8], [15, 2]], 3), 'Band Bohrstation → Ausgang');

const dt = 0.1;
for (let i = 0; i < 60 * 10; i++) sim.tick(dt); // 1 Minute bei 1×
check(Math.abs(sim.produced.log - 20) <= 1, `Forst: ${sim.produced.log} Baumstämme in 1 Minute (Soll 20)`);
for (let i = 0; i < 19 * 60 * 10; i++) sim.tick(dt); // weitere 19 Minuten

console.log('Produziert:', sim.produced);
console.log('Verkauft:', sim.sold);
check(sim.produced.peeled > 0, 'Stämme entrindet');
check(sim.produced.board > 0, 'Bretter gesägt (eigene Sägerei)');
check(sim.produced.square > 0, 'Kantel zugeschnitten');
check(sim.produced.body > 0, 'Korpusse gedrechselt');
check(sim.produced.flute > 0, 'Flöten gebaut');
check(sim.sold.flute > 0, 'Flöten verkauft');
// Band Stufe 1: hoechstens 20 Waren pro Minute je Bandstueck
check(sim.sold.flute <= 20 * 20, 'Banddurchsatz Stufe 1 eingehalten');
// Uhr: 20 Minuten bei 1× = 20 Spielstunden → Tag 2, 02:00
check(sim.day === 2 && Math.abs(sim.clock - 2) < 0.01, `Uhr: Tag ${sim.day}, ${sim.clock.toFixed(2)} h`);

// Speichern/Laden
const json = JSON.stringify(sim.serialize());
const re = Sim.deserialize(JSON.parse(json));
const soldBefore = re.sold.flute;
for (let i = 0; i < 600; i++) re.tick(dt);
check(re.buildings.size === sim.buildings.size && re.sold.flute > soldBefore, 'Laden/Speichern, läuft weiter');

process.exit(failed ? 1 : 0);
