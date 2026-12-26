import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// A stand-in claimer and its own data folder: no test touches a real account, store or scheduled task
const work = await mkdtemp(path.join(tmpdir(), 'album-'));
const claimer = path.join(work, 'claimer');
process.env.ALBUM_DATA = path.join(work, 'data');
process.env.ALBUM_TASK = 'Free Games Album Test';
process.env.FGC_DIR = claimer;
const { createApp, readState } = await import('../src/app-server.js');
const { CLAIMER_COMMIT, readAccounts, readSignIn, runJob, runningJob } = await import('../src/jobs.js');
const { applyPatch } = await import('../src/patch.js');
const { renderPage } = await import('../src/build.js');
const { readSettings, saveSettings } = await import('../src/settings.js');

const EPIC = `import { writeFileSync } from 'node:fs';
console.log('Signed in as Test User (DE)');
writeFileSync('data/epic-games.json', JSON.stringify({ 'Test User': { one: { title: 'One', time: '2026-01-02 03:04:05.000', status: 'claimed' } } }));`;

let server;
let port;
before(async () => {
  await mkdir(path.join(claimer, 'data'), { recursive: true });
  await mkdir(path.join(claimer, 'node_modules', 'patchright'), { recursive: true });
  await Promise.all([['package.json', '{"type":"module"}'], ['node_modules/patchright/package.json', '{}'], ['epic-games.js', EPIC], ['gog.js', 'console.error("Not signed in!"); process.exit(1);']]
    .map(([file, text]) => writeFile(path.join(claimer, file), text)));
  server = createApp();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  ({ port } = server.address());
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await rm(work, { recursive: true, force: true });
});

function call(method, pathname, { body = '{}', ...headers } = {}) {
  return new Promise((resolve, reject) => {
    const own = method === 'POST' ? { Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json' } : {};
    const all = Object.fromEntries(Object.entries({ Host: `127.0.0.1:${port}`, ...own, ...headers }).filter(([, value]) => value !== null));
    const outgoing = request({ port, host: '127.0.0.1', method, path: pathname, headers: all }, async response => {
      let text = '';
      for await (const chunk of response) text += chunk;
      resolve({ status: response.statusCode, headers: response.headers, text });
    });
    outgoing.on('error', reject);
    outgoing.end(method === 'POST' ? body : undefined);
  });
}

test('other websites cannot read the app or start anything', async () => {
  assert.equal((await call('GET', '/', { Host: `evil.example:${port}` })).status, 403);
  assert.equal((await call('POST', '/api/claim', { Host: `evil.example:${port}` })).status, 403);
  for (const headers of [{ Origin: 'https://evil.example' }, { Origin: null }, { Origin: 'null' }, { 'Content-Type': 'text/plain' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await call('POST', '/api/store', { ...headers, body: '{"store":"gog","on":false}' })).status, 403, JSON.stringify(headers));
  }
  assert.equal((await call('GET', '/api/state', { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.deepEqual((await readSettings()).stores, ['epic-games', 'gog']);
  const page = await call('GET', '/');
  assert.equal(page.headers['x-frame-options'], 'DENY');
  assert.equal(page.headers['access-control-allow-origin'], undefined);
});

test('only pictures and fonts are served', async () => {
  assert.equal((await call('GET', '/assets/logo.svg')).status, 200);
  for (const file of ['/art/../settings.json', '/art/..%2fsettings.json', '/art/..%5csettings.json', '/data/settings.json', '/assets/fonts/OFL.txt', '/api/__proto__']) {
    assert.equal((await call('GET', file)).status, 404, file);
  }
  assert.equal((await call('POST', '/api/constructor')).status, 404);
});

test('invalid input is refused before anything starts', async () => {
  const refused = [['login', '{"store":"../x"}'], ['login', '{"store":"toString"}'], ['region', '{"country":"XX"}'], ['claim', 'no json'], ['store', '"text"']];
  if (process.platform === 'win32') refused.push(['schedule', '{"on":true,"time":"18:00; calc"}'], ['schedule', '{"on":true,"time":"24:00"}']);
  for (const [name, body] of refused) assert.equal((await call('POST', `/api/${name}`, { body })).status, 400, `${name} ${body}`);
  assert.equal((await call('POST', '/api/store', { body: `{"x":"${'a'.repeat(3000)}"}` })).status, 413);
});

test('only the page in the app may make requests', async () => {
  const album = { games: [], upcoming: [] };
  assert.match(await renderPage(album, { live: true }), /connect-src 'self'/);
  const file = await renderPage(album);
  assert.doesNotMatch(file, /connect-src/);
  assert.match(file, /LIVE = false/);
});

test('reads the sign-in from the output of the claimer', () => {
  assert.deepEqual(readSignIn('Signed in as Test User (DE)'), { signedIn: true, name: 'Test User' });
  assert.deepEqual(readSignIn('Signed in as someone'), { signedIn: true, name: 'someone' });
  assert.deepEqual(readSignIn('Not signed in anymore. Please login'), { signedIn: false, name: null });
  assert.equal(readSignIn('Already claimed'), null);
});

test('settings survive changes from the app', async () => {
  assert.equal((await call('POST', '/api/region', { body: '{"country":"US"}' })).status, 200);
  assert.equal((await call('POST', '/api/store', { body: '{"store":"prime-gaming","on":true}' })).status, 200);
  const { country, currency, stores } = await readSettings();
  assert.deepEqual({ country, currency, stores }, { country: 'US', currency: 'USD', stores: ['epic-games', 'gog', 'prime-gaming'] });
  await saveSettings({ stores: ['epic-games', 'gog'] });
});

test('a run is not started twice and can be cancelled', async () => {
  await writeFile(path.join(claimer, 'epic-games.js'), 'console.log("waiting"); setInterval(() => {}, 1000);');
  const abort = new AbortController();
  let waiting;
  const started = new Promise(resolve => { waiting = resolve; });
  const run = runJob('claim', { signal: abort.signal, onLine: line => line === 'waiting' && waiting() });
  await started;
  assert.equal((await runningJob()).kind, 'claim');
  assert.equal((await call('POST', '/api/claim')).status, 409);
  await assert.rejects(runJob('claim'), { code: 'BUSY' });
  abort.abort();
  await assert.rejects(run, { name: 'AbortError' });
  assert.equal(await runningJob(), null);
  await writeFile(path.join(claimer, 'epic-games.js'), EPIC);
});

test('a lock left by a crash does not block the next run', async () => {
  await writeFile(path.join(process.env.ALBUM_DATA, 'run.lock'), '{"pid":999999999,"kind":"claim"}');
  assert.equal(await runningJob(), null);
});

test('a run records account, new games and errors per store', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  const { ok, added, signedOut } = await runJob('claim');
  assert.deepEqual({ ok, added, signedOut }, { ok: false, added: 1, signedOut: ['gog'] });
  const accounts = await readAccounts();
  assert.equal(accounts['epic-games'].session.name, 'Test User');
  assert.equal(accounts['epic-games'].last.added, 1);
  assert.equal(accounts.gog.session.signedIn, false);
  const epic = (await readState()).stores.find(s => s.id === 'epic-games');
  assert.deepEqual(epic.accounts, [{ name: 'Test User', games: 1 }]);
  assert.match(await readFile(path.join(process.env.ALBUM_DATA, 'run.log'), 'utf8'), /Not signed in!/);
});

test('a patch only applies where every line matches', () => {
  const patch = '--- a/x\n+++ b/x\n@@ -1,3 +1,4 @@\n one\n-two\n+2\n+2.5\n three\n@@ -5 +6 @@\n-five\n+5\n';
  assert.equal(applyPatch('one\r\ntwo\r\nthree\r\nfour\r\nfive\r\n', patch), 'one\n2\n2.5\nthree\nfour\n5\n');
  assert.throws(() => applyPatch('one\nTWO\nthree\nfour\nfive\n', patch), /does not fit/);
  assert.throws(() => applyPatch('one\n', 'nothing'), /empty/);
});

test('the GOG patch names the commit the setup installs', async () => {
  const patch = await readFile(new URL('../patches/gog-sign-in.patch', import.meta.url), 'utf8');
  assert.ok(patch.includes(`at ${CLAIMER_COMMIT}`));
  assert.match(patch, /^--- a\/gog\.js\n\+\+\+ b\/gog\.js$/m);
});
