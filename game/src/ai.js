// The raider brain. For the active enemy it scores every reachable tile
// against every warden it could hit from there — expected damage, kills,
// cover, high ground, staying out of a counter — and also weighs its
// ability. The best plan wins; ties break toward the nearest warden so
// the force always closes in and the map always ends.

import { TERRAIN } from './config.js';
import { abilityTargets, forecastAttack } from './combat.js';
import {
  attackRangeOf, classOf, key, livingSide, manhattan, reachableTiles,
} from './world.js';

export function planEnemyTurn(battle, unit) {
  const wardens = livingSide(battle, 'player');
  if (!wardens.length) return { moveTo: { x: unit.x, y: unit.y }, action: 'wait' };
  const reachable = reachableTiles(battle, unit);
  const range = attackRangeOf(battle, unit);
  let best = null;

  const consider = (plan) => {
    if (!best || plan.score > best.score) best = plan;
  };

  for (const tile of reachable.values()) {
    const ghost = { ...unit, x: tile.x, y: tile.y };
    const terrain = TERRAIN[battle.tiles[tile.y][tile.x]];
    const shelter = terrain.cover * 0.06 + (terrain.high ? 1.2 : 0) + (terrain.heal ? 1.5 : 0);
    const nearest = Math.min(...wardens.map((w) => manhattan(ghost, w)));
    // Standing still and waiting is the floor every plan must beat.
    consider({ moveTo: tile, action: 'wait', score: shelter - nearest * 0.55 - tile.cost * 0.05 });

    for (const warden of wardens) {
      const dist = manhattan(ghost, warden);
      if (dist < range.min || dist > range.max) continue;
      const forecast = forecastAttack(battle, ghost, warden);
      const expected = (forecast.dmg * forecast.hit) / 100;
      let score = expected * 2 + shelter - forecast.counter * 0.7;
      if (forecast.kills) score += 26;                       // finish a warden
      if (warden.hp <= 12) score += 4;                       // press the wounded
      if (warden.classId === 'mistoracle') score += 3;       // kill the healer
      if (unit.hp <= 10 && forecast.counter >= unit.hp) score -= 18; // do not suicide
      consider({ moveTo: tile, action: 'attack', targetId: warden.id, score });
    }

    if (unit.cooldown === 0) {
      const abilityScore = scoreAbilityFrom(battle, unit, ghost, wardens);
      if (abilityScore) {
        consider({ moveTo: tile, action: 'ability', targetId: abilityScore.targetId,
          score: abilityScore.score + shelter });
      }
    }
  }
  return best ?? { moveTo: { x: unit.x, y: unit.y }, action: 'wait' };
}

function scoreAbilityFrom(battle, unit, ghost, wardens) {
  const ability = classOf(unit).ability;
  const adjacent = wardens.filter((w) => manhattan(ghost, w) === 1);
  switch (ability.id) {
    case 'tsunami': {
      const caught = wardens.filter((w) => manhattan(ghost, w) <= 3);
      return caught.length >= 2
        ? { targetId: unit.id, score: caught.length * 13 } : null;
    }
    case 'slam': {
      const target = adjacent.sort((a, b) => a.hp - b.hp)[0];
      return target ? { targetId: target.id, score: 20 + (target.hp <= 14 ? 20 : 0) } : null;
    }
    case 'venom': {
      const target = wardens
        .filter((w) => manhattan(ghost, w) >= 2 && manhattan(ghost, w) <= 3 && w.poison === 0)
        .sort((a, b) => a.hp - b.hp)[0];
      return target ? { targetId: target.id, score: 17 } : null;
    }
    case 'hook': {
      const target = wardens.find((w) => manhattan(ghost, w) === 2
        && (w.classId === 'reefarcher' || w.classId === 'mistoracle'));
      return target ? { targetId: target.id, score: 15 } : null;
    }
    case 'vanish':
      return unit.hp <= unit.maxHp * 0.55 ? { targetId: unit.id, score: 16 } : null;
    default:
      return null;
  }
}

// Used by the HUD to warn the player: which wardens the next raiders can
// reach, so positioning reads as a real decision, not a surprise.
export function threatenedTiles(battle) {
  const threatened = new Set();
  for (const enemy of livingSide(battle, 'enemy')) {
    if (enemy.acted) continue;
    const range = attackRangeOf(battle, enemy);
    for (const tile of reachableTiles(battle, enemy).values()) {
      for (let dx = -range.max; dx <= range.max; dx++) {
        for (let dy = -range.max; dy <= range.max; dy++) {
          const dist = Math.abs(dx) + Math.abs(dy);
          if (dist >= range.min && dist <= range.max) {
            threatened.add(key(tile.x + dx, tile.y + dy));
          }
        }
      }
    }
  }
  return threatened;
}

export { abilityTargets };
