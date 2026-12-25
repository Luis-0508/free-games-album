<div align="center">

<img src="assets/openluis-mark-256.png" alt="" width="80" height="80">

# Free Games Album

**A game library for everything you claimed for free on Epic Games, GOG and Prime Gaming, and what it saved you.**

[![CI](https://github.com/Luis-0508/free-games-album/actions/workflows/ci.yml/badge.svg)](https://github.com/Luis-0508/free-games-album/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-none-4d6b2f)](package.json)
[![License](https://img.shields.io/badge/license-AGPL--3.0-4d6b2f)](LICENSE)

**[Open the live demo](https://luis-0508.github.io/free-games-album/)**

<a href="https://luis-0508.github.io/free-games-album/"><img src="docs/images/library.png" alt="Library with the number of games, the money saved and a shelf of covers, each with a minus 100 percent tag" width="900"></a>

<sub>Demo with fictional games. With your own claims you see the real covers from the stores.</sub>

</div>

## Overview

[free-games-claimer](https://github.com/vogler/free-games-claimer) by Ralf Vogler claims free games on the Epic Games
Store, GOG and Prime Gaming for you. After a few months you own a pile of games and no longer know what is in it.

Free Games Album is the dashboard for it. It reads the files the claimer writes, looks up prices and covers, and builds
one page you open with a double click. There is no server, no account and nothing to install besides Node.js.

## Features

**Every game is −100%.** Each game shows its list price struck through and the 0.00 you paid. The start page adds it up,
in total and per store.

**A real library.** Covers, search, store filter, sorting, and a page per game with its artwork and details.

**A history.** Month by month: what arrived, and how much you had saved by then.

**What is free next.** Running and announced Epic giveaways, with picture, date and link.

**Honest numbers.** The first known list price is kept, so savings never change with a sale. Unknown prices are shown as
unknown, never guessed.

**Private.** Your claims stay on your computer. The page makes no network requests.

**English and German**, chosen by your browser. Works on phones too.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/history.png" alt="History grouped by month with the total saved at each game"></td>
    <td width="50%"><img src="docs/images/game.png" alt="Page of one game with artwork, price tag, claim date, platform, developer and genre"></td>
  </tr>
  <tr>
    <td><b>History.</b> What arrived when, and the running total.</td>
    <td><b>Game page.</b> Artwork, price, date and a link to the store.</td>
  </tr>
</table>

## Quick start

You need [Node.js](https://nodejs.org/) 22 or newer and a
[free-games-claimer](https://github.com/vogler/free-games-claimer) that has claimed at least one game.

```bash
git clone https://github.com/Luis-0508/free-games-album.git
cd free-games-album
npm run build -- --claimer /path/to/free-games-claimer
```

Then open `dist/index.html`. To look around first, run `npm run demo` instead.

**Claimer in Docker?** Copy its data out of the container, then build:

```bash
mkdir -p claimer
docker cp fgc:/fgc/data claimer/data
npm run build -- --claimer claimer
```

**Keep it current.** Run the build right after each claimer run, for example in the same scheduled task or cron job.
Epic prices and covers are only available while a game is free, so do not wait too long.

### Options

| Option | Default | Meaning |
|---|---|---|
| `--claimer <folder>` | `~/tools/free-games-claimer` | Folder that contains the claimer's `data` folder. `FGC_DIR` works too. |
| `--country <code>` | `DE` | Store country for prices, for example `US` |
| `--currency <code>` | `EUR` | Currency for prices, for example `USD` |
| `--out <folder>` | `dist` | Where to write the page |

Set country and currency before the first build: known prices are kept.

## Where prices and covers come from

| Store | Source |
|---|---|
| GOG | Public GOG catalog, at any time |
| Epic Games | Epic's giveaway feed, while the game is free. The feed does not always include the regular price. |
| Prime Gaming | No source; the game is listed without a price |

You can set a missing or wrong price in `data/prices.json`. The keys are in `data/catalog.json`:

```json
{ "epic-games/your-name/game-id": 19.99 }
```

## Development

```bash
npm test
npm run demo
```

There are no dependencies to install.

## Architecture

```text
src/claims.js    reads the claimer's files
src/catalog.js   prices, pictures and giveaways from the stores
src/build.js     writes dist/index.html
src/app.js       the page: views, routing, interaction
src/model.js     totals, history, filter and sort
src/i18n.js      English and German texts
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Design: [DESIGN.md](DESIGN.md), [PRODUCT.md](PRODUCT.md).

## Project status

Works with Epic Games and GOG claims and is built daily by its author on Windows. Prime Gaming follows the claimer's file
format but has not been tried with a real Prime account. Games you owned before using the claimer are not listed.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Security

Please do not report security-sensitive issues publicly. See [SECURITY.md](SECURITY.md).

## Credits

- [free-games-claimer](https://github.com/vogler/free-games-claimer) by Ralf Vogler and contributors (AGPL-3.0) does the
  claiming. No code from it is included here.
- [Red Hat Display and Red Hat Text](https://github.com/RedHatOfficial/RedHatFont), SIL Open Font License 1.1, see
  [`assets/fonts/OFL.txt`](assets/fonts/OFL.txt).

A project by OpenLuis. Not affiliated with Epic Games, GOG, Amazon or Valve.

## License

[AGPL-3.0](LICENSE)
