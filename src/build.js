import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readClaims } from './claims.js';
import { addUpcomingArt, enrich, fetchFeed, parsePromotions } from './catalog.js';
import { DATA, DIST, ROOT, findClaimer, readSettings, writeData } from './settings.js';

const read = file => readFile(path.join(ROOT, file), 'utf8');

// Safe inside <script>: no '</script>' or '<!--' can end the block early
export const embedJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');

// Search engines and link previews only ever see the public demo
const DEMO_HEAD = `<meta name="description" content="A game library for the free games claimed by free-games-claimer: what you own, when it arrived and what you saved. Demo with fictional games.">
<meta property="og:title" content="Free Games Album">
<meta property="og:description" content="See every free game you claimed on Epic Games, GOG and Prime Gaming, and what you saved.">
<meta property="og:image" content="https://luis-0508.github.io/free-games-album/social-preview.png">
<meta name="twitter:card" content="summary_large_image">`;

// live: the page runs in the app and may talk to it. The file version may not make any request.
export async function renderPage(album, { head = '', live = false } = {}) {
  const [html, css, model, i18n, app] = await Promise.all(['src/page.html', 'src/style.css', 'src/model.js', 'src/i18n.js', 'src/app.js'].map(read));
  const parts = { HEAD: head, STYLE: css, ALBUM: embedJson(album), LIVE: String(live), CONNECT: live ? "; connect-src 'self'" : '', SCRIPT: `${`${model}\n${i18n}`.replaceAll(/^export /gm, '')}\n${app}` };
  return html.replaceAll(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
}

// Reads the claims, looks up what is new and writes dist/index.html plus the data the app shows
export async function buildAlbum({ claimer, country, currency, demo = false, out = DIST, log = console.log } = {}) {
  let album;
  if (demo) {
    album = JSON.parse(await read('examples/demo.json'));
  } else {
    const settings = await readSettings();
    claimer = claimer ? path.resolve(claimer) : findClaimer(settings);
    if (!existsSync(claimer)) throw new Error(`free-games-claimer not found in ${claimer}. Pass --claimer <folder>.`);
    const region = { country: (country ?? settings.country).toUpperCase(), currency: (currency ?? settings.currency).toUpperCase() };
    if (!/^[A-Z]{2}$/.test(region.country) || !/^[A-Z]{3}$/.test(region.currency)) throw new Error('Use codes such as --country US --currency USD.');
    const [claims, feed] = await Promise.all([readClaims(claimer), fetchFeed(region)]);
    const games = await enrich(claims, DATA, { feed, region });
    const owned = new Set(games.filter(g => g.store === 'epic-games').map(g => g.title.toLowerCase()));
    const upcoming = await addUpcomingArt(parsePromotions(feed ?? {}).filter(u => !owned.has(u.title.toLowerCase())), DATA);
    album = { builtAt: new Date().toISOString(), games, upcoming };
    await writeData('album.json', album);
  }
  await mkdir(out, { recursive: true });
  await cp(path.join(ROOT, 'assets'), path.join(out, 'assets'), { recursive: true });
  // only pictures that are in use, so old ones do not pile up in the page folder
  const used = demo ? [] : [...album.games, ...album.upcoming].flatMap(item => Object.values(item.art));
  await rm(path.join(out, 'art'), { recursive: true, force: true });
  await Promise.all(used.map(file => cp(path.join(DATA, file), path.join(out, file))));
  const target = path.join(out, 'index.html');
  await writeFile(`${target}.tmp`, await renderPage(album, { head: demo ? DEMO_HEAD : '' }));
  await rename(`${target}.tmp`, target);
  log(`Library with ${album.games.length} games: ${target}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { claimer: { type: 'string' }, country: { type: 'string' }, currency: { type: 'string' }, demo: { type: 'boolean' }, out: { type: 'string' } } });
  buildAlbum({ ...values, out: values.out && path.resolve(values.out) }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
