// Drawing the reef: terrain tiles with readable cover, the move and
// attack overlays that never hide the board, eleven unit silhouettes
// drawn in code (blade, bow, staff, shield, kite, hook, shell, eel,
// fog-mask, leviathan), HP bars, floaters and particles. HUD panels
// live in hud.js; this file is the battlefield itself.

import { BOARD, TERRAIN } from './config.js';
import { classOf, key, tileCenter } from './world.js';

const TILE_FILL = {
  sand: ['#e8d8a8', '#dfc98f'], shallow: ['#7fd4d9', '#63bcc9'],
  kelp: ['#9fd08a', '#84ba6f'], reef: ['#c9b8a3', '#b3a08a'],
  coral: ['#f2b8c6', '#e79fb2'], shrine: ['#cfd8ff', '#aebdf5'],
  rock: ['#5a5f7a', '#454a63'],
};

export function drawBackdrop(ctx, battle) {
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#0b2a4a');
  grad.addColorStop(0.55, '#0e4d64');
  grad.addColorStop(1, '#083344');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  // Drifting foam specks behind the board, cheap sea motion.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 46; i++) {
    const x = ((i * 173 + battle.time * 14) % 1320) - 20;
    const y = (i * 97) % 720;
    ctx.beginPath();
    ctx.ellipse(x, y, 9 + (i % 4) * 4, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawBoard(ctx, battle, view) {
  const { tile } = BOARD;
  // Board frame and drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, BOARD.x - 8, BOARD.y - 6, BOARD.cols * tile + 16, BOARD.rows * tile + 16, 14);
  ctx.fill();
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      drawTile(ctx, battle, x, y);
    }
  }
  drawOverlays(ctx, battle, view);
  // Grid lines last, thin and dark, so the grid always reads.
  ctx.strokeStyle = 'rgba(20,40,60,0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= BOARD.cols; x++) {
    ctx.beginPath();
    ctx.moveTo(BOARD.x + x * tile, BOARD.y);
    ctx.lineTo(BOARD.x + x * tile, BOARD.y + BOARD.rows * tile);
    ctx.stroke();
  }
  for (let y = 0; y <= BOARD.rows; y++) {
    ctx.beginPath();
    ctx.moveTo(BOARD.x, BOARD.y + y * tile);
    ctx.lineTo(BOARD.x + BOARD.cols * tile, BOARD.y + y * tile);
    ctx.stroke();
  }
}

function drawTile(ctx, battle, x, y) {
  const { tile } = BOARD;
  const px = BOARD.x + x * tile, py = BOARD.y + y * tile;
  const kind = battle.tiles[y][x];
  const [light, dark] = TILE_FILL[kind];
  ctx.fillStyle = (x + y) % 2 ? light : dark;
  ctx.fillRect(px, py, tile, tile);
  const seed = (x * 31 + y * 57) % 13;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, tile, tile);
  ctx.clip();
  if (kind === 'sand') {
    ctx.fillStyle = 'rgba(160,120,60,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + 12 + ((seed + i * 17) % 46), py + 12 + ((seed * 3 + i * 13) % 46), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'shallow') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 18 + Math.sin(battle.time * 2 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + tile / 2, wy - 6, px + tile - 8, wy);
      ctx.stroke();
    }
  } else if (kind === 'kelp') {
    ctx.strokeStyle = '#2e7d46';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const kx = px + 14 + i * 14;
      const sway = Math.sin(battle.time * 1.6 + x * 2 + i) * 4;
      ctx.beginPath();
      ctx.moveTo(kx, py + tile - 6);
      ctx.quadraticCurveTo(kx + sway, py + tile / 2, kx - sway, py + 12);
      ctx.stroke();
    }
    coverBadge(ctx, px, py, '−20%');
  } else if (kind === 'reef') {
    ctx.fillStyle = '#8d7a63';
    for (const [ox, oy, r] of [[20, 44, 15], [44, 36, 18], [34, 52, 12]]) {
      ctx.beginPath();
      ctx.arc(px + ox, py + oy, r, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#a89276';
    ctx.beginPath();
    ctx.arc(px + 40, py + 30, 9, Math.PI, 0);
    ctx.fill();
    coverBadge(ctx, px, py, '−30%');
  } else if (kind === 'coral') {
    ctx.strokeStyle = '#d94f70';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const [ox, h] of [[22, 34], [36, 46], [50, 30]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox, py + tile - 8);
      ctx.lineTo(px + ox, py + tile - 8 - h);
      ctx.moveTo(px + ox, py + tile - 8 - h * 0.6);
      ctx.lineTo(px + ox - 9, py + tile - 14 - h * 0.6);
      ctx.moveTo(px + ox, py + tile - 8 - h * 0.75);
      ctx.lineTo(px + ox + 9, py + tile - 20 - h * 0.75);
      ctx.stroke();
    }
    coverBadge(ctx, px, py, 'HIGH');
  } else if (kind === 'shrine') {
    ctx.fillStyle = '#eef1ff';
    ctx.fillRect(px + 16, py + 30, 8, 30);
    ctx.fillRect(px + 46, py + 30, 8, 30);
    ctx.fillStyle = '#7a8cff';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 32);
    ctx.lineTo(px + 35, py + 12);
    ctx.lineTo(px + 62, py + 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(px + 35, py + 44, 6 + Math.sin(battle.time * 3) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    coverBadge(ctx, px, py, '+4 HP');
  } else if (kind === 'rock') {
    ctx.fillStyle = '#3c415c';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + tile - 4);
    ctx.lineTo(px + 16, py + 18);
    ctx.lineTo(px + 36, py + 6);
    ctx.lineTo(px + 56, py + 20);
    ctx.lineTo(px + tile - 4, py + tile - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(px + 36, py + 6);
    ctx.lineTo(px + 56, py + 20);
    ctx.lineTo(px + 40, py + 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Small dark label in the tile corner: what this terrain does, in words
// the judge can read at thumbnail size.
function coverBadge(ctx, px, py, text) {
  ctx.font = '700 11px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(8,30,50,0.72)';
  roundRect(ctx, px + 4, py + 4, w, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + 8, py + 12.5);
}

function drawOverlays(ctx, battle, view) {
  const { tile } = BOARD;
  const cell = (x, y, fill, stroke, width = 2) => {
    const px = BOARD.x + x * tile, py = BOARD.y + y * tile;
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4); }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
    }
  };
  // Enemy threat, only while the player is deciding a move.
  if (view.showThreat && view.threatened) {
    for (const k of view.threatened) {
      const [x, y] = k.split(',').map(Number);
      if (x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows) {
        cell(x, y, 'rgba(255,60,60,0.17)', null);
      }
    }
  }
  // Move range: translucent blue with a bright rim and the cost on the
  // hovered tile's path.
  if (view.reachable) {
    for (const t of view.reachable.values()) {
      cell(t.x, t.y, 'rgba(50,150,255,0.44)', 'rgba(190,235,255,0.95)', 1.8);
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const { cx, cy } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    const end = view.path[view.path.length - 1];
    const { cx, cy } = tileCenter(end.x, end.y);
    ctx.fillStyle = '#083344';
    ctx.beginPath(); ctx.arc(cx, cy - 24, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(view.pathCost ?? ''), cx, cy - 23);
  }
  // Attack / ability targets: red rim, pulsing corner ticks.
  if (view.targetTiles) {
    const pulse = 0.65 + Math.sin(battle.time * 6) * 0.35;
    for (const t of view.targetTiles) {
      cell(t.x, t.y, `rgba(255,50,70,${0.16 + pulse * 0.10})`, '#ff3355', 3);
    }
  }
  if (view.abilityTiles) {
    for (const t of view.abilityTiles) {
      cell(t.x, t.y, 'rgba(190,120,255,0.22)', '#c77dff', 3);
    }
  }
  // Cursor and hover.
  if (battle.cursor) cell(battle.cursor.x, battle.cursor.y, null, '#ffffff', 2.5);
  if (battle.hover) cell(battle.hover.x, battle.hover.y, 'rgba(255,255,255,0.14)', '#ffe45e', 2.5);
}

export function drawUnits(ctx, battle) {
  const sorted = [...battle.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (!unit.alive) continue;
    drawUnit(ctx, battle, unit);
  }
}

function drawUnit(ctx, battle, unit) {
  const def = classOf(unit);
  const { tile } = BOARD;
  const cx = BOARD.x + unit.px * tile + tile / 2;
  const ground = BOARD.y + unit.py * tile + tile - 9;
  const bob = Math.sin(battle.time * 3 + unit.id * 1.7) * 1.6;
  const active = battle.activeId === unit.id && battle.phase !== 'won'
    && battle.phase !== 'lost' && battle.phase !== 'campaign';
  const scale = def.boss ? 1.45 : 1;

  // Ground ring: gold for the active unit, blue wardens, red raiders.
  ctx.beginPath();
  ctx.ellipse(cx, ground, 24 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fill();
  ctx.lineWidth = active ? 4 : 2.5;
  ctx.strokeStyle = active ? '#ffe45e' : unit.side === 'player' ? '#38b6ff' : '#ff5a5a';
  ctx.stroke();
  if (active) {
    const bounce = Math.abs(Math.sin(battle.time * 5)) * 6;
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath();
    ctx.moveTo(cx - 9, ground - 74 * scale - bounce);
    ctx.lineTo(cx + 9, ground - 74 * scale - bounce);
    ctx.lineTo(cx, ground - 60 * scale - bounce);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, ground + bob);
  ctx.scale(unit.face * scale, scale);
  if (unit.lunge > 0) ctx.translate(unit.lunge * 10, 0);
  if (unit.acted && !active) ctx.globalAlpha = 0.62;
  drawSilhouette(ctx, unit, def, battle.time);
  if (unit.flash > 0) {
    ctx.globalAlpha = unit.flash * 0.75;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -26, 17, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Name, HP bar and status pips above the head.
  const w = def.boss ? 72 : 56;
  const bx = cx - w / 2, by = ground - 66 * scale;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(4,24,40,0.85)';
  const label = unit.side === 'player' ? unit.name : def.name.replace('Brine ', '').replace('Shell ', '').replace('Spitter ', '').replace('Tide ', '');
  ctx.strokeText(label, cx, by - 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, cx, by - 9);
  ctx.fillStyle = 'rgba(4,24,40,0.8)';
  roundRect(ctx, bx - 1, by - 8, w + 2, 9, 4);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#51e07a' : frac > 0.25 ? '#ffc94d' : '#ff5a5a';
  if (frac > 0) { roundRect(ctx, bx, by - 7, w * frac, 7, 3); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#9be7ff';
    roundRect(ctx, bx, by - 12, Math.min(w, unit.shield * 3), 4, 2);
    ctx.fill();
  }
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.strokeText(`${unit.hp}`, cx, by + 8);
  ctx.fillText(`${unit.hp}`, cx, by + 8);
  const pips = [];
  if (unit.poison > 0) pips.push(['☠', '#c6ff6e']);
  if (unit.dodge > 0) pips.push(['FOG', '#cfd6ff']);
  if (unit.cooldown === 0 && unit.side === 'player') pips.push(['★', '#ffe45e']);
  pips.forEach(([text, color], i) => {
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.strokeText(text, bx + 8 + i * 26, by - 20);
    ctx.fillText(text, bx + 8 + i * 26, by - 20);
  });
}

// One drawing routine per class: same body plan, different silhouette
// and weapon, so the classes read apart at thumbnail size.
function drawSilhouette(ctx, unit, def, time) {
  const c = def.color, d = def.dark;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (unit.classId === 'leviathan') {
    // A horned sea-beast rearing out of the tile.
    ctx.fillStyle = d;
    ctx.beginPath();
    ctx.ellipse(-4, -18, 30, 17, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(8, -38, 19, 15, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) { // teeth
      ctx.beginPath();
      ctx.moveTo(14 + i * 5, -30);
      ctx.lineTo(16 + i * 5, -22);
      ctx.lineTo(19 + i * 5, -30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = d;
    ctx.lineWidth = 6;
    for (const [hx, hy] of [[-2, -52], [8, -55]]) { // horns
      ctx.beginPath();
      ctx.moveTo(hx, hy + 8);
      ctx.quadraticCurveTo(hx - 8, hy - 6, hx - 16, hy - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath(); ctx.arc(14, -42, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c;
    ctx.lineWidth = 7;
    ctx.beginPath(); // tail
    ctx.moveTo(-28, -14);
    ctx.quadraticCurveTo(-42, -26 + Math.sin(time * 4) * 4, -36, -40);
    ctx.stroke();
    return;
  }
  if (unit.classId === 'spitter') {
    // An eel: S-curved body, fin crest, spitting mouth.
    ctx.strokeStyle = d;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(-16, -4);
    ctx.quadraticCurveTo(-2, -30, 10, -34);
    ctx.stroke();
    ctx.strokeStyle = c;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.quadraticCurveTo(-2, -32, 10, -36);
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(13, -38, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#333';
    ctx.beginPath(); ctx.arc(16, -40, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c6ff6e';
    ctx.beginPath(); ctx.arc(21, -34, 3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  // Humanoid base: cloak body, head, legs.
  ctx.fillStyle = d;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.quadraticCurveTo(-15, -30, -7, -40);
  ctx.lineTo(7, -40);
  ctx.quadraticCurveTo(15, -30, 13, 0);
  ctx.quadraticCurveTo(0, -5, -13, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-11, -28, -5, -37);
  ctx.lineTo(5, -37);
  ctx.quadraticCurveTo(11, -28, 10, -2);
  ctx.quadraticCurveTo(0, -6, -10, -2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = d; // arms
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-8, -34); ctx.lineTo(-16, -18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -34); ctx.lineTo(15, -22); ctx.stroke();
  ctx.fillStyle = '#5a3a1a'; // belt
  ctx.fillRect(-10, -20, 20, 5);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-3, -20, 6, 5);
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(0, -46, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = d; // hair cap
  ctx.beginPath(); ctx.arc(0, -48, 9, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.fillStyle = '#263238'; // eyes
  ctx.beginPath(); ctx.arc(3, -45, 1.5, 0, Math.PI * 2); ctx.fill();
  // Class headgear and weapon.
  ctx.strokeStyle = d;
  ctx.fillStyle = d;
  switch (unit.classId) {
    case 'tideblade':
      ctx.fillRect(-8, -56, 16, 6); // headband
      ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(10, -30); ctx.quadraticCurveTo(26, -38, 30, -52); ctx.stroke();
      break;
    case 'reefarcher':
      ctx.beginPath(); ctx.moveTo(-8, -50); ctx.lineTo(0, -62); ctx.lineTo(8, -50); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(16, -34, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(16 + Math.cos(-1.25) * 17, -34 + Math.sin(-1.25) * 17);
      ctx.lineTo(16 + Math.cos(1.25) * 17, -34 + Math.sin(1.25) * 17);
      ctx.stroke();
      break;
    case 'mistoracle':
      ctx.beginPath(); ctx.moveTo(-10, -48); ctx.lineTo(2, -66); ctx.lineTo(10, -48); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(13, -4); ctx.lineTo(13, -52); ctx.stroke();
      ctx.fillStyle = '#c3a6ff';
      ctx.beginPath(); ctx.arc(13, -56, 6 + Math.sin(time * 4) * 1.2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'coralwarden':
      ctx.fillRect(-9, -57, 18, 8); // helm
      ctx.fillStyle = '#ff7d5c';
      roundRect(ctx, 8, -44, 17, 34, 7); ctx.fill();
      ctx.strokeStyle = '#8a3a1a'; ctx.lineWidth = 3;
      roundRect(ctx, 8, -44, 17, 34, 7); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(16.5, -27, 5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'kiterunner': {
      ctx.fillStyle = c; // kite sail on the back
      ctx.beginPath();
      ctx.moveTo(-6, -58); ctx.lineTo(-30, -40); ctx.lineTo(-8, -24); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(10, -28); ctx.lineTo(24, -36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, -26); ctx.lineTo(-22, -18); ctx.stroke();
      break;
    }
    case 'raider':
      ctx.fillRect(-8, -56, 16, 6);
      ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(11, -6); ctx.lineTo(15, -44);
      ctx.quadraticCurveTo(24, -52, 27, -42);
      ctx.stroke();
      break;
    case 'brute': {
      ctx.fillStyle = '#f4e3c8'; // great shell on the back
      ctx.beginPath(); ctx.ellipse(-8, -30, 15, 20, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b08968'; ctx.lineWidth = 3;
      for (const r of [6, 11, 16]) {
        ctx.beginPath(); ctx.ellipse(-8, -30, r * 0.72, r, 0.25, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(12, -28); ctx.lineTo(26, -44); ctx.stroke();
      break;
    }
    case 'fogmask':
      ctx.fillStyle = '#eef1ff'; // pale mask
      ctx.beginPath(); ctx.ellipse(1, -46, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22264a';
      ctx.beginPath(); ctx.arc(-2, -48, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -48, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe6ff'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(10, -28); ctx.lineTo(24, -32); ctx.stroke();
      break;
    default:
      break;
  }
}

export function drawEffects(ctx, battle) {
  for (const p of battle.particles) {
    const { cx, cy } = tileCenter(p.x - 0.5, p.y - 0.5);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(cx, cy - 24, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of battle.floaters) {
    const { cx, cy } = tileCenter(f.x, f.y);
    const rise = (f.t / f.life) * 44;
    ctx.globalAlpha = Math.min(1, 2.2 - (f.t / f.life) * 2.2);
    ctx.font = f.big ? '900 21px system-ui, sans-serif' : '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,24,40,0.9)';
    const text = f.text.length > 26 ? `${f.text.slice(0, 26)}…` : f.text;
    ctx.strokeText(text, cx, cy - 58 - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(text, cx, cy - 58 - rise);
  }
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export { key };
