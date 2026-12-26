// Everything that starts another program: claiming, signing in and installing free-games-claimer.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, open, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { buildAlbum } from './build.js';
import { readClaims } from './claims.js';
import { applyPatch } from './patch.js';
import { DATA, OWN_CLAIMER, ROOT, claimerReady, findClaimer, readData, readSettings, saveSettings, writeData } from './settings.js';

// Tested commit of the "dev" branch; "main" still uses another browser
export const CLAIMER_COMMIT = 'e7b9597';
const STORE_TIMEOUT = 20 * 60_000;
const LOCK = path.join(DATA, 'run.lock');

export const readAccounts = () => readData('accounts.json', {});
async function saveAccount(store, change) {
  const accounts = await readAccounts();
  await writeData('accounts.json', { ...accounts, [store]: { ...accounts[store], ...change } });
}

// The daily task and the app must not open the same browser profile at once
export async function runningJob() {
  try {
    const lock = JSON.parse(await readFile(LOCK, 'utf8'));
    process.kill(lock.pid, 0);
    return lock;
  } catch (error) {
    if (error.code === 'EPERM') return { kind: 'claim' };
    return null;
  }
}
async function lock(kind) {
  if (await runningJob()) throw Object.assign(new Error('Another run is active'), { code: 'BUSY' });
  await mkdir(DATA, { recursive: true });
  await rm(LOCK, { force: true });
  const file = await open(LOCK, 'wx');
  await file.writeFile(JSON.stringify({ pid: process.pid, kind, startedAt: new Date().toISOString() }));
  await file.close();
}

function stop(child) {
  if (child.exitCode !== null || child.signalCode) return;
  if (child.connected) {
    child.send('stop');
    setTimeout(() => stopHard(child), 8000).unref();
  } else stopHard(child);
}
function stopHard(child) {
  if (child.exitCode !== null || child.signalCode) return;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  else child.kill();
}

function start(file, args, { signal, onLine, timeout, ...options }) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { windowsHide: true, ...options, stdio: ['ignore', 'pipe', 'pipe', ...options.ipc ? ['ipc'] : []] });
    const abort = () => stop(child);
    signal?.addEventListener('abort', abort, { once: true });
    const timer = timeout && setTimeout(() => { onLine('Stopped after the time limit'); stopHard(child); }, timeout);
    for (const stream of [child.stdout, child.stderr]) {
      let rest = '';
      stream.setEncoding('utf8').on('data', text => {
        const lines = (rest + text).split(/\r?\n|\r/);
        rest = lines.pop();
        // eslint-disable-next-line no-control-regex
        for (const line of lines) if (line.trim()) onLine(line.replaceAll(/\u001b\[[\d;?]*[A-Za-z]/g, ''));
      }).on('end', () => { if (rest.trim()) onLine(rest); });
    }
    child.on('error', reject);
    child.on('close', code => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (signal?.aborted) reject(signal.reason); else resolve(code);
    });
  });
}

export function readSignIn(line) {
  const name = /^Signed in as (.+?)(?: \([A-Z]{2}\))?$/.exec(line.trim())?.[1];
  if (name) return { signedIn: true, name };
  return /^Not signed in/.test(line) ? { signedIn: false, name: null } : null;
}

async function claimStore(claimer, store, { signal, onLine }) {
  const before = (await readClaims(claimer)).filter(g => g.store === store).length;
  let session = null;
  const code = await start(process.execPath, [`${store}.js`], {
    cwd: claimer, signal, timeout: STORE_TIMEOUT,
    // NOWAIT: signing in happens in the app, so a run never waits for someone at the keyboard
    env: { ...process.env, SHOW: '1', NOWAIT: '1', BROWSER_LOGIN: '1', BROWSER_SCALE: '0.8' },
    onLine: line => { session = readSignIn(line) ?? session; onLine(line); },
  });
  const added = (await readClaims(claimer)).filter(g => g.store === store).length - before;
  const at = new Date().toISOString();
  await saveAccount(store, { ...session && { session: { ...session, at } }, last: { at, ok: code === 0, added } });
  return { store, ok: code === 0, signedIn: session?.signedIn, added };
}

async function claim(context) {
  const settings = await readSettings();
  const claimer = findClaimer(settings);
  const results = [];
  for (const store of settings.stores) {
    context.onStep({ store });
    results.push(await claimStore(claimer, store, context));
  }
  context.onStep({ step: 'build' });
  await buildAlbum({ log: context.onLine });
  return { ok: results.every(r => r.ok), added: results.reduce((n, r) => n + r.added, 0), signedOut: results.filter(r => r.signedIn === false).map(r => r.store) };
}

async function session(action, stores, { signal, onLine }) {
  const settings = await readSettings();
  let failure = null;
  const answers = [];
  const code = await start(process.execPath, [path.join(ROOT, 'src', 'session.js'), action, findClaimer(settings), ...stores], {
    signal, ipc: true,
    onLine: line => { try { answers.push(JSON.parse(line)); } catch { onLine(line); } },
  });
  let { stores: enabled } = settings;
  for (const { store, error, signedIn, name } of answers) {
    if (error) { failure = error; continue; }
    onLine(`${store}: ${signedIn ? `signed in as ${name}` : 'not signed in'}`);
    await saveAccount(store, { session: { signedIn, name, at: new Date().toISOString() } });
    if (action === 'login' && signedIn && !enabled.includes(store)) enabled = [...enabled, store];
    if (action === 'logout') enabled = enabled.filter(s => s !== store);
  }
  if (enabled !== settings.stores) await saveSettings({ stores: enabled });
  if (failure) onLine(failure);
  return { ok: code === 0 && !failure && answers.length === stores.length, closed: failure === 'closed' };
}

async function install({ signal, onLine, onStep }) {
  const work = `${OWN_CLAIMER}.new`;
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  onStep({ step: 'download' });
  const response = await fetch(`https://codeload.github.com/vogler/free-games-claimer/tar.gz/${CLAIMER_COMMIT}`, { signal });
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
  const archive = path.join(work, 'claimer.tar.gz');
  await pipeline(response.body, createWriteStream(archive), { signal });
  const must = async (file, args, options = {}) => {
    const code = await start(file, args, { signal, onLine, cwd: work, ...options });
    if (code !== 0) throw new Error(`${path.basename(file)} ended with code ${code}`);
  };
  // Windows ships its own tar; the one of Git for Windows reads "C:" as a host name
  await must(process.platform === 'win32' ? path.join(process.env.windir, 'System32', 'tar.exe') : 'tar', ['-xzf', 'claimer.tar.gz', '--strip-components=1']);
  await unlink(archive);
  const [gog, patch] = await Promise.all([path.join(work, 'gog.js'), path.join(ROOT, 'patches', 'gog-sign-in.patch')].map(file => readFile(file, 'utf8')));
  await writeFile(path.join(work, 'gog.js'), applyPatch(gog, patch));
  onStep({ step: 'packages' });
  // The npm next to this Node.js. Packages may start "node" themselves, so it has to be on the path.
  const bin = path.dirname(process.execPath);
  const npm = path.join(bin, 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const flags = ['ci', '--omit=dev', '--no-audit', '--no-fund'];
  const [pathName = 'PATH'] = Object.keys(process.env).filter(name => name.toUpperCase() === 'PATH');
  const env = { ...process.env, [pathName]: `${bin}${path.delimiter}${process.env[pathName] ?? ''}` };
  await (existsSync(npm) ? must(process.execPath, [npm, ...flags], { env }) : must('npm', flags));
  onStep({ step: 'browser' });
  await must(process.execPath, [path.join('node_modules', 'patchright', 'cli.js'), 'install', 'chromium']);
  if (!claimerReady(work)) throw new Error('The download is incomplete');
  if (existsSync(OWN_CLAIMER)) throw new Error(`${OWN_CLAIMER} already exists`);
  await rename(work, OWN_CLAIMER);
  await saveSettings({ claimer: OWN_CLAIMER });
  return { ok: true };
}

const KINDS = {
  claim,
  login: (context, store) => session('login', [store], context),
  logout: (context, store) => session('logout', [store], context),
  check: async context => session('check', (await readSettings()).stores, context),
  setup: install,
};

// One job at a time, shared by the app and the daily task. The log of the last job stays in data/run.log.
export async function runJob(kind, { store, signal, onLine = () => {}, onStep = () => {} } = {}) {
  await lock(kind);
  const log = createWriteStream(path.join(DATA, 'run.log'));
  const context = { signal, onStep, onLine: line => { log.write(`${line}\n`); onLine(line); } };
  try {
    return await KINDS[kind](context, store);
  } catch (error) {
    if (!signal?.aborted) context.onLine(error.message);
    throw error;
  } finally {
    log.end();
    await rm(LOCK, { force: true });
  }
}

export function lastLog() {
  try {
    return readFileSync(path.join(DATA, 'run.log'), 'utf8').trim().split('\n').slice(-60);
  } catch {
    return [];
  }
}
