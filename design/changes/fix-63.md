# fix-63: new players don't know what to do after the Prologue

Issue #63. The person, on Dove: "I want the user to get the option to use Dove right away. Perhaps when you go to the
next she can talk about talking to the rats as a way to start making friends or something."

## Baseline (New Game, played by src/debug/human-check.js and by a player who only follows what pops up)
- The Prologue ends at about 1:54 on the Board. The card then says Sue; nobody has said where to go.
- After the Board closes: no pin at all (Sue is 170 m off; Subtle shows it within 60 m), one 6 s toast ("land on any
  Nest", not where one is), and the first "Something to do" 150 s later. That's the stall.

## What changes
1. `schemes/prologue.js`: after "this means war" the Duchess says Dove is waiting at your Nest.
2. `ui/guide.js`, UI only:
   - **An errand** stands in for the tracked step on the goal card, pin, compass, map and "Where to?":
     Dove at the nearest Nest (she's promised, and Sue's first step is still to do), or a nap at the nearest Nest (the
     step wants another time of day: the card says when).
   - Going near Sue, or picking her card on the Board, drops Dove's errand: the Nest can be skipped.
   - Until two crews are won (the Swells don't count): the pin always shows, the "Where to?" line comes up by itself when
     the goal changes, and "Something to do" comes after 40 s. Then it eases back to the setting.
   - "Off" stays off: no errand, pin or suggestion; the Dove toast stays as it was.
3. `systems/partner.js`: Dove's hand-over also starts on foot beside a Nest; she suggests the rats; "Who's going out?"
   opens straight after, so she can be played right away.

## What could break, and the proof
| Risk | Proof |
|---|---|
| The new line moves the Prologue's recording | re-record prologue.json and whole-game.json |
| Rules, timers, random streams | the guide only reads; hand-over never runs in replays (`partner.scripted`); replay a few other solutions |
| Guidance off, or the Nest skipped | both played |
| The bird's name | check-names; the hand-over always has Gus out, the other lines name nobody |
| Cards too long on a phone | screenshots on Low at 1280x720 and 844x390 |
Done when the same playthrough has no long stall.

## Result (2026-12-27)
- An inattentive player (follows only pins and lines that come up by themselves): first directions 0.4 s after the Board closes
  (was 150 s), Dove met 15 s later, the rats won 85 s after the Prologue. Before: no pin at all in 190 s.
- Also played: Dove picked at once (she wins the rats), the Nest skipped, guidance off, the ducks' "in the Afternoon" nap.
- Every step's card at every time of day, before and after two crews (712 cards): none broken.
- prologue.json re-recorded and replayed; den-rats, den-ducks and den-racers end on their recorded spots.
- Fresh review: pressing OK through the Board after the Prologue dropped Dove (fixed); cards also short of crumbs or birds
  didn't say when (fixed); a save made at a Nest started the hand-over on load (fixed); a dismissed card came back (fixed).
- **Still to do:** whole-game.json. It takes hours and holds the one browser, so it's recorded once, on the version with
  #69-#71 in, before publishing.
