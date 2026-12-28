import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const target = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(target, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  cpSync(join(import.meta.dirname, folder), join(target, folder), { recursive: true });
}

const dossier = buildDossier(target, {
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  text_max_bytes: 160 * 1024,
});
if (dossier.length > 1572864) throw new Error('Too large for the arcade gate');
writeFileSync(join(target, 'dossier.json'), dossier);
