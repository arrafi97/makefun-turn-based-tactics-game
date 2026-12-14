// The battle state and the board maths: building a map from config,
// initiative order, Dijkstra movement with terrain costs, line of sight,
// and who stands where. Combat numbers live in combat.js, decisions in
// ai.js; this file only knows the board.

import { BOARD, CLASSES, MAPS, TERRAIN, TILE_CHARS, WARDEN_CLASSES, WARDEN_NAMES } from './config.js';
import { makeRandom } from './random.js';

export const key = (x, y) => `${x},${y}`;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextUnitId = 1;

export function makeUnit(classId, x, y, name) {
  const def = CLASSES[classId];
  return {
    id: nextUnitId++, classId, name: name ?? def.name, side: def.side,
    x, y, px: x, py: y, // px/py are the drawn position, tweened on a move
    hp: def.hp, maxHp: def.hp, shield: 0, poison: 0, dodge: 0,
    cooldown: 0, acted: false, alive: true, flash: 0, lunge: 0, face: def.side === 'player' ? 1 : -1,
  };
}

export function classOf(unit) { return CLASSES[unit.classId]; }

export function newBattle(mapIndex, seed, carry) {
  const map = MAPS[mapIndex];
  const tiles = map.rows.map((row) => [...row].map((ch) => TILE_CHARS[ch] ?? 'sand'));
  const units = [];
  WARDEN_CLASSES.forEach((classId, i) => {
    const [x, y] = map.starts[i];
    const unit = makeUnit(classId, x, y, WARDEN_NAMES[i]);
    if (carry && carry[i]) { // wounds and cooldowns ride into the next map
      unit.hp = Math.max(6, carry[i].hp);
      unit.cooldown = carry[i].cooldown;
    }
    units.push(unit);
  });
  for (const [classId, x, y] of map.units) units.push(makeUnit(classId, x, y));
  const battle = {
    mapIndex, map, tiles, units,
    rng: makeRandom(seed + mapIndex * 7919),
    round: 1, queue: [], activeId: null,
    phase: 'player', // player | enemy | anim | won | lost | campaign
    mode: 'move',    // move | attack | ability (what a click means now)
    cursor: { x: map.starts[0][0], y: map.starts[0][1] },
    hover: null, forecast: null, log: [], floaters: [], particles: [],
    score: carry?.score ?? 0, kills: carry?.kills ?? 0,
    message: map.objective, banner: null, shake: 0, time: 0,
    movedFrom: null, selectedAbility: false,
  };
  startRound(battle, true);
  return battle;
}

// Initiative: fastest class first, wardens win ties. The queue is the
// visible turn order; acted units stay in it, dimmed, until the round ends.
export function startRound(battle, first = false) {
  if (!first) {
    battle.round++;
    for (const unit of battle.units) {
      if (!unit.alive) continue;
      unit.cooldown = Math.max(0, unit.cooldown - 1);
      unit.dodge = 0;
      const terrain = TERRAIN[battle.tiles[unit.y][unit.x]];
      if (terrain.heal && unit.hp < unit.maxHp) {
        unit.hp = Math.min(unit.maxHp, unit.hp + terrain.heal);
        addFloater(battle, unit.x, unit.y, `+${terrain.heal} shrine`, '#8affc1');
      }
      if (unit.poison > 0) {
        unit.poison--;
        hurtUnit(battle, unit, 4, 'venom');
        addFloater(battle, unit.x, unit.y, '-4 venom', '#c6ff6e');
      }
    }
  }
  for (const unit of battle.units) unit.acted = false;
  battle.queue = battle.units
    .filter((u) => u.alive)
    .sort((a, b) => classOf(b).speed - classOf(a).speed || (a.side === 'player' ? -1 : 1) || a.id - b.id)
    .map((u) => u.id);
  advanceTurn(battle);
}

export function unitById(battle, id) { return battle.units.find((u) => u.id === id) ?? null; }
export function activeUnit(battle) { return unitById(battle, battle.activeId); }
export function unitAt(battle, x, y) {
  return battle.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
}
export function livingSide(battle, side) {
  return battle.units.filter((u) => u.alive && u.side === side);
}

// Move to the next un-acted unit in the queue; a fresh round when all acted.
export function advanceTurn(battle) {
  const nextId = battle.queue.find((id) => {
    const unit = unitById(battle, id);
    return unit && unit.alive && !unit.acted;
  });
  if (nextId === undefined) {
    if (checkEnd(battle)) return;
    startRound(battle);
    battle.banner = { text: `Round ${battle.round}`, sub: 'Wardens and raiders act in speed order', t: 0 };
    return;
  }
  battle.activeId = nextId;
  const unit = activeUnit(battle);
  battle.mode = 'move';
  battle.movedFrom = null;
  battle.selectedAbility = false;
  battle.cursor = { x: unit.x, y: unit.y };
  battle.phase = unit.side === 'player' ? 'player' : 'enemy';
  battle.message = unit.side === 'player'
    ? `${unit.name} the ${classOf(unit).name}: move, then attack or use ${classOf(unit).ability.name}.`
    : `${unit.name} is moving…`;
}

export function checkEnd(battle) {
  const wardens = livingSide(battle, 'player').length;
  const raiders = livingSide(battle, 'enemy').length;
  if (raiders === 0 && battle.phase !== 'won' && battle.phase !== 'campaign') {
    battle.phase = battle.mapIndex >= MAPS.length - 1 ? 'campaign' : 'won';
    return true;
  }
  if (wardens === 0 && battle.phase !== 'lost') {
    battle.phase = 'lost';
    return true;
  }
  return battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'campaign';
}

// Dijkstra over terrain costs. Enemies block the path; allies can be
// passed through but not stopped on. Returns Map key -> {x,y,cost,prev}.
export function reachableTiles(battle, unit) {
  const budget = classOf(unit).move;
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const terrain = TERRAIN[battle.tiles[y][x]];
      if (terrain.blocked) continue;
      const occupant = unitAt(battle, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrain.moveCost;
      if (cost > budget) continue;
      const known = best.get(key(x, y));
      if (!known || cost < known.cost) {
        best.set(key(x, y), { x, y, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  // Cannot end the move on an ally.
  for (const [k, tile] of best) {
    const occupant = unitAt(battle, tile.x, tile.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? reachable.get(node.prev) : null;
  }
  return path;
}

// A shot is blocked when a basalt wall sits on the straight-ish line
// between the two tiles (sampled along the segment, endpoints excluded).
export function lineBlocked(battle, from, to) {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(from.x + ((to.x - from.x) * i) / steps);
    const y = Math.round(from.y + ((to.y - from.y) * i) / steps);
    if ((x !== from.x || y !== from.y) && (x !== to.x || y !== to.y)
        && TERRAIN[battle.tiles[y][x]].blocked) return true;
  }
  return false;
}

export function attackRangeOf(battle, unit) {
  const def = classOf(unit);
  const high = TERRAIN[battle.tiles[unit.y][unit.x]].high;
  return { min: def.minRange, max: def.maxRange + (high && def.maxRange > 1 ? 1 : 0) };
}

export function targetsInRange(battle, unit, from = unit, range = null) {
  const r = range ?? attackRangeOf(battle, unit);
  return battle.units.filter((other) => {
    if (!other.alive || other.id === unit.id) return false;
    const dist = Math.abs(other.x - from.x) + Math.abs(other.y - from.y);
    if (dist < r.min || dist > r.max) return false;
    return r.max <= 1 || !lineBlocked(battle, from, other);
  });
}

// Apply damage through shield and armour. Returns the HP actually lost.
export function hurtUnit(battle, unit, rawDamage, cause = '') {
  let damage = Math.max(0, rawDamage - (classOf(unit).armor ?? 0));
  if (unit.shield > 0) {
    const absorbed = Math.min(unit.shield, damage);
    unit.shield -= absorbed;
    damage -= absorbed;
    if (absorbed > 0) addFloater(battle, unit.x, unit.y, `shield −${absorbed}`, '#9be7ff');
  }
  unit.hp -= damage;
  unit.flash = 1;
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0;
    unit.alive = false;
    battle.log.unshift(`${unit.name} the ${classOf(unit).name} falls${cause ? ` to ${cause}` : ''}.`);
  }
  return damage;
}

export function addFloater(battle, x, y, text, color = '#ffffff', big = false) {
  battle.floaters.push({ x, y, text, color, big, t: 0, life: big ? 1.6 : 1.15 });
}

export function addLog(battle, line) {
  battle.log.unshift(line);
  battle.log = battle.log.slice(0, 7);
}

export function tileCenter(x, y) {
  return { cx: BOARD.x + x * BOARD.tile + BOARD.tile / 2, cy: BOARD.y + y * BOARD.tile + BOARD.tile / 2 };
}

export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return inBoard(x, y) ? { x, y } : null;
}
