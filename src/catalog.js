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

const PARALLEL = 6;
const REGION = { country: 'DE', currency: 'EUR' };

// Large libraries must not flood the stores with requests
export async function eachLimited(items, work, limit = PARALLEL) {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

const GOG_PLATFORMS = { windows: 'Windows', osx: 'macOS', linux: 'Linux' };

const slugOf = url => new URL(url).pathname.split('/').pop().replaceAll('-', '_');

export function matchGogProduct(products, game) {
  const product = products.find(p => p.slug?.replaceAll('-', '_') === slugOf(game.url));
  if (!product) return null;
  const base = product.price?.baseMoney;
  return {
    price: Number(base?.amount) > 0 ? { amount: Number(base.amount), currency: base.currency } : null,
    art: { wide: product.coverHorizontal, tall: product.coverVertical, hero: product.galaxyBackgroundImage },
    platforms: (product.operatingSystems ?? []).map(os => GOG_PLATFORMS[os] ?? os),
    developer: product.developers?.[0] ?? null,
    genres: (product.genres ?? []).map(genre => genre.name),
  };
}

async function lookupGog(game, { country, currency }) {
  const params = new URLSearchParams({ limit: '20', query: `like:${game.title}`, countryCode: country, currencyCode: currency, locale: 'en-US' });
  const body = await (await fetchOk(`https://catalog.gog.com/v1/catalog?${params}`)).json();
  return matchGogProduct(body.products ?? [], game);
}

export const isAllowedImage = url => {
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && IMAGE_HOSTS.some(h => hostname === h || hostname.endsWith(`.${h}`));
};

const EPIC_SIZE = { wide: 'w=854&h=480', tall: 'w=480&h=640', hero: 'w=1920&h=1080' };

// Downloads one picture; returns its file name in artDir
async function fetchArt(url, kind, artDir) {
  if (!isAllowedImage(url)) throw new Error(`Image host not allowed: ${new URL(url).hostname}`);
  const source = new URL(url);
  if (source.hostname.endsWith('epicgames.com')) source.search = `?${EPIC_SIZE[kind]}&quality=medium&resize=1`;
  const response = await fetchOk(source);
  const extension = IMAGE_TYPES[response.headers.get('content-type')?.split(';')[0]];
  if (!extension) throw new Error(`Not an image: ${source.hostname}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Image is too large');
  const name = createHash('sha256').update(source.href).digest('hex').slice(0, 16) + extension;
  await mkdir(artDir, { recursive: true });
  await writeFile(path.join(artDir, name), bytes);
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

// Fetches the pictures that are not stored yet; a failed one is tried again on the next build
async function storeArt(urls, stored, artDir, report) {
  await Promise.all(Object.keys(EPIC_SIZE).map(async kind => {
    const present = stored[kind] && await stat(path.join(artDir, stored[kind])).catch(() => null);
    if (present || !urls[kind]) return;
    try {
      stored[kind] = await fetchArt(urls[kind], kind, artDir);
    } catch (error) {
      delete stored[kind];
      report(error);
    }
  }));
  return stored;
}

const artPaths = stored => Object.fromEntries(Object.entries(stored ?? {}).map(([kind, name]) => [kind, `art/${name}`]));

// Adds price, pictures and details. The first known price is kept for good, so past savings never change afterwards.
export async function enrich(games, dataDir, { feed = null, region = REGION, warn = console.warn } = {}) {
  const cacheFile = path.join(dataDir, 'catalog.json');
  const artDir = path.join(dataDir, 'art');
  const cache = await readCache(cacheFile);
  const overrides = await readCache(path.join(dataDir, 'prices.json')); // { "<key>": 19.99 }, maintained by hand
  await eachLimited(games, async game => {
    const entry = cache[game.key] ??= {};
    const report = error => warn(`${game.title}: ${error.message}`);
    entry.art ??= {};
    try {
      const offer = game.store === 'epic-games' ? epicOffer(feed, game.url) : null;
      const wide = game.image ?? offer?.wide;
      let found = { price: game.price ?? offer?.price, art: { wide, hero: wide, tall: offer?.tall } };
      if (game.store === 'gog' && game.url && (!entry.price || !entry.art.tall)) found = await lookupGog(game, region) ?? found;
      entry.price ??= found.price ?? undefined;
      if (found.platforms) Object.assign(entry, { platforms: found.platforms, developer: found.developer, genres: found.genres });
      await storeArt(found.art, entry.art, artDir, report);
    } catch (error) {
      report(error);
    }
  });
  await mkdir(dataDir, { recursive: true });
  await writeFile(cacheFile, JSON.stringify(cache, null, 2));
  return games.map(({ image, ...game }) => {
    const { price, art, platforms, developer, genres } = cache[game.key];
    const own = overrides[game.key];
    return {
      ...game,
      price: Number.isFinite(own) ? { amount: own, currency: region.currency } : price ?? null,
      platforms: game.platforms.length ? game.platforms : platforms ?? [],
      developer: developer ?? null,
      genres: genres ?? [],
      art: artPaths(art),
    };
  });
}

const slugsOf = element => [...[...element.offerMappings ?? [], ...element.catalogNs?.mappings ?? []].map(m => m.pageSlug), element.productSlug].filter(Boolean);

// Mystery games have no page of their own yet
function giveawayUrl(element) {
  const slug = slugsOf(element).find(s => /^[\w-]+$/.test(s) && s !== '[]');
  return `https://store.epicgames.com/${slug ? `p/${slug}` : 'free-games'}`;
}

const picture = (element, type) => element.keyImages?.find(image => image.type === type)?.url ?? null;

// While a game is free, the giveaway feed has its pictures and often its regular price (0 means unknown)
export function epicOffer(feed, url) {
  if (!url) return null;
  const slug = new URL(url).pathname.split('/').pop();
  const element = feed?.data?.Catalog?.searchStore?.elements?.find(e => slugsOf(e).includes(slug));
  if (!element) return null;
  const { originalPrice, currencyCode, currencyInfo } = element.price?.totalPrice ?? {};
  return {
    price: originalPrice > 0 ? { amount: originalPrice / 10 ** (currencyInfo?.decimals ?? 2), currency: currencyCode } : null,
    wide: picture(element, 'OfferImageWide'),
    tall: picture(element, 'OfferImageTall'),
  };
}

// Giveaways on Epic that are announced or running, soonest first
export function parsePromotions(body, now = new Date()) {
  return (body.data?.Catalog?.searchStore?.elements ?? []).flatMap(element => {
    const { promotionalOffers = [], upcomingPromotionalOffers = [] } = element.promotions ?? {};
    return [...promotionalOffers, ...upcomingPromotionalOffers]
      .flatMap(group => group.promotionalOffers)
      .filter(o => o.discountSetting?.discountPercentage === 0 && new Date(o.endDate) > now)
      .map(o => ({ title: element.title, store: 'epic-games', start: o.startDate, end: o.endDate, image: picture(element, 'OfferImageWide'), url: giveawayUrl(element) }));
  }).sort((a, b) => a.start.localeCompare(b.start));
}

export async function fetchFeed({ country } = REGION, warn = console.warn) {
  try {
    return await (await fetchOk(`https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=${country}&allowCountries=${country}`)).json();
  } catch (error) {
    warn(`Epic giveaways: ${error.message}`);
    return null;
  }
}

export async function addUpcomingArt(upcoming, dataDir, warn = console.warn) {
  return Promise.all(upcoming.map(async ({ image, ...item }) => {
    const stored = await storeArt({ wide: image }, {}, path.join(dataDir, 'art'), error => warn(`${item.title}: ${error.message}`));
    return { ...item, art: artPaths(stored) };
  }));
}
