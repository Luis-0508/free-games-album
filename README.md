# Free Games Album

A game library for the free games you claim: what you own, when it arrived, and what it would have cost.

It is a dashboard for **[free-games-claimer](https://github.com/vogler/free-games-claimer)** by Ralf Vogler, which claims
free games on the Epic Games Store, GOG and Prime Gaming. The claimer does the work; this project only reads the files it
writes and turns them into a page.

![Library with fictional demo games](docs/library.png)

*Demo data with fictional games.*

## What it shows

- Number of games and money saved, in total, per store and per month
- All games with cover art, sorting, store filter and search, and a page per game
- The history by month, with the savings reached at each game
- Epic giveaways that are running or announced

The interface is in German.

## Usage

Requires Node.js 20 or newer. There is nothing to install.

```sh
npm run build                              # reads ~/tools/free-games-claimer
npm run build -- --claimer /path/to/claimer
npm run demo                               # fictional games
npm test
```

Then open `dist/index.html`. The page is static and needs no server. `FGC_DIR` can be set instead of `--claimer`.
Run the build after each claimer run to keep the library current.

## Where the numbers come from

"Saved" is the regular list price in the store, not a sale price. The first known price is kept, so past savings do not
change later. Games without a known price are shown as such and never guessed.

| Store | Price and pictures |
|---|---|
| GOG | Public GOG catalog, matched by the exact store page |
| Epic Games | `offer` field in the claimer's `data/epic-games.json`, see below |
| Prime Gaming | No price available |

The portrait cover of an Epic game comes from Epic's giveaway feed, so it is only found while the game is free.
That feed does not reliably include the original price, and free-games-claimer does not store it.
The library therefore reads an optional `offer` object per game:

```json
{ "listPrice": { "amount": 59.99, "currency": "EUR" }, "image": "https://cdn1.epicgames.com/...", "platforms": ["Windows"] }
```

Upstream free-games-claimer does not write this field; it needs a small local change that reads it from the product page.
Without it, Epic games appear without price and usually without pictures. Prices can also be set by hand in `data/prices.json`, using the
keys from `data/catalog.json`:

```json
{ "epic-games/user/game-id": 19.99 }
```

## Privacy

Claims, account names, pictures and the finished page stay in `data/` and `dist/`, which are not part of the repository.
The build contacts only GOG, Epic Games and their image servers. The page itself makes no network requests.

## Credits

- [free-games-claimer](https://github.com/vogler/free-games-claimer) by Ralf Vogler and contributors (AGPL-3.0). No code from it is included here.
- [Red Hat Display and Red Hat Text](https://github.com/RedHatOfficial/RedHatFont), SIL Open Font License 1.1, see `assets/fonts/OFL.txt`.

Ein Projekt von OpenLuis. Not affiliated with Epic Games, GOG, Amazon or Valve.
