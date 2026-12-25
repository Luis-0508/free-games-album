/* global ALBUM, STORES, summarize, groupByMonth, filterGames, sortGames, stampFormat */
const $ = id => document.getElementById(id);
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

const money = ({ amount, currency }) => new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(amount);
const sum = totals => Object.entries(totals).map(([currency, amount]) => money({ amount, currency })).join(' + ') || money({ amount: 0, currency: 'EUR' });
const plural = n => `${n} ${n === 1 ? 'Spiel' : 'Spiele'}`;
const date = (iso, options) => new Date(iso).toLocaleDateString('de-DE', options);
const moment = iso => new Date(iso).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const origin = game => [STORES[game.store], ...game.platforms].join(', ');

let rendered = false; // the newest stamp is only cancelled once
const newest = [...ALBUM.games].sort((a, b) => b.claimedAt.localeCompare(a.claimedAt))[0]?.key;
const state = { store: 'all', query: '', view: 'album', sort: 'claimedAt', direction: 'desc' };
try { if (localStorage.getItem('album-view') === 'list') state.view = 'list'; } catch { /* storage may be blocked for local files */ }

// Line engraving for games without a cover, always the same for the same title
function engraving(title) {
  let seed = 7;
  for (const c of title) seed = (seed * 31 + c.codePointAt(0)) >>> 0;
  const hue = seed % 360;
  const [a, b] = [2 + (seed >> 9) % 4, 3 + (seed >> 13) % 5];
  const picture = svg('svg', { class: 'engraving', viewBox: '0 0 320 200', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
    svg('rect', { width: 320, height: 200, fill: `hsl(${hue} 42% 30%)` }));
  for (let ring = 0; ring < 15; ring++) {
    let d = '';
    for (let step = 0; step <= 180; step++) {
      const t = step / 180 * Math.PI * 2;
      const r = 14 + ring * 13 + (6 + ring) * Math.sin(a * b * t + ring * .35);
      d += `${step ? 'L' : 'M'}${(160 + r * 1.25 * Math.cos(t)).toFixed(1)} ${(100 + r * Math.sin(t)).toFixed(1)}`;
    }
    picture.append(svg('path', { d, fill: 'none', stroke: `hsl(${hue} 55% 78%)`, 'stroke-width': 1.1 }));
  }
  return picture;
}

// Runs across picture and paper: a dark impression on the paper, a light one where it crosses the picture
function postmark(game) {
  const day = svg('text', { x: 50, y: 48 });
  day.textContent = date(game.claimedAt, { day: '2-digit', month: '2-digit' });
  const year = svg('text', { x: 50, y: 66 });
  year.textContent = game.claimedAt.slice(0, 4);
  return svg('svg', { class: 'postmark', viewBox: '0 0 160 100', 'aria-hidden': 'true' },
    svg('circle', { cx: 50, cy: 50, r: 46 }), svg('circle', { cx: 50, cy: 50, r: 34 }),
    svg('path', { d: 'M21 32h58M21 72h58' }), day, year,
    svg('path', { d: [26, 38, 50, 62, 74].map(y => `M${y === 50 ? 97 : y === 38 || y === 62 ? 95 : 90} ${y}q9 -9 18 0t18 0t18 0t18 0`).join('') }));
}

function stamp(game) {
  const art = el('span', { className: 'art' });
  if (game.cover) {
    const image = el('img', { src: game.cover, alt: '', loading: 'lazy' });
    image.addEventListener('error', () => image.replaceWith(engraving(game.title)));
    art.append(image);
  } else art.append(engraving(game.title));
  art.append(postmark(game));
  const label = `${game.title}, ${origin(game)}, ${game.price ? money(game.price) : 'Preis unbekannt'}, abgeholt am ${date(game.claimedAt)}`;
  const body = el('span', { className: 'gum' }, postmark(game), art, el('span', { className: 'face' },
    el('span', { className: `value${game.price ? '' : ' open'}` }, game.price ? money(game.price) : 'Preis unbekannt'),
    el('span', {}, el('span', { className: 'name' }, game.title), el('span', { className: 'from' }, origin(game)), el('span', { className: 'day' }, date(game.claimedAt)))));
  const className = `stamp ${stampFormat(game.price)}${game.key === newest && !rendered ? ' newest' : ''}`;
  const item = game.url
    ? el('a', { className, href: game.url, target: '_blank', rel: 'noreferrer', title: game.title, 'aria-label': `${label} (Store-Seite)` }, body)
    : el('span', { className, title: game.title, role: 'img', 'aria-label': label }, body);
  return el('li', {}, item);
}

function albumView(games) {
  const months = groupByMonth(games).map(({ month, games: list }) => {
    const { count, totals } = summarize(list);
    return el('section', { className: 'month' },
      el('div', { className: 'month-head' },
        el('h3', {}, date(`${month}-01T00:00`, { month: 'long', year: 'numeric' })),
        el('p', {}, `${plural(count)}, ${sum(totals)}`)),
      el('ul', { className: 'strip' }, ...list.map(stamp)));
  });
  // a young collection shows the room that is left in the book
  const spare = games.length === ALBUM.games.length && games.length < 12 ? [el('div', { className: 'spare', 'aria-hidden': 'true' })] : [];
  return [...months, ...spare];
}

function listView(games) {
  const heading = (key, text, className = '') => {
    const active = state.sort === key;
    const button = el('button', { type: 'button' }, text, svg('svg', { viewBox: '0 0 10 6', 'aria-hidden': 'true' }, svg('path', { d: 'M0 0h10L5 6z' })));
    button.addEventListener('click', () => {
      state.direction = active && state.direction === 'desc' || !active && key === 'title' ? 'asc' : 'desc';
      state.sort = key;
      render();
      $('collection').querySelector('th[aria-sort] button')?.focus();
    });
    return el('th', { scope: 'col', className, 'aria-sort': active ? { asc: 'ascending', desc: 'descending' }[state.direction] : null }, button);
  };
  const { count, unpriced, totals } = summarize(games);
  const rows = sortGames(games, state.sort, state.direction).map(game => el('tr', {},
    el('td', { className: 'game' }, game.url ? el('a', { href: game.url, target: '_blank', rel: 'noreferrer' }, game.title) : game.title,
      el('span', { className: 'meta' }, `${origin(game)}, ${date(game.claimedAt)}`)),
    el('td', { className: 'wide' }, origin(game)),
    el('td', { className: 'wide' }, date(game.claimedAt, { day: '2-digit', month: '2-digit', year: 'numeric' })),
    el('td', { className: 'num' }, game.price ? money(game.price) : 'unbekannt')));
  return [el('div', { className: 'table' }, el('table', {},
    el('thead', {}, el('tr', {}, heading('title', 'Spiel'), el('th', { scope: 'col', className: 'wide' }, 'Store'), heading('claimedAt', 'Abgeholt', 'wide date'), heading('price', 'Listenpreis', 'num'))),
    el('tbody', {}, ...rows),
    el('tfoot', {}, el('tr', {}, el('td', {}, plural(count) + (unpriced ? `, davon ${unpriced} ohne Preis` : '')), el('td', { className: 'wide' }), el('td', { className: 'wide' }), el('td', { className: 'num' }, sum(totals))))))];
}

function emptyView() {
  if (!ALBUM.games.length) return [el('div', { className: 'empty' }, el('h3', {}, 'Noch keine Marke im Album'), el('p', {}, 'Sobald free-games-claimer das erste Spiel abgeholt hat, erscheint es hier beim nächsten Aufbau des Albums.'))];
  const reset = el('button', { type: 'button' }, 'Alle Spiele zeigen');
  reset.addEventListener('click', () => {
    Object.assign(state, { store: 'all', query: '' });
    $('query').value = '';
    document.querySelector('[name=store][value=all]').checked = true;
    render();
    $('query').focus();
  });
  return [el('div', { className: 'empty' }, el('h3', {}, 'Kein Spiel gefunden'), el('p', {}, 'Zu dieser Suche steckt nichts im Album.'), reset)];
}

function render() {
  const games = filterGames(ALBUM.games, state);
  $('collection').replaceChildren(...(!games.length ? emptyView() : state.view === 'list' ? listView(games) : albumView(games)));
  rendered = true;
  $('status').textContent = `${plural(games.length)} angezeigt, ${sum(summarize(games).totals)}`;
}

function renderCover() {
  const { count, totals } = summarize(ALBUM.games);
  $('worth').textContent = count ? `${plural(count)}, ${sum(totals)} gespart` : 'Hier ist noch Platz';
  const used = Object.keys(STORES).filter(store => ALBUM.games.some(g => g.store === store));
  $('shares').replaceChildren(...used.map(store => {
    const share = summarize(filterGames(ALBUM.games, { store }));
    const worth = share.unpriced < share.count ? sum(share.totals) + (share.unpriced ? `, ${share.unpriced} ohne Preis` : '') : 'Preis unbekannt';
    return el('li', {}, `${STORES[store]}: ${plural(share.count)}, ${worth}`);
  }));
  for (const store of ['all', ...used]) {
    $('stores').append(el('label', {}, el('input', { type: 'radio', name: 'store', value: store, checked: store === 'all' }), el('span', {}, STORES[store] ?? 'Alle')));
  }
  $('stores').hidden = used.length < 2;
  $('built').textContent = `Stand: ${new Date(ALBUM.builtAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}.`;
}

function renderNext() {
  const now = new Date();
  const places = ALBUM.upcoming.filter(p => new Date(p.end) > now).slice(0, 6);
  $('next').hidden = !places.length;
  $('places').replaceChildren(...places.map(p => {
    const running = new Date(p.start) <= now;
    return el('li', { className: running ? 'now' : '' }, el('strong', {}, p.title),
      el('span', {}, `${STORES[p.store]}, ${running ? `gratis bis ${moment(p.end)}` : `ab ${moment(p.start)}`}`));
  }));
}

renderCover();
renderNext();
document.querySelector(`[name=view][value=${state.view}]`).checked = true;
$('controls').addEventListener('submit', event => event.preventDefault());
$('controls').addEventListener('input', event => {
  const { name, value, id } = event.target;
  if (id === 'query') state.query = value;
  else state[name] = value;
  if (name === 'view') try { localStorage.setItem('album-view', value); } catch { /* see above */ }
  render();
});
render();
