# 0002. Savings use the first known list price

- Status: Accepted
- Date: 2026-12-25

## Context
Store prices change, and a game that is free today may be on sale tomorrow. The total should be honest and stable.

## Decision
"Saved" is the regular list price, not the sale price. The first known price is stored and never replaced. Unknown prices are shown as unknown and left out of the total.

## Alternatives considered
- Current prices: past savings would change with every sale.
- Estimated prices: the total would look complete but not be true.

## Consequences
Totals only change when games arrive. A wrong price has to be corrected by hand in `data/prices.json`.
