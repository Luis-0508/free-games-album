// The app: serves the library on this computer only, shows accounts and starts jobs. Ends when its window is closed.
// Usage: node src/app-server.js [--claimer <folder>] [--port <number>] [--no-window]
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildAlbum, renderPage } from './build.js';
import { readClaims } from './claims.js';
import { lastLog, readAccounts, runJob, runningJob } from './jobs.js';
import { STORES } from './model.js';
import { createShortcut, readSchedule, saveSchedule, supported } from './schedule.js';
import { DATA, REGIONS, ROOT, claimerReady, findClaimer, readData, readSettings, saveSettings, writeData } from './settings.js';

const NAME = 'free-games-album';
const TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const FOLDERS = { '/assets/fonts/': path.join(ROOT, 'assets', 'fonts'), '/assets/': path.join(ROOT, 'assets'), '/art/': path.join(DATA, 'art') };

let job = null; // { kind, store, step, startedAt, lines, stop }
let result = null; // how the last job of this window ended
let schedule = { supported, loading: supported };

export async function readState() {
  const settings = await readSettings();
  const claimer = findClaimer(settings);
  const [accounts, claims, album, other] = await Promise.all([readAccounts(), readClaims(claimer), readData('album.json', {}), job ? null : runningJob()]);
  const games = store => Object.entries(Object.groupBy(claims.filter(g => g.store === store), g => g.account)).map(([name, list]) => ({ name, games: list.length }));
  return {
    ready: claimerReady(claimer), claimer, exists: existsSync(claimer), builtAt: album.builtAt ?? null, country: settings.country, regions: REGIONS,
    stores: Object.keys(STORES).map(id => ({ id, on: settings.stores.includes(id), session: accounts[id]?.session ?? null, last: accounts[id]?.last ?? null, accounts: games(id) })),
    schedule, shortcut: supported, result,
    job: job ? { kind: job.kind, store: job.store, step: job.step, startedAt: job.startedAt } : other && { kind: other.kind, startedAt: other.startedAt, other: true },
    log: job ? job.lines.slice(-60) : lastLog(),
  };
}

const clients = new Set();
let sent = '';
let pushing = false;
async function push() {
  if (pushing || !clients.size) return;
  pushing = true;
  try {
    const next = JSON.stringify(await readState());
    if (next !== sent) for (const client of clients) client.write(`data: ${next}\n\n`);
    sent = next;
  } catch (error) {
    console.error(error.message);
  } finally {
    pushing = false;
  }
}

class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

async function begin(kind, store) {
  if (job || await runningJob()) throw new Refused(409, 'busy');
  const abort = new AbortController();
  job = { kind, store, step: null, startedAt: new Date().toISOString(), lines: [], stop: () => abort.abort() };
  result = null;
  const done = outcome => { result = { kind, store, at: new Date().toISOString(), ...outcome }; job = null; push(); };
  runJob(kind, { store, signal: abort.signal, onLine: line => job.lines.push(line), onStep: step => Object.assign(job, { step: null }, step) })
    .then(done, () => done({ ok: false, stopped: abort.signal.aborted }));
}

const oneStore = ({ store }) => { if (!Object.hasOwn(STORES, store)) throw new Refused(400, 'store'); return store; };
const needsClaimer = async () => { if (!claimerReady(findClaimer(await readSettings()))) throw new Refused(409, 'claimer'); };
const ACTIONS = {
  async claim() { await needsClaimer(); if (!(await readSettings()).stores.length) throw new Refused(409, 'stores'); await begin('claim'); },
  async check() { await needsClaimer(); await begin('check'); },
  async login(body) { const store = oneStore(body); await needsClaimer(); await begin('login', store); },
  async logout(body) { const store = oneStore(body); await needsClaimer(); await begin('logout', store); },
  async setup() { if (existsSync(findClaimer(await readSettings()))) throw new Refused(409, 'exists'); await begin('setup'); },
  async stop() { job?.stop(); },
  async store(body) {
    const store = oneStore(body);
    const { stores } = await readSettings();
    await saveSettings({ stores: Object.keys(STORES).filter(id => id === store ? body.on === true : stores.includes(id)) });
  },
  async region({ country }) {
    if (!Object.hasOwn(REGIONS, country)) throw new Refused(400, 'country');
    await saveSettings({ country, currency: REGIONS[country] });
  },
  async schedule({ on, time }) {
    if (!supported) throw new Refused(400, 'platform');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Refused(400, 'time');
    await saveSchedule({ on: on === true, time });
    schedule = await readSchedule();
  },
  async shortcut() { if (!supported) throw new Refused(400, 'platform'); await createShortcut(); },
};

async function readBody(request) {
  let text = '';
  for await (const chunk of request.setEncoding('utf8')) if ((text += chunk).length > 2000) throw new Refused(413, 'size');
  try {
    const body = JSON.parse(text || '{}');
    if (body && typeof body === 'object') return body;
  } catch { /* answered below */ }
  throw new Refused(400, 'json');
}

const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store' };

async function answer(request, response) {
  const { port } = request.socket.address();
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  // Other websites must not reach the app: a foreign Host is DNS rebinding, a foreign Origin a cross-site request
  if (!hosts.includes(request.headers.host)) throw new Refused(403, 'host');
  const { pathname } = new URL(request.url, `http://${request.headers.host}`);
  const site = request.headers['sec-fetch-site'];
  if (pathname !== '/' && site && site !== 'same-origin' && site !== 'none') throw new Refused(403, 'site');

  if (request.method === 'POST') {
    if (request.headers.origin !== `http://${request.headers.host}` || !request.headers['content-type']?.startsWith('application/json')) throw new Refused(403, 'origin');
    const name = pathname.replace('/api/', '');
    if (!Object.hasOwn(ACTIONS, name)) throw new Refused(404, 'unknown');
    await ACTIONS[name](await readBody(request));
    response.writeHead(200, { ...HEADERS, 'Content-Type': 'application/json' }).end('{}');
    return push();
  }
  if (request.method !== 'GET') throw new Refused(405, 'method');
  if (pathname === '/') {
    const page = await renderPage(await readData('album.json', { games: [], upcoming: [] }), { live: true });
    return response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  }
  if (pathname === '/api/name') return response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/plain' }).end(NAME);
  if (pathname === '/api/state') {
    response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream' });
    response.write(`data: ${JSON.stringify(await readState())}\n\n`);
    clients.add(response);
    response.on('close', () => { clients.delete(response); idleSince = Date.now(); });
    return;
  }
  const folder = Object.keys(FOLDERS).find(prefix => pathname.startsWith(prefix));
  const file = folder && pathname.slice(folder.length);
  if (!file || !/^[\w-]+(\.[\w-]+)*$/.test(file) || !TYPES[path.extname(file)]) throw new Refused(404, 'unknown');
  const content = await readFile(path.join(FOLDERS[folder], file)).catch(() => { throw new Refused(404, 'unknown'); });
  response.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(file)] }).end(content);
}

export function createApp() {
  return createServer((request, response) => {
    answer(request, response).catch(error => {
      if (!error.status) console.error(error);
      if (!response.headersSent) response.writeHead(error.status ?? 500, { ...HEADERS, 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: error.status ? error.message : 'failed' }));
    });
  });
}

function openWindow(url) {
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map(dir => path.join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(file => existsSync(file));
  const [file, args] = process.platform === 'win32' ? edge ? [edge, [`--app=${url}`]] : ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(file, args, { detached: true, stdio: 'ignore' }).on('error', () => console.log(`Open ${url}`)).unref();
}

let idleSince = Date.now() + 45_000; // time for the browser to start
async function main() {
  const { values } = parseArgs({ options: { claimer: { type: 'string' }, port: { type: 'string', default: '47830' }, 'no-window': { type: 'boolean' } } });
  if (values.claimer) {
    if (!claimerReady(path.resolve(values.claimer))) throw new Error(`No usable free-games-claimer in ${values.claimer}. It needs the dev branch with its packages installed.`);
    await saveSettings({ claimer: path.resolve(values.claimer) });
  }
  // A second start only opens another window of the running app
  const { url: running } = await readData('app.json', {});
  if (running && await fetch(`${running}api/name`, { signal: AbortSignal.timeout(2000) }).then(r => r.text()).catch(() => '') === NAME) {
    console.log(`Already running: ${running}`);
    if (!values['no-window']) openWindow(running);
    return;
  }
  const server = createApp();
  let port = Number(values.port);
  server.on('error', error => {
    if (!port || !['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
    server.listen(port = 0, '127.0.0.1'); // taken by another program: any free port will do
  });
  server.on('listening', async () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    await writeData('app.json', { url });
    console.log(`Free Games Album: ${url}`);
    if (!values['no-window']) openWindow(url);
    setInterval(push, 1000);
    setInterval(() => {
      if (!clients.size && !job && Date.now() - idleSince > 15_000 && !values['no-window']) process.exit();
    }, 3000);
    readSchedule().then(value => { schedule = value; }, () => { schedule = { supported, failed: true }; }).then(push);
    if (!(await readData('album.json', null)) && claimerReady(findClaimer(await readSettings()))) buildAlbum().catch(error => console.error(error.message));
  });
  server.listen(port, '127.0.0.1');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
