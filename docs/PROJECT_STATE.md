# Project state

Narrative snapshot of where Free Games Album stands. **The repository is
authoritative:** if git, the code or GitHub issues disagree with this
file, trust them and correct this file.

- Last updated: 2026-12-26
- Verified against: `main` at `238b705`

## What exists

- Reads the claim files of free-games-claimer for Epic Games, GOG and Prime Gaming.
- Adds list prices, covers, hero pictures, developer and genres; keeps the first known price.
- Library with search, store filter and sorting, a page per game, a history by month and Epic giveaways.
- App with linked accounts, sign-in, claiming, daily schedule (Windows) and first setup.
- Windows installer with its own Node.js, built and tried on a clean Windows by `installer.yml`. Not signed.
- German and English interface, chosen by the browser language.
- Demo with fictional games, published to GitHub Pages from `main`.

See [ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together and
[DECISIONS/](DECISIONS/README.md) for why.

## Active work

- None.

## Blockers

- None.

## Next priorities

- None planned.

## Known limitations

- Epic: price and pictures are found while the game is free. Epic's feed sometimes reports no price; those games
  show "Price unknown" until a price is set in `data/prices.json`.
- The original free-games-claimer fails on GOG at the pinned commit. The setup patches it; a claimer installed by hand
  needs `patches/gog-sign-in.patch` as well.
- The app has only been tried on Windows. Signing in to Prime Gaming has not been tried with a real account.
- Sign-ins are as of the last run or check, not live.
- Prime Gaming: no source for prices or pictures.
- The page is a snapshot of the last build.
