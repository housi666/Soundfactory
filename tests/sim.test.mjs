// Soundfactory v0.1.1.0 · Build 2 · 2026-12-06
// Headless-Test: baut die komplette Kette Wald -> Floete und prueft, dass verkauft wird.
import { Sim } from '../src/game/sim.js';
import { MAP_SIZE } from '../src/game/defs.js';

let failed = 0;
const check = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) failed++; };

const sim = new Sim(1234);
// Ohne generate(): kontrollierte Karte
sim.place('sawmill_ext', 0, 10, true);
sim.place('market_ext', MAP_SIZE - 3, 10, true);

// Hauptstrasse z = 11 quer ueber die Karte
for (let x = 3; x < MAP_SIZE - 3; x++) check.silent = sim.place('road', x, 11);
// Wald suedlich der Strasse rund um den Forstbetrieb
for (let z = 13; z < 22; z++) for (let x = 6; x < 18; x++) sim.trees.set(z * MAP_SIZE + x, { g: 1, r: 0 });

const fo = sim.place('forestry', 10, 8);     // 3x3 an der Strasse (z 8..10)
const ga = sim.place('garage', 20, 9);       // 2x2 (z 9..10)
const fa = sim.place('factory', 26, 7);      // 4x4 (z 7..10)
check(fo.ok && ga.ok && fa.ok, 'Gebäude gebaut');
check(sim.buyTruck(ga.id).ok && sim.buyTruck(ga.id).ok, '2 LKW gekauft');

const factory = sim.buildings.get(fa.id);
const hall = factory.hall;
// Halle: Eingang links (0..1, z 6..7), Ausgang rechts (18..19, z 6..7)
// Band von x=2 bis x=17 auf z=6, Maschinen darueber/darunter in Reihe
const y = 6;
for (let x = 2; x <= 3; x++) hall.place('conveyor', x, y, 0);
check(hall.place('saw', 4, y).ok, 'Säge');               // 4..5
for (let x = 6; x <= 7; x++) hall.place('conveyor', x, y, 0);
check(hall.place('lathe', 8, y).ok, 'Drechselbank');      // 8..9
for (let x = 10; x <= 11; x++) hall.place('conveyor', x, y, 0);
check(hall.place('drill', 12, y).ok, 'Bohr-/Stimmstation'); // 12..13
for (let x = 14; x <= 17; x++) hall.place('conveyor', x, y, 0);

const startMoney = sim.money;
const dt = 0.1;
for (let i = 0; i < 20 * 60 * 10; i++) sim.tick(dt); // 20 Spielminuten

console.log('Produziert:', sim.produced);
console.log('Verkauft:', sim.sold);
console.log('Geld:', Math.round(startMoney), '->', Math.round(sim.money));
console.log('LKW:', sim.trucks.map(t => t.state));
check(sim.produced.log > 0, 'Rundholz gefällt');
check(sim.produced.board > 0, 'Bretter gesägt (extern)');
check(sim.produced.square > 0, 'Kantel zugeschnitten');
check(sim.produced.body > 0, 'Korpusse gedrechselt');
check(sim.produced.flute > 0, 'Flöten gebaut');
check(sim.sold.flute > 0, 'Flöten verkauft');

// Speichern/Laden
const json = JSON.stringify(sim.serialize());
const re = Sim.deserialize(JSON.parse(json));
for (let i = 0; i < 600; i++) re.tick(dt);
check(re.buildings.size === sim.buildings.size && re.trucks.length === 2, 'Laden/Speichern');

process.exit(failed ? 1 : 0);
