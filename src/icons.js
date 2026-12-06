// Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
// Linien-Icons nach P8: Strichstärke 1.8, runde Enden, 24×24. Eigene Zeichnungen.
const P = {
  // Werkzeuge
  select: '<path d="M5 3l14 8-6 1.5L10 19z"/>',
  demolish: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
  // Welt
  road: '<path d="M8 3L5 21M16 3l3 18M12 4v3M12 10.5v3M12 17v3"/>',
  forestry: '<path d="M8 3l-5 8h3l-3 5h10l-3-5h3z M8 16v5"/><path d="M17 8l-3 5h2l-2 4h7l-2-4h2z M17 17v4"/>',
  garage: '<path d="M3 10l9-6 9 6v10H3z"/><path d="M7 20v-7h10v7M7 16h10"/>',
  factory: '<path d="M3 21V11l5 3v-3l5 3v-3l5 3V4h3v17z"/><path d="M7 18h2M12 18h2"/>',
  sawmill: '<circle cx="12" cy="12" r="7"/><path d="M12 5l2-2M19 12l2 2M12 19l-2 2M5 12l-2-2"/><circle cx="12" cy="12" r="2"/>',
  market: '<path d="M3 9l2-5h14l2 5M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5"/>',
  truck: '<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="6" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  tree: '<path d="M12 3l-6 9h4l-4 6h12l-4-6h4z M12 18v3"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  hall: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-6h10v6M3 21h18"/>',
  // Halle
  conveyor: '<rect x="3" y="9" width="18" height="6" rx="3"/><circle cx="7" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="17" cy="12" r="1"/><path d="M9 5h6M13 3l2 2-2 2"/>',
  debarker: '<ellipse cx="7" cy="12" rx="2.5" ry="4"/><path d="M7 8h10M7 16h10"/><path d="M15 5l3 3-3 3M15 13l3 3-3 3"/>',
  gangsaw: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 3v18M12 3v18M15 3v18"/><path d="M4 8h16"/>',
  saw: '<circle cx="12" cy="13" r="6"/><path d="M12 7V4M16.2 8.8l2-2M18 13h3M7.8 8.8l-2-2M6 13H3"/><circle cx="12" cy="13" r="1.5"/>',
  lathe: '<path d="M3 16h18M5 16V9h3v7M16 16V9h3v7M8 12.5h8"/><path d="M10 11v3M13 11v3"/>',
  drill: '<path d="M9 3h6v6l-1.5 2h-3L9 9z"/><path d="M12 11v6M10 13l4 2M10 16l4 2"/><path d="M5 21h14"/>',
  dock_in: '<path d="M4 4v16M8 12h12M12 8l-4 4 4 4"/>',
  dock_out: '<path d="M20 4v16M4 12h12M12 8l4 4-4 4"/>',
  // Waren
  log: '<ellipse cx="6" cy="12" rx="3" ry="5"/><path d="M6 7h12a3 5 0 0 1 0 10H6"/><circle cx="6" cy="12" r="1"/>',
  peeled: '<ellipse cx="6" cy="12" rx="3" ry="5"/><path d="M6 7h12a3 5 0 0 1 0 10H6"/>',
  board: '<rect x="3" y="8" width="18" height="8" rx="1"/><path d="M6 12h5M13 11h5"/>',
  square: '<rect x="5" y="9" width="14" height="6" rx="0.5"/><path d="M5 9l2-2h14l-2 2M21 7v6l-2 2"/>',
  body: '<rect x="3" y="10" width="18" height="4" rx="2"/><circle cx="9" cy="12" r="0.6"/><circle cx="13" cy="12" r="0.6"/><circle cx="17" cy="12" r="0.6"/>',
  flute: '<path d="M4 20L18 6l2 2L6 22z"/><path d="M15 3l3 3M10 13l1 1M12.5 10.5l1 1M7.5 15.5l1 1"/>',
  // Kopfzeile
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9v6M18 9v6"/>',
  day: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  fast: '<path d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/>',
  soundOn: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  soundOff: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  save: '<path d="M5 3h11l4 4v14H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
  newgame: '<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/>',
  grid: '<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18"/>',
  zoom: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20M7.5 10h5M10 7.5v5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  roadmap: '<path d="M4 5h2M4 12h2M4 19h2M9 5h11M9 12h11M9 19h11"/>',
  // Status
  ok: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  wait: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  full: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M4 14h16"/>',
  person: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  update: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};

export function icon(name, cls = '') {
  const body = P[name] || P.info;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

// Symbol je Gebaeude/Werkzeug
export const BUILD_ICON = {
  forestry: 'forestry', factory: 'factory',
  sawmill: 'sawmill', market_ext: 'market',
  conveyor: 'conveyor', debarker: 'debarker', gangsaw: 'gangsaw', saw: 'saw', lathe: 'lathe', drill: 'drill', dock_in: 'dock_in', dock_out: 'dock_out',
};
