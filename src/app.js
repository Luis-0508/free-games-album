/* global ALBUM, LIVE, STORES, TEXTS, summarize, history, featured, filterGames, sortGames */
const $ = id => document.getElementById(id);
const LOCALE = navigator.language || 'en';
const LANGUAGE = LOCALE.startsWith('de') ? 'de' : 'en';
const T = TEXTS[LANGUAGE];
const NAME = 'Free Games Album';
const SVG = 'http://www.w3.org/2000/svg';

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key in node) node[key] = value; else node.setAttribute(key, value);
  }
  node.append(...children.filter(c => c != null));
  return node;
}
function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

const money = ({ amount, currency }) => new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(amount);
const sum = totals => Object.entries(totals).map(([currency, amount]) => money({ amount, currency })).join(' + ') || money({ amount: 0, currency: 'EUR' });
const date = (iso, options = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(iso).toLocaleDateString(LOCALE, options);
const monthName = month => date(`${month}-01T00:00:00`, { month: 'long', year: 'numeric' });
const moment = iso => new Date(iso).toLocaleString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const origin = game => [STORES[game.store], ...game.platforms].join(', ');
const link = game => `#/game/${encodeURIComponent(game.key)}`;
const worth = games => {
  const { count, unpriced, totals } = summarize(games);
  if (unpriced === count) return T.unknownPrice;
  return sum(totals) + (unpriced ? `, ${T.unpriced(unpriced)}` : '');
};

const byTitle = Map.groupBy ? Map.groupBy(ALBUM.games, g => g.title) : new Map();
const state = { store: 'all', query: '', sort: 'claimedAt' };
const filtered = () => filterGames(ALBUM.games, state);
const isFiltered = () => state.store !== 'all' || state.query.trim() !== '';

// Night landscape for games without a picture, always the same for the same title
function scenery(title) {
  let seed = 7;
  for (const c of title) seed = (seed * 31 + c.codePointAt(0)) >>> 0;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const hue = Math.floor(random() * 360);
  const id = `sky${seed}${Math.random().toString(36).slice(2, 7)}`;
  const sun = [90 + random() * 220, 90 + random() * 60, 22 + random() * 26];
  const picture = svg('svg', { class: 'scenery', viewBox: '0 0 400 300', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
    svg('defs', {}, svg('linearGradient', { id, x2: 0, y2: 1 },
      svg('stop', { 'stop-color': `hsl(${hue} 45% 18%)` }), svg('stop', { offset: .75, 'stop-color': `hsl(${(hue + 40) % 360} 58% 52%)` }))),
    svg('rect', { width: 400, height: 300, fill: `url(#${id})` }),
    svg('circle', { cx: sun[0], cy: sun[1], r: sun[2], fill: `hsl(${(hue + 50) % 360} 80% 82%)` }));
  for (let ridge = 0; ridge < 4; ridge++) {
    const [a, b, c] = [random() * 6, random() * 6, 18 - ridge * 2];
    let d = 'M0 300';
    for (let x = 0; x <= 400; x += 8) d += `L${x} ${(165 + ridge * 32 - c * Math.sin(x / 47 + a) - c * .6 * Math.sin(x / 19 + b) - c * .25 * Math.sin(x / 7 + a)).toFixed(1)}`;
    picture.append(svg('path', { d: `${d}L400 300Z`, fill: `hsl(${(hue + 20) % 360} 42% ${34 - ridge * 8}%)` }));
  }
  return picture;
}

const image = (src, className) => el('img', { src, className, alt: '', decoding: 'async', draggable: false });

function wideArt(item) {
  return el('span', { className: 'wide' }, item.art?.wide ? image(item.art.wide) : scenery(item.title));
}

// Portrait cover; without one the wide picture is cropped
function cover(game) {
  const { tall, wide } = game.art ?? {};
  const box = el('span', { className: 'cover' });
  if (tall || wide) box.append(image(tall ?? wide));
  else box.append(scenery(game.title), el('span', { className: 'cover-title', 'aria-hidden': 'true' }, game.title));
  return box;
}

function backdrop(game) {
  const { hero, wide } = game.art ?? {};
  return el('div', { className: 'backdrop' }, hero || wide ? image(hero ?? wide) : scenery(game.title));
}

// Every game here was a sale with the best possible discount
function deal(game, className = '') {
  if (!game.price) return el('span', { className: `deal unknown ${className}` }, T.unknownPrice);
  return el('span', { className: `deal ${className}` }, el('b', {}, T.discount),
    el('span', { className: 'prices' }, el('span', { className: 'sr' }, `${T.listPrice} `), el('s', {}, money(game.price)),
      el('span', { className: 'paid' }, el('span', { className: 'sr' }, `, ${T.paid} `), money({ amount: 0, currency: game.price.currency }))));
}

const capsule = game => el('li', {}, el('a', { className: 'capsule', href: link(game), 'data-key': game.key },
  cover(game), el('span', { className: 'name' }, game.title), el('span', { className: 'origin' }, origin(game)), deal(game)));

function empty() {
  const reset = el('button', { type: 'button' }, T.reset);
  reset.addEventListener('click', () => {
    $('query').value = ''; $('store').value = 'all';
    Object.assign(state, { query: '', store: 'all' });
    render();
    $('query').focus();
  });
  return ALBUM.games.length
    ? el('section', { className: 'empty' }, el('h1', {}, T.notFound), el('p', {}, T.notFoundHint), reset)
    : el('section', { className: 'empty' }, el('h1', {}, T.none), el('p', {}, LIVE ? T.noneLive : T.noneHint), LIVE ? el('a', { className: 'button', href: '#/accounts' }, T.toAccounts) : null);
}

function stage() {
  const star = featured(ALBUM.games);
  const { count, totals } = summarize(ALBUM.games);
  const used = Object.keys(STORES).filter(store => ALBUM.games.some(g => g.store === store));
  return el('section', { className: 'stage' }, backdrop(star),
    el('div', { className: 'stage-text' },
      el('h1', {}, `${T.games(count)}, `, el('span', {}, T.saved(sum(totals)))),
      el('ul', { className: 'shares' }, ...used.map(store => {
        const games = filterGames(ALBUM.games, { store });
        return el('li', {}, el('strong', {}, STORES[store]), ` ${T.games(games.length)}, ${worth(games)}`);
      }))),
    el('a', { className: 'pictured', href: link(star) }, T.pictured(star.title)));
}

function sorter() {
  const select = el('select', { id: 'sort' }, ...[['claimedAt', T.byDate], ['price', T.byPrice], ['title', T.byTitle]]
    .map(([value, label]) => el('option', { value, selected: value === state.sort }, label)));
  select.addEventListener('change', () => {
    state.sort = select.value;
    render();
    $('sort').focus();
  });
  return el('label', { className: 'pick' }, el('span', { className: 'sr' }, T.sort), select);
}

function upcoming() {
  const now = new Date();
  const list = ALBUM.upcoming.filter(u => new Date(u.end) > now);
  if (!list.length) return null;
  return el('section', { className: 'block' }, el('h2', {}, T.giveaways),
    el('ul', { className: 'coming' }, ...list.map(item => {
      const running = new Date(item.start) <= now;
      return el('li', { className: running ? 'now' : '' }, el('a', { href: item.url ?? 'https://store.epicgames.com/free-games', target: '_blank', rel: 'noopener noreferrer' }, wideArt(item),
        el('span', { className: 'when' }, el('strong', {}, item.title), el('span', {}, running ? T.freeUntil(moment(item.end)) : T.freeFrom(moment(item.start))))));
    })));
}

function home() {
  const games = sortGames(filtered(), state.sort, state.sort === 'title' ? 'asc' : 'desc');
  if (!games.length) return [empty()];
  const collection = el('section', { className: 'block' },
    el('div', { className: 'bar' }, isFiltered() ? el('h1', {}, T.found(T.games(games.length))) : el('h2', {}, T.allGames), sorter()),
    el('ul', { className: 'shelf' }, ...games.map(capsule)));
  return isFiltered() ? [collection] : [stage(), collection, upcoming()];
}

function historyView() {
  const months = history(ALBUM.games);
  const shown = new Set(filtered());
  const sections = months.map(({ month, steps }) => ({ month, steps: steps.filter(s => shown.has(s.game)) })).filter(m => m.steps.length)
    .map(({ month, steps }) => el('section', { className: 'month' },
      el('header', {}, el('h2', {}, monthName(month)), el('p', {}, `${T.games(steps.length)}, ${worth(steps.map(s => s.game))}`)),
      el('ol', {}, ...steps.map(({ game, reached }) => el('li', {}, el('a', { href: link(game) },
        el('time', { dateTime: game.claimedAt }, date(game.claimedAt, { day: '2-digit', month: '2-digit' })), wideArt(game),
        el('span', { className: 'what' }, el('span', { className: 'name' }, game.title), el('span', { className: 'origin' }, origin(game))),
        deal(game), el('span', { className: 'reached' }, el('span', {}, T.total), sum(reached))))))));
  if (!sections.length) return [empty()];
  return [el('div', { className: 'page' }, el('h1', {}, T.history), ...sections)];
}

function gameView(game) {
  const facts = [[T.claimed, date(game.claimedAt)], [T.store, STORES[game.store]], [T.platform, game.platforms.join(', ')],
    [T.developer, game.developer], [T.genre, (game.genres ?? []).join(', ')]].filter(([, value]) => value);
  const day = game.claimedAt.slice(0, 10);
  const same = ALBUM.games.filter(g => g !== game && g.claimedAt.startsWith(day));
  return [el('article', { className: 'game' }, backdrop(game),
    el('div', { className: 'game-head' }, cover(game), el('div', {}, el('h1', {}, game.title),
      el('div', { className: 'buy' }, deal(game, 'large'),
        game.url ? el('a', { className: 'button', href: game.url, target: '_blank', rel: 'noopener noreferrer' }, T.viewAt(STORES[game.store])) : null))),
    el('dl', { className: 'facts' }, ...facts.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value))))),
  same.length ? el('section', { className: 'block' }, el('h2', {}, T.sameDay), el('ul', { className: 'shelf' }, ...same.map(capsule))) : null];
}

function sidebar(current) {
  const groups = Object.keys(STORES).map(store => [STORES[store], sortGames(filterGames(filtered(), { store }), 'title', 'asc')]).filter(([, games]) => games.length);
  $('status').textContent = isFiltered() ? T.found(T.games(filtered().length)) : '';
  if (!groups.length && ALBUM.games.length) return $('games').replaceChildren(el('p', {}, T.notFound));
  $('games').replaceChildren(...groups.map(([name, games]) => el('section', {}, el('h2', {}, `${name} `, el('span', {}, games.length)),
    el('ul', {}, ...games.map(game => el('li', {}, el('a', { href: link(game), 'aria-current': game === current ? 'page' : null }, wideArt(game),
      el('span', {}, game.title, (byTitle.get(game.title)?.length ?? 0) > 1 && game.platforms.length ? el('small', {}, ` ${game.platforms.join(', ')}`) : null))))))));
}

// Accounts: only in the app, where a local program answers
let live = null;
let failure = '';
let confirming = null;
const storeName = id => STORES[id] ?? id;

async function act(name, body = {}) {
  failure = '';
  try {
    const response = await fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) failure = T.errors[(await response.json()).error] ?? T.errors.failed;
    return response.ok;
  } catch {
    failure = T.errors.offline;
    return false;
  } finally {
    updateAccounts();
  }
}

function button(id, label, onClick, props = {}) {
  const node = el('button', { type: 'button', id, ...props }, label);
  node.addEventListener('click', onClick);
  return node;
}

const busy = () => Boolean(live.job);
const ago = iso => new Date(iso).toLocaleString(LOCALE, new Date(iso).toDateString() === new Date().toDateString()
  ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

function jobText({ kind, store, step, other }) {
  if (other) return T.jobOther;
  if (step) return T.steps[step];
  return { claim: () => T.jobClaim(store && storeName(store)), login: () => T.jobLogin(storeName(store)), logout: () => T.jobLogout(storeName(store)), check: () => T.jobCheck, setup: () => T.jobSetup }[kind]();
}

function resultText({ kind, ok, stopped, added, signedOut }) {
  if (stopped) return T.stopped;
  if (signedOut?.length) return T.failedSignedOut(signedOut.map(storeName).join(', '));
  const name = kind[0].toUpperCase() + kind.slice(1);
  if (!ok) return T[`failed${name}`];
  return kind === 'claim' ? T.doneClaim(added) : T[`done${name}`];
}

const accountParts = {
  progress: [() => [live.job, live.result, failure], () => {
    const { job, result } = live;
    if (failure) return [el('p', { className: 'news bad' }, failure)];
    if (!job) return result ? [el('p', { className: `news ${result.ok || result.stopped ? '' : 'bad'}` }, resultText(result))] : [];
    const hint = job.other ? null : { claim: T.jobClaimHint, login: T.jobLoginHint }[job.kind];
    return [el('div', { className: 'news running' }, el('div', {}, el('strong', {}, jobText(job)), hint ? el('span', {}, hint) : null),
      job.other ? null : button('stop', T.stop, () => act('stop'), { className: 'quiet' }))];
  }],
  actions: [() => [busy(), live.ready, live.stores.some(s => s.on)], () => live.ready ? [
    button('claim', T.claimNow, () => act('claim'), { disabled: busy() || !live.stores.some(s => s.on) }),
    button('check', T.checkAll, () => act('check'), { className: 'quiet', disabled: busy() || !live.stores.some(s => s.on) })] : []],
  stores: [() => [live.stores, live.ready, live.exists, live.claimer, busy(), confirming], () => live.ready ? [el('ul', { className: 'accounts' }, ...live.stores.map(account))] : [setup()]],
  daily: [() => [live.schedule, live.ready], daily],
  more: [() => [live.country, live.shortcut], more],
  log: [() => [live.log], () => live.log.length ? [log()] : []],
};

function account({ id, on, session, last, accounts }) {
  const name = session?.name ?? (session ? null : accounts[0]?.name);
  const games = accounts.find(a => a.name === name)?.games ?? 0;
  const others = accounts.filter(a => a.name !== name).map(a => `${a.name}, ${T.games(a.games)}`);
  const status = session ? session.signedIn ? T.signedInAs : T.signedOut : name ? T.lastKnown : T.unchecked;
  const facts = [games ? T.games(games) : name ? T.nothingYet : null, last ? (last.ok ? T.lastRun : T.lastFailed)(ago(last.at)) : null, session ? T.checkedAt(ago(session.at)) : name ? T.unchecked : null].filter(Boolean);
  const take = el('input', { type: 'checkbox', id: `take-${id}`, checked: on, disabled: busy() });
  take.addEventListener('change', () => act('store', { store: id, on: take.checked }));
  const ask = confirming === id;
  const controls = ask ? [el('span', {}, T.signOutSure(name)), button(`yes-${id}`, T.yesSignOut, () => { confirming = null; act('logout', { store: id }); }),
    button(`no-${id}`, T.cancel, () => { confirming = null; updateAccounts(); $(`out-${id}`)?.focus(); }, { className: 'quiet' })]
    : session?.signedIn ? [button(`out-${id}`, T.signOut, () => { confirming = id; updateAccounts(); $(`no-${id}`)?.focus(); }, { className: 'quiet', disabled: busy(), ariaLabel: `${T.signOut}: ${storeName(id)}` })]
      : [button(`in-${id}`, T.signIn, () => act('login', { store: id }), { className: !session && name ? 'quiet' : '', disabled: busy(), ariaLabel: `${T.signIn}: ${storeName(id)}` })];
  return el('li', { className: session ? session.signedIn ? 'in' : 'out' : '' },
    el('div', { className: 'who' }, el('h2', {}, storeName(id)), el('p', { className: 'account' }, el('span', { className: 'state' }, status), name ? el('strong', {}, name) : null),
      facts.length ? el('p', { className: 'origin facts-line' }, ...facts.map(f => el('span', {}, f))) : null, others.length ? el('p', { className: 'origin' }, T.otherAccounts(others.join('; '))) : null,
      id === 'prime-gaming' && !session?.signedIn ? el('p', { className: 'origin' }, T.primeHint) : null),
    el('label', { className: 'check' }, take, T.takePart), el('div', { className: 'controls' }, ...controls));
}

function setup() {
  return el('section', { className: 'setup' }, el('h2', {}, T.setupTitle), el('p', {}, live.exists ? T.setupBroken : T.setupText), el('p', { className: 'origin' }, T.setupWhere(live.claimer)),
    live.exists ? null : button('setup', T.setupNow, () => act('setup'), { disabled: busy() }), live.exists ? null : el('p', { className: 'origin' }, T.setupNext));
}

function daily() {
  if (!live.ready) return [];
  const { supported, loading, failed, on, time, next } = live.schedule;
  const head = el('h2', {}, T.daily);
  if (!supported) return [head, el('p', {}, T.dailyOther)];
  if (loading || failed) return [head, el('p', {}, loading ? T.dailyLoading : T.dailyFailed)];
  const active = el('input', { type: 'checkbox', id: 'daily-on', checked: on });
  const clock = el('input', { type: 'time', id: 'daily-time', value: time, required: true });
  const form = el('form', { className: 'row' }, el('label', { className: 'check' }, active, T.dailyOn), el('label', { className: 'field' }, el('span', { className: 'sr' }, T.dailyAt), clock),
    el('button', { type: 'submit', id: 'daily-save', className: 'quiet' }, T.save), el('p', { className: 'origin' }, on && next ? T.nextRun(moment(next)) : on ? '' : T.dailyOff));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    $('daily-save').disabled = true;
    await act('schedule', { on: active.checked, time: clock.value });
    if ($('daily-save')) $('daily-save').disabled = false;
  });
  return [head, form, el('p', { className: 'origin' }, T.dailyHint)];
}

function more() {
  const names = new Intl.DisplayNames(LOCALE, { type: 'region' });
  const select = el('select', { id: 'country' }, ...Object.entries(live.regions).map(([code, currency]) => ({ code, label: `${names.of(code)}, ${currency}` })).sort((a, b) => a.label.localeCompare(b.label, LOCALE))
    .map(({ code, label }) => el('option', { value: code, selected: code === live.country }, label)));
  select.addEventListener('change', () => act('region', { country: select.value }));
  const done = el('span', { className: 'origin', role: 'status' });
  return [el('h2', {}, T.more), el('div', { className: 'row' }, el('label', { className: 'pick' }, el('span', { className: 'sr' }, T.country), select),
    live.shortcut ? button('shortcut', T.shortcut, async () => { done.textContent = await act('shortcut') ? T.shortcutDone : ''; }, { className: 'quiet' }) : null, done),
  el('p', { className: 'origin' }, T.countryHint)];
}

function log() {
  const open = document.querySelector('.log')?.open ?? false;
  return el('details', { className: 'log', open }, el('summary', {}, T.log), el('pre', { tabIndex: 0 }, live.log.join('\n')));
}

function accountsView() {
  const part = name => el('section', { 'data-part': name });
  const progress = part('progress');
  progress.setAttribute('role', 'status');
  return [el('div', { className: 'page' }, el('div', { className: 'bar' }, el('h1', {}, T.accounts), el('div', { className: 'controls', 'data-part': 'actions' })),
    el('p', { className: 'lead' }, T.accountsHint), progress, part('stores'), part('daily'), part('more'), part('log'))];
}

// Only parts whose data changed are drawn again, so typing and focus survive the updates
function updateAccounts() {
  if (!live || shown?.view !== 'accounts') return;
  for (const [name, [data, draw]] of Object.entries(accountParts)) {
    const box = document.querySelector(`[data-part="${name}"]`);
    const key = JSON.stringify(data());
    if (box.dataset.key === key) continue;
    const focused = box.contains(document.activeElement) ? document.activeElement.id : null;
    box.dataset.key = key;
    box.replaceChildren(...draw().filter(Boolean));
    if (focused) $(focused)?.focus({ preventScroll: true });
    const pre = name === 'log' && box.querySelector('pre');
    if (pre) pre.scrollTop = pre.scrollHeight;
  }
}

function connect() {
  const source = new EventSource('/api/state');
  source.addEventListener('message', event => {
    live = JSON.parse(event.data);
    if (failure === T.errors.offline) failure = '';
    if (live.builtAt && live.builtAt !== (ALBUM.builtAt ?? null) && !live.job) return location.reload();
    updateAccounts();
  });
  source.addEventListener('error', () => { failure = T.errors.offline; updateAccounts(); });
}

function route() {
  const [, view, key] = location.hash.split('/');
  if (view === 'history') return { view: 'history' };
  if (view === 'accounts' && LIVE) return { view: 'accounts' };
  const game = view === 'game' && ALBUM.games.find(g => encodeURIComponent(g.key) === key);
  return game ? { view: 'game', game } : { view: 'home' };
}

let shown = null;
function render() {
  const { view, game } = shown = route();
  $('main').replaceChildren(...(view === 'game' ? gameView(game) : view === 'history' ? historyView() : view === 'accounts' ? accountsView() : home()).filter(Boolean));
  updateAccounts();
  sidebar(game);
  document.body.dataset.view = view;
  document.title = game ? `${game.title} - ${NAME}` : view === 'home' ? NAME : `${T[view]} - ${NAME}`;
  for (const a of document.querySelectorAll('nav [data-view]')) {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

// The cover travels between the shelf and the page of its game
const scrolled = new Map();
let position = 0;
addEventListener('scroll', () => { position = scrollY; }, { passive: true });
function navigate() {
  const from = shown;
  const to = route();
  scrolled.set(from.view, position);
  const name = game => {
    const target = game && (shown.view === 'game' && shown.game === game ? document.querySelector('.game-head .cover') : document.querySelector(`.capsule[data-key="${CSS.escape(game.key)}"] .cover`));
    for (const old of document.querySelectorAll('.cover[style]')) old.removeAttribute('style');
    if (target) target.style.viewTransitionName = 'cover';
  };
  const swap = () => {
    render();
    name(to.game ?? from.game);
    scrollTo({ top: to.view === 'game' ? 0 : scrolled.get(to.view) ?? 0, behavior: 'instant' });
    $('main').focus({ preventScroll: true });
  };
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
  name(to.game ?? from.game);
  document.startViewTransition(swap);
}

document.documentElement.lang = LANGUAGE;
for (const node of document.querySelectorAll('[data-t]')) node.textContent = T[node.dataset.t];
for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', T[node.dataset.label]);
$('query').placeholder = T.search;
$('store').append(el('option', { value: 'all' }, T.allStores), ...Object.keys(STORES).filter(store => ALBUM.games.some(g => g.store === store)).map(value => el('option', { value }, STORES[value])));
if (ALBUM.builtAt) $('built').textContent = T.updated(new Date(ALBUM.builtAt).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }));
$('controls').addEventListener('submit', event => event.preventDefault());
$('controls').addEventListener('input', () => {
  Object.assign(state, { query: $('query').value, store: $('store').value });
  if (shown.view === 'game' || shown.view === 'accounts') sidebar(shown.game); else render();
});
addEventListener('hashchange', navigate);
document.querySelector('[data-view="accounts"]').hidden = !LIVE;
document.body.classList.toggle('live', LIVE);
render();
if (LIVE) connect();
