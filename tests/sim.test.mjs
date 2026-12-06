// Soundfactory v0.1.2.0 · Build 5 · 2026-12-06
// Headless-Test: baut die komplette Kette Wald -> Floete und prueft, dass verkauft wird.
import { Sim } from '../src/game/sim.js';
import { MAP_SIZE } from '../src/game/defs.js';

let failed = 0;
const check = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) failed++; };

const sim = new Sim(1234);
check(sim.clock === 6 && sim.day === 1, 'Spielbeginn Tag 1, 06:00');
// Ohne generate(): kontrollierte Karte, alles in Metern (Strassenraster 5 m)
sim.place('sawmill_ext', 0, 50, true);             // 20x15, z 50..64
sim.place('market_ext', MAP_SIZE - 15, 50, true);  // 15x12, z 50..61

// Hauptstrasse in Strassenzeile rz = 12 (z 60..64) quer ueber die Karte
for (let x = 20; x < MAP_SIZE - 15; x += 5) sim.place('road', x, 60);
// Wald suedlich der Strasse rund um den Forstbetrieb (Baum alle 2 m)
for (let z = 68; z < 90; z += 2) for (let x = 40; x < 80; x += 2) sim.trees.set(z * MAP_SIZE + x, { g: 1, r: 0 });

const fo = sim.place('forestry', 50, 50);    // 12x10 (z 50..59)
const ga = sim.place('garage', 100, 50);     // 15x10
const fa = sim.place('factory', 150, 40);    // 30x20 (z 40..59)
check(fo.ok && ga.ok && fa.ok, 'Gebäude gebaut');
check(sim.buyTruck(ga.id).ok && sim.buyTruck(ga.id).ok, '2 LKW gekauft');

const factory = sim.buildings.get(fa.id);
const hall = factory.hall;
// Halle 30x20: Eingang links (0..1, z 9..10), Ausgang rechts (28..29, z 9..10)
const y = 9;
for (let x = 2; x <= 3; x++) hall.place('conveyor', x, y, 0);
check(hall.place('saw', 4, y).ok, 'Säge');               // 4..5
for (let x = 6; x <= 7; x++) hall.place('conveyor', x, y, 0);
check(hall.place('lathe', 8, y).ok, 'Drechselbank');      // 8..9
for (let x = 10; x <= 11; x++) hall.place('conveyor', x, y, 0);
check(hall.place('drill', 12, y).ok, 'Bohr-/Stimmstation'); // 12..13
for (let x = 14; x <= 27; x++) hall.place('conveyor', x, y, 0);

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

// Uhr: 20 Spielminuten bei 1× = 20 echte Minuten = 20 Spielstunden → Tag 2, 02:00
check(sim.day === 2 && Math.abs(sim.clock - 2) < 0.01, `Uhr: Tag ${sim.day}, ${sim.clock.toFixed(2)} h`);

// Speichern/Laden
const json = JSON.stringify(sim.serialize());
const re = Sim.deserialize(JSON.parse(json));
for (let i = 0; i < 600; i++) re.tick(dt);
check(re.buildings.size === sim.buildings.size && re.trucks.length === 2, 'Laden/Speichern');

process.exit(failed ? 1 : 0);
