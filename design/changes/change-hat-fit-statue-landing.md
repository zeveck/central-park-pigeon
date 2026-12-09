# Hat fit, statue landing, the For Gus tab (after #57 / #58 shipped)

The person's notes after playing the published build (2026-12-06):

> (1) It's way to hard to get the Santa hat, partly because it's way too hard to land on statues. Not sure if we should
> just make it easier so it's more like picking up the pretzel or add a "land on statues" mechanic […]
> (2) Gus doesn't look like he's wearing the hat at all. It looks more like he's carrying it in his beak […]
> (3) The For Gus from CPP section in Knit Knack shows up but it pushes every else down oddly […] Probably instead it
> should just get a tab along with the other 7?

Later: "The hat looks almost like it's on his head when he's walking -- it's a little high and off center. It looks
weird when he's flying"; "the hat itself was off center"; "It's going right through his eye presently"; "Also double
check how the hat sits on the statue head. it looked a little inside it". The landing assist below was explained in
chat and approved ("This sounds perfect.").

## Gus's hat (systems/santa.js poseGusHat)

- **Flying:** the hat was pinned to the flight model's forehead (the top vertex ahead of z +0.05: just above the beak),
  then turned upright while his head leans forward with the cruise pitch: the brim ran through his eye and round his
  beak. Now it sits on the true top of his head (y 0.32, z 0.02) and leans with the head (40% of the flight pitch kept).
- **Off-centre:** the hat's droop (yaw) was applied before its tip-back (Euler 'YXZ'), so the tip-back leaned partly
  sideways. Now 'XYZ': it spins on its own axis, then tips straight back.
- **Fit:** a little bigger (brim 0.045 m), set lower (0.03 m into the crown) and 2 cm further forward: it hugs his head.

## Statue landing (entities/gus.js STATUE, systems/statue-land.js)

A statue top only caught Gus within ~1 m sideways and 0.15 m below to 0.6 m above it while descending: very hard from
the air. Now, flying, the nearest statue top within 4 m (horizontal), up to 5 m below him (or 0.2 m above) and ahead
of his heading (within 60°, or any direction within 1.2 m) is his target: a soft gold ring glows on it and the prompt
says "Land on the statue". A **tapped** Land then swoops him onto it (0.7–1.3 s, eased, wings flared) and he perches as
usual (Peck takes a Santa hat there). Flap, Land, Sprint or Boost during the swoop cancel it. Holding Land is still the
plain dive. Flying past without Land changes nothing. All 14 statue tops, all year.

Off in replays, goal scripts and test runs (main.js `gus.statueAssist`), so recorded Land taps stay plain Lands.

## Statue hats

The Grand Army Plaza fountain's figure is a column with a tall gold double loop on top: every size and height tried
(0.3–0.42 brim, raised 0–0.3 m, sat on the loops) left the loops poking through. It is bare now; five statues wear
hats. A save whose hat came from it keeps the hat. The other five were checked close up from two sides: they sit well.

## Knit Knack (its own repo)

"A Scarf for Gus" moves from a section on the book's front (under the big buttons) to an eighth tab after the seven
chapters: "★ For Gus" (★ alone on phones). See Knit Knack's design/CHANGE_5.md.

## Proof

- Landing: on each of the 14 statue tops from 3 m out and 2 m up (target seen, swoop, perched on that statue, ~1 s);
  from 4 m/4.5 m up, 1 m/level, 3.5 m/slightly below, from behind; flying past without Land (no perch); 6 m away and
  flying away (no target); Flap mid-swoop (cancelled); a test run (no target).
- Shots (one browser at a time): Gus's hat walking/standing (chase, side, back, front) and flying (chase, side, back,
  front); the ring on the Sled Dog; the five statue hats from two sides; the fountain variants.
- Knit Knack tab: desktop 1280×800 and phone 390×844 / 844×390: tab shown, card opens Cast on, Escape returns to the
  tab, no errors.
- Fresh code review (read only): nothing breaking; replays untouched. Fixed from it: a Land tap mid-swoop now cancels
  (it used to start a new swoop); no target when something solid is between him and the statue (raySolid along the
  way); a cancelled swoop drops back to ordinary flight speeds; a swoop landing counts for the Land hint; the swoop
  waits out the same "not right after a Flap" calm as a tapped Land. Rerun after the fixes: all 14 statues, Land-tap
  cancel (no restart, speeds normal), no swoop right after a Flap. Replays den-crows (end matches the recording:
  -9.44, 366.23, 52 crumbs, 6 crews) and photo-quest completed.

## Two perches moved onto their statues (2026-12-09)

Making the snow video showed Gus standing inside the Bethesda angel's head: her perch was at 6.45 m, and the top of her head is at about 7.4 m. The Sled Dog's perch was at the centre of its box, 0.4 m off its head and in the air. Both now sit on the model's real top (the dog's through a `perchAt` offset in the layout, measured by casting rays down at the model). The hats on those statues keep their own measured spots. The den-crows replay still ends where it was recorded.
