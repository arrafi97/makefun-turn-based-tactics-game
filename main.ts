// Reefwardens: The Ninth Tide — entry program (Node 22, standard library
// only). The game itself is the game/ folder beside this file: plain
// static files a desktop browser plays offline (game/index.html plus its
// ES modules, no library, no network request). This program hands it in:
// it copies game/ and screenshots/ to the output directory and writes
// dossier.json there — the summary the judge reads — using the vendored
// make.fun library.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty: dossier text 160 KiB, at most 4
// screenshots of 256 KiB, game/ at most 993 entries and 48 MiB, and no
// game/ path over 1000 bytes. Passing them here means a local run refuses
// exactly what the grader would refuse, before anything is submitted.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log('Reefwardens: game/, screenshots/ and dossier.json written to', out);
  console.log(`dossier.json ${Buffer.byteLength(dossier)} bytes; screenshots: ${shots.join(', ')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; name the likely culprits with
  // their sizes so a local run is where the fix happens, not the grader.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  const shotsDir = join(out, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).sort()) {
      console.error(`  screenshots/${name}: ${statSync(join(shotsDir, name)).size} bytes`);
    }
  }
  process.exitCode = 1;
}
