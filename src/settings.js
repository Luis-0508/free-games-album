import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The Windows installer puts this file next to src. Its updates replace the program folder, so data lives elsewhere.
export const INSTALLED = process.platform === 'win32' && existsSync(path.join(ROOT, 'installed'));
export const DATA = process.env.ALBUM_DATA ? path.resolve(process.env.ALBUM_DATA)
  : INSTALLED ? path.join(process.env.LOCALAPPDATA, 'Free Games Album') : path.join(ROOT, 'data');

// With another data folder, for example in tests, the page goes there as well
export const DIST = process.env.ALBUM_DATA || INSTALLED ? path.join(DATA, 'dist') : path.join(ROOT, 'dist');

// Countries offered in the app and the currency their stores use
export const REGIONS = { AT: 'EUR', AU: 'AUD', BR: 'BRL', CA: 'CAD', CH: 'CHF', DE: 'EUR', ES: 'EUR', FR: 'EUR', GB: 'GBP', IT: 'EUR', NL: 'EUR', PL: 'PLN', SE: 'SEK', US: 'USD' };

const DEFAULTS = { claimer: null, country: 'DE', currency: 'EUR', stores: ['epic-games', 'gog'] };

export async function readData(name, fallback, dir = DATA) {
  try {
    return JSON.parse(await readFile(path.join(dir, name), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw new Error(`Cannot read ${path.join(dir, name)}: ${error.message}`);
  }
}

let writes = Promise.resolve();
export function writeData(name, value, dir = DATA) {
  const target = path.join(dir, name);
  const write = async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(`${target}.${process.pid}.tmp`, JSON.stringify(value, null, 2));
    await rename(`${target}.${process.pid}.tmp`, target);
  };
  return writes = writes.catch(() => {}).then(write);
}

export const readSettings = async () => ({ ...DEFAULTS, ...await readData('settings.json', {}) });
export const saveSettings = async change => writeData('settings.json', { ...await readSettings(), ...change });

// The claimer can come from the settings, the environment, its usual folder or the setup in the app
export const OWN_CLAIMER = path.join(DATA, 'free-games-claimer');
export function findClaimer(settings) {
  const known = settings.claimer ?? process.env.FGC_DIR;
  if (known) return path.resolve(known);
  return [path.join(homedir(), 'tools', 'free-games-claimer'), OWN_CLAIMER].find(dir => existsSync(dir)) ?? OWN_CLAIMER;
}

// Only versions that run Chromium through patchright share their sign-ins with this app
export const claimerReady = dir => ['epic-games.js', 'gog.js', 'node_modules/patchright/package.json'].every(file => existsSync(path.join(dir, file)));
