# Architecture

How Free Games Album is put together and how data flows through it. Decisions
behind the structure are recorded in [`DECISIONS/`](DECISIONS/README.md).

## In one paragraph

A static page generator without dependencies. `node src/build.js` reads the JSON files of free-games-claimer, adds
prices and pictures from the stores, and writes one `dist/index.html` plus pictures. The page opens from disk, needs
no server and makes no requests.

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

## Modules

| File | Owns |
|---|---|
| `src/claims.js` | Reads claim files. Only confirmed claims count. |
| `src/catalog.js` | All network access: prices, pictures, giveaways. Caches in `data/`. |
| `src/build.js` | Command line, page assembly, output. |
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

## Claim files

`<claimer>/data/{epic-games,gog,prime-gaming}.json` have the shape
`{ user: { gameId: { title, time, url, status, offer? } } }`. A game counts with `status: "claimed"`, on Prime Gaming
also with `store: "internal"`. `offer` is optional and not written by upstream free-games-claimer:

```json
{ "listPrice": { "amount": 59.99, "currency": "EUR" }, "image": "https://cdn1.epicgames.com/...", "platforms": ["Windows"] }
```

## Testing

`npm test` runs `test/album.test.js` with the Node.js test runner. It covers parsing, totals, matching, limits,
texts and escaping. It uses no network. The interface is checked by hand with `npm run demo`.

## Extending

- **A store:** add it to `STORES` in `model.js`, a lookup in `catalog.js` and its picture host to `IMAGE_HOSTS`.
- **A language:** add a block to `TEXTS` in `i18n.js` and select it at the top of `app.js`.
