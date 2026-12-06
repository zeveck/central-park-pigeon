# While it snows: ice, footprints and snow talk

The person's request (after #57's Santa hat and snow):

> while it snows, the ducks' pond freezes at the edges and Gus leaves footprints in the snow and lots of characters mention the snow in their available text (but write the little lines well and don't overdo it)

Snow is #57's: it falls while Gus wears the Santa hat (systems/santa.js), as `snowU.uSnow` 0..1 (gfx/snow.js).

## The ice (world/water.js)

- Every pond and lake freezes round its edges as the snow comes in: a rim ~3.4–5 m in from the outline (the banks hide
  the first metre or two), its edge wobbling, open water left in the middle, where the ducks swim. "The ducks' pond"
  is the Lake; freezing only it would look odd beside unfrozen ones, so they all do.
- Pale and thick by the shore, clearer toward the water, white cracks, drifted snow on it, a bright broken edge;
  glossy and still (no ripples). It thaws back with the snow.
- Looks only: the water is still water (floating, diving, ducks). A duck drifting into the rim sits on the ice.

## Footprints (gfx/footprints.js)

- Each time one of Gus's feet is planted (entities/gus-skin.js, `onPlant`), while the snow is over 60% in and he's
  walking (not afloat, not flying), a small three-toed print is pressed there in a pressed-snow blue-grey, along the
  ground's slope (roofs and benches: flat). Prints fade out after ~45 s of play and vanish with the thaw; 220 are kept
  (one instanced draw, nothing drawn when there are none).

## Snow talk (data/dialogue.js SNOW_TALK, entities/characters.js talk)

- 41 of the cast have one snow line, in their own voice. The first time you talk to one of them in each snowfall,
  they say it instead of their usual line; after that their usual lines. Taking the hat off and putting it back on
  is a new snowfall (`santa.spell`). Scheme dialogue always wins (talk's lines are the fallback).
- Not everyone: the sleepy, the one-word and most humans keep their lines.

## Proof

Looks and text only (no rules change): shots of the ice at the Lake and Conservatory Water (Medium, Low), the prints
after a walk (Medium, Low), the snow line once per snowfall and the usual line after; den-crows replay.
