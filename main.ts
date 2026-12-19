// THERMAL POST hand-in program (Node 22, standard library only).
// The playable game lives in game/ as static files; this program copies game/ and
// screenshots/ to the output directory and writes dossier.json with the kit library,
// so the judge reads the same screenshots and source outline the maker verified.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyEntryTree(name: string): void {
  const from = join(repoRoot, name);
  if (existsSync(from)) cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyEntryTree('game');
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
copyEntryTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
// A short receipt for the maker running this locally; the grader reads files, not logs.
console.log(`thermal-post: dossier ${dossier.length} bytes, game and screenshots handed in`);
