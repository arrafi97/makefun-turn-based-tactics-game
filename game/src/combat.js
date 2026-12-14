// Combat maths and resolution: the damage forecast the player reads
// before committing, why a shot can miss (cover, fog, range), flanking,
// counterattacks, and the six abilities. Every number shown in the
// forecast panel comes from forecastAttack, so preview and result agree.

import { TERRAIN } from './config.js';
import {
  addFloater, addLog, classOf, hurtUnit, inBoard, key, lineBlocked,
  manhattan, unitAt,
} from './world.js';

// Flanking: attacking from the side the defender is not facing, with an
// ally on the far side, or as the Kite Runner from any non-front tile.
export function flankBonus(battle, attacker, defender) {
  const side = Math.sign(attacker.x - defender.x);
  const behind = side !== 0 && side !== defender.face;
  const opposite = unitAt(battle, defender.x - Math.sign(attacker.x - defender.x),
    defender.y - Math.sign(attacker.y - defender.y));
  const surrounded = opposite && opposite.side === attacker.side && opposite.alive;
  if (attacker.classId === 'kiterunner' && (behind || attacker.y !== defender.y)) {
    return { dmg: 4, label: 'flank +4' };
  }
  if (surrounded) return { dmg: 3, label: 'surrounded +3' };
  if (behind) return { dmg: 2, label: 'from behind +2' };
  return { dmg: 0, label: '' };
}

export function forecastAttack(battle, attacker, defender, options = {}) {
  const atk = classOf(attacker);
  const defTerrain = TERRAIN[battle.tiles[defender.y][defender.x]];
  const atkTerrain = TERRAIN[battle.tiles[attacker.y][attacker.x]];
  const dist = manhattan(attacker, defender);
  const reasons = [];
  let hit = atk.hit;
  if (!options.ignoreCover && defTerrain.cover) {
    hit -= defTerrain.cover;
    reasons.push(`${defTerrain.name} cover −${defTerrain.cover}%`);
  }
  if (options.ignoreCover) reasons.push('ignores cover');
  if (defender.dodge) {
    hit -= defender.dodge;
    reasons.push(`fog dodge −${defender.dodge}%`);
  }
  if (dist >= 3) { hit -= 5; reasons.push('long shot −5%'); }
  hit = Math.max(35, Math.min(98, hit));
  const flank = flankBonus(battle, attacker, defender);
  if (flank.label) reasons.push(flank.label);
  let dmg = (options.dmg ?? atk.dmg) + flank.dmg;
  if (atkTerrain.high && atk.maxRange > 1) { dmg += 2; reasons.push('coral high ground +2'); }
  const armor = classOf(defender).armor ?? 0;
  if (armor) reasons.push(`armour −${armor}`);
  const net = Math.max(1, dmg - armor);
  const critChance = flank.dmg > 0 ? 20 : 10;
  const counter = !options.noCounter && defender.alive
    && dist >= classOf(defender).minRange && dist <= classOf(defender).maxRange
    && (classOf(defender).maxRange <= 1 || !lineBlocked(battle, defender, attacker));
  return {
    attackerId: attacker.id, defenderId: defender.id,
    hit, dmg: net, rawDmg: dmg, critChance,
    critDmg: Math.round(net * 1.5),
    kills: net >= defender.hp + defender.shield,
    counter: counter ? Math.max(1, Math.round(classOf(defender).dmg * 0.6) - (atk.armor ?? 0)) : 0,
    reasons, dist,
  };
}

// Resolve one attack with animation hooks. Returns a summary the caller
// turns into floaters, sound and score.
export function resolveAttack(battle, attacker, defender, options = {}) {
  const forecast = forecastAttack(battle, attacker, defender, options);
  attacker.face = defender.x >= attacker.x ? 1 : -1;
  attacker.lunge = 1;
  const roll = battle.rng.next() * 100;
  if (roll >= forecast.hit) {
    const why = forecast.reasons.find((r) => r.includes('cover') || r.includes('dodge'))
      ?? 'the shot goes wide';
    addFloater(battle, defender.x, defender.y, `MISS — ${why}`, '#ffd9d9', true);
    addLog(battle, `${attacker.name} misses ${defender.name} (${why}, ${forecast.hit}% to hit).`);
    return { hit: false, forecast, damage: 0, killed: false };
  }
  const crit = battle.rng.chance(forecast.critChance);
  const wanted = crit ? forecast.rawDmg + Math.round(forecast.dmg * 0.5) : forecast.rawDmg;
  const damage = hurtUnit(battle, defender, wanted, attacker.name);
  addFloater(battle, defender.x, defender.y,
    crit ? `CRIT −${damage}` : `−${damage}`, crit ? '#ffe45e' : '#ffffff', crit);
  addLog(battle, `${attacker.name} hits ${defender.name} for ${damage}${crit ? ' (critical)' : ''}`
    + `${defender.alive ? ` — ${defender.hp}/${defender.maxHp} HP left.` : ' and fells them!'}`);
  burst(battle, defender.x, defender.y, classOf(defender).color, crit ? 18 : 10);
  // The Leviathan's maw splashes onto wardens beside its target.
  if (attacker.classId === 'leviathan') {
    for (const other of battle.units) {
      if (other.alive && other.side !== attacker.side && other.id !== defender.id
          && manhattan(other, defender) === 1) {
        const splash = hurtUnit(battle, other, 5, 'splash');
        addFloater(battle, other.x, other.y, `splash −${splash}`, '#ffb3c8');
      }
    }
  }
  let counterDamage = 0;
  if (forecast.counter && defender.alive && !options.noCounter) {
    defender.lunge = 1;
    counterDamage = hurtUnit(battle, attacker, classOf(defender).dmg * 0.6 + (classOf(attacker).armor ?? 0), 'counter');
    addFloater(battle, attacker.x, attacker.y, `counter −${counterDamage}`, '#ffc9a3');
    addLog(battle, `${defender.name} counters for ${counterDamage}.`);
  }
  return { hit: true, crit, forecast, damage, counterDamage, killed: !defender.alive };
}

export function burst(battle, x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = battle.rng.next() * Math.PI * 2;
    const speed = 0.6 + battle.rng.next() * 1.8;
    battle.particles.push({
      x: x + 0.5, y: y + 0.5, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      t: 0, life: 0.45 + battle.rng.next() * 0.4, color, size: 2 + battle.rng.next() * 3,
    });
  }
}

// Which tiles an ability can be aimed at right now (empty = self / area).
export function abilityTargets(battle, unit) {
  const ability = classOf(unit).ability;
  const foes = battle.units.filter((u) => u.alive && u.side !== unit.side);
  const allies = battle.units.filter((u) => u.alive && u.side === unit.side);
  switch (ability.id) {
    case 'whirlpool': return foes.filter((u) => manhattan(u, unit) === 1);
    case 'piercing': return foes.filter((u) => manhattan(u, unit) <= 4
      && manhattan(u, unit) >= 1 && !lineBlocked(battle, unit, u));
    case 'mend': return allies.filter((u) => manhattan(u, unit) <= 3 && u.hp < u.maxHp);
    case 'aegis': return allies.filter((u) => manhattan(u, unit) <= 2);
    case 'gust': return foes.filter((u) => manhattan(u, unit) === 1);
    case 'hook': return foes.filter((u) => manhattan(u, unit) === 2);
    case 'slam': return foes.filter((u) => manhattan(u, unit) === 1);
    case 'venom': return foes.filter((u) => manhattan(u, unit) >= 2 && manhattan(u, unit) <= 3);
    case 'vanish': case 'tsunami': return [unit];
    default: return [];
  }
}

// Fire the active unit's ability at a chosen target. Returns true when
// the ability was spent (the turn then ends).
export function useAbility(battle, unit, target) {
  const ability = classOf(unit).ability;
  unit.cooldown = ability.cd;
  unit.lunge = 1;
  const foes = battle.units.filter((u) => u.alive && u.side !== unit.side);
  switch (ability.id) {
    case 'whirlpool': {
      const adjacent = foes.filter((u) => manhattan(u, unit) === 1);
      for (const foe of adjacent) {
        const damage = hurtUnit(battle, foe, 7 + (classOf(foe).armor ?? 0), 'Whirlpool Cut');
        addFloater(battle, foe.x, foe.y, `whirlpool −${damage}`, '#9be7ff', true);
        pullToward(battle, foe, unit);
      }
      addLog(battle, `${unit.name}'s Whirlpool Cut catches ${adjacent.length} raider(s).`);
      burst(battle, unit.x, unit.y, '#6ee7ff', 22);
      return true;
    }
    case 'piercing': {
      resolveAttack(battle, unit, target, { dmg: 11, ignoreCover: true, noCounter: true });
      return true;
    }
    case 'mend': {
      const healed = Math.min(12, target.maxHp - target.hp);
      target.hp += healed;
      addFloater(battle, target.x, target.y, `+${healed} mend`, '#8affc1', true);
      addLog(battle, `${unit.name} mends ${target.name} for ${healed} HP.`);
      burst(battle, target.x, target.y, '#8affc1', 14);
      return true;
    }
    case 'aegis': {
      target.shield = Math.max(target.shield, 10);
      addFloater(battle, target.x, target.y, 'AEGIS shield 10', '#9be7ff', true);
      addLog(battle, `${unit.name} wraps ${target.name} in an Aegis Reef (shield 10).`);
      return true;
    }
    case 'gust': {
      shove(battle, unit, target, 2);
      return true;
    }
    case 'hook': {
      const damage = hurtUnit(battle, target, 5 + (classOf(target).armor ?? 0), 'Hook Drag');
      addFloater(battle, target.x, target.y, `hooked −${damage}`, '#ffb3b3');
      pullToward(battle, target, unit);
      addLog(battle, `${unit.name} hooks ${target.name} closer.`);
      return true;
    }
    case 'slam': {
      resolveAttack(battle, unit, target, { dmg: 14 });
      return true;
    }
    case 'venom': {
      const damage = hurtUnit(battle, target, 4 + (classOf(target).armor ?? 0), 'venom');
      target.poison = 2;
      addFloater(battle, target.x, target.y, `venom −${damage} +poison`, '#c6ff6e', true);
      addLog(battle, `${unit.name} poisons ${target.name} (4 now, 4 a round, twice).`);
      return true;
    }
    case 'vanish': {
      unit.dodge = 40;
      unit.hp = Math.min(unit.maxHp, unit.hp + 5);
      addFloater(battle, unit.x, unit.y, 'FOG STEP +40% dodge', '#cfd6ff', true);
      addLog(battle, `${unit.name} vanishes into fog (+40% dodge, +5 HP).`);
      return true;
    }
    case 'tsunami': {
      const caught = foes.filter((u) => manhattan(u, unit) <= 3);
      for (const foe of caught) {
        const damage = hurtUnit(battle, foe, 9 + (classOf(foe).armor ?? 0), 'the Ninth Wave');
        addFloater(battle, foe.x, foe.y, `wave −${damage}`, '#ff8fab', true);
      }
      battle.shake = 1;
      addLog(battle, `The Ninth Wave crashes over ${caught.length} warden(s)!`);
      burst(battle, unit.x, unit.y, '#ff477e', 30);
      return true;
    }
    default: return false;
  }
}

function pullToward(battle, unit, toward) {
  const dx = Math.sign(toward.x - unit.x), dy = Math.sign(toward.y - unit.y);
  const tries = Math.abs(toward.x - unit.x) >= Math.abs(toward.y - unit.y)
    ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
  for (const [mx, my] of tries) {
    const x = unit.x + mx, y = unit.y + my;
    if ((mx || my) && inBoard(x, y) && !unitAt(battle, x, y)
        && !TERRAIN[battle.tiles[y][x]].blocked) {
      unit.x = x; unit.y = y;
      return;
    }
  }
}

function shove(battle, unit, target, distance) {
  const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
  let moved = 0, crashed = false;
  for (let i = 0; i < distance; i++) {
    const x = target.x + dx, y = target.y + dy;
    if (!inBoard(x, y) || TERRAIN[battle.tiles[y][x]].blocked || unitAt(battle, x, y)) {
      crashed = true;
      break;
    }
    target.x = x; target.y = y; moved++;
  }
  const raw = 6 + (crashed ? 6 : 0) + (classOf(target).armor ?? 0);
  const damage = hurtUnit(battle, target, raw, 'Gust Shove');
  addFloater(battle, target.x, target.y,
    crashed ? `CRASH −${damage}` : `shoved −${damage}`, '#aef3ff', true);
  addLog(battle, `${unit.name} shoves ${target.name} ${moved} tile(s)${crashed ? ' into a crash' : ''} for ${damage}.`);
  burst(battle, target.x, target.y, '#aef3ff', 14);
}

export { key };
