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

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the competition states them: the dossier
// text budget, at most 4 screenshots of 256 KiB, at most 993 entries and
// 48 MiB under game/, paths under game/ at most 1000 bytes.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyGame() {
  mkdirSync(out, { recursive: true });
  cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(root, 'screenshots'))) {
    cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

// ---- refusal reporting (only used when buildDossier says no) ----

type Item = { rel: string; bytes: number; isDir: boolean };

function walk(dirPath: string): Item[] {
  const found: Item[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const abs = rel === '' ? dirPath : join(dirPath, rel);
    let kids;
    try {
      kids = readdirSync(abs, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const kid of kids) {
      const childRel = rel === '' ? kid.name : `${rel}/${kid.name}`;
      const st = lstatSync(join(dirPath, childRel));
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

function fmtNum(n: number): string {
  return n.toLocaleString('en-US');
}

// Every problem buildDossier would find in `dir`, in plain words, so a
// refusal names what to fix instead of just failing. Mirrors the
// scorer's own limits; buildDossier itself stops at the first one it
// meets, this list shows them all.
function listProblems(dir: string): string[] {
  const issues: string[] = [];
  const gamePath = join(dir, 'game');
  const shotsPath = join(dir, 'screenshots');
  const maxGameFiles = limits.game_max_files ?? 993;
  const maxGameBytes = limits.game_max_bytes ?? 50331648;
  const pathMax = limits.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  if (!existsSync(gamePath) || !lstatSync(gamePath).isDirectory()) {
    issues.push('game/ is missing or not a directory (it holds the static game files, index.html at its root)');
  } else {
    const entries = walk(gamePath);
    const files = entries.filter((e) => !e.isDir);
    const weird = entries.filter((e) => e.bytes === -1);
    for (const e of entries) {
      if (Buffer.byteLength(e.rel) > pathMax) {
        issues.push(`game/${e.rel} is a path of ${fmtNum(Buffer.byteLength(e.rel))} bytes (max ${fmtNum(pathMax)})`);
      }
    }
    for (const e of weird) {
      issues.push(`game/${e.rel} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
    if (entries.length > maxGameFiles) {
      issues.push(`game/ has ${fmtNum(entries.length)} files and directories (max ${fmtNum(maxGameFiles)})`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxGameBytes) {
      issues.push(`game/'s files come to ${fmtNum(total)} bytes (max ${fmtNum(maxGameBytes)})`);
    }
    const index = files.find((f) => f.rel === 'index.html');
    if (!index) issues.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`game/index.html is ${fmtNum(index.bytes)} bytes (max ${fmtNum(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotMax = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const shotMaxBytes = limits.screenshots?.max_bytes ?? 262144;
  if (!existsSync(shotsPath) || !lstatSync(shotsPath).isDirectory()) {
    issues.push('screenshots/ is missing or not a directory (it holds the PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const names = readdirSync(shotsPath, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) issues.push('screenshots/ holds no image (the first by name is the cover)');
    if (names.length > shotMax) {
      issues.push(`screenshots/ has ${names.length} files (max ${shotMax}): ${names.join(', ')}`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const path = join(shotsPath, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        issues.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const size = lstatSync(path).size;
      if (size > shotMaxBytes) {
        issues.push(`screenshots/${name} is ${fmtNum(size)} bytes (max ${fmtNum(shotMaxBytes)})`);
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        issues.push(`screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return issues;
}

function refusal(dir: string, err: Error): string {
  let issues: string[] = [];
  try {
    issues = listProblems(dir);
  } catch {
    // A file that went away mid-walk: buildDossier's own words still name it.
  }
  if (issues.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const lines = [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${issues.length} ${issues.length === 1 ? 'reason' : 'reasons'}):`,
    ...issues.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ];
  return lines.join('\n');
}

// ---- hand the game in ----

copyGame();
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, limits));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusal(out, err));
  process.exitCode = 1;
}
