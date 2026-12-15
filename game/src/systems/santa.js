// #57 Santa hat, a December special (the person's own issue; design/changes/fix-57-santa-hat.md).
//
//   December  five statues wear a Santa hat (the player's clock; ?month=12 or ?month=6 overrides it for tests):
//             the Sled Dog, the girl on the mushroom, the Bethesda angel and the first statue each side of the Mall.
//             (The Grand Army Plaza fountain's figure wore one too, until the person saw its gold loops poke through
//             it: no size or height covered them, so it is bare. A save whose hat came from it keeps the hat.)
//   take      on a hatted statue's top the Peck is "Take the Santa hat": it hops onto Gus's head (st.hats, st.hat,
//             st.hatFrom: that statue is bare from then on). One hat is all he needs; once he has it the others
//             aren't offered. Never in a replay or a goal-script run (a recorded Peck on a statue top stays a Peck).
//   wear      the Nest's wardrobe (ui/screens.js) has a hat row: Santa hat / No hat. The hat stays his after December.
//   snow      while he wears it, it snows and the park goes white (gfx/snow.js, the terrain's own snow, the
//             winter sky in systems/timeofday.js, a snowy hush for the park's ambience bed). Looks only.
//
// The hat is code-built (a soft bent cone, a fur brim, a pompom) with felt and fur textures. Gus's rides his head
// bone on the ground and the flight model in the air, like a carried item (systems/items.js), posed once per drawn
// frame (G.santa.pose() from render()), so photo mode and every model swap keep it on.

import * as THREE from 'three';
import { SnowCover, Snowfall, setSnowTexture, snowU } from '../gfx/snow.js';
import { compileQuiet } from '../gfx/warm.js';
import { Footprints } from '../gfx/footprints.js';   // footprints in the snow
import { LANDMARKS } from '../world/layout.js';

/** Statues that wear one in December. perch: the collision perch on its top (where Gus takes it). The hat's spot
 *  is the perch plus `off` (m, data space), `s` its size (the brim's radius), `yaw` where the drooping tip points. */
export const HAT_STATUES = [
  { id: 'sled-dog', perch: 'sled-dog-top', name: 'the Sled Dog', at: [37.2, 3.42, 173.38], s: 0.17, yaw: 0, tilt: -0.25 },
  { id: 'mushroom', perch: 'mushroom-statue-top', name: 'the girl on the mushroom', at: [77.18, 3.9, 328.5], s: 0.18, yaw: 0, tilt: -0.25 },
  { id: 'angel', perch: 'bethesda-angel', name: 'the Bethesda angel', at: [6.48, 7.22, 285.18], s: 0.22, yaw: 0, tilt: -0.2 },
  { id: 'mall-w', perch: 'mall-statue-0', name: 'a statue on the Mall', off: [0, -0.1, 0], s: 0.21, yaw: 0.6, tilt: -0.2 },
  { id: 'mall-e', perch: 'mall-statue-1', name: 'a statue on the Mall', off: [0, -0.1, 0], s: 0.21, yaw: -0.6, tilt: -0.2 },
];

/** Where a statue's hat sits: `at` (measured on its model, data space) or its perch plus `off`. */
const hatSpot = (h, p) => h.at || [p.x + h.off[0], p.y + h.off[1], p.z + h.off[2]];

const FADE = 4;   // s: the snow comes in (and thaws) over this long

/** The month (1-12): the player's clock, or ?month=N. */
export function monthNow() {
  const q = Number(new URLSearchParams(location.search).get('month'));
  return q >= 1 && q <= 12 ? q : new Date().getMonth() + 1;
}

// ------------------------------------------------------------------ the hat (unit size: brim radius 1, ~1.75 tall)
let HAT = null;
function hatParts(store) {
  if (HAT) return HAT;
  const felt = new THREE.MeshStandardMaterial({ color: 0xc41f28, roughness: 0.95, metalness: 0 });
  const fur = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 1, metalness: 0 });
  felt.side = THREE.DoubleSide;
  for (const m of [felt, fur]) m.userData.noSnow = true;
  const load = (url, mat, rep) => store?.load(url, { maxSize: 256 }).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.needsUpdate = true;
    mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
  }).catch(() => {});
  load('textures/tex-santa-felt.jpg', felt, 2);
  load('textures/tex-santa-fur.jpg', fur, 3);

  // the cone: its upper part folds over and droops to +x (and a little back). CylinderGeometry's first ring is the top.
  const cone = new THREE.CylinderGeometry(0.06, 0.92, 1.7, 18, 14, true).translate(0, 0.85, 0);
  const p = cone.attributes.position, v = new THREE.Vector3(), tip = new THREE.Vector3();
  let nTip = 0;
  const h = 0.35 * 1.7;                        // the fold's hinge height
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = v.y / 1.7;                       // 0 at the brim, 1 at the tip
    const b = Math.max(0, t - 0.35) / 0.65;
    const a = b * b * 1.9;                     // how far over it has folded (rad)
    const r = v.y - h;
    if (r > 0) { v.x += Math.sin(a) * r; v.y = h + Math.cos(a) * r - b * 0.15; v.z -= b * 0.2; }
    const k = 1 + 0.04 * Math.sin(i * 1.7) * t;   // a soft, slightly lumpy felt
    v.x *= k; v.z *= k;
    p.setXYZ(i, v.x, v.y, v.z);
    if (t > 0.999) { tip.add(v); nTip++; }
  }
  cone.computeVertexNormals();
  tip.divideScalar(Math.max(1, nTip));
  const brim = new THREE.TorusGeometry(0.96, 0.24, 10, 28).rotateX(Math.PI / 2).translate(0, 0.08, 0);
  const pom = new THREE.IcosahedronGeometry(0.27, 2).translate(tip.x, tip.y, tip.z);
  const top = new THREE.CircleGeometry(0.9, 18).rotateX(Math.PI / 2).translate(0, 0.02, 0);   // a lining, seen from below
  HAT = { felt, fur, cone, brim, pom, top };
  return HAT;
}

export function makeHat(store) {
  const H = hatParts(store);
  const g = new THREE.Group();
  g.name = 'santa-hat';
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); return m; };
  add(H.cone, H.felt); add(H.top, H.felt); add(H.brim, H.fur); add(H.pom, H.fur);
  return g;
}

// ------------------------------------------------------------------ Gus's head
/** The top of Gus's head on each model (model space): the highest vertex near the centre line, over the head. */
function crowns(gus) {
  if (gus.hatCrowns) return gus.hatCrowns;
  const top = (geo, zMin, yMin) => {
    const p = geo.attributes.position, out = new THREE.Vector3(0, -1, 0);
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.012 && p.getZ(i) > zMin && p.getY(i) > yMin && p.getY(i) > out.y) out.set(0, p.getY(i), p.getZ(i));
    return out;
  };
  gus.hatCrowns = {
    stand: top(gus.standMesh.geometry, gus.R.STAND.skin.head[2] - 0.04, gus.R.STAND.skin.head[1]),
    fly: top(gus.flyMesh.geometry, -1, gus.R.FLY.bodyCenter.y + 0.04),   // the top of his head (y 0.32, z ~0.02): the beak is ahead of it, lower
  };
  return gus.hatCrowns;
}

export const GUS_HAT = { s: 0.045, sink: 0.03, back: -0.02, tilt: -0.28, yaw: 0.35, side: 0, flySink: 0.022, flyBack: 0, flyTilt: 0.4 };   // brim radius (m), set down into the crown, tipped back
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

/** Put a hat on a bird's head: Gus or Dove, flying or not (#59: systems/partner.js poses the waiting bird's with it). */
export function poseGusHat(gus, hat) {
  const C = crowns(gus), flying = gus.flyPose.visible;
  const parent = flying ? gus.flyMesh : gus.standMesh;
  if (hat.parent !== parent) parent.add(hat);
  const H = gus.R.HAT || GUS_HAT;   // #59: Dove's head is smaller (dove-rig.js DOVE_HAT)
  let tilt = H.tilt;
  if (flying) {
    // the flight model is upright in its own space; its pitch comes from flyPose. Tip it back the same way.
    _m.makeTranslation(C.fly.x + H.side, C.fly.y - H.flySink, C.fly.z - H.flyBack);
    tilt -= gus.R.FLY.flightPitch * H.flyTilt;   // his head leans forward with the cruise pitch: the hat leans with it, a little less
  } else {
    const hb = gus.skin.stand.bones.head, h0 = gus.R.STAND.skin.head;
    _m.copy(hb.matrixWorld).multiply(_m2.makeTranslation(C.stand.x + H.side - h0[0], C.stand.y - h0[1] - H.sink, C.stand.z - h0[2] - H.back));
  }
  _q.setFromEuler(_e.set(tilt, H.yaw, 0, 'XYZ'));   // spin it on its own axis (where the tip droops), then tip it back: in 'YXZ' the spin turned the tilt sideways and the hat sat off-centre
  _m.multiply(_m2.compose(_v.set(0, 0, 0), _q, _s.set(H.s, H.s, H.s)));
  hat.matrix.copy(_m);
  hat.matrixWorldNeedsUpdate = true;
}

// ------------------------------------------------------------------ the mod
export class Santa {
  constructor(G) {
    this.G = G;
    this.amount = 0;        // 0..1 the snow now
    this.spell = 0;         // counts snowfalls (each one, the cast's snow lines come round again: entities/characters.js)
    this.statueHats = new Map();
    this.cover = null;
    this.fall = null;
    this.gusHat = null;
    this.group = new THREE.Group();
    this.group.name = 'santa';
    this.december = monthNow() === 12;
    this.lastWinter = -1;
  }
  get st() { return this.G.state; }
  get wearing() { return this.st.hat === 'santa'; }
  get owned() { return (this.st.hats || []).includes('santa'); }
  /** Replays and goal scripts never see the hats (their Pecks stay what they were). */
  get scripted() { const G = this.G; return !!(G.replayer?.active || G.pilot?.active); }

  build() {
    const G = this.G;
    G.santa = this;
    // the statues' hats (December only; data space, like the statues)
    for (const h of HAT_STATUES) {
      const p = G.collision.perchById(h.perch);
      if (!p) { console.warn('santa: no perch', h.perch); continue; }
      const hat = makeHat(G.store);
      hat.position.set(...hatSpot(h, p));
      hat.rotation.set(h.tilt, h.yaw, 0, 'YXZ');
      hat.scale.setScalar(h.s);
      hat.visible = false;
      this.group.add(hat);
      this.statueHats.set(h.id, { def: h, hat, perch: p });
      G.interact.register({
        id: 'santa:' + h.id, kind: 'hat', x: p.x, y: p.y, z: p.z, r: 1.1, dy: 1.3, priority: 3,
        label: () => (this.#offered(h.id) ? 'Take the Santa hat' : null),
        act: () => this.take(h.id),
      });
    }
    // Gus's own
    this.gusHat = makeHat(G.store);
    this.gusHat.matrixAutoUpdate = false;
    this.gusHat.visible = false;
    for (const o of this.gusHat.children) o.castShadow = false;   // too small to matter; one fewer caster
    // the snow (built now, switched on the first time it snows)
    const W = G.world;
    this.cover = new SnowCover([...(G.snowRoots || []), G.far?.scene].filter(Boolean));
    this.fall = new Snowfall(G.preset?.id === 'low' ? 1400 : G.preset?.id === 'medium' ? 2800 : 4200);
    this.group.add(this.fall.points);   // (in the mod's group, so the boot warm-up draws it)
    // footprints: each foot Gus plants on the snow leaves a print (looks only). In the mod's group, so the boot warm-up draws it.
    this.prints = new Footprints();
    this.group.add(this.prints.mesh);
    const gus = G.gus, n = new THREE.Vector3(), rink = LANDMARKS.find((l) => l.id === 'wollman-rink');
    gus.skin.onPlant = (f, root) => {
      if (this.amount < 0.6 || f.k < 0 || gus.mode !== 'walk' || gus.floating || G.finale?.running) return;   // (f.k < 0: a shuffle on the spot)
      if (rink && Math.abs(f.wx - rink.x) < rink.w / 2 && Math.abs(f.wz - rink.z) < rink.d / 2) return;   // the rink's ice holds no snow
      const T = G.terrain, y = root.position.y, gy = T?.heightAt(f.wx, f.wz);
      if (T && Math.abs(gy - y) < 0.06) {   // on the ground: along its slope, unless it's too steep to hold snow
        T.normalAt(f.wx, f.wz, n);
        if (n.y > 0.75) this.prints.add(f.wx, gy, f.wz, f.wyaw, n);
      } else this.prints.add(f.wx, y, f.wz, f.wyaw, null);
    };
    G.store?.load('textures/tex-snow.jpg', { maxSize: 1024 }).then(setSnowTexture).catch(() => {});
    addEventListener('resize', () => this.#pixelScale());
    addEventListener('cpp-resize', () => this.#pixelScale());   // #56: the game's own size check
    this.#pixelScale();
  }

  #pixelScale() { const r = this.G.renderer; if (r && this.fall) this.fall.setPixelScale((this.G.view?.h || innerHeight) * r.getPixelRatio()); }

  #offered(id) {
    if (!this.december || this.owned || this.scripted) return false;
    const s = this.statueHats.get(id);
    return !!s && s.hat.visible;
  }

  /** Peck on a hatted statue: the hat hops onto Gus's head. */
  take(id) {
    const G = this.G, st = this.st, s = this.statueHats.get(id);
    if (!s || this.owned) return;
    st.hats = [...(st.hats || []), 'santa'];
    st.hatFrom = id;
    // the hat hops from the statue to his head
    const from = s.hat.position.clone(), g = G.gus.position;
    const y0 = from.y, sc = s.def.s;
    G.clues.anims.push({ t: 0, secs: 0.45, step: (k) => {
      s.hat.position.set(from.x + (g.x - from.x) * k, y0 + (g.y + 0.3 - y0) * k + Math.sin(Math.PI * k) * 0.5, from.z + (g.z - from.z) * k);
      s.hat.scale.setScalar(sc + (GUS_HAT.s - sc) * k);
    }, done: () => { s.hat.visible = false; this.wear('santa'); G.autosave('hat', true); } });
    G.toast(`The Santa hat is yours! It snows while you wear it. Take it off at any Nest's wardrobe.`, { kind: 'stamp' });
  }

  /** 'santa' or null. The wardrobe and a take call this. */
  wear(id, { quiet = false } = {}) {
    const G = this.G, st = this.st;
    if (id && !(st.hats || []).includes(id)) return;
    const changed = (st.hat || null) !== (id || null);
    st.hat = id || null;
    // #59: there's one Santa hat: put on by the bird who's out, it comes off the one waiting at the Nest
    if (st.hat) for (const o of Object.values(st.outfits || {})) if (o?.hat === st.hat) { o.hat = null; G.partner?.refresh(); }
    this.gusHat.visible = !!st.hat;
    if (st.hat && !this.cover.on) this.#firstSnow();
    if (quiet || !changed) return;
    G.gus.twirl();
    G.particles.burst('sparkle', G.gus.position.x, G.gus.position.y + 0.25, G.gus.position.z, 14, { spread: 0.35 });
    G.audio.play(st.hat ? 'sleigh-jingle' : 'pick-up', { rate: st.hat ? 1 : 0.8, vol: st.hat ? 1.8 : 1, ui: true });
    if (st.hat) G.bus.emit('scarf', { id: 'santa-hat' });   // the crews' comments (systems/scarves.js)
  }

  /** After a load: the hats and the snow as the save has them (the snow straight in, no fade). */
  restore() {
    this.december = monthNow() === 12;
    const st = this.st;
    st.hats ||= []; if (st.hat === undefined) st.hat = null;
    for (const [id, s] of this.statueHats) {
      s.hat.visible = this.december && st.hatFrom !== id;
      s.hat.position.set(...hatSpot(s.def, s.perch));
      s.hat.scale.setScalar(s.def.s);
    }
    if (st.hat && !st.hats.includes(st.hat)) st.hat = null;   // a corrupt save: no hat it doesn't have
    this.wear(st.hat, { quiet: true });
    if (this.wearing && !this.amount) this.spell++;
    if (this.G.chars) this.G.chars.snowSaid = {};   // after a load everything starts identical (like talkIdx, schemes/spikes-feuds.js)
    this.amount = this.wearing ? 1 : 0;
    this.prints?.clear();
    this.#apply();
    // once a session, in December, until he has one (session-only: nothing is written to the save)
    if (this.december && !this.owned && !this.told) this.G.later(8, () => this.#tell());
  }

  /** "It's December…": once a session, when nothing else is going on (not in a scene, the Prologue or a dialogue). */
  #tell() {
    const G = this.G;
    if (this.told || this.owned || this.scripted) return;
    if (G.screen !== 'play' || G.cutscene.locked || G.dialogue.open || G.schemes.isOpen?.('prologue')) { G.later(20, () => this.#tell()); return; }
    this.told = true;
    G.toast('It\'s December: some of the park\'s statues are wearing Santa hats.', { kind: 'stamp' });
  }

  /** The first snow of a session: every world material gets the snow patch and is compiled, behind a short fade
   *  ("It's starting to snow…"), so the one-off compile is a moment, not a frozen game. The snow waits for it. */
  async #firstSnow() {
    const G = this.G;
    this.compiling = true;
    const fade = document.getElementById('fade'), msg = fade?.querySelector('.msg');
    const was = fade?.className;
    if (fade && !was) { if (msg) msg.innerHTML = 'It\'s starting to snow…'; fade.className = 'on'; }
    await new Promise((r) => setTimeout(r, 400));   // the fade covers the screen first
    this.cover.enable();
    G.streamer && (G.streamer.onAdd = (obj) => this.cover.patch(obj));
    try { await compileQuiet(G.renderer, G.far.scene, G.farCam); await compileQuiet(G.renderer, G.scene, G.renderCam); } catch (e) { console.warn('snow compile', e); }
    if (fade && !was && fade.className === 'on') fade.className = '';
    this.compiling = false;
  }

  update(dt) {
    if (this.compiling) return;
    const want = this.wearing ? 1 : 0;
    if (this.amount !== want) {
      if (!this.amount && want) this.spell++;
      this.amount = want > this.amount ? Math.min(1, this.amount + dt / FADE) : Math.max(0, this.amount - dt / FADE);
      this.#apply();
    }
    this.cover?.update(dt);
    this.prints?.update(dt, this.amount);
  }

  /** Once per drawn frame (render()): the flakes round the camera, Gus's hat on his head. */
  pose() {
    const G = this.G, now = performance.now(), dt = Math.min(0.1, (now - (this.lastPose ?? now)) / 1000);
    this.lastPose = now;
    if (this.fall) this.fall.update(dt, this.amount, G.dataCam.position, G.tod?.phase === 'night' ? 1 : G.tod?.phase === 'dusk' ? 0.4 : 0);
    if (this.gusHat?.visible) poseGusHat(G.gus, this.gusHat);
  }

  #apply() {
    const G = this.G, k = this.amount * this.amount * (3 - 2 * this.amount);
    snowU.uSnow.value = k;
    const w = Math.round(k * 50) / 50;   // the sky and light, in small steps
    if (w !== this.lastWinter && G.tod) { this.lastWinter = w; G.tod.winter = w; G.setPhase(G.tod.phase); }
  }

  /** The ambience bed while it snows (main.js ambienceFor). */
  ambience(b) { if (this.amount > 0.5 && /^(park-day|park-night|ramble-woods)$/.test(b.name)) { b.name = 'snow-hush'; b.vol = Math.min(1, b.vol * 1.25); } }   // its loop is ~2 dB quieter than park-day

  debug() {
    return {
      december: this.december, owned: this.owned, wearing: this.wearing, from: this.st.hatFrom || null, snow: +this.amount.toFixed(2),
      statues: [...this.statueHats].map(([id, s]) => ({ id, visible: s.hat.visible, offered: this.#offered(id), x: +s.perch.x.toFixed(2), y: +s.perch.y.toFixed(2), z: +s.perch.z.toFixed(2) })),
    };
  }
}
