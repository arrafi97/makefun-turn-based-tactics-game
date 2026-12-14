# 🌊 Reefwardens: The Ninth Tide

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/arrafi97/makefun-turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/arrafi97/makefun-turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty **Make the best turn-based tactics game**:
https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

Five wardens hold a reef causeway against brine raiders across **3 maps**
on a **12×8 grid**: the Broken Causeway, the Shrine of the Low Moon, and
the Ninth Tide, where the **Tide Leviathan** boss splashes everyone beside
its target and calls a wave over three tiles. Units act one at a time in a
**visible turn order** (fastest first); on a turn you move over blue tiles,
then strike a red enemy — after reading the **damage forecast**: damage,
hit %, crit, the counterattack, and exactly why a shot might miss.

- **6 classes, 11 silhouettes:** Tideblade, Reef Archer, Mist Oracle,
  Coral Warden and Kite Runner against Brine Raiders, Shell Brutes,
  Spitter Eels, Fog Masks and the Leviathan — each with an ability on a
  cooldown (Whirlpool Cut, Piercing Arrow, Mending Tide, Aegis Reef,
  Gust Shove; hooks, venom, fog steps and the Ninth Wave for the enemy).
- **Terrain changes the plan:** kelp −20% and reef rock −30% to be hit,
  coral spires are high ground (+2 damage, +1 range), shallows cost
  2 move, tide shrines heal 4 HP a round, basalt walls block shots.
  Flanking and surrounding add damage; armour and shields subtract it.
- **Enemy AI** scores every reachable tile against every warden —
  expected damage, kills, cover, counters — and uses its abilities.
- **Mouse:** click to move / strike / use an ability · **Keyboard:**
  WASD or arrows + Enter, 1 attack, 2 ability, 3 wait, T threat overlay,
  U undo move, H help, M mute. All art is drawn in code on one canvas;
  all sound is synthesised with WebAudio. No libraries, no network.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output and
writes `dossier.json` with the vendored make.fun library
(`vendor/makefun-game.ts`, copied from the kit unchanged).

MIT licensed — see [LICENSE](LICENSE).
