// #59: a standalone body for one of the two birds (Gus or Dove), built from the same baked models and rig data as the
// player's own bodies (entities/gus.js `bodies`): her stand and fly meshes skinned by GusSkin, a wingbeat, a scarf and
// a Santa hat. Looks only. Used by the bird waiting at the Nest (systems/partner.js) and by NPC Dove
// (entities/characters.js: the Swells' roof, the wedding's release and bouquet catch).
//
//   makeBirdBody(G, k, { stand, fly })   the body ({ root, standPose, flyPose, skin, wings, scarf, hat, R, ... }), or null
//   poseBird(b, dt, o)                   one update's pose: o.fly (flying, else standing), and for flight o.flare,
//                                        o.lowAlt, o.vy; for standing o.root (whose position re-plants the feet), o.speed

import * as THREE from 'three';
import { GusSkin } from './gus-skin.js';
import { Wingbeat } from '../anim/wingbeat.js';
import { Scarf } from './scarf.js';
import { makeHat } from '../systems/santa.js';

/** k: 'gus' | 'dove'; models: the baked stand and fly models. The root is counter-mirrored (as Gus's, main.js). */
export function makeBirdBody(G, k, { stand: st, fly: fl }) {
  const R = G.gus?.bodies?.[k]?.R;
  if (!st || !fl || !R) return null;
  const root = new THREE.Group();
  root.name = 'bird-' + k;
  root.scale.x = -1;
  const standPose = new THREE.Group(), flyPose = new THREE.Group(), flyScale = new THREE.Group();
  flyPose.add(flyScale);
  root.add(standPose, flyPose);
  const wings = new Wingbeat(R.FLY.wings);
  const flyMat = fl.makeMaterial();
  wings.patch(flyMat);
  const skin = new GusSkin(st, st.makeMaterial(), fl, flyMat, R);
  const c = R.FLY.bodyCenter;
  skin.flyMesh.position.set(-c.x, -c.y, -c.z);
  flyScale.scale.setScalar(R.FLY.scale);
  flyPose.position.y = c.y * R.FLY.scale;
  standPose.add(skin.standMesh);
  flyScale.add(skin.flyMesh);
  for (const o of [skin.standMesh, skin.flyMesh]) { o.castShadow = true; o.receiveShadow = true; }
  flyPose.visible = false;
  const scarf = new Scarf();
  scarf.attach(skin.standMesh, R.STAND.scarf, skin.stand);
  const hat = makeHat(G.store);
  hat.matrixAutoUpdate = false;
  hat.visible = false;
  for (const o of hat.children) o.castShadow = false;
  // (the fields poseGusHat reads: flyPose, standMesh, flyMesh, skin, R, hatCrowns)
  return { id: k, root, standPose, flyPose, skin, wings, scarf, hat, R, standMesh: skin.standMesh, flyMesh: skin.flyMesh, hatCrowns: null, flyT: 0, stepPhase: 0 };
}

/** Pose the body for this update (looks only). */
export function poseBird(b, dt, o = {}) {
  if (o.fly) {
    if (!b.flyPose.visible) { b.standPose.visible = false; b.flyPose.visible = true; b.flyT = 0; b.flareK = 0; b.pitch = b.R.FLY.flightPitch; }
    b.flyT += dt;
    // leaned into the flight as Gus is (gus.js #pose: the fly models are upright in their own space), up a little in a flare
    const climb = Math.max(-0.35, Math.min(0.3, (o.vy || 0) * 0.07)), ease = (v, to, r) => v + (to - v) * Math.min(1, r * dt);
    b.flareK = ease(b.flareK, o.flare ? 1 : 0, 8);
    b.pitch = ease(b.pitch, b.R.FLY.flightPitch - climb - b.flareK * 0.45, 6);
    b.flyPose.rotation.set(b.pitch, 0, 0, 'YXZ');
    b.wings.advance(dt, o.freq ?? 4.5);
    b.wings.setStroke(o.amp ?? 0.85, o.offset ?? -0.5);
    b.skin.poseFly({ dt, modeT: o.modeT ?? b.flyT, flare: !!o.flare, lowAlt: o.lowAlt ?? 5, vy: o.vy ?? 0 });
    if (b.scarf.model !== b.flyMesh) b.scarf.attach(b.flyMesh, b.R.FLY.scarf, null);
  } else {
    if (!b.standPose.visible) { b.standPose.visible = true; b.flyPose.visible = false; b.skin.replant = true; }
    if (b.scarf.model !== b.standMesh) b.scarf.attach(b.standMesh, b.R.STAND.scarf, b.skin.stand);
    const speed = o.speed || 0, stepLen = 0.32;
    if (speed > 0.1) b.stepPhase += (speed / stepLen) * dt;
    else if (b.stepPhase % 1 !== 0) b.stepPhase = Math.min(Math.ceil(b.stepPhase), b.stepPhase + dt * 5);
    b.skin.poseGround({ dt, root: o.root || b.root, speed, walkSpeed: 1.2, stepPhase: b.stepPhase, stepLen, peck: -1, spin: false, ride: false });
  }
}

/** The beak tip of the body as drawn now (three.js world space, into `out`): the fly mesh's most forward vertex above
 *  the shoulders near the centre line (the way systems/items.js finds Gus's), else the stand mesh's. Looks only. */
export function beakTipWorld(b, out) {
  const fly = b.flyPose.visible, mesh = fly ? b.flyMesh : b.standMesh;
  b.tips ||= {};
  const k = fly ? 'fly' : 'stand';
  if (!b.tips[k]) {
    const p = mesh.geometry.attributes.position, y0 = fly ? b.R.FLY.bodyCenter.y + 0.03 : b.R.STAND.skin.neck[1];
    const v = new THREE.Vector3(0, y0, 0);
    let best = -Infinity;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > y0 && Math.abs(p.getX(i)) < 0.03 && p.getZ(i) > best) { best = p.getZ(i); v.set(p.getX(i), p.getY(i), p.getZ(i)); }
    b.tips[k] = v;
  }
  mesh.updateWorldMatrix(true, false);
  return mesh.localToWorld(out.copy(b.tips[k]));
}
