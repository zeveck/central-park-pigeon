# #57 Santa hat (a December special)

The person's own issue (https://github.com/zeveck/central-park-pigeon/issues/57), art budget approved in it:

> Let's make it so that some of the statues in the park are wearing a Santa hat in December and if you pick it up then
> Gus can wear a Santa hat. We need some kind of way to toggle it off or remove it or it's just a December special.
> Ideally, when you wear the Santa hat it should be snowing in the park and the park should be covered in snow.

## What it is

- **December (the player's clock):** five statues wear a red Santa hat: the Sled Dog, the girl on the mushroom, the
  Bethesda angel, and the first statue on each side of the Mall. (The Grand Army Plaza fountain's figure had one too;
  its gold loops poked through any hat, so after the person's play it went bare.) Hats are
  set on the statue's head (measured per statue), big enough to read from the air.
- **Taking one:** perch on top of a hatted statue and the Peck prompt is "Take the Santa
  hat". Gus pecks, the hat hops onto his head with a sleigh-bell jingle and a sparkle, and a toast says "The Santa hat
  is yours! Wear it or not from any Nest's wardrobe." That statue is bare from then on; the others keep theirs (their
  prompt is gone once Gus owns one). One hat is all he needs.
- **Wearing it, toggling it:** the Nest's wardrobe (Nest → Scarf, now "Scarf & hat") gets a hat row at the top:
  "Santa hat" and "No hat". He swaps with the same twirl as a scarf. The hat stays his after December (it's in the
  save), so the snow can come back whenever he wants it; the statues only wear hats in December.
- **The snow:** while Gus wears the hat, it snows. Over ~4 s, flakes start falling around the camera and the park goes
  white: lawns, roofs, ledges, rocks, treetops, statue tops, the city around the park and the far skyline. Paths, the
  drives and the plazas stay readable: trodden, slushy grey with snow along their edges. The sky and fog turn a soft
  winter grey (night stays night; lamp light still glows), and a quiet snowy hush replaces the park's day bed.
  Taking the hat off thaws it over the same few seconds.
- **Cast notes:** allies comment on the hat now and then, like a new scarf ("Ho ho ho! Nice hat, boss."). Gus's
  portrait (HUD, dialogue) wears the hat over whichever scarf he has on. Photo mode sees the hat and the snow.

## What it doesn't change

- No rules: snow is looks only (no slipping, no new collision, water still water, ducks still swim). The hat has no
  collision and never blocks a perch. Scheme steps, items and replays are untouched.
- Replays and goal scripts (debug.js) never see hats: the hat prompts only show in ordinary play, so a recorded Peck
  on a statue top can't be taken by "Take the Santa hat".
- Performance: the snow cover is a shader patch added to the world's materials only the first time it snows in a
  session (a one-time compile behind a short "It's starting to snow…" fade); streamed landmarks are patched as they
  arrive. Flakes are one Points draw (Low: fewer). Before the first snow nothing runs.
- The finale's climb has its own Gus and city: no hat or snow there.

## Save

`st.hat` (null | 'santa'), `st.hats` ([] | ['santa']), `st.hatFrom` (the statue it came from). Old saves load with
the defaults. A save with the hat on loads straight into snow.

## Testing hooks

`?month=12` (or `?month=6`) overrides the month for the hats; `__G.santa.debug()` reports hats and snow state.

## Art and sound (≈ $1-2 of the approved budget)

- Gus portraits wearing the hat, one per scarf (11, nanogen edits of the existing portraits).
- The hat: code-built (a soft bent cone, fur brim, pompom) with a red felt and a white fur texture (imagegen2).
- Wardrobe icon for the hat (imagegen2).
- A seamless fresh-snow ground texture (imagegen2).
- A sleigh-bell jingle (pick-up and wardrobe swap) and a snowy-park ambience loop (audiogen).
