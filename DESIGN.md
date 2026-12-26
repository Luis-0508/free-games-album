# Design: the game library

A desktop game library in the direction of Steam: the list of games on the left, large game art on the right.
The art does the talking, the interface stays slate and quiet. No Steam marks, icons or assets are used.

- **Mode:** Operate, with Experience moments on the start page and the game pages.
- **Signature:** the discount tag. Every game was a sale at −100 %: percentage, struck list price, 0.00. It is the
  same on covers, in the history and on game pages. Green belongs to money saved and "free now", nothing else.
- **Color:** slate blues (`--ground`, `--side`, `--raised`); `--accent` blue for selection, focus and the one button.
  Dark because it is read in the evening and because game art stands out on it.
- **Type:** Red Hat Display for headings, Red Hat Text for everything else, tabular figures for money.
- **Art:** 3:4 covers in the shelf, 16:9 in lists, hero pictures that fade into the page under a scrim. Without a
  portrait cover the wide picture is cropped; without any picture a night landscape is drawn from the title.
- **Accounts:** rows with dividers like the history, never cards. State is a dot plus words: blue is signed in, amber
  (`--warn`) needs you, hollow is unknown. Green stays with money. One running job, one line that says what happens.
- **Views:** library (savings, shelf, giveaways), history (by month, with the savings reached at each game), a
  page per game, and accounts (only in the app). Search and store filter live in the sidebar and apply to list, shelf and history.
- **Motion:** the cover travels between shelf and game page. On hover it tilts up and catches light. Both are off with
  `prefers-reduced-motion`.
- **Phone:** the sidebar becomes a search row, the shelf has two columns.

## Logo

`assets/logo.svg`: a shelf with two games and a price tag leaning against them, the newest game that cost nothing.
Accent blue, text white and deal green on a raised slate tile, so it works on light and dark grounds and from 16 px up.
Always use the tile, do not recolor or straighten the tag. The OpenLuis logo stays in the footer as the maker's mark.
