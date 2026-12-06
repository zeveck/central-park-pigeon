# #58 Knit Knack crossover

The person's own issue (https://github.com/zeveck/central-park-pigeon/issues/58):

> I'm filing this here but part of working on it probably requires working on Knit Knack as well, and when that happens we should and file a tracking issue there and close it appropriately. The idea is that when playing KK if the game detects a save for Central Park pigeon in the browser then it should include a freely selectable pattern to knit a scarf for Gus. Central Park pigeon should check if there is KK save in which a scarf has been knitted for Gus and if so it should be in Gus's available scarves. The first time it sees it he should probably automatically put it on but once he has switched away it should not automatically come back.

And, while it was being built: "Gus should auto-equip any new scarf on the next play of CPP, but if he switches away it doesn't auto-switch back unless the KK scarf is changed/replaced"

## Why cookies

The games are on different sites (centralparkpigeon.synapticnoise.com, knitknack.synapticnoise.com), so neither can
read the other's localStorage, and an iframe bridge would hit browsers' storage partitioning. Both are under
synapticnoise.com, so two small cookies on `Domain=synapticnoise.com` carry what's needed (`Path=/`, `SameSite=Lax`,
`Secure` on https, two years). On localhost the cookies are host-only, which browsers share across ports, so the two
games can be tested side by side locally.

## The contract

| Cookie | Written by | Read by | Value |
|---|---|---|---|
| `cpp_player` | Central Park Pigeon, whenever a game is started or loaded | Knit Knack: offers the free "A Scarf for Gus" pattern | `1` |
| `kk_gus_scarf` | Knit Knack, when a Scarf for Gus is finished (the latest one) | Central Park Pigeon | `1.<W>.<H>.<yarns>.<cells>`, URI-encoded |

- `W`, `H`: the chart's width in stitches and height in rows (4..40, 2..200, W×H ≤ 3000).
- `yarns`: each colour slot's yarn, A, B, C… in order, 6-digit hex without `#`, joined by `-` (1 to 8).
- `cells`: W×H slot letters, the cast-on (bottom) row first, each row left to right as seen from the front.

Anything else is ignored (game/src/systems/crossover.js parseKnitScarf).

- Safari (and every iOS browser) keeps a cookie written by script for at most 7 days (Chrome: 400). So each game
  rewrites its cookie on every visit: Central Park Pigeon writes `cpp_player` at boot when it has a save and on every
  New Game or load; Knit Knack should rewrite `kk_gus_scarf` (the latest Scarf for Gus) every time it opens.
- Side by side on one machine: both games must be opened on the same host name (`localhost` and `127.0.0.1` are
  different cookie hosts); the port doesn't matter.
- The scarf cookie rides along with every request to synapticnoise.com sites (up to ~3 KB); keep charts small.

## In Central Park Pigeon

- The chart is knitted into a seamless texture in code (shaded V stitches in each yarn, whole repeats, the shop
  scarves' gauge), so it looks like the other scarves; the wardrobe shows it as "Hand-knit in Knit Knack".
- The scarf is copied into the save when seen, so it stays if the cookie is cleared. A new or changed scarf from
  Knit Knack goes on Gus the next time he plays (or when the tab comes back into focus), at once and saved with the
  record that it was seen; a toast follows at a quiet moment. Switching away sticks until Knit Knack's scarf changes
  again.
- It isn't one of the 11 scarves Completionist counts. His portrait shows the plain orange scarf while he wears it
  (portraits are painted per scarf).
- Replays, goal scripts and fixture-loaded test sessions (G.testRun) never read the cookie.

## In Knit Knack (not done yet: another repo, needs the person's go-ahead)

- Read `cpp_player`; when it's `1`, add "A Scarf for Gus" to the pattern book, unlocked, with free yarn choice.
- On finishing one, write `kk_gus_scarf` (above) from the finished piece's chart and yarns.
- File and close a tracking issue there, as the person asked.
