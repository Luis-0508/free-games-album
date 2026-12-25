// Pure functions shared by the build and the page. build.js inlines this file into the
// page as a classic script, so it must not import anything.

export const STORES = { 'epic-games': 'Epic Games', gog: 'GOG', 'prime-gaming': 'Prime Gaming' };

// { EUR: 88.96 } - currencies are never mixed; games without a known price are counted separately
export function summarize(games) {
  const cents = {};
  let unpriced = 0;
  for (const { price } of games) {
    if (!price) { unpriced++; continue; }
    cents[price.currency] = (cents[price.currency] ?? 0) + Math.round(price.amount * 100);
  }
  const totals = Object.fromEntries(Object.entries(cents).map(([currency, c]) => [currency, c / 100]));
  return { count: games.length, unpriced, totals };
}

// Newest first; each game carries the savings reached with it
export function history(games) {
  const cents = {};
  const steps = sortGames(games, 'claimedAt', 'asc').map(game => {
    if (game.price) cents[game.price.currency] = (cents[game.price.currency] ?? 0) + Math.round(game.price.amount * 100);
    return { game, reached: Object.fromEntries(Object.entries(cents).map(([currency, c]) => [currency, c / 100])) };
  });
  const months = new Map();
  for (const step of steps.reverse()) {
    const month = step.game.claimedAt.slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(step);
  }
  return [...months].map(([month, list]) => ({ month, steps: list }));
}

// The most valuable game of the latest day represents the library
export function featured(games) {
  const day = games.map(g => g.claimedAt.slice(0, 10)).sort().at(-1);
  return sortGames(games.filter(g => g.claimedAt.startsWith(day)), 'price', 'desc')[0] ?? null;
}

export function filterGames(games, { store = 'all', query = '' } = {}) {
  const needle = query.trim().toLocaleLowerCase('de');
  return games.filter(g => (store === 'all' || g.store === store) && g.title.toLocaleLowerCase('de').includes(needle));
}

export function sortGames(games, key, direction) {
  const value = { title: g => g.title.toLocaleLowerCase('de'), claimedAt: g => g.claimedAt, price: g => g.price?.amount ?? -1 }[key];
  const sign = direction === 'asc' ? 1 : -1;
  return [...games].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return sign * (typeof x === 'string' ? x.localeCompare(y, 'de') : x - y);
  });
}
