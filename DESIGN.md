# Design: the game library

A desktop game library in the direction of Steam: the list of games on the left, large game art on the right.
The art does the talking, the interface stays slate and quiet. No Steam marks, icons or assets are used.

- **Mode:** Operate, with Experience moments on the start page and the game pages.
- **Signature:** the discount tag. Every game was a sale at −100 %: percentage, struck list price, 0,00 €. It is the
  same on covers, in the history and on game pages. Green belongs to money saved and "free now", nothing else.
- **Color:** slate blues (`--ground`, `--side`, `--raised`); `--accent` blue for selection, focus and the one button.
  Dark because it is read in the evening and because game art stands out on it.
- **Type:** Red Hat Display for headings, Red Hat Text for everything else, tabular figures for money.
- **Art:** 3:4 covers in the shelf, 16:9 in lists, hero pictures that fade into the page under a scrim. Without a
  portrait cover the wide picture is cropped; without any picture a night landscape is drawn from the title.
- **Views:** Bibliothek (savings, shelf, giveaways), Verlauf (by month, with the savings reached at each game), and a
  page per game. Search and store filter live in the sidebar and apply to list, shelf and history.
- **Motion:** the cover travels between shelf and game page. On hover it tilts up and catches light. Both are off with
  `prefers-reduced-motion`.
- **Phone:** the sidebar becomes a search row, the shelf has two columns.
