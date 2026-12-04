// Token Radar's entrypoint (Node 22, standard library only).
//
// What it does, in order:
//   1. Finds the sealed snapshot: /input/snapshot.json in the grader's container, or the
//      --input <file|dir> argument (or MAKEFUN_INPUT_DIR) when run by hand.
//   2. Scores it with the model in lib/model.ts and refuses to hand in a board the gate
//      would refuse (boardIssue is the model's own statement of the gate's board rules).
//   3. Writes board.json and the dashboard's data.js into the output directory
//      (/output in the container, MAKEFUN_OUTPUT_DIR or --output by hand).
//   4. Copies this repository's dashboard/ and screenshots/ beside them, checking the
//      screenshot count and names the gate's rules name.
//   5. Writes dossier.json last, with the vendored library the scorer rebuilds and
//      compares byte for byte, so the dossier is written from the finished output.
//
// Run it by hand:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// The caps the scorer enforces (reference/gate.json), restated so a bad hand-in fails here
// with a readable reason instead of at the gate with none.
const DOSSIER_TEXT_MAX = 65_536;
const SHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const DASH_LIMITS = { max_files: 400, max_bytes: 4_194_304 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** One `--name value` or `--name=value` argument, or the fallback when it is absent. */
function option(name: string, fallback: string): string {
  const pair = process.argv.indexOf(`--${name}`);
  if (pair >= 0 && pair + 1 < process.argv.length) return process.argv[pair + 1]!;
  const joined = process.argv.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

/** Stop the run with a reason on stderr and a nonzero exit. */
function fail(message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(2);
}

const inputPath = option('input', process.env.MAKEFUN_INPUT_DIR ?? '/input');
const snapshotFile = inputPath.endsWith('.json') ? inputPath : join(inputPath, 'snapshot.json');
if (!existsSync(snapshotFile)) {
  fail(`no snapshot at ${snapshotFile}: pass --input <snapshot.json|directory> or mount the sealed /input`);
}
const outDir = option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/** Copy a directory's regular files into the output, skipping dotfiles; returns their names. */
function copyTree(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    names.push(name);
  }
  return names;
}

copyTree(join(repoRoot, 'dashboard'), join(outDir, 'dashboard'));
const shots = copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < 3) {
  fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
}
for (const name of shots) {
  if (!SHOT_NAME.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
}

// The dossier goes last on purpose: it is built from the output as it now stands.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, { text_max_bytes: DOSSIER_TEXT_MAX, screenshots: SHOT_LIMITS, dashboard: DASH_LIMITS }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (3 files), ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n`,
);
