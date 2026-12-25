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

// Search engines and link previews only ever see the public demo
const DEMO_HEAD = `<meta name="description" content="A game library for the free games claimed by free-games-claimer: what you own, when it arrived and what you saved. Demo with fictional games.">
<meta property="og:title" content="Free Games Album">
<meta property="og:description" content="See every free game you claimed on Epic Games, GOG and Prime Gaming, and what you saved.">
<meta property="og:image" content="https://luis-0508.github.io/free-games-album/social-preview.png">
<meta name="twitter:card" content="summary_large_image">`;

export async function renderPage(album, head = '') {
  const [html, css, model, i18n, app] = await Promise.all(['src/page.html', 'src/style.css', 'src/model.js', 'src/i18n.js', 'src/app.js'].map(read));
  const parts = { HEAD: head, STYLE: css, ALBUM: embedJson(album), SCRIPT: `${`${model}\n${i18n}`.replaceAll(/^export /gm, '')}\n${app}` };
  return html.replaceAll(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
}

async function main() {
  const { values } = parseArgs({ options: { claimer: { type: 'string' }, country: { type: 'string', default: 'DE' }, currency: { type: 'string', default: 'EUR' }, demo: { type: 'boolean' }, out: { type: 'string' } } });
  const out = path.resolve(values.out ?? path.join(root, 'dist'));
  let album;
  if (values.demo) {
    album = JSON.parse(await read('examples/demo.json'));
  } else {
    const claimer = values.claimer ?? process.env.FGC_DIR ?? path.join(homedir(), 'tools', 'free-games-claimer');
    if (!existsSync(claimer)) throw new Error(`free-games-claimer not found in ${claimer}. Pass --claimer <folder>.`);
    const region = { country: values.country.toUpperCase(), currency: values.currency.toUpperCase() };
    if (!/^[A-Z]{2}$/.test(region.country) || !/^[A-Z]{3}$/.test(region.currency)) throw new Error('Use codes such as --country US --currency USD.');
    const data = path.join(root, 'data');
    const [claims, feed] = await Promise.all([readClaims(claimer), fetchFeed(region)]);
    const games = await enrich(claims, data, { feed, region });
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
  await writeFile(`${target}.tmp`, await renderPage(album, values.demo ? DEMO_HEAD : ''));
  await rename(`${target}.tmp`, target);
  console.log(`Library with ${album.games.length} games: ${target}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
