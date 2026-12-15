// #59 Dove: the second bird. The Duchess lends Dove when the Swells join (the Prologue's frenzy); she meets Gus at his
// Nest, and from then on either bird can go out (design: GitHub issue #59, "Agreed design" and the 2026-12-11 Additions).
//
//   promised   the Prologue is done and Dove isn't lent yet: a toast says she'll meet you at your Nest (once when the
//              Prologue ends, once a session after a load). The Prologue's own scenes are unchanged (its recorded
//              playthrough replays button presses at fixed times).
//   hand-over  the first Nest visit after that (landing on one or pecking it): a short scene there. The Duchess lends
//              her, Dove introduces herself and stays at the Nest. st.doveLent from then on.
//   switch     the Nest's "Who's going out?" (ui/screens.js whoScreen): G.switchBird(id). The nap's safety rules
//              (G.napBlocked: no cutscene, nap, trip or timed step) and at a Nest. Looks only: G.gus.setLook() swaps the
//              body; movement, collision, the carried item and called allies stay as they are. Each bird keeps its own
//              scarf and hat (st.scarf / st.hat: the bird who's out; st.outfits: the other one).
//   partner    the bird who isn't out waits beside the Nest you switched at (st.partnerAt), in their own body, scarf and
//              hat. Peck them for a line: banter, now and then a vague hint (ui/guide.js's "something to do" pick).
//   the cast   while Dove is lent the Swells' NPC Dove is off their roof (entities/characters.js out()) and out of the
//              flock (entities/flock.js noDove); she still counts as a Swells regular. Scripted scenes that need her
//              (the wedding) still move her NPC as before.
//
// None of this runs in a replay, an autopilot run or a test (the gate main.js uses for the statue landing): fixtures
// have no doveLent, so every recorded solution plays as Gus exactly as before.

import * as THREE from 'three';
import { GusSkin } from '../entities/gus-skin.js';
import { Wingbeat } from '../anim/wingbeat.js';
import { Scarf } from '../entities/scarf.js';
import { makeHat, poseGusHat } from './santa.js';
import { NESTS } from '../world/layout.js';

const BIRDS = ['gus', 'dove'];
const DEFAULT_SCARF = { gus: 'slice-orange', dove: 'rose-mohair' };
const SEEN = 70;          // m: the waiting bird is drawn within this of the camera
const ARRIVE_SECS = 1.9;  // the hand-over: Dove's flight down to the Nest
const PLAZA = { x: 92.7, z: -37.3 };   // the Swells' roof (data/crews.js dove.at): Dove flies in from there

// The waiting bird's lines (each Peck, the next; every third one a hint when there's something to do)
const BANTER = {
  dove: [
    ['Forty weddings, darling. Not ONE person checked.'],
    ['Go on, darling. I\'ll mind the Nest. Someone has to look decorative.'],
    ['A dove is just a pigeon with a better agent.'],
    ['The Duchess calls you a project. I said, darling, so was I.'],
    ['I\'ve been dying to learn a proper dove\'s coo. Coo-OOH-oo. Like a SAD pigeon.', 'Mimi could teach me. If someone asked her nicely.'],
    ['If you need a bird with presence, darling, you know which Nest I\'m in.'],
  ],
  gus: [
    ['Coo. Nest\'s warm. Take your time.'],
    ['Rangers don\'t care how pretty you are. Watch the signs.'],
    ['If anyone asks, I\'m doing important Nest stuff.'],
    ['Bring back crumbs. Coo.'],
    ['Everyone\'s nicer to you. I\'ve noticed. I\'m not bitter. Coo.'],
  ],
};
const HINT = {
  dove: (t, dir) => `Darling, "${t}" is still on your Board. ${dir ? `I'd look ${dir} of here.` : 'Somewhere near, I should think.'}`,
  gus: (t, dir) => `"${t}". Still on the Board. ${dir ? `Try ${dir} of here. Coo.` : 'Close by, I reckon. Coo.'}`,
};
const NOTHING = { dove: 'Nothing pressing, darling. Have a little fly round. Be seen.', gus: 'Nothing on right now. Nap on it? Coo.' };
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export class Partner {
  constructor(G, models) {
    this.G = G;
    this.models = models;   // { stand, fly, doveStand, doveFly } (baked: the same data Gus's bodies are built from)
    this.group = new THREE.Group();
    this.group.name = 'partner';
    this.birds = {};
    this.scene = null;      // the hand-over while it runs: { nest }
    this.talkIdx = {};
    this.told = false;
    this._v = new THREE.Vector3();
  }
  get st() { return this.G.state; }
  /** Replays, goal scripts and fixtures never meet Dove (main.js's gate for gus.statueAssist). */
  get scripted() { const G = this.G; return !!(G.replayer?.active || G.pilot?.active || G.testRun); }
  /** The Prologue is done and Dove isn't lent yet. */
  get promised() { const st = this.st; return !!(st?.flags?.prologue && !st.doveLent && this.birds.dove); }
  /** The bird waiting at the Nest ('gus' | 'dove'), or null. */
  get waiting() { const st = this.st; return st?.doveLent && st.partnerAt ? (st.player === 'dove' ? 'gus' : 'dove') : null; }

  build() {
    const G = this.G;
    G.partner = this;
    for (const k of BIRDS) { const b = this.#makeBird(k); if (b) { this.birds[k] = b; this.group.add(b.root); } }
    G.switchBlocked = () => this.switchBlocked();
    G.switchBird = (id) => this.switchBird(id);
    G.birdPortrait = (k, o) => this.portrait(k, o);
    G.interact.register({
      id: 'partner', kind: 'character', priority: 2, r: 1.5, dy: 1.2,
      get x() { return G.partner.spotNow()?.x ?? 1e6; }, get y() { return G.partner.spotNow()?.y ?? 0; }, get z() { return G.partner.spotNow()?.z ?? 1e6; },
      label: () => { const w = this.waiting; return w && !this.scene && this.birds[w]?.root.visible ? `Talk to ${G.playerName(w)}` : null; },
      act: () => this.talk(),
    });
    G.bus.on('schemeDone', (t, e) => { if (e.scheme === 'prologue' && !this.scripted) G.later(3, () => this.#tell()); });
  }

  // ------------------------------------------------------------------ the birds' bodies (looks only)
  #makeBird(k) {
    const m = this.models, st = k === 'dove' ? m.doveStand : m.stand, fl = k === 'dove' ? m.doveFly : m.fly;
    const R = this.G.gus.bodies[k]?.R;
    if (!st || !fl || !R) return null;
    const root = new THREE.Group();
    root.name = 'partner-' + k;
    root.scale.x = -1;   // as Gus's root (main.js)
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
    const hat = makeHat(this.G.store);
    hat.matrixAutoUpdate = false;
    hat.visible = false;
    for (const o of hat.children) o.castShadow = false;
    root.visible = false;
    // (the fields poseGusHat reads: flyPose, standMesh, flyMesh, skin, R, hatCrowns)
    return { id: k, root, standPose, flyPose, skin, wings, scarf, hat, R, standMesh: skin.standMesh, flyMesh: skin.flyMesh, hatCrowns: null, yaw: 0, arrive: null, scarfId: null, at: null };
  }

  /** What a bird wears: the one who's out wears st.scarf / st.hat; the other, st.outfits (or their default). */
  outfit(k) {
    const st = this.st;
    if (k === (st.player || 'gus')) return { scarf: st.scarf, hat: st.hat || null };
    const o = st.outfits?.[k];
    return { scarf: o?.scarf || DEFAULT_SCARF[k], hat: o?.hat || null };
  }

  /** A bird's portrait in what they wear (main.js G.gusPortrait is the one who's out). Dove has one portrait for now. */
  portrait(k, o = this.outfit(k)) {
    if (k === 'dove') return 'dove';
    const sc = o.scarf;
    const p = sc && sc !== 'slice-orange' && sc !== 'rose-mohair' && sc !== 'knit-knack' && this.G.scarfPortraits?.has(sc) ? 'gus-' + sc : 'gus';
    return o.hat === 'santa' ? (p === 'gus' ? 'gus-santa' : p + '-santa') : p;
  }

  /** Where the waiting bird stands: beside the Nest, on dry level ground, facing it. */
  spotFor(nestId) {
    const G = this.G, n = NESTS.find((q) => q.id === nestId);
    if (!n) return null;
    const y0 = G.terrain.heightAt(n.x, n.z) + 0.1;
    for (const a of [0.6, -0.6, 1.4, -1.4, 2.4, -2.4, Math.PI]) {
      for (const d of [1.25, 1.6, 1.0]) {
        const x = n.x + Math.sin(a) * d, z = n.z + Math.cos(a) * d;
        const y = G.surfaceY(x, z, y0 + 0.6);
        if (Math.abs(y - y0) > 0.45 || G.collision.waterAt(x, z) || !this.#clear(x, y, z)) continue;
        return { x, y, z, yaw: Math.atan2(n.x - x, n.z - z), nest: nestId };
      }
    }
    return { x: n.x + 1.2, y: y0, z: n.z, yaw: -Math.PI / 2, nest: nestId };
  }
  /** Nothing solid within ~0.9 m (a trunk's drawn flare is much wider than its collision cylinder). */
  #clear(x, y, z) {
    const c = this.G.collision;
    if (c.solidAt(x, y + 0.12, z)) return false;
    for (const r of [0.5, 0.9]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (c.solidAt(x + Math.sin(a) * r, y + 0.12, z + Math.cos(a) * r)) return false; }
    return true;
  }
  /** The waiting bird's spot now (null when nobody waits). */
  spotNow() {
    const k = this.scene ? 'dove' : this.waiting;
    return k ? this.birds[k]?.at || null : null;
  }

  /** Put the waiting bird where the save has them, in what they wear; hide the other one. Also: the flock's Dove. */
  refresh() {
    const G = this.G, st = this.st;
    if (!st) return;
    const w = this.scene ? 'dove' : this.waiting;
    for (const k of BIRDS) {
      const b = this.birds[k];
      if (!b) continue;
      if (k !== w) { b.root.visible = false; b.at = null; b.arrive = null; continue; }
      const nest = this.scene ? this.scene.nest : st.partnerAt;
      if (!b.at || b.at.nest !== nest) { b.at = this.spotFor(nest); b.yaw = b.at?.yaw || 0; b.skin.replant = true; }
      const o = this.outfit(k);
      if (b.scarfId !== o.scarf) {
        const id = b.scarfId = o.scarf;
        G.scarfLook(id).then(([t, tint]) => { if (b.scarfId === id) b.scarf.setTexture(t, tint); }).catch(() => {});
      }
    }
    // the flock's white bird is Dove: not while she's lent (she's at the Nest or out flying)
    const noDove = !!st.doveLent;
    if (G.flock && G.flock.noDove !== noDove) { G.flock.noDove = noDove; G.flock.setRoster(st.flockFrom); }
  }

  restore() {
    const G = this.G;
    this.scene = null;
    for (const b of Object.values(this.birds)) { b.at = null; b.arrive = null; b.scarfId = null; b.hatCrowns = null; }
    G.gus.setLook(this.st.player === 'dove' && this.birds.dove ? 'dove' : 'gus');
    this.refresh();
    if (this.promised && !this.scripted && !this.told) G.later(12, () => this.#tell());
  }

  /** "Dove will meet you at your Nest": once a session, when nothing else is going on. */
  #tell() {
    const G = this.G;
    if (this.told || !this.promised || this.scripted) return;
    if (G.screen !== 'play' || G.menus?.open || G.cutscene.locked || G.dialogue.open || G.schemes.isOpen?.('prologue')) { G.later(4, () => this.#tell()); return; }
    this.told = true;
    G.toast('The Duchess is lending you Dove. She\'ll meet you at your Nest: land on any Nest.', { kind: 'stamp', seconds: 6 });
  }

  // ------------------------------------------------------------------ the hand-over (a Nest visit after the Prologue)
  /** Called on a Nest landing or Peck (main.js). True when the scene starts (the Nest menu waits until next time). */
  maybeHandover(nestId) {
    const G = this.G;
    if (!this.promised || this.scripted || this.scene) return false;
    if (G.screen !== 'play' || G.midScene() || G.menus?.open || G.dialogue.open || G.finale?.running || G.vehicles?.driving) return false;
    if (G.gus.mode === 'fly' || G.gus.mode === 'drive') return false;
    const st = this.st, d = G.chars.find('duchess'), dove = this.birds.dove;
    const n = NESTS.find((q) => q.id === nestId);
    if (!n || !dove) return false;
    this.scene = { nest: nestId };
    dove.at = this.spotFor(nestId);
    dove.yaw = dove.at.yaw;
    const at = dove.at, g = G.gus.position;
    // the Duchess lands on Gus's other side
    const ds = this.#otherSide(n, at);
    // Dove flies in from the Plaza, high, and lands beside the Nest
    const dir = Math.atan2(PLAZA.x - at.x, PLAZA.z - at.z);
    dove.arrive = { t: 0, from: { x: at.x + Math.sin(dir) * 9, y: at.y + 5, z: at.z + Math.cos(dir) * 9 } };
    this.refresh();
    const mid = { x: (g.x + at.x + ds.x) / 3, y: g.y, z: (g.z + at.z + ds.z) / 3 };
    const face = (c) => { if (c) c.yaw = Math.atan2(g.x - c.x, g.z - c.z); };
    const cancel = () => { this.scene = null; if (d) G.chars.goHome(d); this.refresh(); };
    G.cutscene.run('dove-handover', [
      { do: () => { if (d) { G.chars.arrive(d, ds, 'swoop', 2.2); d.here = { x: ds.x, z: ds.z, scripted: true }; } G.audio.play('gang-coo-murmur', { at: at }); } },
      { cam: { ...G.shot(mid, { dist: 2.6, height: 0.8, yaw: Math.atan2(at.x - ds.x, at.z - ds.z) + Math.PI / 2, lookY: 0.12 }), secs: 1.2 } },   // side-on to the line Dove-Gus-Duchess
      { until: () => !dove.arrive && !(d?.tween) },
      { do: () => { face(d); G.particles.burst('feathers', at.x, at.y + 0.2, at.z, 8, { color: [1, 1, 1] }); } },
      { wait: 0.5 },
      { say: [
        { who: 'duchess', text: 'There you are, darling. The Swells look after their own, and you are ours now.' },
        { who: 'duchess', text: 'So I am lending you Dove. Do bring her back in one piece, darling.' },
        { who: 'dove', text: 'Every \'dove\' you\'ve ever seen at a wedding? Pigeon. Don\'t tell the brides.' },
        { who: 'dove', text: 'I\'ll wait here at the Nest, darling. It\'s where you nap, change your scarf, and send me out instead of you.' },
        { who: 'gus', text: 'Coo.' },
      ] },
      { follow: true },
      { do: () => {
        if (d) G.chars.goHome(d);
        this.scene = null;
        st.doveLent = true;
        st.partnerAt = nestId;
        this.refresh();
        G.toast('Dove\'s on your team! Swap birds at any Nest: "Who\'s going out?"', { kind: 'stamp', seconds: 6 });
        G.bus.emit('doveLent', { nest: nestId });
        G.autosave('dove', true);
      } },
    ], null, cancel);
    return true;
  }
  #otherSide(n, at) {
    const G = this.G, a = Math.atan2(at.x - n.x, at.z - n.z) + Math.PI;
    for (const off of [0, 0.6, -0.6, 1.2, -1.2]) {
      const x = n.x + Math.sin(a + off) * 1.3, z = n.z + Math.cos(a + off) * 1.3, y = G.surfaceY(x, z, at.y + 0.6);
      if (!G.collision.waterAt(x, z) && this.#clear(x, y, z) && Math.abs(y - at.y) < 0.6) return { x, y, z };
    }
    return { x: n.x - (at.x - n.x), y: at.y, z: n.z - (at.z - n.z) };
  }

  // ------------------------------------------------------------------ the switch
  /** Why the birds can't swap now (null: they can). The nap's rules, and at a Nest. */
  switchBlocked() {
    const G = this.G, st = this.st;
    if (!st?.doveLent || !this.birds.dove) return 'Not yet';
    const why = G.napBlocked();
    if (why) return why;
    if (G.midScene()) return 'Not mid-scene';
    if (G.vehicles?.driving) return 'Not now';
    const n = NESTS.find((q) => q.id === st.lastNest), g = G.gus.position;
    if (!n || Math.hypot(n.x - g.x, n.z - g.z) > 2.5) return 'Only at a Nest';
    return null;
  }

  switchBird(to) {
    const G = this.G, st = this.st;
    if (!BIRDS.includes(to) || to === st.player || !this.birds[to]) return false;
    const why = this.switchBlocked();
    if (why) { G.toast(why); return false; }
    const from = st.player || 'gus';
    const o = this.outfit(to);
    st.outfits = { ...(st.outfits || {}), [from]: { scarf: st.scarf, hat: st.hat || null } };
    delete st.outfits[to];
    st.player = to;
    G.gus.setLook(to);   // the carried item moves to her body (gus.useModel → items onModelSwap)
    G.setScarf(o.scarf, { quiet: true });
    if (G.santa) G.santa.wear(o.hat && (st.hats || []).includes(o.hat) ? o.hat : null, { quiet: true });   // the snow follows the hat
    else st.hat = o.hat || null;
    st.partnerAt = st.lastNest;
    this.refresh();
    const g = G.gus.position;
    G.gus.twirl();
    G.particles.burst('sparkle', g.x, g.y + 0.25, g.z, 16, { spread: 0.4 });
    G.audio.play('coo', { at: g });
    G.toast(`${G.playerName(to)}'s out. ${G.playerName(from)} waits at the ${G.nestName(st.partnerAt)}.`, { seconds: 4 });
    G.bus.emit('switch', { from, to });
    G.autosave('switch', true);
    return true;
  }

  // ------------------------------------------------------------------ talking to the one who waits
  talk() {
    const G = this.G, k = this.waiting, b = k && this.birds[k];
    if (!b) return;
    const g = G.gus.position;
    b.yaw = Math.atan2(g.x - b.at.x, g.z - b.at.z);
    const n = this.talkIdx[k] = (this.talkIdx[k] ?? -1) + 1;
    let lines;
    if (n % 3 === 2 && G.settings?.guidance !== 'off') lines = [this.#hint(k, b)];
    else { this.banterIdx ||= {}; const i = this.banterIdx[k] = (this.banterIdx[k] ?? -1) + 1; lines = BANTER[k][i % BANTER[k].length]; }
    const who = k === 'dove' ? { who: 'dove' } : { who: 'gus', name: 'Gus', pic: this.portrait('gus') };
    G.audio.play('coo', { at: b.at, rate: k === 'dove' ? 1.15 : 1 });
    G.say(lines.map((t) => ({ ...who, text: t })));
  }
  #hint(k, b) {
    const G = this.G;
    let p = null;
    try { p = G.guide?.pick(); } catch { p = null; }
    if (!p) return NOTHING[k];
    let dir = '';
    try {
      const step = G.schemes.step(p.id), pos = step && G.guide.stepPos(p.id, step);
      if (pos && Math.hypot(pos.x - b.at.x, pos.z - b.at.z) > 40) dir = DIRS[Math.round(((Math.atan2(pos.x - b.at.x, pos.z - b.at.z) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
    } catch { dir = ''; }
    return HINT[k](p.title, dir);
  }

  // ------------------------------------------------------------------ each update (looks only)
  update(dt) {
    const G = this.G, k = this.scene ? 'dove' : this.waiting;
    if (!k) return;
    const b = this.birds[k];
    if (!b?.at) return;
    const cam = G.dataCam?.position || G.gus.position;
    const show = G.screen === 'play' && !G.finale?.running && !G.altView && Math.hypot(b.at.x - cam.x, b.at.z - cam.z) < SEEN;
    b.root.visible = show;
    if (!show && !b.arrive) return;
    const r = b.root;
    if (b.arrive) {
      const a = b.arrive, to = b.at;
      a.t += dt;
      const u = Math.min(1, a.t / ARRIVE_SECS), e = 1 - Math.pow(1 - u, 2);
      r.position.set(a.from.x + (to.x - a.from.x) * e, a.from.y + (to.y - a.from.y) * (u * u * (3 - 2 * u)), a.from.z + (to.z - a.from.z) * e);
      r.rotation.set(0, Math.atan2(to.x - a.from.x, to.z - a.from.z), 0);
      b.standPose.visible = false; b.flyPose.visible = true;
      b.wings.advance(dt, 4.5);
      b.wings.setStroke(0.85, -0.5);
      b.skin.poseFly({ dt, modeT: a.t, flare: u > 0.7, lowAlt: (1 - u) * 5, vy: -2 });
      if (u >= 1) { b.arrive = null; b.standPose.visible = true; b.flyPose.visible = false; b.skin.replant = true; b.scarf.attach(b.standMesh, b.R.STAND.scarf, b.skin.stand); }
      else if (b.scarf.model !== b.flyMesh) b.scarf.attach(b.flyMesh, b.R.FLY.scarf, null);
    } else {
      r.position.set(b.at.x, b.at.y, b.at.z);
      const want = b.yaw, cur = r.rotation.y;
      r.rotation.set(0, cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, dt * 4), 0);
      b.standPose.visible = true; b.flyPose.visible = false;
      b.skin.poseGround({ dt, root: r, speed: 0, walkSpeed: 1.2, stepPhase: 0, stepLen: 0.32, peck: -1, spin: false, ride: false });
    }
    r.updateMatrixWorld(true);
    b.scarf.lod = Math.hypot(b.at.x - cam.x, b.at.z - cam.z) > 12 ? 1 : 0;
    b.scarf.update(dt, this._v.set(0, b.arrive ? -2 : 0, 0));
    b.hat.visible = !b.arrive && this.outfit(k).hat === 'santa' && (this.st.hats || []).includes('santa');
    if (b.hat.visible) poseGusHat(b, b.hat);
  }

  debug() {
    const k = this.scene ? 'dove' : this.waiting, b = k && this.birds[k];
    return { waiting: k || null, at: b?.at ? { x: +b.at.x.toFixed(2), y: +b.at.y.toFixed(2), z: +b.at.z.toFixed(2), nest: b.at.nest } : null, visible: !!b?.root.visible, scene: !!this.scene, promised: this.promised, outfits: { gus: this.outfit('gus'), dove: this.outfit('dove') } };
  }
}
