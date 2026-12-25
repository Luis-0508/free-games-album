import test from 'node:test';
import assert from 'node:assert/strict';
import { featured, filterGames, history, sortGames, summarize } from '../src/model.js';
import { parseClaims } from '../src/claims.js';
import { isAllowedImage, matchGogProduct, parsePromotions, eachLimited, epicOffer } from '../src/catalog.js';
import { TEXTS } from '../src/i18n.js';
import { embedJson, renderPage } from '../src/build.js';

const eur = amount => ({ amount, currency: 'EUR' });
const game = (title, claimedAt, price, store = 'epic-games') => ({ title, claimedAt, price, store });

test('adds prices without rounding errors and keeps currencies apart', () => {
  const games = [game('A', '', eur(59.99)), game('B', '', eur(4.49)), game('C', '', eur(4.49)), game('D', '', { amount: 5, currency: 'USD' }), game('E', '', null)];
  assert.deepEqual(summarize(games), { count: 5, unpriced: 1, totals: { EUR: 68.97, USD: 5 } });
});

test('history: newest first, with the savings reached at each game', () => {
  const months = history([game('old', '2026-11-30T23:59:00', eur(10.1)), game('a', '2026-12-01T00:00:00', null), game('b', '2026-12-02T00:00:00', eur(20.2))]);
  assert.deepEqual(months.map(m => [m.month, m.steps.map(s => [s.game.title, s.reached.EUR])]), [['2026-12', [['b', 30.3], ['a', 10.1]]], ['2026-11', [['old', 10.1]]]]);
});

test('features the most valuable game of the latest day', () => {
  const games = [game('small', '2026-12-25T20:19:00', eur(4.49)), game('older', '2026-12-24T20:00:00', eur(99)), game('unknown', '2026-12-25T21:00:00', null), game('big', '2026-12-25T20:18:00', eur(59.99))];
  assert.equal(featured(games).title, 'big');
  assert.equal(featured([]), null);
});

test('filters and sorts', () => {
  const games = [game('Zebra', '1', eur(1)), game('Öl', '2', null, 'gog'), game('apfel', '3', eur(9))];
  assert.deepEqual(filterGames(games, { query: 'ÖL' }).map(g => g.title), ['Öl']);
  assert.equal(filterGames(games, { store: 'gog' }).length, 1);
  assert.deepEqual(sortGames(games, 'title', 'asc').map(g => g.title), ['apfel', 'Öl', 'Zebra']);
  assert.deepEqual(sortGames(games, 'price', 'desc').map(g => g.title), ['apfel', 'Zebra', 'Öl']);
});

test('only claimed games enter the album', () => {
  const entry = status => ({ title: status, time: '2026-12-25 20:18:51.037', url: 'https://store.epicgames.com/p/x', status });
  const claims = parseClaims('epic-games', { user: { a: { ...entry('claimed'), offer: { listPrice: eur(59.99), image: null, platforms: ['Windows'] } }, b: entry('existed'), c: entry('failed') } });
  assert.equal(claims.length, 1);
  assert.equal(claims[0].claimedAt, '2026-12-25T20:18:51');
  assert.deepEqual(claims[0].price, eur(59.99));
});

test('drops links that are not https', () => {
  const [claim] = parseClaims('gog', { user: { a: { title: 'a', time: '2026-12-25 20:18:51', url: 'javascript:alert(1)', status: 'claimed' } } });
  assert.equal(claim.url, null);
});

test('GOG: matches the exact product and uses the list price, not the sale price', () => {
  const price = (final, base) => ({ finalMoney: { amount: final, currency: 'EUR' }, baseMoney: { amount: base, currency: 'EUR' } });
  const products = [{ slug: 'mio_memories_in_orbit', price: price('13.99', '19.99') }, { slug: 'memoria', price: price('1.99', '19.99'), coverHorizontal: 'x', coverVertical: 'y', galaxyBackgroundImage: 'z', operatingSystems: ['windows', 'osx'], developers: ['Daedalic'], genres: [{ name: 'Adventure' }] }];
  assert.deepEqual(matchGogProduct(products, { url: 'https://www.gog.com/en/game/memoria' }), { price: eur(19.99), art: { wide: 'x', tall: 'y', hero: 'z' }, platforms: ['Windows', 'macOS'], developer: 'Daedalic', genres: ['Adventure'] });
  assert.equal(matchGogProduct(products, { url: 'https://www.gog.com/en/game/other' }), null);
});

test('Epic: pictures and regular price come from the matching giveaway', () => {
  const element = (productSlug, pageSlug, url, originalPrice = 0) => ({ price: { totalPrice: { originalPrice, currencyCode: 'USD', currencyInfo: { decimals: 2 } } }, productSlug, offerMappings: pageSlug ? [{ pageSlug }] : [], keyImages: [{ type: 'OfferImageTall', url }] });
  const feed = { data: { Catalog: { searchStore: { elements: [element('other', null, 'a'), element('deathloop', null, 'b'), element(null, 'calico-1', 'c', 1999)] } } } };
  assert.deepEqual(epicOffer(feed, 'https://store.epicgames.com/p/deathloop?lang=en-US'), { price: null, wide: null, tall: 'b' });
  assert.deepEqual(epicOffer(feed, 'https://store.epicgames.com/p/calico-1').price, { amount: 19.99, currency: 'USD' });
  assert.equal(epicOffer(feed, 'https://store.epicgames.com/p/none'), null);
  assert.equal(epicOffer(null, 'https://store.epicgames.com/p/none'), null);
});

test('covers only come from the stores', () => {
  assert.ok(isAllowedImage('https://cdn1.epicgames.com/a.jpg'));
  for (const url of ['http://cdn1.epicgames.com/a.jpg', 'https://epicgames.com.evil.test/a.jpg', 'https://evilepicgames.com/a.jpg']) assert.ok(!isAllowedImage(url), url);
});

test('promotions: only free and not yet over, soonest first', () => {
  const offer = (startDate, endDate, discountPercentage) => ({ promotionalOffers: [{ startDate, endDate, discountSetting: { discountPercentage } }] });
  const elements = [
    { title: 'next', promotions: { promotionalOffers: [], upcomingPromotionalOffers: [offer('2026-12-26', '2026-12-27', 0)] } },
    { title: 'now', promotions: { promotionalOffers: [offer('2026-12-25', '2026-12-26', 0)], upcomingPromotionalOffers: [] } },
    { title: 'sale', promotions: { promotionalOffers: [offer('2026-12-25', '2026-12-26', 50)] } },
    { title: 'over', promotions: { promotionalOffers: [offer('2026-12-01', '2026-12-02', 0)] } },
    { title: 'none', promotions: null },
  ];
  assert.deepEqual(parsePromotions({ data: { Catalog: { searchStore: { elements } } } }, new Date('2026-12-25T12:00:00Z')).map(p => p.title), ['now', 'next']);
});

test('giveaways link to their page, or to the free games page while they are a mystery', () => {
  const promotions = { promotionalOffers: [{ promotionalOffers: [{ startDate: '2026-12-25', endDate: '2026-12-26', discountSetting: { discountPercentage: 0 } }] }] };
  const elements = [{ title: 'a', productSlug: 'deathloop', promotions }, { title: 'b', productSlug: '[]', promotions }];
  assert.deepEqual(parsePromotions({ data: { Catalog: { searchStore: { elements } } } }, new Date('2026-12-25T12:00:00Z')).map(p => p.url), ['https://store.epicgames.com/p/deathloop', 'https://store.epicgames.com/free-games']);
});

test('both languages have the same texts', () => {
  const shape = texts => Object.entries(texts).map(([key, value]) => `${key}:${typeof value}`);
  assert.deepEqual(shape(TEXTS.en), shape(TEXTS.de));
});

test('never runs more store requests at once than allowed', async () => {
  let running = 0, peak = 0, done = 0;
  await eachLimited(Array(50).keys(), async () => {
    peak = Math.max(peak, ++running);
    await new Promise(resolve => setTimeout(resolve, 1));
    running--; done++;
  }, 6);
  assert.deepEqual([peak, done], [6, 50]);
});

test('titles cannot break out of the page script', async () => {
  const evil = '</script><script>alert(1)</script>$&';
  assert.ok(!embedJson(evil).includes('<'));
  const page = await renderPage({ builtAt: '', games: [game(evil, '')], upcoming: [] });
  assert.equal(page.match(/<\/script>/g).length, 1);
  assert.ok(!/^export /m.test(page));
});
