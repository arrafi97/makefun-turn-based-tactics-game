// Reefwardens: The Ninth Tide — the game loop and the player's hands.
// Owns the canvas, mouse and keyboard, move/attack/ability modes, the
// enemy-turn choreography, scoring between maps, and the staged
// screenshot scenes (?shot=cover|ability|boss|victory) that render the
// real game in a mid-battle state for the entry's screenshots.

import { BOARD, MAPS, SCORE } from './config.js';
import { planEnemyTurn, threatenedTiles } from './ai.js';
import { isMuted, sfx, toggleMute, unlockAudio } from './audio.js';
import { abilityTargets, forecastAttack, resolveAttack, useAbility } from './combat.js';
import {
  buttonAt, drawBanner, drawBottomBar, drawEndScreen, drawHelp,
  drawSidePanel, drawTopBar,
} from './hud.js';
import { seedFromUrl } from './random.js';
import { drawBackdrop, drawBoard, drawEffects, drawUnits } from './render.js';
import {
  activeUnit, addLog, advanceTurn, attackRangeOf, checkEnd, classOf,
  key, livingSide, manhattan, newBattle, pathTo, reachableTiles,
  targetsInRange, tileFromPixel, unitAt, unitById,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = seedFromUrl(location.search);
const shot = params.get('shot');

let battle = newBattle(0, seed, null);
let showHelp = false;
let showThreat = false;
let anim = null;          // {kind:'move', unit, path, t, done}
let enemyTimer = 0;       // counts down before each enemy step
let enemyStep = null;     // the plan being carried out
let endBonusPaid = false;
let mapBonus = 0;
let lastTime = performance.now();
let frames = 0;

addLog(battle, 'The raiders are crossing the causeway. Hold the reef!');
addLog(battle, 'Click a blue tile to move, then a red raider to strike.');

function announce(message) {
  battle.message = message;
  if (statusEl) statusEl.textContent = message;
}

// ---- scoring -----------------------------------------------------------

function awardKills(beforeAlive) {
  for (const unit of battle.units) {
    if (unit.side === 'enemy' && !unit.alive && beforeAlive.has(unit.id)) {
      battle.kills++;
      battle.score += classOf(unit).boss ? SCORE.bossKill : SCORE.kill;
      sfx.death();
    }
  }
}

function aliveEnemyIds() {
  return new Set(livingSide(battle, 'enemy').map((u) => u.id));
}

function settleEnd() {
  if (!checkEnd(battle) || endBonusPaid) return false;
  endBonusPaid = true;
  if (battle.phase === 'won' || battle.phase === 'campaign') {
    mapBonus = SCORE.mapClear
      + Math.max(0, 10 - battle.round) * SCORE.roundBonus
      + livingSide(battle, 'player').length * SCORE.wardenStanding;
    battle.score += mapBonus;
    battle.banner = { text: battle.phase === 'campaign' ? 'CAMPAIGN WON!' : 'MAP CLEARED!',
      sub: `Map bonus +${mapBonus} · score ${battle.score}`, t: 0 };
    sfx.win();
  } else {
    mapBonus = 0;
    sfx.lose();
  }
  return true;
}

function endTurn(unit) {
  unit.acted = true;
  battle.forecast = null;
  if (settleEnd()) return;
  advanceTurn(battle);
  if (battle.phase === 'enemy') enemyTimer = 0.65;
  else sfx.turn();
  announce(battle.message);
}

// ---- player actions ----------------------------------------------------

function currentReachable() {
  const unit = activeUnit(battle);
  if (!unit || battle.phase !== 'player' || battle.mode !== 'move' || anim) return null;
  return reachableTiles(battle, unit);
}

function attackTargets(unit) {
  return targetsInRange(battle, unit).filter((u) => u.side !== unit.side);
}

function animateMove(unit, path, done) {
  if (path.length <= 1) { done(); return; }
  anim = { kind: 'move', unit, path, t: 0, done };
  sfx.move();
}

function playerMoveTo(tile) {
  const unit = activeUnit(battle);
  const reachable = currentReachable();
  if (!reachable || !reachable.has(key(tile.x, tile.y))) return false;
  const path = pathTo(reachable, tile.x, tile.y);
  battle.movedFrom = { x: unit.x, y: unit.y };
  unit.face = tile.x >= unit.x ? 1 : -1;
  unit.x = tile.x; unit.y = tile.y;
  animateMove(unit, path, () => {
    battle.mode = 'attack';
    const targets = attackTargets(unit);
    announce(targets.length
      ? `${unit.name} moved. Click a red raider to strike, ★ for ${classOf(unit).ability.name}, or Wait.`
      : `${unit.name} moved. No raider in range — ★ ${classOf(unit).ability.name} or Wait (3).`);
  });
  return true;
}

function playerAttack(target) {
  const unit = activeUnit(battle);
  if (!attackTargets(unit).some((u) => u.id === target.id)) return false;
  const before = aliveEnemyIds();
  sfx.swing();
  const result = resolveAttack(battle, unit, target);
  if (result.hit) { if (result.crit) sfx.crit(); else sfx.hit(); } else sfx.miss();
  awardKills(before);
  endTurn(unit);
  return true;
}

function playerAbility(target) {
  const unit = activeUnit(battle);
  const ability = classOf(unit).ability;
  if (unit.cooldown > 0) {
    announce(`${ability.name} is ready in ${unit.cooldown} round(s).`);
    return false;
  }
  const targets = abilityTargets(battle, unit);
  const chosen = target && targets.some((u) => u.id === target.id) ? target
    : targets.length === 1 && targets[0].id === unit.id ? unit : null;
  if (!chosen) {
    battle.mode = 'ability';
    announce(targets.length
      ? `${ability.name}: ${ability.text} Click a purple target.`
      : `${ability.name}: no valid target from here. ${ability.text}`);
    return false;
  }
  const before = aliveEnemyIds();
  useAbility(battle, unit, chosen);
  if (ability.id === 'mend') sfx.heal();
  else if (ability.id === 'aegis') sfx.shield();
  else if (ability.id === 'tsunami' || ability.id === 'whirlpool') sfx.wave();
  else sfx.hit();
  awardKills(before);
  endTurn(unit);
  return true;
}

function pressButton(id) {
  const unit = activeUnit(battle);
  if (battle.phase !== 'player' || anim || !unit) {
    if (id === 'threat') { showThreat = !showThreat; sfx.select(); }
    return;
  }
  if (id === 'attack') {
    battle.mode = 'attack';
    const targets = attackTargets(unit);
    announce(targets.length
      ? 'Click a red raider — the forecast shows damage, hit % and the counter.'
      : `No raider within range ${classOf(unit).minRange}–${classOf(unit).maxRange}. Move first, or Wait.`);
    sfx.select();
  } else if (id === 'ability') {
    playerAbility(null);
    sfx.select();
  } else if (id === 'wait') {
    addLog(battle, `${unit.name} waits, watching the tide.`);
    endTurn(unit);
  } else if (id === 'undo') {
    if (battle.movedFrom && battle.mode !== 'move') {
      unit.x = battle.movedFrom.x; unit.y = battle.movedFrom.y;
      unit.px = unit.x; unit.py = unit.y;
      battle.movedFrom = null;
      battle.mode = 'move';
      announce(`${unit.name} steps back. Choose another move.`);
      sfx.select();
    } else announce('Nothing to undo — the move is not made yet, or the turn is spent.');
  } else if (id === 'threat') {
    showThreat = !showThreat;
    announce(showThreat
      ? 'Threat overlay on: pink tiles are where raiders can strike next.'
      : 'Threat overlay off.');
    sfx.select();
  }
}

function clickTile(tile) {
  if (showHelp) { showHelp = false; return; }
  if (battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'campaign') {
    nextOrRestart();
    return;
  }
  if (battle.phase !== 'player' || anim || !tile) return;
  const unit = activeUnit(battle);
  const occupant = unitAt(battle, tile.x, tile.y);
  battle.cursor = { ...tile };
  if (battle.mode === 'ability' && occupant && playerAbility(occupant)) return;
  if (occupant && occupant.side === 'enemy' && playerAttack(occupant)) return;
  if (battle.mode === 'move' && playerMoveTo(tile)) return;
  if (occupant && occupant.id === unit.id && battle.mode === 'move') {
    battle.mode = 'attack';
    announce(`${unit.name} holds position. Attack, ★ ability, or Wait.`);
    sfx.select();
    return;
  }
  if (occupant) {
    const def = classOf(occupant);
    announce(`${occupant.name} — ${def.name}: HP ${occupant.hp}/${occupant.maxHp}, `
      + `move ${def.move}, range ${def.minRange}–${def.maxRange}, DMG ${def.dmg}. ${def.ability.name}: ${def.ability.text}`);
  }
}

function nextOrRestart() {
  if (battle.phase === 'won') {
    const carry = battle.units.filter((u) => u.side === 'player')
      .map((u) => ({ hp: u.alive ? u.hp : 8, cooldown: u.cooldown }));
    carry.score = battle.score;
    carry.kills = battle.kills;
    battle = newBattle(battle.mapIndex + 1, seed, carry);
    addLog(battle, `${battle.map.name} — ${battle.map.objective}`);
    battle.banner = { text: battle.map.name.split('·')[1]?.trim() ?? battle.map.name,
      sub: battle.map.objective, t: 0 };
  } else {
    battle = newBattle(0, seed, null);
    addLog(battle, 'A new campaign: hold the Broken Causeway.');
  }
  endBonusPaid = false;
  mapBonus = 0;
  anim = null;
  enemyStep = null;
  if (battle.phase === 'enemy') enemyTimer = 0.8;
  announce(battle.message);
  sfx.turn();
}

// ---- enemy choreography -------------------------------------------------

function enemyTick(dt) {
  if (battle.phase !== 'enemy' || anim) return;
  enemyTimer -= dt;
  if (enemyTimer > 0) return;
  const unit = activeUnit(battle);
  if (!unit || unit.side !== 'enemy') return;
  if (!enemyStep) {
    enemyStep = planEnemyTurn(battle, unit);
    const reachable = reachableTiles(battle, unit);
    const dest = enemyStep.moveTo;
    const path = reachable.has(key(dest.x, dest.y)) ? pathTo(reachable, dest.x, dest.y) : [{ x: unit.x, y: unit.y }];
    unit.face = dest.x >= unit.x ? 1 : -1;
    unit.x = dest.x; unit.y = dest.y;
    announce(`${unit.name} advances…`);
    animateMove(unit, path, () => { enemyTimer = 0.38; });
    if (!anim) enemyTimer = 0.38;
    return;
  }
  const plan = enemyStep;
  enemyStep = null;
  const before = aliveEnemyIds();
  const target = plan.targetId ? unitById(battle, plan.targetId) : null;
  if (plan.action === 'attack' && target && target.alive
      && attackTargets(unit).some((u) => u.id === target.id)) {
    sfx.swing();
    const result = resolveAttack(battle, unit, target);
    if (result.hit) sfx.hit(); else sfx.miss();
  } else if (plan.action === 'ability' && target && unit.cooldown === 0) {
    useAbility(battle, unit, target);
    if (classOf(unit).ability.id === 'tsunami') sfx.wave(); else sfx.hit();
  } else {
    addLog(battle, `${unit.name} holds its ground.`);
  }
  awardKills(before);
  enemyTimer = 0.55;
  endTurn(unit);
}

// ---- view model for the HUD ---------------------------------------------

function buildView() {
  const unit = activeUnit(battle);
  const view = { showThreat, cursorTile: battle.hover ?? battle.cursor };
  if (battle.phase === 'player' && unit && !anim) {
    view.reachable = currentReachable();
    const hoverTile = battle.hover ?? battle.cursor;
    if (view.reachable && hoverTile && view.reachable.has(key(hoverTile.x, hoverTile.y))) {
      view.path = pathTo(view.reachable, hoverTile.x, hoverTile.y);
      view.pathCost = view.reachable.get(key(hoverTile.x, hoverTile.y)).cost;
    }
    view.targetTiles = attackTargets(unit);
    if (battle.mode === 'ability') view.abilityTiles = abilityTargets(battle, unit);
    const hovered = hoverTile ? unitAt(battle, hoverTile.x, hoverTile.y) : null;
    if (hovered && hovered.side === 'enemy'
        && view.targetTiles.some((u) => u.id === hovered.id)) {
      view.forecast = forecastAttack(battle, unit, hovered);
    } else if (battle.mode === 'ability') {
      const ability = classOf(unit).ability;
      view.abilityInfo = `★ ${ability.name} — ${ability.text} `
        + (unit.cooldown ? `Ready in ${unit.cooldown} round(s).` : 'Click a purple target, Esc to cancel.');
    }
    if (showThreat) view.threatened = threatenedTiles(battle);
  }
  view.buttonEnabled = {
    attack: battle.phase === 'player' && !anim,
    ability: battle.phase === 'player' && !anim && unit && unit.cooldown === 0,
    wait: battle.phase === 'player' && !anim,
    undo: battle.phase === 'player' && !anim && !!battle.movedFrom && battle.mode !== 'move',
    threat: true,
  };
  return view;
}

// ---- input ----------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  battle.hover = tileFromPixel(point.x, point.y);
  if (battle.hover) battle.cursor = { ...battle.hover };
});

canvas.addEventListener('pointerdown', (event) => {
  unlockAudio();
  const point = canvasPoint(event);
  const button = buttonAt(point.x, point.y);
  if (button && battle.phase !== 'won' && battle.phase !== 'lost' && battle.phase !== 'campaign') {
    pressButton(button.id);
    return;
  }
  clickTile(tileFromPixel(point.x, point.y));
});

window.addEventListener('keydown', (event) => {
  unlockAudio();
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  if (k === 'h') { showHelp = !showHelp; return; }
  if (k === 'm') { announce(toggleMute() ? 'Sound off.' : 'Sound on.'); return; }
  if (showHelp) { showHelp = false; return; }
  if (battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'campaign') {
    if (k === 'enter' || k === ' ') nextOrRestart();
    return;
  }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    battle.cursor = {
      x: Math.max(0, Math.min(BOARD.cols - 1, battle.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD.rows - 1, battle.cursor.y + dy)),
    };
    battle.hover = { ...battle.cursor };
    return;
  }
  if (k === 'enter' || k === ' ') { clickTile({ ...battle.cursor }); return; }
  if (k === 'escape') {
    if (battle.mode !== 'move' && !battle.movedFrom) battle.mode = 'move';
    else if (battle.mode === 'ability') battle.mode = battle.movedFrom ? 'attack' : 'move';
    announce(battle.message);
    return;
  }
  if (k === '1') pressButton('attack');
  else if (k === '2') pressButton('ability');
  else if (k === '3' || k === 'e') pressButton('wait');
  else if (k === 't') pressButton('threat');
  else if (k === 'u') pressButton('undo');
  else if (k === 'r' && battle.phase === 'player') {
    battle = newBattle(battle.mapIndex, seed, null);
    endBonusPaid = false;
    announce('Map restarted.');
  }
});

// ---- staged screenshot scenes ----------------------------------------------
// Real game states, arranged mid-battle so each screenshot shows the
// grid, move/range overlays, turn order and forecast in one frame.

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
}

function stageShot(name) {
  if (name === 'cover') {
    battle = newBattle(0, seed, null);
    const [sari, bimo, laras, damar, intan] = battle.units.filter((u) => u.side === 'player');
    const foes = battle.units.filter((u) => u.side === 'enemy');
    place(sari, 8, 3, 24); place(bimo, 3, 2, 22); place(laras, 2, 5, 17);
    place(damar, 4, 5, 34); place(intan, 6, 6, 20);
    place(foes[0], 9, 3, 18);           // raider on reef rock: forecast shows the cover
    place(foes[1], 9, 2, 20); place(foes[2], 8, 4, 15);
    place(foes[3], 9, 5, 22); place(foes[4], 7, 6, 31); place(foes[5], 11, 6, 12);
    foes[4].shield = 0; damar.shield = 10;
    battle.round = 3; battle.score = 450; battle.kills = 2;
    battle.queue = battle.units.filter((u) => u.alive)
      .sort((a, b) => classOf(b).speed - classOf(a).speed).map((u) => u.id);
    battle.activeId = sari.id;
    battle.phase = 'player'; battle.mode = 'move';
    battle.cursor = { x: 9, y: 3 }; battle.hover = { x: 9, y: 3 };
    battle.log = [
      'Bimo hits Spitter Eel for 9 — 12/20 HP left.',
      'Damar wraps Sari in an Aegis Reef (shield 10).',
      'Brine Raider misses Intan (kelp forest cover −20%, 64% to hit).',
    ];
    announce('Sari the Tideblade: blue tiles are her move, the red raider is in range — forecast on the right.');
  } else if (name === 'ability') {
    battle = newBattle(1, seed, null);
    const [sari, bimo, laras, damar, intan] = battle.units.filter((u) => u.side === 'player');
    const foes = battle.units.filter((u) => u.side === 'enemy');
    place(sari, 5, 3, 21); place(bimo, 4, 1, 15); place(laras, 5, 5, 20);
    place(damar, 6, 4, 28); place(intan, 7, 6, 13);
    place(foes[0], 8, 3, 16); place(foes[1], 10, 2, 20); place(foes[2], 7, 3, 11);
    place(foes[3], 9, 4, 36); place(foes[4], 8, 6, 19); place(foes[5], 11, 6, 20);
    place(foes[6], 10, 7, 22);
    battle.round = 4; battle.score = 1250; battle.kills = 8;
    battle.queue = battle.units.filter((u) => u.alive)
      .sort((a, b) => classOf(b).speed - classOf(a).speed).map((u) => u.id);
    battle.activeId = laras.id;
    battle.phase = 'player'; battle.mode = 'ability';
    battle.cursor = { x: 6, y: 4 }; battle.hover = { x: 6, y: 4 };
    battle.log = [
      'Shell Brute hits Damar for 9 — 28/40 HP left.',
      'Intan shoves Fog Mask 2 tiles into a crash for 12.',
      'The shrine heals Sari +4 HP.',
    ];
    announce('Laras the Mist Oracle: Mending Tide can reach the purple allies.');
  } else if (name === 'boss') {
    battle = newBattle(2, seed, null);
    const [sari, bimo, laras, damar, intan] = battle.units.filter((u) => u.side === 'player');
    const foes = battle.units.filter((u) => u.side === 'enemy');
    place(sari, 6, 3, 26); place(bimo, 7, 2, 19); place(laras, 4, 6, 16);
    place(damar, 6, 5, 33); place(intan, 7, 6, 18);
    place(foes[0], 8, 3, 57);           // the Leviathan, wounded
    place(foes[1], 8, 1, 38); place(foes[2], 9, 5, 14);
    place(foes[3], 11, 1, 20); place(foes[4], 8, 6, 17);
    place(foes[5], 11, 6, 9); place(foes[6], 10, 2, 24);
    damar.shield = 10;
    battle.round = 5; battle.score = 2400; battle.kills = 15;
    battle.queue = battle.units.filter((u) => u.alive)
      .sort((a, b) => classOf(b).speed - classOf(a).speed).map((u) => u.id);
    battle.activeId = bimo.id;
    battle.phase = 'player'; battle.mode = 'attack';
    battle.cursor = { x: 8, y: 3 }; battle.hover = { x: 8, y: 3 };
    showThreat = true;
    battle.log = [
      'The Ninth Wave crashes over 3 wardens!',
      'Sari hits Tide Leviathan for 8 — 57/78 HP left.',
      'Laras mends Damar for 12 HP.',
    ];
    announce('Bimo lines up a shot on the Tide Leviathan. Pink tiles: raider threat.');
  } else if (name === 'victory') {
    battle = newBattle(2, seed, null);
    const wardens = battle.units.filter((u) => u.side === 'player');
    place(wardens[0], 6, 3, 18); place(wardens[1], 5, 2, 12);
    place(wardens[2], 4, 6, 15); place(wardens[3], 6, 5, 24);
    place(wardens[4], 7, 6, 9);
    for (const foe of battle.units.filter((u) => u.side === 'enemy')) {
      foe.alive = false; foe.hp = 0;
    }
    battle.round = 7; battle.score = 3350; battle.kills = 20;
    battle.phase = 'campaign';
    mapBonus = 500 + 3 * 40 + 5 * 100;
    battle.score += mapBonus;
    endBonusPaid = true;
    battle.log = ['Sari hits Tide Leviathan for 10 and fells them!'];
    announce('Campaign complete — the Ninth Tide recedes.');
  }
  window.__game = battle;
}

if (shot) stageShot(shot);

// ---- main loop ---------------------------------------------------------------

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  battle.time += dt;
  frames++;

  if (anim) {
    anim.t += dt * 4.2;
    const path = anim.path;
    const segment = Math.min(path.length - 2, Math.floor(anim.t));
    const frac = Math.min(1, anim.t - segment);
    const from = path[segment], to = path[segment + 1];
    anim.unit.px = from.x + (to.x - from.x) * frac;
    anim.unit.py = from.y + (to.y - from.y) * frac;
    if (anim.t >= path.length - 1) {
      anim.unit.px = anim.unit.x;
      anim.unit.py = anim.unit.y;
      const done = anim.done;
      anim = null;
      done();
    }
  } else if (!shot) {
    enemyTick(dt);
  }

  for (const unit of battle.units) {
    unit.flash = Math.max(0, unit.flash - dt * 3);
    unit.lunge = Math.max(0, unit.lunge - dt * 4);
    if (!anim || anim.unit !== unit) { unit.px = unit.x; unit.py = unit.y; }
  }
  battle.floaters = battle.floaters.filter((f) => (f.t += dt) < f.life);
  battle.particles = battle.particles.filter((p) => {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.4 * dt;
    return p.t < p.life;
  });
  if (battle.banner) {
    battle.banner.t += dt;
    if (battle.banner.t > 2.1) battle.banner = null;
  }
  battle.shake = Math.max(0, battle.shake - dt * 2.2);

  ctx.save();
  if (battle.shake > 0) {
    ctx.translate((Math.random() - 0.5) * battle.shake * 10,
      (Math.random() - 0.5) * battle.shake * 8);
  }
  drawBackdrop(ctx, battle);
  drawTopBar(ctx, battle);
  const view = buildView();
  drawBoard(ctx, battle, view);
  drawUnits(ctx, battle);
  drawEffects(ctx, battle);
  drawSidePanel(ctx, battle, view);
  drawBottomBar(ctx, battle);
  drawBanner(ctx, battle);
  if (battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'campaign') {
    drawEndScreen(ctx, battle, { mapBonus });
  }
  if (showHelp) drawHelp(ctx);
  ctx.restore();

  if (shot && frames === 26) window.__shotReady = true;
  requestAnimationFrame(tick);
}

window.__game = battle;
window.__api = {
  clickTile, pressButton, nextOrRestart,
  reachable: () => [...(currentReachable()?.values() ?? [])],
  targets: () => attackTargets(activeUnit(battle)).map((u) => ({ id: u.id, x: u.x, y: u.y, hp: u.hp })),
  abilityTargets: () => abilityTargets(battle, activeUnit(battle)).map((u) => ({ id: u.id, x: u.x, y: u.y })),
  get battle() { return battle; },
  get muted() { return isMuted(); },
  manhattan, attackRangeOf,
};
Object.defineProperty(window, '__game', { get: () => battle });
announce(battle.message);
requestAnimationFrame(tick);
