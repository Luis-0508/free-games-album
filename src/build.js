import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readClaims } from './claims.js';
import { addUpcomingArt, enrich, fetchFeed, parsePromotions } from './catalog.js';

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
    const data = path.join(root, 'data');
    const [claims, feed] = await Promise.all([readClaims(claimer), fetchFeed()]);
    const games = await enrich(claims, data, feed);
    const owned = new Set(games.filter(g => g.store === 'epic-games').map(g => g.title.toLowerCase()));
    const upcoming = await addUpcomingArt(parsePromotions(feed ?? {}).filter(u => !owned.has(u.title.toLowerCase())), data);
    album = { builtAt: new Date().toISOString(), games, upcoming };
  }
  await mkdir(out, { recursive: true });
  await cp(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
  // only pictures that are in use, so old ones do not pile up in the page folder
  const used = values.demo ? [] : [...album.games, ...album.upcoming].flatMap(item => Object.values(item.art));
  await rm(path.join(out, 'art'), { recursive: true, force: true });
  await Promise.all(used.map(file => cp(path.join(root, 'data', file), path.join(out, file))));
  const target = path.join(out, 'index.html');
  await writeFile(`${target}.tmp`, await renderPage(album));
  await rename(`${target}.tmp`, target);
  console.log(`Library with ${album.games.length} games: ${target}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
