import { cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

// Run directly on Node 22. The same paths are used by the browser and the scorer.
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
mkdirSync(outputDir, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  const source = resolve(import.meta.dirname, folder);
  cpSync(source, resolve(outputDir, folder), { recursive: true });
}

// The house library has broader defaults than this competition.
const images = readdirSync(resolve(outputDir, 'screenshots'));
if (images.length < 3 || images.length > 4 || images.some(file => !/^[0-9a-z][\w.-]*\.(png|jpe?g)$/i.test(file))) {
  throw new Error('Expected three or four PNG or JPEG captures');
}
const dossier = buildDossier(outputDir, {
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
  screenshots: { max_bytes: 256 * 1024, max: 4 },
  text_max_bytes: 160 * 1024,
});
if (dossier.byteLength > 1.5 * 1024 * 1024) throw new Error('Dossier exceeds BotArena limit');
writeFileSync(resolve(outputDir, 'dossier.json'), dossier);
