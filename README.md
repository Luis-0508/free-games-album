<div align="center">

<img src="assets/logo.svg" alt="" width="96" height="96">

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

Free Games Album is the app for it. It sets the claimer up, shows which accounts are linked, runs it every day and turns
the result into a library with prices and covers. It runs on your own computer.

## Features

**Every game is −100%.** Each game shows its list price struck through and the 0.00 you paid. The start page adds it up,
in total and per store.

**A real library.** Covers, search, store filter, sorting, and a page per game with its artwork and details.

**Accounts in one place.** Which account is linked to which store, whether it is still signed in, and when it last ran.
Sign in, sign out, claim now or set the daily time without a terminal.

**A history.** Month by month: what arrived, and how much you had saved by then.

**What is free next.** Running and announced Epic giveaways, with picture, date and link.

**Honest numbers.** The first known list price is kept, so savings never change with a sale. Unknown prices are shown as
unknown, never guessed.

**Private.** Your claims stay on your computer. You type passwords only into the store's own page, never into the app.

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
  <tr>
    <td colspan="2"><img src="docs/images/accounts.png" alt="Accounts page with the linked account of each store, buttons to sign in and claim, and the daily schedule"></td>
  </tr>
  <tr>
    <td colspan="2"><b>Accounts.</b> Who is signed in where, when it last ran, and the daily schedule.</td>
  </tr>
</table>

## Quick start

**Windows 10 and 11:** [download the installer](https://github.com/Luis-0508/free-games-album/releases/latest) and run it.
It needs nothing else and no administrator. It is not signed, so Windows may warn you: choose *More info*, then
*Run anyway*.

The app opens in its own window. Under **Accounts**:

1. **Download and set up** fetches free-games-claimer and its browser (about 1 GB), unless you already have it in
   `~/tools/free-games-claimer`.
2. **Sign in** opens the page of the store. The app notices when you are done.
3. **Claim now** gets the current free games. On Windows you can also turn on the daily run and put an icon on the desktop.

To look around first, open the [live demo](https://luis-0508.github.io/free-games-album/).

### From source

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/Luis-0508/free-games-album.git
cd free-games-album
npm start
```

**Already using free-games-claimer?** `npm start -- --claimer /path/to/free-games-claimer`. It has to be the `dev` branch
with its packages installed; `main` uses another browser.

**On macOS and Linux** the daily run is up to you, for example with cron: `node src/run.js`. The app itself has only been
tried on Windows.

### Without the app

The library also works as a plain page without any program behind it, for example next to a claimer in Docker:

```bash
mkdir -p claimer
docker cp fgc:/fgc/data claimer/data
npm run build -- --claimer claimer
```

Then open `dist/index.html`. Run the build after each claimer run: Epic prices and covers are only available while a game
is free.

### Options for `npm run build`

| Option | Default | Meaning |
|---|---|---|
| `--claimer <folder>` | the one the app uses | Folder that contains the claimer's `data` folder. `FGC_DIR` works too. |
| `--country <code>` | `DE`, or as set in the app | Store country for prices, for example `US` |
| `--currency <code>` | `EUR`, or as set in the app | Currency for prices, for example `USD` |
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

There are no dependencies to install. `installer/build.ps1` builds the Windows installer with
[Inno Setup 6](https://jrsoftware.org/isinfo.php). A pushed tag such as `v1.1.0` builds, tries and publishes it.

## Architecture

```text
src/claims.js    reads the claimer's files
src/catalog.js   prices, pictures and giveaways from the stores
src/build.js     writes dist/index.html
src/app-server.js the app: local server, accounts, jobs
src/app.js       the page: views, routing, interaction
src/model.js     totals, history, filter and sort
src/i18n.js      English and German texts
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Design: [DESIGN.md](DESIGN.md), [PRODUCT.md](PRODUCT.md).

## Project status

Works with Epic Games and GOG and runs daily on its author's Windows PC. The setup
installs a tested commit of free-games-claimer and fixes its GOG sign-in check with a
[small patch](patches/gog-sign-in.patch), because the store changed its menu. Prime Gaming follows the claimer's file
format but has not been tried with a real Prime account. The app does not solve captchas; when a store asks for one, sign in again. Games you owned before using the claimer are not listed.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Security

Please do not report security-sensitive issues publicly. See [SECURITY.md](SECURITY.md).

## Credits

- [free-games-claimer](https://github.com/vogler/free-games-claimer) by Ralf Vogler and contributors (AGPL-3.0) does the
  claiming. The only code from it here is the context of [`patches/gog-sign-in.patch`](patches/gog-sign-in.patch).
- [Node.js](https://nodejs.org/) is part of the Windows installer, with its license in the `node` folder.
- [Red Hat Display and Red Hat Text](https://github.com/RedHatOfficial/RedHatFont), SIL Open Font License 1.1, see
  [`assets/fonts/OFL.txt`](assets/fonts/OFL.txt).

A project by [Luis-0508](https://github.com/Luis-0508). Not affiliated with Epic Games, GOG, Amazon or Valve.

## License

[AGPL-3.0](LICENSE)
