import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readClaims } from './claims.js';
import { enrich, fetchPromotions } from './catalog.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFile(path.join(root, file), 'utf8');

// Safe inside <script>: no '</script>' or '<!--' can end the block early
export const embedJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');

export async function renderPage(album) {
  const [html, css, model, app] = await Promise.all(['src/page.html', 'src/style.css', 'src/model.js', 'src/app.js'].map(read));
  const parts = { STYLE: css, ALBUM: embedJson(album), SCRIPT: `${model.replaceAll(/^export /gm, '')}\n${app}` };
  return html.replaceAll(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
}

async function main() {
  const { values } = parseArgs({ options: { claimer: { type: 'string' }, demo: { type: 'boolean' }, out: { type: 'string' } } });
  const out = path.resolve(values.out ?? path.join(root, 'dist'));
  let album;
  if (values.demo) {
    album = JSON.parse(await read('examples/demo.json'));
  } else {
    const claimer = values.claimer ?? process.env.FGC_DIR ?? path.join(homedir(), 'tools', 'free-games-claimer');
    if (!existsSync(claimer)) throw new Error(`free-games-claimer not found in ${claimer}. Pass --claimer <folder>.`);
    const [games, upcoming] = await Promise.all([readClaims(claimer).then(claims => enrich(claims, path.join(root, 'data'))), fetchPromotions()]);
    const owned = new Set(games.filter(g => g.store === 'epic-games').map(g => g.title.toLowerCase()));
    album = { builtAt: new Date().toISOString(), games, upcoming: upcoming.filter(u => !owned.has(u.title.toLowerCase())) };
  }
  await mkdir(out, { recursive: true });
  await cp(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
  const covers = path.join(root, 'data', 'covers');
  if (!values.demo && existsSync(covers)) await cp(covers, path.join(out, 'covers'), { recursive: true });
  const target = path.join(out, 'index.html');
  await writeFile(`${target}.tmp`, await renderPage(album));
  await rename(`${target}.tmp`, target);
  console.log(`Album with ${album.games.length} games: ${target}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
