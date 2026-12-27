# fix-69: bare trees in winter

Issue #69: "what if we wanted the trees in winter with snow to not have leaves?" Winter is Dec-Feb, or the Santa hat in any
month. Looks only.

## What changes
- `gfx/season.js`: `uBare` (0..1): 1 in a winter month, else how far the hat's snow has come in.
- `world/trees.js`: a bare version of each species, drawn in code (trunk, limbs, twigs; no download, no Meshy credits), with a
  light version for the farther trees. Its pools follow the leafy ones. As `uBare` rises the leafy crowns break up and are
  gone at 1, showing the bare tree inside. Shadows switch to the bare shape.
- Far trees (the cell blobs, `world/farlayer.js`): the canopy thins to a grey-brown twig haze.
- The leaf burst in a crown is a puff of snow; while the snow comes in, the nearest trees shed leaves.

## Not changed
Tree places, trunks, soft crowns (flying through one feels the same), the leaves on the ground.

## Risks and proof
| Risk | Proof |
|---|---|
| Hollow or ugly trees | screenshots by the Pond, in the Ramble, on the Mall and from the air, `?month=1`, desktop and phone |
| Other months | `?month=4`, `7`, `10` look as before; the hat on and off in July |
| Slower on Low | triangles, draw calls and frame time before and after, same views |
| Anything in play | `uBare` is read by shaders and drawing only; replay a route through trees |

## Result (2026-12-27)
- Drawn in code; no Meshy. ~650-850 triangles near, ~200 far.
- Low, 640x360, software drawing, same page leafy vs bare: Mall 267k vs 280k triangles, 1646 vs 1299 ms a frame; Pond 258k vs 274k,
  1611 vs 1529 ms; from the air 245k vs 257k, 1211 vs 1378 ms. About the same speed (few samples, noisy), under the 300k cap, 3 fewer draws.
- October unchanged by eye. July: hat on (leaves drop, snow on the branches), off (no shedding), and a load without it.
- den-songbirds (through the Ramble) replays in winter to its recorded spot. No console errors.
- Fresh review, fixed: shedding in the thaw, trunks breaking up, a leafy cached map in winter, trees missing for a moment on load,
  full-detail bare trees in the middle distance. Not checked: Medium and High by eye, a real phone's speed.
