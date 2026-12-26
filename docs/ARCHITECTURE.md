# Architecture

How Free Games Album is put together and how data flows through it. Decisions
behind the structure are recorded in [`DECISIONS/`](DECISIONS/README.md).

## In one paragraph

A local app and a static page generator, both without dependencies. `node src/app-server.js` serves the library on
`127.0.0.1`, shows the linked accounts and starts free-games-claimer. The page generator works without it: `node src/build.js` reads the JSON files of free-games-claimer, adds
prices and pictures from the stores, and writes one `dist/index.html` plus pictures. That page opens from
disk, needs no server and makes no requests.

## Data flow

```mermaid
flowchart LR
  claimer["free-games-claimer<br>data/*.json"] --> claims["claims.js"]
  stores["GOG catalog<br>Epic giveaway feed"] --> catalog["catalog.js"]
  claims --> catalog
  catalog <--> cache["data/<br>catalog.json, art/"]
  catalog --> build["build.js"]
  page["page.html, style.css,<br>model.js, i18n.js, app.js"] --> build
  build --> dist["dist/index.html"]
```

In the app, the same page is rendered with `LIVE = true` from `data/album.json`:

```mermaid
flowchart LR
  window["app window"] <-->|"state stream, actions"| server["app-server.js<br>127.0.0.1"]
  task["daily task"] --> run["run.js"]
  server --> jobs["jobs.js"]
  run --> jobs
  jobs --> scripts["claimer scripts"]
  jobs --> session["session.js"]
  scripts --> profile["browser profile<br>of the claimer"]
  session --> profile
```

## Modules

| File | Owns |
|---|---|
| `src/claims.js` | Reads claim files. Only confirmed claims count. |
| `src/catalog.js` | All network access: prices, pictures, giveaways. Caches in `data/`. |
| `src/build.js` | Command line, page assembly, output. |
| `src/app-server.js` | The local app: pages, state stream, actions, window. Ends with its window. |
| `src/jobs.js` | Every program that is started: claim, sign in, check, sign out, set up. One at a time. |
| `src/session.js` | Opens the store page for signing in and reads whether an account is signed in. |
| `src/run.js` | One claim run for the daily task or cron. |
| `src/schedule.js` | Windows task and desktop icon. |
| `src/patch.js` | Applies the GOG patch without Git. |
| `installer/` | Windows installer: launcher, Inno Setup script, build and CI test. |
| `src/settings.js` | Paths, settings and files in `data/`. |
| `src/model.js` | Pure functions for totals, history, filter and sort. Used by build, page and tests. |
| `src/i18n.js` | German and English texts. |
| `src/app.js` | Views, routing by URL hash, interaction. |
| `src/page.html`, `src/style.css` | Markup and design, see [DESIGN.md](../DESIGN.md). |

## Invariants

- `model.js` and `i18n.js` import nothing: the build strips `export` and inlines them, because ES modules do not load
  from `file://`.
- Game data enters the page through `embedJson` and the DOM as text, never as HTML. A content security policy blocks
  every request except local pictures and fonts.
- Pictures are only downloaded from the store hosts in `IMAGE_HOSTS`, over HTTPS, up to 15 MB.
- At most six games are looked up at the same time.
- A failed lookup or download prints a warning, never fails the build, and is tried again on the next build.
- Money is added in cents, and currencies are never mixed.
- The first known price of a game is kept in `data/catalog.json`.

- The app listens on `127.0.0.1` only. It refuses foreign `Host` headers (DNS rebinding) and any action without its own
  `Origin` and a JSON body (cross-site requests). Values from the page are checked against fixed lists before use.
- Values reach PowerShell through environment variables, never as part of a script.
- Passwords are typed into the store's page only. Sign-ins live in the claimer's browser profile.
- An installed app (file `installed` next to `src`) keeps its data in `%LOCALAPPDATA%\Free Games Album`, because updates
  replace the program folder. It brings its own Node.js and npm.
- `data/run.lock` keeps the app and the daily task from opening that profile at the same time. A lock whose process is
  gone does not count.
- Claim runs use `NOWAIT=1`: signed out means "record it and go on", never "wait for someone at the keyboard".
- The setup installs a fixed commit of free-games-claimer (`CLAIMER_COMMIT` in `jobs.js`) and applies
  `patches/gog-sign-in.patch`. A new commit has to be checked against the patch; if it no longer applies, the setup stops.

## Claim files

`<claimer>/data/{epic-games,gog,prime-gaming}.json` have the shape
`{ user: { gameId: { title, time, url, status, offer? } } }`. A game counts with `status: "claimed"`, on Prime Gaming
also with `store: "internal"`. `offer` is optional and not written by upstream free-games-claimer:

```json
{ "listPrice": { "amount": 59.99, "currency": "EUR" }, "image": "https://cdn1.epicgames.com/...", "platforms": ["Windows"] }
```

## Testing

`npm test` runs `test/album.test.js` with the Node.js test runner. It covers parsing, totals, matching, limits,
texts and escaping. `test/app.test.js` covers the
rules for requests, input, jobs and accounts with a stand-in claimer and its own data folder (`ALBUM_DATA`). No test uses
the network, a real account or the real task. The interface is checked by hand with `npm run demo`.

## Extending

- **A store:** add it to `STORES` in `model.js`, a lookup in `catalog.js` and its picture host to `IMAGE_HOSTS`.
- **A language:** add a block to `TEXTS` in `i18n.js` and select it at the top of `app.js`.
