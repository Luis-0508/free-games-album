// Signs in to a store, checks the sign-in or removes it, in the browser profile of free-games-claimer.
// The person types the password into the store's own page. This script only reads whether an account is signed in.
// Usage: node src/session.js <login|check|logout> <claimer folder> <store>...    Prints one JSON line per store.
import { createRequire } from 'node:module';
import path from 'node:path';

const [action, claimer, ...stores] = process.argv.slice(2);
const { chromium } = createRequire(path.join(claimer, 'package.json'))('patchright');
const report = value => console.log(JSON.stringify(value));
const LOGIN_MINUTES = 15;

const SITES = {
  'epic-games': {
    cookies: /(^|\.)epicgames\.com$/,
    home: 'https://store.epicgames.com/en-US/free-games',
    login: page => page.goto('https://www.epicgames.com/id/login?lang=en-US&noHostRedirect=true&redirectUrl=https://store.epicgames.com/en-US/free-games', { waitUntil: 'domcontentloaded' }),
    async account(page) {
      if (new URL(page.url()).hostname !== 'store.epicgames.com') return null;
      const menu = page.locator('egs-navigation').first();
      const signedIn = await menu.getAttribute('isloggedin', { timeout: 15000 });
      return { signedIn: signedIn === 'true', name: signedIn === 'true' ? await menu.getAttribute('displayname') : null };
    },
  },
  gog: {
    cookies: /(^|\.)gog\.com$/,
    home: 'https://www.gog.com/en',
    login: page => page.locator('button[gog-menu-v3-auth-action="login"]:visible').first().click({ timeout: 15000 }),
    async account(page) {
      const response = await page.context().request.get('https://menu.gog.com/v1/account/basic');
      if (!response.ok()) return null;
      const { isLoggedIn, username } = await response.json();
      return { signedIn: isLoggedIn === true, name: isLoggedIn ? username : null };
    },
  },
  'prime-gaming': {
    cookies: /(^|\.)amazon\.[a-z.]+$/,
    home: 'https://luna.amazon.com/claims/home',
    login: page => page.locator('button:has-text("Sign in")').first().click({ timeout: 15000 }),
    async account(page) {
      if (!new URL(page.url()).hostname.startsWith('luna.amazon.')) return null;
      const [name, signIn] = ['[data-a-target="user-dropdown-first-name-text"]', 'button:has-text("Sign in")'];
      await Promise.any([name, signIn].map(selector => page.waitForSelector(selector, { state: 'attached', timeout: 15000 })));
      if (await page.locator(name).count()) return { signedIn: true, name: (await page.locator(name).first().innerText()).trim() };
      return { signedIn: false, name: null };
    },
  },
};

const visible = action === 'login';
const context = await chromium.launchPersistentContext(process.env.BROWSER_DIR || path.join(claimer, 'data', 'browser'), {
  headless: false, // Epic shows a captcha to headless browsers
  viewport: null,
  locale: 'en-US',
  args: ['--hide-crash-restore-bubble', ...visible ? ['--start-maximized'] : ['--window-position=-32000,-32000', '--window-size=1400,900']],
});
let closed = false;
context.on('close', () => { closed = true; });
process.on('message', message => { if (message === 'stop') context.close().catch(() => {}); });

try {
  const page = context.pages()[0] ?? await context.newPage();
  for (const store of stores) {
    const site = SITES[store];
    if (action === 'logout') {
      await context.clearCookies({ domain: site.cookies });
      report({ store, signedIn: false, name: null });
      continue;
    }
    let account = null;
    for (let attempt = 0; attempt < 2 && !account; attempt++) {
      await page.goto(site.home, { waitUntil: 'domcontentloaded' });
      account = await site.account(page).catch(error => { if (closed) throw error; console.error(error.message.split('\n')[0]); return null; });
    }
    if (action === 'login' && !account?.signedIn) {
      await site.login(page).catch(error => { if (closed) throw error; }); // the person can still click "Sign in"
      const deadline = Date.now() + LOGIN_MINUTES * 60_000;
      while (!closed && !account?.signedIn && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        account = await site.account(page).catch(() => account);
      }
      if (account?.signedIn) await new Promise(resolve => setTimeout(resolve, 3000)); // let the store finish its redirects
    }
    if (closed && !account?.signedIn) throw new Error('closed');
    if (account) report({ store, ...account });
    else {
      report({ store, error: `No answer from ${store}` });
      process.exitCode = 1;
    }
  }
} catch (error) {
  report({ error: closed ? 'closed' : error.message.split('\n')[0] });
  process.exitCode = 1;
} finally {
  await context.close().catch(() => {});
  if (process.connected) process.disconnect();
}
