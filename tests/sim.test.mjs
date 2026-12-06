// Soundfactory v0.1.5.0 · Build 9 · 2026-12-06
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
// Baender (Richtung 0 = Ost, 2 = West)
const line = (x0, x1, z, dir) => { let ok = true; for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) ok = sim.place('conveyor', x, z, dir).ok && ok; return ok; };
// Forst-Anschluss hinten (Sued, Mitte): (56, 60)
check(line(34, 56, 60, 2), 'Band Forst (Anschluss hinten) → Sägerei');
check(line(34, 99, 48, 0), 'Band Sägerei → Fabrik');
// Vertrieb-Anschluss hinten (Sued, Mitte): (292, 62) – Band suedwaerts, ostwaerts auf z 63, dann nordwaerts hinein
let okV = true;
for (let z = 55; z <= 62; z++) okV = sim.place('conveyor', 130, z, 1).ok && okV;
okV = line(130, 291, 63, 0) && okV;
for (let z = 62; z <= 63; z++) okV = sim.place('conveyor', 292, z, 3).ok && okV;
check(okV, 'Band Fabrik → Vertrieb (Anschluss hinten)');
const sp = Sim.port('forestry', 50, 50, 0), mp = Sim.port('market_ext', MAP_SIZE - 15, 50, 0);
check(sp.x === 56 && sp.z === 60 && mp.x === 292 && mp.z === 62, 'Anschlüsse hinten in der Mitte');
// Band seitlich am Vertrieb liefert nicht
const side = new Sim(1); side.money = 1e5; side.place('market_ext', 100, 100, 0, true); side.place('conveyor', 99, 105, 0);
side.buildingAt(99, 105).items.push({ t: 'flute', p: 1 }); side.tick(0.1);
check(side.sold.flute === 0 && side.buildingAt(99, 105).status === 'Nur am Anschluss hinten', 'Seitliches Band wird abgewiesen');
// Gedrehter Forst: Anschluss wandert mit (Drehung 1: Tuer West → Rueckseite Ost)
const rp = Sim.port('forestry', 50, 50, 1);
check(rp.dir === 0 && rp.x === 60 && rp.z === 56, 'Anschluss dreht mit');
forest.cover = sim.forestCover(forest);
check(forest.cover >= 0.8, `Waldanteil ${Math.round(forest.cover * 100)} %`);

// Saegerei-Halle 24x16: Eingang (0..1, z 7..8), Ausgang (22..23, z 7..8)
const sh = sim.buildings.get(sm.id).hall;
for (let x = 2; x <= 3; x++) sh.place('conveyor', x, 7, 0);
check(sh.place('debarker', 4, 7).ok, 'Entrindungsanlage');   // 4..5
for (let x = 6; x <= 7; x++) sh.place('conveyor', x, 7, 0);
check(sh.place('gangsaw', 8, 7).ok, 'Gattersäge');           // 8..9
for (let x = 10; x <= 21; x++) sh.place('conveyor', x, 7, 0);

const factory = sim.buildings.get(fa.id);
const hall = factory.hall;
// Halle 30x20: Eingang links (0..1, z 9..10), Ausgang rechts (28..29, z 9..10)
const y = 9;
for (let x = 2; x <= 3; x++) hall.place('conveyor', x, y, 0);
check(hall.place('saw', 4, y).ok, 'Säge');                 // 4..5
for (let x = 6; x <= 7; x++) hall.place('conveyor', x, y, 0);
check(hall.place('lathe', 8, y).ok, 'Drechselbank');        // 8..9
for (let x = 10; x <= 11; x++) hall.place('conveyor', x, y, 0);
check(hall.place('drill', 12, y).ok, 'Bohr-/Stimmstation'); // 12..13
for (let x = 14; x <= 27; x++) hall.place('conveyor', x, y, 0);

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
