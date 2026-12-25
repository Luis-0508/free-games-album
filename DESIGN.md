# Design: the stock book

A stamp collector's stock book. Every claimed game is a stamp, its list price is the face value, and the
cancellation carries the claim date. The value of the collection is literally the money saved.

- **Mode:** Operate/Read. The stamps carry the character, controls stay quiet and familiar.
- **Ground:** bottle green cloth cover (`--cloth`) around black stock pages (`--page`). Dark because it is
  read in the evening and because stock pages are black so that stamps stand out.
- **Stamps:** white gummed paper (`--paper`) with perforated edges, sizes in multiples of the 12px
  perforation. Higher value, larger format: under 15, under 40, 40 and up. Within a day the most valuable
  stamp comes first, so each day opens with its largest piece.
- **Cancellation:** date stamp with wavy lines, across the lower edge of the picture: light on the picture,
  dark on the paper. It leaves the title art of the cover readable.
- **Strips:** stamps stand in glassine strips, a translucent band across the lower edge of each row.
  Up to 12 games, one unused strip follows: room left in the book.
- **Color:** `--ochre` is the only accent (selection, focus, upcoming). Money is never red or green.
- **Type:** Archivo variable, one family. Condensed heavy for face values, normal width for text, tabular
  figures in the list.
- **Motion:** one moment: the newest stamp is cancelled on load. Hover lifts a stamp slightly out of its strip.
  Both are off with `prefers-reduced-motion`.
- **Missing cover:** an engraved line pattern derived from the title, like a definitive stamp.
- **Empty place:** a giveaway that is running or announced is an unfilled place on the cover next to the headline,
  outlined only by its perforation holes; ochre when it can be claimed now.
