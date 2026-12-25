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

// Newest month and day first; games from the same day start with the most valuable
export function groupByMonth(games) {
  const months = new Map();
  const byDay = (a, b) => b.claimedAt.slice(0, 10).localeCompare(a.claimedAt.slice(0, 10));
  const byValue = (a, b) => (b.price?.amount ?? -1) - (a.price?.amount ?? -1);
  for (const game of [...games].sort((a, b) => byDay(a, b) || byValue(a, b))) {
    const month = game.claimedAt.slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(game);
  }
  return [...months].map(([month, list]) => ({ month, games: list }));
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

// Like real stamps: the higher the value, the larger the format
export function stampFormat(price) {
  if (!price || price.amount < 15) return 'small';
  return price.amount < 40 ? 'medium' : 'large';
}
