// Bloomhaven — Four Seasons Garden: the entry program (Node 22, stdlib only).
// It hands the game in: copies game/ and screenshots/ from this repository
// into /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice in the grader and both runs must write identical
// bytes; it only copies files and builds the dossier, so it does.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's caps, as the kit documents them: the dossier text cap, at most
// 4 screenshots of at most 256 KiB each, game/ at most 993 entries / 48 MiB,
// and no path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(reportRefusals(outDir, caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting (my own walk, same caps buildDossier enforces) ----

import { lstatSync, readdirSync, openSync, readSync, closeSync } from 'node:fs';

/**
 * Every refusal buildDossier would make of the copied tree, one line each.
 * buildDossier stops at the first, so this lists them all for a local run:
 * a cap (too many files, too many bytes, a path too long, a screenshot too
 * big or not a PNG/JPEG) or a missing piece (no game/, no index.html, no
 * screenshots). Only directory listings and each screenshot's first 8 bytes
 * are read here.
 */
function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const num = (v: number): string => v.toLocaleString('en-US');

  // game/: plain files and directories only, within the file/byte/path caps.
  const gameDir = join(dir, 'game');
  let gameEntries = 0;
  let gameBytes = 0;
  let indexBytes = -1;
  try {
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? gameDir : join(gameDir, rel);
      for (const entry of readdirSync(abs, { withFileTypes: true })) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        gameEntries += 1;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
          found.push(`dossier cap: game/${path} is a path of ${num(Buffer.byteLength(path))} bytes`);
        }
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) {
          gameBytes += st.size;
          if (path === 'index.html') indexBytes = st.size;
        } else {
          found.push(`dossier: game/${path} is not a plain file or directory`);
        }
      }
    }
  } catch {
    found.push('dossier: game/ is missing or cannot be read');
  }
  if (gameEntries > (caps.game_max_files ?? 993)) {
    found.push(`dossier cap: game/ has ${num(gameEntries)} files and directories (max ${num(caps.game_max_files ?? 993)})`);
  }
  if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
    found.push(`dossier cap: game/'s files come to ${num(gameBytes)} bytes (max ${num(caps.game_max_bytes ?? 50331648)})`);
  }
  if (indexBytes === -1) found.push('dossier: game/index.html is missing');
  else if (indexBytes > 1048576) found.push(`dossier cap: game/index.html is ${num(indexBytes)} bytes (max 1,048,576)`);

  // screenshots/: 3-4 PNG/JPEG files, each at most 256 KiB.
  const shotsDir = join(dir, 'screenshots');
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > (caps.screenshots?.max ?? 4)) {
      found.push(`dossier cap: screenshots/ has ${num(shots.length)} files (max ${num(caps.screenshots?.max ?? 4)})`);
    }
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (lstatSync(path).size > (caps.screenshots?.max_bytes ?? 262144)) {
        found.push(`dossier cap: screenshots/${name} is ${num(lstatSync(path).size)} bytes (max ${num(caps.screenshots?.max_bytes ?? 262144)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  } catch {
    found.push('dossier: screenshots/ is missing or cannot be read');
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
