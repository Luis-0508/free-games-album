import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TIMEOUT = 15000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const IMAGE_HOSTS = ['epicgames.com', 'gog-statics.com'];
const IMAGE_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const fetchOk = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${new URL(url).hostname}`);
  return response;
};

const slugOf = url => new URL(url).pathname.split('/').pop().replaceAll('-', '_');

export function matchGogProduct(products, game) {
  const product = products.find(p => p.slug?.replaceAll('-', '_') === slugOf(game.url));
  if (!product) return null;
  const base = product.price?.baseMoney;
  return {
    price: Number(base?.amount) > 0 ? { amount: Number(base.amount), currency: base.currency } : null,
    image: product.coverHorizontal ?? null,
  };
}

async function lookupGog(game) {
  const params = new URLSearchParams({ limit: '20', query: `like:${game.title}`, countryCode: 'DE', currencyCode: 'EUR', locale: 'en-US' });
  const body = await (await fetchOk(`https://catalog.gog.com/v1/catalog?${params}`)).json();
  return matchGogProduct(body.products ?? [], game);
}

export const isAllowedImage = url => {
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && IMAGE_HOSTS.some(h => hostname === h || hostname.endsWith(`.${h}`));
};

// Downloads a cover once; returns its file name in coversDir
async function fetchCover(url, coversDir) {
  if (!isAllowedImage(url)) throw new Error(`Cover host not allowed: ${new URL(url).hostname}`);
  const source = new URL(url);
  if (source.hostname.endsWith('epicgames.com')) source.search = '?w=854&h=480&quality=medium&resize=1';
  const response = await fetchOk(source);
  const extension = IMAGE_TYPES[response.headers.get('content-type')?.split(';')[0]];
  if (!extension) throw new Error(`Not an image: ${source.hostname}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Cover is too large');
  const name = createHash('sha256').update(url).digest('hex').slice(0, 16) + extension;
  await mkdir(coversDir, { recursive: true });
  await writeFile(path.join(coversDir, name), bytes);
  return name;
}

const readCache = async file => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
};

// Adds price and cover. The first known price is kept for good, so past savings never change afterwards.
export async function enrich(games, dataDir, warn = console.warn) {
  const cacheFile = path.join(dataDir, 'catalog.json');
  const coversDir = path.join(dataDir, 'covers');
  const cache = await readCache(cacheFile);
  const overrides = await readCache(path.join(dataDir, 'prices.json')); // { "<key>": 19.99 }, maintained by hand
  await Promise.all(games.map(async game => {
    const entry = cache[game.key] ??= {};
    try {
      let { price, image } = game;
      if (game.store === 'gog' && game.url && (!entry.price || !entry.cover)) ({ price, image } = await lookupGog(game) ?? { price, image });
      entry.price ??= price ?? undefined;
      const missing = entry.cover && !await stat(path.join(coversDir, entry.cover)).catch(() => null);
      if (image && (!entry.cover || missing)) entry.cover = await fetchCover(image, coversDir);
    } catch (error) {
      warn(`${game.title}: ${error.message}`);
    }
  }));
  await mkdir(dataDir, { recursive: true });
  await writeFile(cacheFile, JSON.stringify(cache, null, 2));
  return games.map(({ image, ...game }) => {
    const { price, cover } = cache[game.key];
    const own = overrides[game.key];
    return { ...game, price: Number.isFinite(own) ? { amount: own, currency: 'EUR' } : price ?? null, cover: cover ? `covers/${cover}` : null };
  });
}

// Giveaways on Epic that are announced or running, soonest first
export function parsePromotions(body, now = new Date()) {
  return (body.data?.Catalog?.searchStore?.elements ?? []).flatMap(element => {
    const { promotionalOffers = [], upcomingPromotionalOffers = [] } = element.promotions ?? {};
    return [...promotionalOffers, ...upcomingPromotionalOffers]
      .flatMap(group => group.promotionalOffers)
      .filter(o => o.discountSetting?.discountPercentage === 0 && new Date(o.endDate) > now)
      .map(o => ({ title: element.title, store: 'epic-games', start: o.startDate, end: o.endDate }));
  }).sort((a, b) => a.start.localeCompare(b.start));
}

export async function fetchPromotions(warn = console.warn) {
  try {
    const url = 'https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=de-DE&country=DE&allowCountries=DE';
    return parsePromotions(await (await fetchOk(url)).json());
  } catch (error) {
    warn(`Upcoming games: ${error.message}`);
    return [];
  }
}
