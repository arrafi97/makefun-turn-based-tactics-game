// Reefwardens: The Ninth Tide — every number the tactics rules read:
// board geometry, terrain, the six unit classes, their abilities, and the
// three campaign maps. Pure data; world.js turns it into a live battle.

export const BOARD = { cols: 12, rows: 8, tile: 70, x: 24, y: 74 };
export const PANEL = { x: 884, w: 372 };
export const VIEW = { w: 1280, h: 720 };

// Terrain kinds. moveCost is what entering the tile costs from a unit's
// move points; cover subtracts from an attacker's hit chance when the
// defender stands on it; high ground adds damage and range for ranged
// units; blocked tiles can never be entered or shot through cleanly.
export const TERRAIN = {
  sand:   { name: 'Pale sand',   moveCost: 1, cover: 0,  glyph: '' },
  shallow:{ name: 'Shallows',    moveCost: 2, cover: 0,  glyph: '~', note: 'slow wading' },
  kelp:   { name: 'Kelp forest', moveCost: 2, cover: 20, glyph: 'K', note: 'cover −20% to be hit' },
  reef:   { name: 'Reef rock',   moveCost: 1, cover: 30, glyph: 'R', note: 'hard cover −30% to be hit' },
  coral:  { name: 'Coral spire', moveCost: 1, cover: 10, glyph: 'C', high: true, note: 'high ground: +2 dmg, +1 range' },
  shrine: { name: 'Tide shrine', moveCost: 1, cover: 10, glyph: 'S', heal: 4, note: 'heals 4 HP each round' },
  rock:   { name: 'Basalt wall', moveCost: 99, cover: 0, glyph: '#', blocked: true, note: 'impassable, blocks shots' },
};

// Map legend characters, row by row, 12 wide and 8 tall.
export const TILE_CHARS = {
  '.': 'sand', '~': 'shallow', k: 'kelp', r: 'reef', c: 'coral',
  s: 'shrine', '#': 'rock',
};

// Six classes, five wardens against five raider kinds (the sixth row is
// the boss). Silhouettes differ on purpose: blade, bow, staff, shield,
// kite-sail, and for the enemy hook, shell, eel, fog-mask, leviathan.
export const CLASSES = {
  tideblade: {
    name: 'Tideblade', side: 'player', hp: 30, move: 4, minRange: 1, maxRange: 1,
    dmg: 10, hit: 90, speed: 9, color: '#ffd166', dark: '#8a5a12',
    weapon: 'Wave sabre', role: 'Melee duelist',
    ability: { id: 'whirlpool', name: 'Whirlpool Cut', cd: 3, range: 1,
      text: 'Strike every adjacent enemy for 7 and pull them 1 tile closer.' },
  },
  reefarcher: {
    name: 'Reef Archer', side: 'player', hp: 22, move: 4, minRange: 2, maxRange: 3,
    dmg: 9, hit: 85, speed: 8, color: '#7bf1a8', dark: '#14663a',
    weapon: 'Coral bow', role: 'Long-range bow',
    ability: { id: 'piercing', name: 'Piercing Arrow', cd: 3, range: 4,
      text: 'A shot at range 4 that ignores all cover, 11 damage.' },
  },
  mistoracle: {
    name: 'Mist Oracle', side: 'player', hp: 20, move: 4, minRange: 1, maxRange: 2,
    dmg: 8, hit: 88, speed: 7, color: '#c3a6ff', dark: '#4b2a86',
    weapon: 'Mist bolt', role: 'Healer + bolt',
    ability: { id: 'mend', name: 'Mending Tide', cd: 2, range: 3,
      text: 'Restore 12 HP to an ally within 3 tiles (or herself).' },
  },
  coralwarden: {
    name: 'Coral Warden', side: 'player', hp: 40, move: 3, minRange: 1, maxRange: 1,
    dmg: 8, hit: 88, speed: 5, color: '#ff9e7d', dark: '#8a3a1a', armor: 3,
    weapon: 'Coral maul', role: 'Armoured tank (−3 dmg taken)',
    ability: { id: 'aegis', name: 'Aegis Reef', cd: 3, range: 2,
      text: 'Shield an ally within 2: the next 10 damage is absorbed.' },
  },
  kiterunner: {
    name: 'Kite Runner', side: 'player', hp: 24, move: 6, minRange: 1, maxRange: 1,
    dmg: 8, hit: 92, speed: 11, color: '#6ee7ff', dark: '#0e5a73',
    weapon: 'Kite daggers', role: 'Fast flanker (+4 dmg from behind/side)',
    ability: { id: 'gust', name: 'Gust Shove', cd: 2, range: 1,
      text: 'Shove an adjacent enemy 2 tiles; 6 damage, +6 if it hits a wall or unit.' },
  },
  raider: {
    name: 'Brine Raider', side: 'enemy', hp: 24, move: 4, minRange: 1, maxRange: 1,
    dmg: 8, hit: 84, speed: 8, color: '#ff6b6b', dark: '#7a1f1f',
    weapon: 'Gaff hook', role: 'Raider melee',
    ability: { id: 'hook', name: 'Hook Drag', cd: 3, range: 2,
      text: 'Drags a warden 1 tile toward the raider, 5 damage.' },
  },
  brute: {
    name: 'Shell Brute', side: 'enemy', hp: 44, move: 3, minRange: 1, maxRange: 1,
    dmg: 11, hit: 80, speed: 4, color: '#e07a5f', dark: '#6e2f1c', armor: 2,
    weapon: 'Shell club', role: 'Armoured brute (−2 dmg taken)',
    ability: { id: 'slam', name: 'Shell Slam', cd: 3, range: 1,
      text: 'A heavy adjacent slam for 14 damage.' },
  },
  spitter: {
    name: 'Spitter Eel', side: 'enemy', hp: 20, move: 4, minRange: 2, maxRange: 3,
    dmg: 7, hit: 84, speed: 7, color: '#f4d35e', dark: '#7a5c0e',
    weapon: 'Venom spit', role: 'Ranged spitter',
    ability: { id: 'venom', name: 'Venom Glob', cd: 3, range: 3,
      text: 'Poisons a warden: 4 damage now and 4 at round start, twice.' },
  },
  fogmask: {
    name: 'Fog Mask', side: 'enemy', hp: 22, move: 5, minRange: 1, maxRange: 2,
    dmg: 8, hit: 86, speed: 10, color: '#b8c0ff', dark: '#33397a',
    weapon: 'Fog knife', role: 'Fast skirmisher',
    ability: { id: 'vanish', name: 'Fog Step', cd: 3, range: 0,
      text: 'Vanishes: +40% to dodge until its next turn, heals 5.' },
  },
  leviathan: {
    name: 'Tide Leviathan', side: 'enemy', hp: 78, move: 3, minRange: 1, maxRange: 2,
    dmg: 13, hit: 85, speed: 6, color: '#ff477e', dark: '#701233', armor: 2, boss: true,
    weapon: 'Tide maw', role: 'BOSS — splash damage around its target',
    ability: { id: 'tsunami', name: 'Ninth Wave', cd: 4, range: 3,
      text: 'A wave hits every warden within 3 tiles for 9 damage.' },
  },
};

export const WARDEN_NAMES = ['Sari', 'Bimo', 'Laras', 'Damar', 'Intan'];
export const WARDEN_CLASSES = ['tideblade', 'reefarcher', 'mistoracle', 'coralwarden', 'kiterunner'];

// Three campaign maps. `units` places [classId, col, row] for enemies;
// wardens start at `starts`. Objective text is shown on the HUD so the
// map that ends is always readable in a screenshot.
export const MAPS = [
  {
    name: 'Map 1 · The Broken Causeway',
    objective: 'Defeat all 6 raiders. Reef rock and kelp give cover.',
    rows: [
      '....kk....r.',
      '..r...~~....',
      '....#~~..k..',
      '.k..#~~..r..',
      '....#~~.....',
      '..c...~~..k.',
      '....kk....r.',
      '.r......c...',
    ],
    starts: [[1, 1], [0, 3], [1, 5], [2, 4], [0, 6]],
    units: [
      ['raider', 9, 1], ['spitter', 11, 2], ['raider', 8, 4],
      ['fogmask', 10, 5], ['brute', 9, 6], ['spitter', 11, 6],
    ],
  },
  {
    name: 'Map 2 · Shrine of the Low Moon',
    objective: 'Defeat all 7 raiders. Hold the shrine: it heals 4 HP a round.',
    rows: [
      '..k......k..',
      '....rr......',
      '.c....ss..c.',
      '...#..ss.#..',
      '...#.....#..',
      '.k..~~~~...k',
      '....~~~~....',
      '..r......r..',
    ],
    starts: [[1, 1], [0, 3], [1, 6], [2, 4], [0, 5]],
    units: [
      ['fogmask', 9, 1], ['spitter', 11, 1], ['raider', 8, 3],
      ['brute', 10, 4], ['raider', 8, 6], ['spitter', 11, 6], ['fogmask', 10, 7],
    ],
  },
  {
    name: 'Map 3 · The Ninth Tide',
    objective: 'Slay the Tide Leviathan and its guard. Beware the Ninth Wave.',
    rows: [
      '....k..k....',
      '..c......c..',
      '.....##.....',
      '.r...##...r.',
      '.....~~.....',
      '..k..~~..k..',
      '....s..s....',
      '............',
    ],
    starts: [[1, 2], [0, 4], [1, 6], [2, 4], [0, 6]],
    units: [
      ['leviathan', 9, 3], ['brute', 8, 2], ['fogmask', 10, 5],
      ['spitter', 11, 1], ['raider', 8, 5], ['spitter', 11, 6], ['raider', 10, 2],
    ],
  },
];

export const SCORE = { kill: 150, bossKill: 600, mapClear: 500, roundBonus: 40, wardenStanding: 100 };
