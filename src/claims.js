import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { STORES } from './model.js';

const PLATFORMS = { Win32: 'Windows', Mac: 'macOS' };

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error(`Cannot read ${file}: ${error.message}`);
  }
}

const isClaimed = (store, game) => game.status === 'claimed' || (store === 'prime-gaming' && game.store === 'internal');

// free-games-claimer keeps one file per store: { user: { gameId: { title, time, url, status, offer? } } }
export function parseClaims(store, db) {
  return Object.entries(db).flatMap(([user, games]) => Object.entries(games)
    .filter(([, game]) => isClaimed(store, game) && typeof game.time === 'string')
    .map(([id, game]) => ({
      key: `${store}/${user}/${id}`,
      store,
      account: user,
      title: game.title ?? id,
      claimedAt: game.time.replace(' ', 'T').slice(0, 19),
      url: /^https:\/\//.test(game.url ?? '') ? game.url : null,
      platforms: (game.offer?.platforms ?? []).map(p => PLATFORMS[p] ?? p),
      price: game.offer?.listPrice ?? null,
      image: game.offer?.image ?? null,
    })));
}

export async function readClaims(claimerDir) {
  const lists = await Promise.all(Object.keys(STORES).map(async store =>
    parseClaims(store, await readJson(path.join(claimerDir, 'data', `${store}.json`)))));
  return lists.flat();
}
