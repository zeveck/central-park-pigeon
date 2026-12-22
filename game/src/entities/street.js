// Street scenery that moves with the story and the phase: Prickett's van
// (and Prickett) on Central Park South, the halal cart (its griddle warms
// slices: Grand Army Plaza at Afternoon, 110th & Fifth at Dusk), the
// ice-cream truck (Afternoon) and the carriages on the carriage line (day).
// Meshes are the meshgen models, counter-mirrored like every model.

import * as THREE from 'three';
import { PROLOGUE, SLICE } from '../world/layout.js';
import { ruleMaterial } from '../gfx/load-model.js';

const KIT = ['toolbox', 'strip-bundle'];   // #64: he fits spike strips (was a spray tank and wand: pest spray)
const LADDER = 2.85;   // m, the step he stands on

// van.glb's cab is at model +z (its roof drops from 3.0 m over the box to 2.1 m over the cab): headings need no turn
const VAN_FWD = 0;

export class Street {
  constructor(G) {
    this.G = G;
    this.group = new THREE.Group();
    this.group.name = 'street';
  }

  async build() {
    const G = this.G, reg = G.registry;
    const make = async (id, tint = null) => {
      const b = await reg.baked(id);
      if (!b) return null;
      const mat = b.makeMaterial(tint ? { color: tint } : {});
      const m = new THREE.Mesh(b.geometry, mat);
      m.castShadow = true; m.receiveShadow = true;
      const h = new THREE.Group();
      h.add(m);
      h.scale.x = -1;
      h.visible = false;
      this.group.add(h);
      return h;
    };
    this.vanMesh = await make('van');
    if (this.vanMesh) { this.vanMesh.rotation.order = 'YXZ'; this.#wheels(); }   // (the nose dips in its own frame)
    this.halal = await make('hotdog-cart', 0xd8e0e6);
    this.icecream = await make('ice-cream-truck');
    this.carriages = [];
    for (let i = 0; i < 3; i++) { const c = await make('carriage'); if (c) this.carriages.push(c); }
    this.prickett = G.humans.addAgent({ role: 'prickett', model: 'human-prickett', at: { x: PROLOGUE.vanStop.x, z: PROLOGUE.vanStop.z + 2.4, yaw: 0 }, script: true });
    this.prickett.spec.acc = [...KIT, 'clipboard'];
    this.ladder = this.#ladder();
    this.van = { pos: { ...PROLOGUE.vanStop }, arrived: true, drive: null, mesh: this.vanMesh };
    const self = this;
    G.van = {
      get pos() { return self.van.pos; },
      get arrived() { return self.van.arrived; },
      /** Pull up: from `from` along the street to `to`, cruising then braking to a stop (secs: the scene waits on it). */
      drive(from, to, secs) { self.#startDrive(self.#line(from, to), secs, 'arrive', to.yaw); },
      /** Drive off from where the van is parked: on east to Fifth Avenue, a right turn, south into the city, gone. */
      leave(secs) { self.#startDrive(self.#exitRoute(self.van.pos), secs, 'leave'); },
      prickettOut() { const p = self.prickett; p.out = true; p.x = self.van.pos.x - 1.6; p.z = self.van.pos.z + 2.2; p.y = undefined; p.yaw = Math.PI; G.humans.play(p, 'taunt', 2); },
    };
    this.setPhase(G.state.phase);
  }

  /** Who and what is parked where this phase (also after a load). */
  setPhase(phase) {
    const G = this.G, st = G.state;
    const day = phase !== 'night';
    // the van sits on the horses' trough from the end of the Prologue until den-horses
    const vanHere = st.flags.prologue && !st.flags['den-horses'];
    if (this.vanMesh) {
      this.vanMesh.visible = !!vanHere;   // (perf: `undefined` draws)
      const s = PROLOGUE.vanStop;
      this.van.pos = { ...s }; this.van.arrived = true; this.van.drive = null;
      this.#place(this.vanMesh, s.x, s.z, s.yaw + VAN_FWD);
      this.vanMesh.rotation.x = 0;   // (level, if a drive was cut off as it braked)
    }
    if (this.prickett) {
      this.prickett.out = vanHere && phase === 'morning';
      // #43: at the van he's "on the phone to nobody" (den-horses): a phone in place of his clipboard
      const acc = [...KIT, this.prickett.out ? 'phone-left' : 'clipboard'];
      if (String(acc) !== String(this.prickett.spec.acc)) { this.prickett.spec.acc = acc; G.humans.redress(this.prickett); }
      this.prickett.x = PROLOGUE.vanStop.x - 1.6; this.prickett.z = PROLOGUE.vanStop.z + 2.2; this.prickett.y = undefined; this.prickett.yaw = Math.PI;
      // Fixes-3: back in his own hands (a Mimic/Bully at the trough, or a scene cut off by a load, left him walking free)
      Object.assign(this.prickett, { script: true, busy: false, mode: 'home', target: null, oneShot: null });
      this.prickett.seatY = 0; this.ladder.visible = false;   // #64: and down off his ladder
    }
    const gr = SLICE.griddle[phase];
    if (this.halal) { this.halal.visible = !!gr; if (gr) this.#place(this.halal, gr.x, gr.z, gr.yaw); }
    if (this.icecream) { this.icecream.visible = phase === 'afternoon'; this.#place(this.icecream, 78, -13, Math.PI / 2); }   // 3b: by its vendor, at the Plaza (den-songbirds)
    this.carriages.forEach((c, i) => { c.visible = day; this.#place(c, -40 + i * 24, -6.5, Math.PI / 2); });
  }

  /** #64: Prickett's stepladder (code-drawn), for the Prologue's scene. Its steps face +z; it leans onto what's at -z. */
  #ladder() {
    const g = new THREE.Group(), al = ruleMaterial({ color: 0xc9d2d8, metalness: 0.2, roughness: 0.45 }), yel = ruleMaterial({ color: 0xf2b630 });
    const bar = (w, h, d, m, x, y, z, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); };
    const a = 0.2, H = LADDER, L = H / Math.cos(a), off = Math.tan(a) * H / 2;
    for (const x of [-0.27, 0.27]) { bar(0.05, L, 0.08, yel, x, H / 2, off, -a); bar(0.045, L, 0.05, al, x, H / 2, -off * 0.55, a * 0.56); }
    for (let i = 1; i <= 8; i++) bar(0.5, 0.035, 0.1, al, 0, (i / 9) * H, Math.tan(a) * H * (1 - i / 9));
    bar(0.6, 0.06, 0.34, yel, 0, H - 0.03, 0);
    g.name = 'ladder'; g.visible = false;
    this.group.add(g);
    return g;
  }

  /** #64: Prickett up his ladder at a post (x, z), on its +z side, with his drill; null: back down by the van. */
  prickettUp(at) {
    const G = this.G, p = this.prickett, y = at ? G.surfaceY(at.x, at.z + 0.78, 2) : 0;
    this.ladder.visible = !!at;
    if (at) this.ladder.position.set(at.x, y, at.z + 0.78);
    p.seatY = at ? LADDER : 0;
    p.x = at ? at.x : this.van.pos.x - 1.6; p.z = at ? at.z + 0.78 : this.van.pos.z + 2.2; p.y = undefined; p.yaw = Math.PI; p.oneShot = null;
    p.spec.acc = at ? ['drill', 'strip-bundle'] : [...KIT, 'clipboard'];
    G.humans.redress(p);
  }

  #place(h, x, z, yaw) {
    const y = this.G.surfaceY(x, z, 2);
    h.position.set(x, y, z);
    h.rotation.y = yaw;
  }

  // ---------------------------------------------------------------- the van on its wheels
  // The van follows a path (points every ~0.5 m) at a speed that changes smoothly, always facing along the path, so it
  // drives rather than slides: it brakes to a stop when it pulls up, pulls away from rest when it leaves (never a turn
  // on the spot), dips its nose as it brakes and its wheels turn with the distance covered. Timing is the scenes' own
  // (the Prologue waits on `arrived`), so recorded playthroughs are unchanged: only the drawing is.

  /** A straight run, sampled. */
  #line(a, b) {
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }));
  }

  /** From the stop on Central Park South (facing east): on to Fifth Avenue, a right turn round a 9 m corner, south
   *  down Fifth (x 110-130) past the first block. */
  #exitRoute(p) {
    const R = 9, cx = 112, cz = p.z - R, pts = this.#line(p, { x: cx, z: p.z });
    for (let i = 1; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; pts.push({ x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R }); }
    const c = pts[pts.length - 1];
    return pts.concat(this.#line(c, { x: c.x, z: -78 }).slice(1));
  }

  #startDrive(pts, secs, kind, endYaw) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    this.van.drive = { pts, cum, len: cum[cum.length - 1], t: 0, secs, kind, endYaw, s: 0, pitch: 0 };
    this.van.arrived = false;
    if (this.vanMesh) this.vanMesh.visible = true;
  }

  /** Share of the way along at time share k. Arriving: cruise, then brake evenly to a stop over the last 45% of the
   *  time. Leaving: pull away from rest, speeding up all the way out of sight. */
  #along(kind, k) {
    if (kind === 'leave') return k ** 1.7;
    const b = 0.45, c = 1 - b, v = 1 / (c + b / 2);   // speed while cruising (in route lengths per unit time)
    if (k <= c) return v * k;
    const u = k - c;
    return v * c + v * u - (v / b) * u * u / 2;
  }

  update(dt) {
    const v = this.van, d = v.drive;
    if (!d) return;
    d.t += dt;
    const k = Math.min(1, d.t / d.secs), s = this.#along(d.kind, k) * d.len;
    const ds = s - d.s; d.s = s;
    let i = 1; while (i < d.cum.length - 1 && d.cum[i] < s) i++;
    const a = d.pts[i - 1], b = d.pts[i], f = Math.min(1, Math.max(0, (s - d.cum[i - 1]) / Math.max(1e-6, d.cum[i] - d.cum[i - 1])));
    const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, yaw = Math.atan2(b.x - a.x, b.z - a.z);
    v.pos = { x, z, yaw: d.endYaw ?? yaw };
    this.#place(this.vanMesh, x, z, yaw + VAN_FWD);
    // the body pitches with the braking (nose down) and the pull-away (nose up), a little
    const speed = dt > 0 ? ds / dt : 0, acc = dt > 0 ? (speed - (d.v ?? speed)) / dt : 0; d.v = speed;
    d.pitch += (Math.max(-0.035, Math.min(0.035, -acc * 0.004)) - d.pitch) * Math.min(1, dt * 6);
    if (this.vanMesh) { this.vanMesh.rotation.x = d.pitch; this.#spinWheels(ds); }
    if (k >= 1) {
      v.drive = null; v.arrived = true;
      if (this.vanMesh) this.vanMesh.rotation.x = 0;
      if (d.kind === 'leave') { if (this.vanMesh) this.vanMesh.visible = false; }   // gone down Fifth Avenue
      else this.#place(this.vanMesh, x, z, (d.endYaw ?? yaw) + VAN_FWD);
    }
  }

  /** The van's wheels. van.glb is one remeshed skin (its tyres are joined to the wheel arches), so they can't turn on
   *  their own: four wheel faces (tyre, hub, lug nuts) sit just outside its tyres and roll with the road. Measured from
   *  the mesh (3.16 m tall: each wheel ~0.42 m in radius about a hub 0.37 m up; the axles from where the tyres touch the
   *  ground, the faces at the tyres' outer side). */
  #wheels() {
    const m = this.vanMesh.children[0], pos = m?.geometry?.attributes?.position;
    if (!pos) return;
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox, H = bb.max.y - bb.min.y, k = H / 3.16, mx = (bb.max.x + bb.min.x) / 2, mz = (bb.max.z + bb.min.z) / 2;
    const xIn = (bb.max.x - bb.min.x) / 2 * 0.47, cy = bb.min.y + 0.367 * k, r = 0.425 * k;
    const hubs = [];
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      let n = 0, zsum = 0, xo = 0;
      for (let i = 0; i < pos.count; i++) {
        const dx = (pos.getX(i) - mx) * sx, dz = (pos.getZ(i) - mz) * sz;
        if (dx < xIn || dz <= 0) continue;
        if (pos.getY(i) < bb.min.y + 0.03 * H) { n++; zsum += pos.getZ(i); }
      }
      if (n < 4) return;
      const zc = zsum / n;
      for (let i = 0; i < pos.count; i++) {   // the tyre's outer face: the widest point of its lower half
        const dx = (pos.getX(i) - mx) * sx;
        if (dx > xIn && pos.getY(i) < cy && Math.hypot(pos.getY(i) - cy, pos.getZ(i) - zc) < r) xo = Math.max(xo, dx);
      }
      hubs.push({ x: mx + sx * (xo + 0.012 * k), z: zc, sx });
    }
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), C = 64;
    g.fillStyle = '#1d1d20'; g.beginPath(); g.arc(C, C, 63, 0, 7); g.fill();                 // tyre
    g.strokeStyle = '#2c2c30'; g.lineWidth = 3; for (let a = 0; a < 6.28; a += 0.39) { g.beginPath(); g.moveTo(C + Math.cos(a) * 52, C + Math.sin(a) * 52); g.lineTo(C + Math.cos(a) * 62, C + Math.sin(a) * 62); g.stroke(); }   // tread
    g.fillStyle = '#9a9ea4'; g.beginPath(); g.arc(C, C, 36, 0, 7); g.fill();                  // wheel
    g.fillStyle = '#6d7177'; g.beginPath(); g.arc(C, C, 14, 0, 7); g.fill();                  // hub
    g.fillStyle = '#3a3c40'; for (let j = 0; j < 5; j++) { const a = j * 1.2566; g.beginPath(); g.arc(C + Math.cos(a) * 24, C + Math.sin(a) * 24, 4.5, 0, 7); g.fill(); }   // lug nuts
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), geo = new THREE.CircleGeometry(r, 28);
    const discs = hubs.map((h) => {
      const d = new THREE.Mesh(geo, mat);
      d.position.set(h.x, cy, h.z);
      d.rotation.order = 'YXZ'; d.rotation.y = h.sx * Math.PI / 2;   // facing out of its side
      d.castShadow = false;
      m.parent.add(d);
      return d;
    });
    this.vanWheels = { angle: { value: 0 }, r, discs };
  }

  /** Turn the wheels through the distance driven (see #wheels; nothing if the model's wheels weren't found). */
  #spinWheels(ds) {
    const w = this.vanWheels;
    if (!w) return;
    w.angle.value += ds / w.r;   // rolling forward (model +z)
    for (const d of w.discs) d.rotation.z = w.angle.value * (d.rotation.y > 0 ? 1 : -1);   // (a face's top rolls toward +z)
  }
}
