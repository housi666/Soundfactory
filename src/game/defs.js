// Soundfactory v0.1.2.0 · Build 4 · 2026-12-06
// Spieldaten: Waren, Gebaeude, Balancing. Reine Daten, keine Logik.
// Massstab: 1 Kachel = 1 Meter. Strassen liegen auf einem 5-m-Raster (2 Spuren à 2,5 m).

export const MAP_SIZE = 300;         // Weltkarte in Metern (300 × 300 m)
export const ROAD = 5;               // Strassenraster in Metern
export const ROAD_N = MAP_SIZE / ROAD;
export const LANE = 2.5;             // Spurbreite in Metern
export const START_MONEY = 20000;

// Zeit: 60 echte Sekunden = 1 Spielstunde bei 1×
export const HOUR = 60;
export const DAY = 24 * HOUR;
export const START_HOUR = 6;         // Spielbeginn um 06:00
export const SPEEDS = [0, 0.5, 1, 2, 4, 8];

// Waren der Stufe 1
export const ITEMS = {
  log:    { name: 'Rundholz',      price: 3,  color: 0x7a4a22 },
  board:  { name: 'Brett',         price: 8,  color: 0xc8955a },
  square: { name: 'Kantel',        price: 4,  color: 0xd9b27a },
  body:   { name: 'Flötenkorpus',  price: 14, color: 0xe8d3a1 },
  flute:  { name: 'Blockflöte',    price: 55, color: 0xf2c84b },
};

// Wer nimmt welche Ware per LKW an (Gebaeudetypen der Welt)
export const ROUTING = {
  log: ['sawmill_ext'],
  board: ['factory'],
  flute: ['market_ext'],
};

// ---------- Weltgebaeude (w × d in Metern, upkeep pro Spielstunde) ----------
export const WORLD_BUILDINGS = {
  road: {
    name: 'Strasse', w: ROAD, d: ROAD, cost: 60, upkeep: 0,
    desc: 'Zweispurig, 5 m breit. LKW fahren nur auf Strassen. Ziehen zum Bauen.',
  },
  forestry: {
    name: 'Forstbetrieb', w: 12, d: 10, cost: 1500, upkeep: 40,
    radius: 30, workers: 2, chopTime: 6, plantTime: 3, store: 40,
    desc: 'Fällt ausgewachsene Bäume im Umkreis, forstet wieder auf und lagert Rundholz für den LKW.',
  },
  garage: {
    name: 'Fuhrpark', w: 15, d: 10, cost: 800, upkeep: 20,
    desc: 'Hier kaufst du LKW. Sie übernehmen automatisch alle Transporte.',
  },
  factory: {
    name: 'Instrumentenfabrik', w: 30, d: 20, cost: 4000, upkeep: 60, inStore: 40, outStore: 40,
    desc: 'Fabrikhalle 30 × 20 m. Bretter kommen per LKW an, drinnen stellst du Maschinen auf.',
  },
  sawmill_ext: {
    name: 'Externe Sägerei', w: 20, d: 15, cost: 0, upkeep: 0, external: true,
    recipe: { in: { log: 1 }, out: { board: 2 }, time: 3 }, inStore: 60, outStore: 60, fee: 2,
    desc: 'Lohnschnitt: 1 Rundholz → 2 Bretter. Gebühr 2 pro Brett.',
  },
  market_ext: {
    name: 'Handelskontor', w: 15, d: 12, cost: 0, upkeep: 0, external: true,
    desc: 'Kauft fertige Instrumente. Viele Verkäufe drücken den Preis.',
  },
};
export const WORLD_MENU = ['road', 'forestry', 'garage', 'factory'];

// LKW: 2,5 m breit; Tempo in Metern pro echter Sekunde bei 1×
export const TRUCK = {
  cost: 2000, upkeep: 30, capacity: 12, speed: 8, loadTime: 2,
  minLoad: 6, // faehrt erst los, wenn so viel bereitliegt (oder Lager voll)
};

// ---------- Hallen-Einrichtung (size in Metern) ----------
export const HALL_BUILDINGS = {
  conveyor: {
    name: 'Förderband', size: 1, cost: 10, upkeep: 0,
    desc: 'Transportiert Teile. Ziehen zum Bauen, R dreht.',
  },
  saw: {
    name: 'Zuschnittsäge', size: 2, cost: 900, upkeep: 20,
    recipe: { in: { board: 1 }, out: { square: 4 }, time: 6 }, inCap: 4, outCap: 8,
    desc: 'Stufe 1: 1 Brett → 4 Kantel',
  },
  lathe: {
    name: 'Drechselbank', size: 2, cost: 1400, upkeep: 30,
    recipe: { in: { square: 1 }, out: { body: 1 }, time: 5 }, inCap: 4, outCap: 4,
    desc: 'Stufe 2: 1 Kantel → 1 Flötenkorpus (gedrechselt, gebohrt)',
  },
  drill: {
    name: 'Bohr- & Stimmstation', size: 2, cost: 2000, upkeep: 40,
    recipe: { in: { body: 1 }, out: { flute: 1 }, time: 7 }, inCap: 4, outCap: 4,
    desc: 'Stufe 3: 1 Korpus → 1 Blockflöte (Grifflöcher, Block, Stimmen)',
  },
  dock_in: {
    name: 'Wareneingang', size: 2, cost: 0, upkeep: 0, fixed: true,
    desc: 'Gibt angelieferte Bretter auf angrenzende Förderbänder.',
  },
  dock_out: {
    name: 'Warenausgang', size: 2, cost: 0, upkeep: 0, fixed: true,
    desc: 'Nimmt fertige Instrumente an und lagert sie für den LKW.',
  },
};
export const HALL_MENU = ['conveyor', 'saw', 'lathe', 'drill'];
export const FINISHED_GOODS = ['flute'];
// Halle innen = Grundfläche der Fabrik
export const HALL_W = WORLD_BUILDINGS.factory.w;
export const HALL_H = WORLD_BUILDINGS.factory.d;

// Baeume
export const TREE_GROW_TIME = 4 * HOUR;  // 4 Spielstunden bis schlagreif
export const START_FOREST_CLUSTERS = 9;
export const TREE_DENSITY = 0.09;        // Anteil der Quadratmeter mit Baum im Wald

// Foerderband (Meter pro Sekunde, Mindestabstand in Metern)
export const CONVEYOR_SPEED = 1.6;
export const CONVEYOR_SPACING = 0.34;

// Markt
export const PRICE_DROP_PER_SALE = 0.01;
export const PRICE_MIN_FACTOR = 0.4;
export const PRICE_RECOVERY_PER_SEC = 0.004;

export const REFUND_RATE = 0.5;

// Roadmap der Stufe 1
export const STAGE1_GOAL = { item: 'flute', count: 50 };

// Richtungen: 0 = +x (Ost), 1 = +z (Sued), 2 = -x (West), 3 = -z (Nord)
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
