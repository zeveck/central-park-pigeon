# fix-70: a hat for each season

Issue #70. Daisy crown (spring), straw sun hat (summer), acorn beanie (autumn), beside the Santa hat (#57). The person settled
the designs and asked only for the size: "All three are sized too wide a base diameter for Gus and Dove".

## What changes
- `data/hats.js`: every hat's season, months and words. `systems/santa.js`, the wardrobe, portraits, partner and wedding read it
  instead of a hard-coded `'santa'`.
- **Size:** fitted to the head measured where the band sits (half width: Gus 0.036 m, Dove 0.027 standing and 0.033 flying), in
  their own settings (`GUS_SEASON_HAT`, `DOVE_SEASON_HAT`). The Santa hat keeps its size.
- **Statues:** the same five wear the month's hat (daisy Mar-May, straw Jun-Aug, acorn Sep-Nov, Santa in December).
- **Seasons:** `gfx/season.js` turns to the worn hat's season from whatever shows, over the same 4 s as the snow.
- **Weather** (`gfx/season-fall.js`), only while the hat is on: petals and a 24 s shower every 2.5 minutes (spring), falling
  leaves (autumn). Summer is clear.
- **Portraits:** rendered from the hat models and laid over the existing portraits (`design/art/fix-70/`). Nothing bought.

## Not changed
Rules, collisions, random streams, replays (they never see hats). The map picture stays in the month's colours, as with the Santa hat.

## Save
`hats` and `hat` hold ids as before. `hatsFrom: { hat: statue }` is new, written when a hat is taken; an old save's `hatFrom` still counts
for the Santa hat. A hat this build doesn't know comes off.

## Risks and proof
| Risk | Proof |
|---|---|
| Fit | front, side and back, both birds, standing and flying |
| A hat hidden by the detail culler (it happened: fixed) | the test counts the hat's draws, in January and April |
| Seasons mixing | every hat after every other; a tree's colour is the same each time its season returns |
| Saves | old, Santa-era, and unknown-hat saves load |
