// #59 Dove: rig data for her two meshgen models (dove-stand.glb 0.31 m, dove-fly.glb 0.30 m), in the same
// form as Gus's (entities/gus-rig.js), so GusSkin, Wingbeat, the scarf, the Santa hat and carried items fit
// her the way they fit him. Measured from the GLBs' vertex slices and the rose texels of her legs
// (.gamegen/dove/measure.py). Looks only: she moves and collides exactly like Gus.
//
// She is slimmer than Gus (body 0.156 m wide to his 0.2), with a longer, thinner neck (0.062 wide at its
// narrowest, y 0.23) and a smaller head (y 0.245-0.31, z 0.082-0.17; beak tip y 0.255 z 0.17). Her tail is
// long and low (y 0.02-0.09, back to z -0.172), not raised like his.

export const DOVE_STAND = {
  url: 'dove-stand.glb',
  neck: {
    pivot: { x: 0, y: 0.185, z: 0.11 },  // neck base, above the breast (the breast is at y 0.14, z 0.172)
    head: { x: 0, y: 0.275, z: 0.12 },   // middle of the head (the eyes: y 0.275-0.29, z 0.12-0.135)
    neckY: [0.18, 0.23],
    neckZ: [0.04, 0.075],                // the back (z 0.058 at the neck's base) and the tail stay on the body
    headY: [0.225, 0.25],
  },
  // her legs are 0.061 m hip to ankle, Gus's 0.086: his step sizes (gus-skin.js) scaled by 0.71
  gait: { reach: 0.053, drag: 0.094, lift: 0.02, toe: 0.05, headRange: 0.03, sink: 0.053, tuck: 0.025 },   // sink/tuck: afloat (Gus 0.075/0.035)
  skin: {
    body: [0, 0.05, 0.07],                 // low, near the feet: the waddle roll and the peck lean
    neck: [0, 0.185, 0.11],
    head: [0, 0.245, 0.115],               // base of the skull
    tail: [0, 0.07, -0.06],                // the tail's root at the back of the body
    legs: [
      { hip: [-0.044, 0.075, 0.073], ankle: [-0.044, 0.014, 0.073] },
      { hip: [0.044, 0.075, 0.071], ankle: [0.044, 0.014, 0.071] },
    ],
    legCol: [0.016, 0.028],                // her legs: rose texels up to y 0.04, centred x ±0.044, z 0.072
    legTop: [0.04, 0.06],
    toesY: [0.02, 0.03],
    footY: [0.008, 0.02],
    neckY: [0.175, 0.22],
    neckZ: [0.04, 0.075],
    headY: [0.22, 0.245],
    tailZ: [-0.06, -0.09],                 // her tail is low: all of it behind z -0.09 is tail, whatever its height
    tailY: [-0.02, -0.01],
  },
  scarf: {
    neck: { x: 0, y: 0.212, z: 0.12 },   // y 0.21: |x| 0.034, z 0.084-0.156
    radius: [0.037, 0.039],
    tube: 0.01,
    tilt: 0.18,
    knot: { x: 0.012, y: 0.206, z: 0.083 },
    tails: [{ x: -0.25, y: -1, z: -0.7 }, { x: 0.3, y: -1, z: -0.6 }],
    body: { x: 0, y: 0.11, z: 0.06, r: 0.075 },
    hull: [
      { c: [0, 0.11, 0.05], x: 0.08, y: [0.05, 0.18], z: [-0.06, 0.175], margin: 0.006, bone: 'body', face: true },
    ],
    surface: { x: 0.1, y: [0.06, 0.26], z: [-0.2, 0.19], margin: 0.008, near: [0.012, 0.206, 0.083, 0.12] },
    swing: 0.6,
    keep: { back: 0.0, rampY: 0.12, ramp: 1.0 },   // up and over the back, not down into the low tail
  },
};

export const DOVE_FLY = {
  url: 'dove-fly.glb',
  scale: 1.0,
  bodyCenter: { x: 0, y: 0.16, z: 0 },   // the torso (y 0.1-0.22, |x| < 0.045 in front of the wings)
  flightPitch: 1.13,                     // the model stands upright (Gus's leans back 68.7°): the same attitude in flight
  skin: {
    legs: [
      { hip: [-0.02, 0.085, 0.005], foot: [-0.02, 0.05, 0.01] },
      { hip: [0.02, 0.085, 0.005], foot: [0.02, 0.05, 0.01] },
    ],
    box: [0.012, 0.022],
    top: [0.08, 0.095],
    tailZ: [-0.012, -0.002],               // the tail fan behind z -0.01 at the feet's height is never leg
  },
  // the wings are one sheet near z -0.03..0.01, out of the body (|x| < 0.045); the tail fan is |x| <= 0.106 below
  // y 0.1, so the wing weight starts above it
  wings: {
    shoulder: { x: 0.05, y: 0.2, z: -0.01 },
    rootX: [0.05, 0.1],
    rootY: [0.1, 0.125],
    span: 0.22,
  },
  scarf: {
    neck: { x: 0, y: 0.208, z: -0.002 },  // narrowest at y 0.21: |x| 0.03, z -0.039..0.035
    radius: [0.036, 0.04],
    tube: 0.01,
    tilt: 0.1,
    knot: { x: 0.01, y: 0.205, z: -0.04 },
    tails: [{ x: -0.35, y: -1, z: -0.5 }, { x: 0.35, y: -1, z: -0.45 }],
    body: { x: 0, y: 0.15, z: -0.005, r: 0.05 },
    hull: [
      { c: [0, 0.14, -0.005], x: 0.045, y: [0.06, 0.19], z: [-0.055, 0.05], margin: 0.006, corridor: 0.025 },
    ],
    surface: { x: 0.045, y: [0.09, 0.27], z: [-0.2, 0.12], margin: 0.005, near: [0.01, 0.205, -0.04, 0.12] },
    keep: { y0: 0.16, z0: -0.058, slope: 1.0, floorY: 0.1 },
  },
};

// The Santa hat on her head (systems/santa.js GUS_HAT's fields): her head is about two thirds as wide as his
// (0.064 m to 0.096), so a smaller brim, set a little less deep. Re-checked by eye in game screenshots.
export const DOVE_HAT = { s: 0.032, sink: 0.022, back: -0.01, tilt: -0.28, yaw: 0.35, side: 0, flySink: 0.016, flyBack: 0, flyTilt: 0.4 };
// #70: the season hats (entities/season-hats.js GUS_SEASON_HAT): her head is 0.027 m from the middle to the side where the
// band sits, and wider on the flying model, whose crown is further back than its highest point.
export const DOVE_SEASON_HAT = { s: 0.0275, sink: 0.018, back: 0, tilt: -0.1, yaw: 0.35, side: 0, flyS: 0.033, flySink: 0.012, flySinkOf: { straw: 0.006 }, flyBack: 0.022, flyTilt: 0.4, flyLean: -0.28 };
