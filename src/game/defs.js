// Soundfactory v0.1.3.0 · Build 6 · 2026-12-06
// Spieldaten: Waren, Gebaeude, Balancing. Reine Daten, keine Logik.
// Massstab: 1 Kachel = 1 Meter. Transport nur ueber Foerderbaender (Welt und Halle).

export const MAP_SIZE = 300;         // Weltkarte in Metern (300 × 300 m)
export const START_MONEY = 20000;

// Zeit: 60 echte Sekunden = 1 Spielstunde bei 1×
export const HOUR = 60;
export const DAY = 24 * HOUR;
export const START_HOUR = 6;         // Spielbeginn um 06:00
export const SPEEDS = [0, 0.5, 1, 2, 4, 8];

// Waren der Stufe 1
export const ITEMS = {
  log:    { name: 'Baumstamm', plural: 'Baumstämme', price: 3,  color: 0x7a4a22 },
  board:  { name: 'Brett',         price: 8,  color: 0xc8955a },
  square: { name: 'Kantel',        price: 4,  color: 0xd9b27a },
  body:   { name: 'Flötenkorpus',  price: 14, color: 0xe8d3a1 },
  flute:  { name: 'Blockflöte',    price: 55, color: 0xf2c84b },
};

// Welche Ware ein Weltgebaeude ueber ein Band annimmt
export const ACCEPTS = {
  sawmill_ext: ['log'],
  factory: ['board'],
  market_ext: ['flute'],
};

// ---------- Weltgebaeude (w × d in Metern, upkeep pro Spielstunde) ----------
export const WORLD_BUILDINGS = {
  conveyor: {
    name: 'Förderband Stufe 1', w: 1, d: 1, cost: 10, upkeep: 0, tier: 1,
    desc: 'Transportiert bis 20 Waren pro Minute zwischen Gebäuden. Ziehen zum Bauen, R dreht.',
  },
  forestry: {
    name: 'Forstbetrieb', w: 12, d: 10, cost: 1500, upkeep: 40,
    radius: 20, rate: 20, fullCover: 0.8, plantTime: 2, store: 40,
    desc: 'Liefert bis 20 Baumstämme pro Minute (bei 1×), wenn rund 80 % der Fläche im Umkreis bewaldet sind. Forstet selbst auf.',
  },
  factory: {
    name: 'Instrumentenfabrik', w: 30, d: 20, cost: 4000, upkeep: 60, inStore: 40, outStore: 40,
    desc: 'Fabrikhalle 30 × 20 m. Bretter kommen per Band an, drinnen stellst du Maschinen auf.',
  },
  sawmill_ext: {
    name: 'Externe Sägerei', w: 20, d: 15, cost: 0, upkeep: 0, external: true,
    recipe: { in: { log: 1 }, out: { board: 2 }, time: 3 }, inStore: 60, outStore: 60, fee: 2,
    desc: 'Lohnschnitt: 1 Baumstamm → 2 Bretter. Gebühr 2 pro Brett.',
  },
  market_ext: {
    name: 'Handelskontor', w: 15, d: 12, cost: 0, upkeep: 0, external: true,
    desc: 'Kauft fertige Instrumente. Viele Verkäufe drücken den Preis.',
  },
};
export const WORLD_MENU = ['conveyor', 'forestry', 'factory'];

// ---------- Hallen-Einrichtung (size in Metern) ----------
export const HALL_BUILDINGS = {
  conveyor: {
    name: 'Förderband Stufe 1', size: 1, cost: 10, upkeep: 0, tier: 1,
    desc: 'Transportiert bis 20 Teile pro Minute. Ziehen zum Bauen, R dreht.',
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
    desc: 'Nimmt fertige Instrumente an und gibt sie nach draussen auf die Bänder.',
  },
};
export const HALL_MENU = ['conveyor', 'saw', 'lathe', 'drill'];
export const FINISHED_GOODS = ['flute'];
// Halle innen = Grundfläche der Fabrik
export const HALL_W = WORLD_BUILDINGS.factory.w;
export const HALL_H = WORLD_BUILDINGS.factory.d;

// Baeume
export const TREE_GROW_TIME = 2 * HOUR;  // 2 Spielstunden bis ausgewachsen
export const START_FOREST_CLUSTERS = 9;
export const TREE_DENSITY = 0.22;        // Anteil der Quadratmeter mit Baum im Startwald
export const TREE_AREA = 4;              // Fläche, die ein Baum bedeckt (m², Krone 2 × 2 m)

// Foerderband (Meter pro Sekunde, Mindestabstand in Metern)
export const CONVEYOR_SPEED = 1.6;
export const CONVEYOR_SPACING = 0.34;
// Bandstufen: Durchsatz in Waren pro Minute (bei 1×). Weitere Stufen folgen.
export const CONVEYOR_TIERS = {
  1: { rate: 20 },
};
// Mindestabstand in Sekunden zwischen zwei Waren, die auf ein Bandstueck kommen
export const beltGap = tier => 60 / CONVEYOR_TIERS[tier || 1].rate;

// Markt
export const PRICE_DROP_PER_SALE = 0.01;
export const PRICE_MIN_FACTOR = 0.4;
export const PRICE_RECOVERY_PER_SEC = 0.004;

export const REFUND_RATE = 0.5;

// Roadmap der Stufe 1
export const STAGE1_GOAL = { item: 'flute', count: 50 };

// Richtungen: 0 = +x (Ost), 1 = +z (Sued), 2 = -x (West), 3 = -z (Nord)
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
