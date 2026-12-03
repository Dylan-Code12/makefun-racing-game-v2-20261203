// Ember Peak GP — the entry program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json with the vendored make.fun library — the
// summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the competition states them: the dossier
// text budget, at most 4 screenshots of 256 KiB, at most 993 entries and
// 48 MiB under game/, paths under game/ at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry() {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }
}

// ---- refusal reporting (only used when buildDossier says no) ----

type Entry = { rel: string; bytes: number; isDir: boolean };

function walkTree(root: string): Entry[] {
  const found: Entry[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const abs = rel === '' ? root : join(root, rel);
    let kids;
    try {
      kids = readdirSync(abs, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const kid of kids) {
      const childRel = rel === '' ? kid.name : `${rel}/${kid.name}`;
      const st = lstatSync(join(root, childRel));
      if (st.isDirectory()) {
        found.push({ rel: childRel, bytes: 0, isDir: true });
        stack.push(childRel);
      } else if (st.isFile()) {
        found.push({ rel: childRel, bytes: st.size, isDir: false });
      } else {
        found.push({ rel: childRel, bytes: -1, isDir: false });
      }
    }
  }
  return found;
}

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

// Every problem buildDossier would find in `dir`, in plain words, so a
// refusal names what to fix instead of just failing. Mirrors the
// scorer's own limits; buildDossier itself stops at the first one it
// meets, this list shows them all.
function findProblems(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const gameMaxFiles = caps.game_max_files ?? 993;
  const gameMaxBytes = caps.game_max_bytes ?? 50331648;
  const pathMax = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    problems.push('game/ is missing or not a directory (it holds the static game files, index.html at its root)');
  } else {
    const entries = walkTree(gameDir);
    const files = entries.filter((e) => !e.isDir);
    const weird = entries.filter((e) => e.bytes === -1);
    for (const e of entries) {
      if (Buffer.byteLength(e.rel) > pathMax) {
        problems.push(`game/${e.rel} is a path of ${fmt(Buffer.byteLength(e.rel))} bytes (max ${fmt(pathMax)})`);
      }
    }
    for (const e of weird) {
      problems.push(`game/${e.rel} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
    if (entries.length > gameMaxFiles) {
      problems.push(`game/ has ${fmt(entries.length)} files and directories (max ${fmt(gameMaxFiles)})`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > gameMaxBytes) {
      problems.push(`game/'s files come to ${fmt(total)} bytes (max ${fmt(gameMaxBytes)})`);
    }
    const index = files.find((f) => f.rel === 'index.html');
    if (!index) problems.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotMax = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const shotMaxBytes = caps.screenshots?.max_bytes ?? 262144;
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    problems.push('screenshots/ is missing or not a directory (it holds the PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (names.length > shotMax) {
      problems.push(`screenshots/ has ${names.length} files (max ${shotMax}): ${names.join(', ')}`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const size = lstatSync(path).size;
      if (size > shotMaxBytes) {
        problems.push(`screenshots/${name} is ${fmt(size)} bytes (max ${fmt(shotMaxBytes)})`);
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        problems.push(`screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return problems;
}

function refusalText(dir: string, err: Error): string {
  let problems: string[] = [];
  try {
    problems = findProblems(dir);
  } catch {
    // A file that went away mid-walk: buildDossier's own words still name it.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const lines = [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length} ${problems.length === 1 ? 'reason' : 'reasons'}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ];
  return lines.join('\n');
}

// ---- hand the game in ----

copyEntry();
try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalText(outDir, err));
  process.exitCode = 1;
}
