# fix-71: knitted hats from Knit Knack

Issue #71, with zeveck/knit-knack#9 (its half: that repo's design/CHANGE_6.md). "we could have a knit version of each hat become
available in Knit Knack that a user could knit and gain automatically."

## What changes here
- `systems/crossover.js` reads four more cookies, `kk_gus_hat_<daisy|straw|acorn|santa>` (format at the top of the file).
- `entities/knit-hats.js`: four shapes under a picture of the chart as knit, every yarn change included.
- `data/hats.js`: ids `knit-daisy` and so on. Season, weather, wardrobe, partner, wedding and saves come from #70.
- A new or changed hat goes on by itself once (this month's, if several arrive), as the scarf does. Taking it off sticks.
- `st.kk.hats` keeps each chart, so a hat stays if the cookie goes.

- A new hat waits for the end of the Prologue and of any scene (it turns the season, and the first snow fades the screen).

## Known limits
Portraits show the shop hat of the same kind, not the knitted yarns (as with the Knit Knack scarf).

## Proof
All four hats knit in Knit Knack in a browser, one with a yarn change partway; their real cookies read here: worn, drawn, right season,
toast, wardrobe, bird swap, reload, cookies gone, damaged chart, damaged save, Start over. Malformed cookies are refused.
