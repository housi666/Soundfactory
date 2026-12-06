// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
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
  peeled: { name: 'Entrindeter Stamm', plural: 'Entrindete Stämme', price: 4, color: 0xd8b07a },
  board:  { name: 'Brett',         price: 8,  color: 0xc8955a },
  square: { name: 'Kantel',        price: 4,  color: 0xd9b27a },
  body:   { name: 'Flötenkorpus',  price: 14, color: 0xe8d3a1 },
  flute:  { name: 'Blockflöte',    price: 55, color: 0xf2c84b },
};

// Welche Ware ein Weltgebaeude ueber ein Band annimmt
export const ACCEPTS = {
  sawmill: ['log'],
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
    ports: { out: { side: 1 } },                       // Ausgang hinten (Sued) in der Mitte
    desc: 'Liefert bis 20 Baumstämme pro Minute (bei 1×), wenn rund 80 % der Fläche im Umkreis bewaldet sind. Forstet selbst auf. Ausgang hinten in der Mitte.',
  },
  sawmill: {
    name: 'Sägerei', w: 24, d: 16, cost: 3000, upkeep: 40, inStore: 40, outStore: 40,
    // Modell building-i: Rolltor vorne (Eingang), Glastuer vorne (Ausgang)
    ports: { in: { side: 3, at: 14 }, out: { side: 3, at: 10 } },
    hall: { menu: ['conveyor', 'debarker', 'gangsaw'], inputs: ['log'], outputs: ['board'] },
    desc: 'Sägewerk mit Halle 24 × 16 m. Eingang am Rolltor, Ausgang an der Glastür (beide vorne). Drinnen stellst du Entrindung und Gattersäge auf.',
  },
  factory: {
    name: 'Instrumentenfabrik', w: 30, d: 20, cost: 4000, upkeep: 60, inStore: 40, outStore: 40,
    // Modell building-m: Tuer hinten (Eingang) und vorne (Ausgang), jeweils in der Mitte
    ports: { in: { side: 1 }, out: { side: 3 } },
    hall: { menu: ['conveyor', 'saw', 'lathe', 'drill'], inputs: ['board'], outputs: ['flute'] },
    desc: 'Fabrikhalle 30 × 20 m. Eingang hinten, Ausgang vorne (jeweils an der Tür). Drinnen stellst du Maschinen auf.',
  },
  market_ext: {
    name: 'Vertrieb', w: 15, d: 12, cost: 0, upkeep: 0, external: true,
    ports: { in: { side: 1 } },                        // Eingang hinten in der Mitte
    desc: 'Verkauft fertige Instrumente. Viele Verkäufe drücken den Preis. Eingang hinten in der Mitte.',
  },
};
export const WORLD_MENU = ['conveyor', 'forestry', 'sawmill', 'factory'];

// ---------- Hallen-Einrichtung (size in Metern) ----------
export const HALL_BUILDINGS = {
  conveyor: {
    name: 'Förderband Stufe 1', size: 1, cost: 10, upkeep: 0, tier: 1,
    desc: 'Transportiert bis 20 Teile pro Minute. Ziehen zum Bauen, R dreht.',
  },
  debarker: {
    name: 'Entrindungsanlage', size: 2, cost: 800, upkeep: 15,
    recipe: { in: { log: 1 }, out: { peeled: 1 }, time: 3 }, inCap: 4, outCap: 4,
    ports: { in: { side: 2, at: 0 }, out: { side: 1, at: 1 } },   // Modell machine-bed: Kurve West → Sued
    desc: 'Sägerei 1: 1 Baumstamm → 1 entrindeter Stamm',
  },
  gangsaw: {
    name: 'Gattersäge', size: 2, cost: 1600, upkeep: 30,
    recipe: { in: { peeled: 1 }, out: { board: 2 }, time: 6 }, inCap: 4, outCap: 8,
    ports: { in: { side: 2, at: 0 }, out: { side: 0, at: 0 } },   // Modell machine: Durchlauf West → Ost
    desc: 'Sägerei 2: 1 entrindeter Stamm → 2 Bretter',
  },
  saw: {
    name: 'Zuschnittsäge', size: 2, cost: 900, upkeep: 20,
    recipe: { in: { board: 1 }, out: { square: 4 }, time: 6 }, inCap: 4, outCap: 8,
    ports: { in: { side: 2, at: 0 }, out: { side: 0, at: 0 } },   // Modell machine: Durchlauf West → Ost
    desc: 'Stufe 1: 1 Brett → 4 Kantel',
  },
  lathe: {
    name: 'Drechselbank', size: 2, cost: 1400, upkeep: 30,
    recipe: { in: { square: 1 }, out: { body: 1 }, time: 5 }, inCap: 4, outCap: 4,
    ports: { in: { side: 2, at: 0 }, out: { side: 1, at: 1 } },   // Modell machine-bed: Kurve West → Sued
    desc: 'Stufe 2: 1 Kantel → 1 Flötenkorpus (gedrechselt, gebohrt)',
  },
  drill: {
    name: 'Bohr- & Stimmstation', size: 2, cost: 2000, upkeep: 40,
    recipe: { in: { body: 1 }, out: { flute: 1 }, time: 7 }, inCap: 4, outCap: 4,
    ports: { in: { side: 2, at: 0 }, out: { side: 0, at: 0 } },   // Modell machine-window: Durchlauf West → Ost
    desc: 'Stufe 3: 1 Korpus → 1 Blockflöte (Grifflöcher, Block, Stimmen)',
  },
  dock_in: {
    name: 'Wareneingang', size: 2, cost: 0, upkeep: 0, fixed: true,
    ports: { out: { side: 1, at: 0 } },   // gibt in die Halle hinein aus (wird zur Wand passend gedreht)
    desc: 'Gibt angelieferte Waren am markierten Ausgang auf ein Förderband.',
  },
  dock_out: {
    name: 'Warenausgang', size: 2, cost: 0, upkeep: 0, fixed: true,
    ports: { in: { side: 1, at: 0 } },
    desc: 'Nimmt fertige Waren am markierten Eingang an und gibt sie nach draussen auf die Bänder.',
  },
};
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
// Vorderseite (Tuer) eines Gebaeudes je Drehung: ungedreht Nord (-z), dann West, Sued, Ost
export const FRONT = [3, 2, 1, 0];
