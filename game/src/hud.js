// The frame around the battlefield: title bar with map, round and score,
// the right-hand panel (active unit card, the visible turn order, the
// damage forecast, action buttons), the battle log, banners, the help
// overlay and the win / lose screens. Buttons report their rectangles
// so main.js can route clicks without knowing the layout.

import { MAPS, PANEL, TERRAIN } from './config.js';
import { roundRect } from './render.js';
import { activeUnit, classOf, livingSide, unitById } from './world.js';

export const BUTTONS = [
  { id: 'attack', label: '⚔ Attack', x: PANEL.x, y: 512, w: 118, h: 46 },
  { id: 'ability', label: '★ Ability', x: PANEL.x + 127, y: 512, w: 118, h: 46 },
  { id: 'wait', label: '⏳ Wait', x: PANEL.x + 254, y: 512, w: 118, h: 46 },
  { id: 'undo', label: '↩ Undo move', x: PANEL.x, y: 566, w: 181, h: 38 },
  { id: 'threat', label: '👁 Threat', x: PANEL.x + 191, y: 566, w: 181, h: 38 },
];

export function buttonAt(px, py) {
  return BUTTONS.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) ?? null;
}

function panelBox(ctx, x, y, w, h, fill = 'rgba(6,32,54,0.88)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 14, weight = 600, color = '#eaf6ff', align = 'left' } = {}) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, lineHeight, style = {}) {
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    ctx.font = `${style.weight ?? 600} ${style.size ?? 14}px system-ui, sans-serif`;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, style);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, style);
  return yy + lineHeight;
}

export function drawTopBar(ctx, battle) {
  panelBox(ctx, 16, 10, 1248, 54, 'rgba(5,26,46,0.92)');
  text(ctx, '🌊 REEFWARDENS: THE NINTH TIDE', 32, 30, { size: 21, weight: 900, color: '#ffe9a8' });
  text(ctx, 'turn-based tactics · 3 maps · 6 classes · cover, flanking, forecasts, enemy AI',
    32, 51, { size: 12.5, color: '#a8d8f0' });
  const wardens = livingSide(battle, 'player').length;
  const raiders = livingSide(battle, 'enemy').length;
  text(ctx, battle.map.name, 700, 30, { size: 16, weight: 800, align: 'center' });
  text(ctx, `Round ${battle.round}   ·   Wardens ${wardens} ⚔ Raiders ${raiders}   ·   Score ${battle.score}   ·   Kills ${battle.kills}`,
    700, 51, { size: 13, color: '#cfeaff', align: 'center' });
  // Campaign pips.
  MAPS.forEach((map, i) => {
    const x = 1150 + i * 34;
    ctx.beginPath();
    ctx.arc(x, 37, 12, 0, Math.PI * 2);
    ctx.fillStyle = i < battle.mapIndex ? '#51e07a' : i === battle.mapIndex ? '#ffe45e' : '#33506e';
    ctx.fill();
    text(ctx, String(i + 1), x, 37.5, { size: 13, weight: 900, color: '#083344', align: 'center' });
  });
}

export function drawSidePanel(ctx, battle, view) {
  const unit = activeUnit(battle);
  drawActiveCard(ctx, battle, unit);
  drawTurnOrder(ctx, battle);
  drawForecast(ctx, battle, view);
  drawButtons(ctx, battle, view);
}

function drawActiveCard(ctx, battle, unit) {
  panelBox(ctx, PANEL.x, 74, PANEL.w, 96);
  if (!unit) return;
  const def = classOf(unit);
  ctx.fillStyle = def.color;
  ctx.beginPath(); ctx.arc(PANEL.x + 30, 106, 17, 0, Math.PI * 2); ctx.fill();
  text(ctx, unit.side === 'player' ? '◆' : '▲', PANEL.x + 30, 107,
    { size: 17, weight: 900, color: def.dark, align: 'center' });
  text(ctx, `${unit.name} — ${def.name}`, PANEL.x + 56, 94, { size: 18, weight: 900 });
  text(ctx, def.role, PANEL.x + 56, 114, { size: 12.5, color: '#a8d8f0' });
  // HP bar with numbers.
  const bx = PANEL.x + 56, bw = PANEL.w - 72;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, bx, 124, bw, 13, 6); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#51e07a' : frac > 0.25 ? '#ffc94d' : '#ff5a5a';
  if (frac > 0) { roundRect(ctx, bx, 124, bw * frac, 13, 6); ctx.fill(); }
  text(ctx, `HP ${unit.hp}/${unit.maxHp}${unit.shield ? `  +shield ${unit.shield}` : ''}${unit.poison ? '  ☠ poisoned' : ''}`,
    bx + bw / 2, 130.5, { size: 12, weight: 800, color: '#06263f', align: 'center' });
  const range = def.minRange === def.maxRange ? `${def.maxRange}` : `${def.minRange}–${def.maxRange}`;
  text(ctx, `Move ${def.move} · Range ${range} · DMG ${def.dmg} · Hit ${def.hit}% · Speed ${def.speed}`,
    PANEL.x + 16, 147, { size: 13, weight: 700, color: '#ffe9a8' });
  text(ctx, `★ ${def.ability.name}${unit.cooldown ? ` — ready in ${unit.cooldown} round(s)` : ' — READY (key 2)'}`,
    PANEL.x + 16, 163, { size: 13, weight: 800,
      color: unit.cooldown ? '#8fb8d8' : '#ffe45e' });
}

// The turn order: every living unit in speed order, active one lit,
// acted ones dimmed with a tick. This is the queue advanceTurn walks.
function drawTurnOrder(ctx, battle) {
  panelBox(ctx, PANEL.x, 178, PANEL.w, 168);
  text(ctx, 'TURN ORDER  (fastest first)', PANEL.x + 14, 193, { size: 13, weight: 900, color: '#8fd8ff' });
  text(ctx, `Round ${battle.round}`, PANEL.x + PANEL.w - 14, 193,
    { size: 13, weight: 800, color: '#ffe9a8', align: 'right' });
  const chipW = (PANEL.w - 36) / 2, chipH = 23;
  battle.queue.forEach((id, i) => {
    const unit = unitById(battle, id);
    if (!unit) return;
    const x = PANEL.x + 12 + (i % 2) * (chipW + 12);
    const y = 206 + Math.floor(i / 2) * (chipH + 3);
    const active = id === battle.activeId;
    ctx.fillStyle = !unit.alive ? 'rgba(255,255,255,0.05)'
      : active ? '#ffe45e'
      : unit.side === 'player' ? 'rgba(56,182,255,0.30)' : 'rgba(255,90,90,0.30)';
    roundRect(ctx, x, y, chipW, chipH, 7);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      roundRect(ctx, x, y, chipW, chipH, 7); ctx.stroke();
    }
    const def = classOf(unit);
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(x + 13, y + chipH / 2, 7, 0, Math.PI * 2); ctx.fill();
    const label = unit.side === 'player' ? unit.name : def.name.replace('Brine ','').replace('Shell ','').replace('Spitter ','').replace('Tide ','');
    text(ctx, `${i + 1}. ${label}`, x + 25, y + chipH / 2 + 0.5, {
      size: 12.5, weight: active ? 900 : 700,
      color: active ? '#083344' : unit.acted || !unit.alive ? '#7d99b5' : '#eaf6ff',
    });
    text(ctx, !unit.alive ? '✕' : unit.acted ? '✓' : `${unit.hp} HP`, x + chipW - 8, y + chipH / 2 + 0.5, {
      size: 12, weight: 800, align: 'right',
      color: active ? '#083344' : '#cfeaff',
    });
  });
}

// The forecast: exactly what will happen if the player clicks, and why
// it might miss. With no target hovered it shows the objective instead.
function drawForecast(ctx, battle, view) {
  panelBox(ctx, PANEL.x, 354, PANEL.w, 150, 'rgba(40,16,44,0.90)');
  const f = view.forecast;
  if (f) {
    const attacker = unitById(battle, f.attackerId);
    const defender = unitById(battle, f.defenderId);
    text(ctx, '⚔ DAMAGE FORECAST', PANEL.x + 14, 370, { size: 13, weight: 900, color: '#ffb3c8' });
    text(ctx, `${attacker.name} attacks ${defender.name} (${classOf(defender).name})`,
      PANEL.x + 14, 392, { size: 15.5, weight: 800 });
    text(ctx, `${f.dmg}`, PANEL.x + 40, 428, { size: 38, weight: 900, color: '#ffe45e', align: 'center' });
    text(ctx, 'damage', PANEL.x + 40, 452, { size: 12, color: '#cfeaff', align: 'center' });
    text(ctx, `${f.hit}%`, PANEL.x + 128, 428, { size: 30, weight: 900, color: f.hit >= 75 ? '#51e07a' : '#ffc94d', align: 'center' });
    text(ctx, 'to hit', PANEL.x + 128, 452, { size: 12, color: '#cfeaff', align: 'center' });
    text(ctx, `crit ${f.critChance}% = ${f.critDmg}`, PANEL.x + 222, 420, { size: 14, weight: 700, align: 'center' });
    text(ctx, f.kills ? '☠ LETHAL' : `leaves ${Math.max(0, defender.hp - f.dmg)} HP`,
      PANEL.x + 222, 442, { size: 14, weight: 900, color: f.kills ? '#ff5a5a' : '#cfeaff', align: 'center' });
    text(ctx, f.counter ? `counter −${f.counter}` : 'no counter',
      PANEL.x + 322, 420, { size: 14, weight: 700, color: f.counter ? '#ffc9a3' : '#8fb8d8', align: 'center' });
    text(ctx, `target HP ${defender.hp}/${defender.maxHp}`, PANEL.x + 322, 442,
      { size: 12.5, color: '#cfeaff', align: 'center' });
    const why = f.reasons.length ? f.reasons.join(' · ') : 'clean shot, no cover';
    wrap(ctx, `Why: ${why}. Click to strike, Esc to cancel.`,
      PANEL.x + 14, 476, PANEL.w - 28, 18, { size: 13, color: '#ffe9a8' });
    return;
  }
  if (view.abilityInfo) {
    text(ctx, '★ ABILITY', PANEL.x + 14, 370, { size: 13, weight: 900, color: '#d8b3ff' });
    wrap(ctx, view.abilityInfo, PANEL.x + 14, 394, PANEL.w - 28, 20, { size: 14.5 });
    return;
  }
  text(ctx, '🎯 OBJECTIVE', PANEL.x + 14, 370, { size: 13, weight: 900, color: '#8fd8ff' });
  let y = wrap(ctx, battle.map.objective, PANEL.x + 14, 392, PANEL.w - 28, 19, { size: 14 });
  const tile = view.cursorTile;
  if (tile) {
    const terrain = TERRAIN[battle.tiles[tile.y][tile.x]];
    y = wrap(ctx, `Tile ${tile.x + 1},${tile.y + 1}: ${terrain.name}`
      + `${terrain.note ? ` — ${terrain.note}` : ''}.`,
    PANEL.x + 14, y + 4, PANEL.w - 28, 19, { size: 13, color: '#ffe9a8' });
  }
  wrap(ctx, battle.message, PANEL.x + 14, Math.min(y + 4, 486), PANEL.w - 28, 19,
    { size: 13.5, color: '#cfeaff' });
}

function drawButtons(ctx, battle, view) {
  for (const button of BUTTONS) {
    const enabled = view.buttonEnabled?.[button.id] ?? false;
    const chosen = (button.id === 'attack' && battle.mode === 'attack')
      || (button.id === 'ability' && battle.mode === 'ability')
      || (button.id === 'threat' && view.showThreat);
    ctx.fillStyle = chosen ? '#ffe45e' : enabled ? 'rgba(30,110,160,0.95)' : 'rgba(40,60,84,0.65)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 10);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#ffffff' : 'rgba(140,220,255,0.4)';
    ctx.lineWidth = chosen ? 2.5 : 1.5;
    roundRect(ctx, button.x, button.y, button.w, button.h, 10);
    ctx.stroke();
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1, {
      size: button.h > 40 ? 16 : 14, weight: 800, align: 'center',
      color: chosen ? '#083344' : enabled ? '#ffffff' : '#7d99b5',
    });
  }
}

export function drawBottomBar(ctx, battle) {
  panelBox(ctx, 16, 642, 848, 68, 'rgba(5,26,46,0.92)');
  text(ctx, 'LOG', 30, 656, { size: 11, weight: 900, color: '#8fd8ff' });
  battle.log.slice(0, 3).forEach((line, i) => {
    text(ctx, line, 66, 656 + i * 19, { size: 13.5, color: i === 0 ? '#ffffff' : '#a8c8e0' });
  });
  panelBox(ctx, PANEL.x, 612, PANEL.w, 98, 'rgba(5,26,46,0.92)');
  const lines = [
    'Mouse: click blue tile to move, red foe to strike',
    'Keys: WASD/arrows cursor · Enter confirm · Esc cancel',
    '1 Attack · 2 Ability · 3 Wait · T threat · H help · M mute',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, PANEL.x + 14, 634 + i * 24, { size: 13, color: '#cfeaff' });
  });
}

export function drawBanner(ctx, battle) {
  if (!battle.banner) return;
  const t = battle.banner.t;
  const alpha = t < 0.25 ? t / 0.25 : t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.5) : 1;
  ctx.globalAlpha = alpha;
  panelBox(ctx, 264, 300, 400, 92, 'rgba(5,26,46,0.94)');
  text(ctx, battle.banner.text, 464, 334, { size: 34, weight: 900, color: '#ffe45e', align: 'center' });
  text(ctx, battle.banner.sub, 464, 366, { size: 14.5, color: '#cfeaff', align: 'center' });
  ctx.globalAlpha = 1;
}

export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(3,16,30,0.82)';
  ctx.fillRect(0, 0, 1280, 720);
  panelBox(ctx, 290, 84, 700, 552, 'rgba(6,32,54,0.97)');
  text(ctx, 'HOW TO PLAY — REEFWARDENS', 640, 122, { size: 26, weight: 900, color: '#ffe9a8', align: 'center' });
  const lines = [
    'Units act one at a time in the TURN ORDER (fastest first).',
    'On a warden turn: click a blue tile to move, then click a red',
    'enemy to attack — or press ★ Ability, or Wait. Esc cancels.',
    '',
    'Terrain matters: kelp −20% and reef rock −30% to be hit,',
    'coral spires are high ground (+2 damage, +1 range), shallows',
    'cost 2 move, shrines heal 4 HP a round, basalt blocks shots.',
    'Attack from behind or surround a foe for flank damage; the',
    'forecast always shows damage, hit %, crit and the counter,',
    'and a miss tells you exactly why it missed.',
    '',
    'Each class has an ability on a cooldown (★ when ready):',
    'Whirlpool Cut, Piercing Arrow, Mending Tide, Aegis Reef,',
    'Gust Shove. Raiders use theirs too — hooks, venom, fog,',
    'and on Map 3 the Leviathan\'s Ninth Wave.',
    '',
    'Clear 3 maps to win the campaign. Score: kills, map clears,',
    'fast rounds and wardens left standing. H closes this help.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, 162 + i * 26, { size: 16.5, color: '#eaf6ff', align: 'center' });
  });
}

export function drawEndScreen(ctx, battle, stats) {
  const won = battle.phase === 'won' || battle.phase === 'campaign';
  ctx.fillStyle = 'rgba(3,16,30,0.66)';
  ctx.fillRect(0, 0, 1280, 720);
  panelBox(ctx, 340, 150, 600, 400, 'rgba(6,32,54,0.97)');
  const title = battle.phase === 'campaign' ? '🏆 THE NINTH TIDE RECEDES'
    : won ? '⚔ MAP CLEARED!' : '🌊 THE REEF FALLS';
  text(ctx, title, 640, 212, { size: 34, weight: 900, color: won ? '#ffe45e' : '#ff8fab', align: 'center' });
  const sub = battle.phase === 'campaign'
    ? 'The Leviathan is slain and the causeway is safe. Campaign complete!'
    : won ? `${battle.map.name} is yours. The wardens press on, wounds and all.`
    : 'Every warden has fallen. The tide takes the causeway — for now.';
  wrap(ctx, sub, 640, 252, 520, 22, { size: 16, color: '#cfeaff', align: 'center' });
  const rows = [
    ['Score', battle.score],
    ['Raiders defeated', battle.kills],
    ['Rounds this map', battle.round],
    ['Wardens standing', `${livingSide(battle, 'player').length} / 5`],
    ['Map bonus', stats.mapBonus],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 470, 322 + i * 34, { size: 17, color: '#a8d8f0' });
    text(ctx, String(value), 810, 322 + i * 34, { size: 17, weight: 900, align: 'right' });
  });
  const button = won && battle.phase !== 'campaign' ? '▶  Next map (Enter)' : '↻  Play again (Enter)';
  ctx.fillStyle = '#ffe45e';
  roundRect(ctx, 490, 478, 300, 50, 12);
  ctx.fill();
  text(ctx, button, 640, 503, { size: 18, weight: 900, color: '#083344', align: 'center' });
}
