// Thread 3, Spikes: the Spike Man's sites (P1–P10). A spiked perch can't be
// landed on: Gus bounces off with a "boing" (no damage). Nearby signs pay
// nothing (signs.js asks spikedNear). Strips are knocked off by cats; nets and
// bolts by raccoons or Rhoda (milestone 3 wires the Asks to clear()).
// Prickett spikes P1–P4 when the Prologue ends; more follow other schemes.
// Looks (#64): chunky, gleaming, cartoon-sized strips that read from the air. A site's `points` are the spots play knows
// (the bounce, the cats' knocks); `marks` are the strips drawn: at each point, and round the edges of a roof, rail or
// ledge site that bounces all over. The Prologue's scene puts P1's up one at a time (stage(), place()).

import * as THREE from 'three';
import { SPIKE_SITES } from '../world/layout.js';
import { ruleMaterial } from '../gfx/load-model.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addShaderPatch } from '../anim/shader-patch.js';
import { U } from '../gfx/materials.js';

const PER_STRIP = 7, STRIP = 1.15;   // spikes on a strip, its length (m)
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

/** #64: where a site that bounces all over draws its strips, besides its point: along the edges of what stands between y0
 *  and y1 (its roof, its rails, its gate posts), and with `fill` every that many metres over a flat roof too. `at`: spots
 *  measured on the drawn model instead ([x, y, z, yaw]; Bow Bridge's rails stand clear of its walk deck's collision). */
const EDGES = {
  P2: { y0: 3.5, y1: 8 }, P4: { y0: 58, y1: 60, fill: 3.4 }, P5: { y0: 1.2, y1: 2.5 }, P6: { y0: 82, y1: 84, fill: 7 },
  P7: { at: [[-36.9, 2.87, 308.5], [-36.26, 1.76, 312], [-36.05, 2.12, 315], [-35.3, 2.26, 318], [-31.5, 3.06, 307.5], [-30.37, 2.23, 310.9], [-29.8, 2.73, 313.8], [-29.43, 2.96, 316.8]].map((q) => [...q, -1.38]) },
  P8: { y0: 2.2, y1: 3.2 }, P9: { at: [[44, 25.05, 465.6, 0.4]] }, P10: { y0: 3, y1: 4.5 },
};

/** Sites whose point is on the ground, where people stand and walk (the bride by Bow Bridge, the garden gate's path):
 *  the strip there stays small (0.34 m, as before #64); the big ones are on the rails and posts above. */
const GROUND = new Set(['P7', 'P10']);

/** One strip's spikes (along x, splayed left and right like the real thing), merged. */
function spikesGeometry() {
  const geos = [];
  for (let k = 0; k < PER_STRIP; k++) {
    const g = new THREE.ConeGeometry(0.062, k % 2 ? 0.4 : 0.46, 6, 1, true).translate(0, k % 2 ? 0.2 : 0.23, 0);
    g.rotateX(k % 2 ? 0.34 : -0.34); g.rotateZ(-(k - (PER_STRIP - 1) / 2) * 0.07);
    geos.push(g.translate((k - (PER_STRIP - 1) / 2) * (STRIP - 0.14) / (PER_STRIP - 1), 0.05, 0));
  }
  return mergeGeometries(geos, false);
}

/** Bright steel with a glint that runs along it now and then (no environment map: bare metal would draw dark). */
function steelMaterial() {
  const m = ruleMaterial({ color: 0xe9eff4, metalness: 0.15, roughness: 0.28, emissive: 0x9fb0bf, emissiveIntensity: 0.22 });
  addShaderPatch(m, {
    key: 'spike-steel', uniforms: { uTime: U.uTime },
    vertexHeader: 'varying float vGl;',
    vertex: `#ifdef USE_INSTANCING
      vGl = position.x * 1.6 + position.y * 0.8 + dot(instanceMatrix[3].xz, vec2(0.37, 0.23));
    #else
      vGl = position.x * 1.6 + position.y * 0.8;
    #endif`,
    fragmentHeader: 'uniform float uTime; varying float vGl;',
    fragmentReplace: [['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.95, 0.98, 1.0) * pow(0.5 + 0.5 * sin(vGl - uTime * 2.1), 24.0);']],
  });
  return m;
}

export class Spikes {
  constructor(G) {
    this.G = G;
    this.sites = SPIKE_SITES.map((s) => ({ ...s, points: [] }));
    this.group = new THREE.Group();
    this.group.name = 'spikes';
  }

  get st() { return this.G.state.spikes; }

  build() {
    const G = this.G;
    const red = ruleMaterial({ color: 0xd8342c });
    const iron = ruleMaterial({ color: 0x2c3229 });
    for (const s of this.sites) {
      const spots = s.perches || [{ x: s.x, z: s.z }];
      for (const p of spots) {
        const top = p.y ?? G.collision.surface(p.x, p.z, 400).y;   // fix-36: a ledge strip names its height
        let y = top;
        if (s.perches && p.y == null && top < 1.5) {
          // the Plaza's lampposts: a simple code post with a cap to perch on
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4, 8).translate(0, 2, 0), iron);
          post.position.set(p.x, top, p.z);
          post.castShadow = true;
          this.group.add(post);
          G.collision.addCylinder({ x: p.x, z: p.z, y0: top, h: 3.98, r: 0.09, tag: 'lamppost', walkable: false });
          y = top + 4.04;
          G.collision.addPerch({ x: p.x, y, z: p.z, r: 0.16, id: 'spikeperch-' + s.id + '-' + s.points.length, kind: 'lamppost' });
        }
        s.points.push({ x: p.x, y, z: p.z });
      }
      s.marks = this.#marks(s);
    }
    // fix-36: a red line of glue along each ledge run while it's spiked (the strips are 1 m every ~5 m; the run between them
    // bounces too, and this says so)
    this.glue = [];
    for (const s of this.sites) for (const [a, b] of s.ledge?.runs || []) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, b - a), red);
      m.position.set(s.ledge.x + 0.05, s.ledge.y + 0.006, (a + b) / 2);
      m.userData.site = s.id;
      this.glue.push(m); this.group.add(m);
    }
    const total = this.sites.reduce((n, s) => n + s.marks.length, 0);
    this.cones = new THREE.InstancedMesh(spikesGeometry(), steelMaterial(), total);
    this.bases = new THREE.InstancedMesh(new THREE.BoxGeometry(STRIP, 0.06, 0.2).translate(0, 0.03, 0), red, total);
    for (const m of [this.cones, this.bases]) { m.frustumCulled = false; m.castShadow = this.G.preset?.id !== 'low'; this.group.add(m); }   // perf pass: no shadows on Low
    // a lone strip (one dropping on, or knocked off) draws with a program of its own: a hidden one has it compiled at boot
    const warm = this.#strip(); warm.visible = false; this.group.add(warm);
    this.refresh();
  }

  /** #64: the strips a site draws: [{ pi (its point, or null), m (matrix) }]. Looks only. */
  #marks(s) {
    const at = (x, y, z, yaw, k = 1) => new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0, 'YXZ')), _s.setScalar(k));
    if (s.big) return s.points.map((p, pi) => ({ pi, m: this.#bigFrame(p) }));
    // a lamppost: two strips crossed on its cap, a crown of spikes from every side
    if (s.perches) return s.points.flatMap((p, pi) => [0.5, 0.5 + Math.PI / 2].map((yaw) => ({ pi, m: at(p.x, p.y, p.z, yaw, 0.8) })));
    const low = GROUND.has(s.id) ? 0.3 : 1;
    const out = s.points.map((p, pi) => ({ pi, m: at(p.x, p.y, p.z, 0, low) })), E = EDGES[s.id];
    if (!E) return out;
    if (E.at) return [...out, ...E.at.map(([x, y, z, yaw]) => ({ pi: null, m: at(x, y, z, yaw) }))];
    const C = this.G.collision, STEP = 0.5, N = Math.ceil(s.r / STEP), top = (x, z) => C.surface(x, z, 400).y, edges = [], flat = [];
    for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
      const x = s.x + i * STEP, z = s.z + j * STEP, y = top(x, z);
      if (y < E.y0 || y > E.y1 || Math.hypot(x - s.x, z - s.z) > s.r - 0.3) continue;
      const dx = top(x + STEP, z) - top(x - STEP, z), dz = top(x, z + STEP) - top(x, z - STEP);
      if (Math.hypot(dx, dz) > 1) edges.push({ x, y, z, yaw: Math.atan2(dx, dz) });   // an edge: the strip runs along it
      else if (E.fill) flat.push({ x, y, z, yaw: 0 });
    }
    const took = s.points.map((p) => ({ x: p.x, z: p.z }));
    const lay = (list, gap, max) => { for (const c of list) if (took.length < max && !took.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < gap)) { took.push(c); out.push({ pi: null, m: at(c.x, c.y, c.z, c.yaw) }); } };
    lay(edges, Math.max(1.9, s.r / 4), 22);
    if (E.fill) lay(flat, E.fill, 34);
    return out;
  }

  refresh() {
    if (this.knockFor !== this.G.state) { this.knockFor = this.G.state; for (const s of this.sites) { s.knocked?.clear(); s.unset = null; } for (const f of this.falling || []) f.removeFromParent(); this.falling = []; }   // (a load or New Game: no half-knocked ledge, no strip left mid-fall)
    let n = 0;
    for (const s of this.sites) {
      if (this.st[s.id] !== 'installed') { s.knocked?.clear(); s.unset = null; continue; }
      for (const q of s.marks) {
        if (q.pi != null && (s.knocked?.has(q.pi) || s.unset?.has(q.pi))) continue;
        this.cones.setMatrixAt(n, q.m); this.bases.setMatrixAt(n++, q.m);
      }
    }
    this.cones.count = this.bases.count = n;
    this.cones.visible = this.bases.visible = n > 0;
    this.cones.instanceMatrix.needsUpdate = true;
    this.bases.instanceMatrix.needsUpdate = true;
    for (const m of this.glue || []) m.visible = this.st[m.userData.site] === 'installed';
  }

  /** #64, for a scene: an installed site's strips wait to be put up one by one with place() (looks only: the rules have
   *  them up from the start). unstage() puts the rest up at once (the scene cut short). */
  stage(id) { const s = this.sites.find((q) => q.id === id); s.unset = new Set(s.points.map((_, i) => i)); this.refresh(); }
  unstage(id) { const s = this.sites.find((q) => q.id === id); if (s.unset) { s.unset = null; this.refresh(); } }
  place(id, pi, { vol = 1 } = {}) {
    const G = this.G, s = this.sites.find((q) => q.id === id), p = s.points[pi];
    if (!s.unset?.has(pi)) return;
    const g = new THREE.Group();
    for (const q of s.marks) if (q.pi === pi) { const h = this.#strip(); q.m.decompose(h.position, h.quaternion, h.scale); h.position.set(h.position.x - p.x, h.position.y - p.y, h.position.z - p.z); g.add(h); }
    g.position.set(p.x, p.y + 0.9, p.z);
    this.group.add(g); (this.falling ||= []).push(g);
    G.sfTween(0.16, (k) => { g.position.y = p.y + 0.9 * (1 - k * k); }, () => {
      g.removeFromParent(); s.unset?.delete(pi); this.refresh();
      G.audio.play('spike-clank', { vol });   // (heard full: the sounds' listener stays by the Pond, with Gus)
      G.particles.burst('sparkle', p.x, p.y + 0.15, p.z, 12, { spread: 0.5, color: [1, 0.95, 0.75] });
    });
  }

  #strip() { const h = new THREE.Group(); h.add(new THREE.Mesh(this.bases.geometry, this.bases.material), new THREE.Mesh(this.cones.geometry, this.cones.material)); return h; }

  /** fix-36: a big ledge strip's frame: on the ledge at p, running along it (z), tipped 0.14 rad out over the lip
   *  (the ledge faces +x, the park). */
  #bigFrame(p, out = new THREE.Matrix4()) {
    _q.setFromEuler(_e.set(0.14, Math.PI / 2, 0, 'YXZ'));   // (review: the pitch leans its top out to +x; a roll see-sawed it)
    return out.compose(_v.set(p.x + 0.15, p.y, p.z), _q, _s.setScalar(1.35));   // (they read from over the park)
  }

  /** fix-36: a cat bats strip i of a site over the edge: it tumbles down onto the sidewalk with a clatter and lies there a
   *  while. The last one clears the site (the caller does: clues.js). */
  knock(id, i) {
    const G = this.G, s = this.sites.find((q) => q.id === id);
    if (!s || this.st[id] !== 'installed' || (s.knocked ||= new Set()).has(i)) return;
    s.knocked.add(i);
    this.refresh();
    const p = s.points[i];
    const strip = this.#strip();
    this.#bigFrame(p).decompose(strip.position, strip.quaternion, strip.scale);
    this.group.add(strip);
    (this.falling ||= []).push(strip);   // (review: cleared on a load, where the tween is dropped mid-fall)
    const q0 = strip.quaternion.clone(), qs = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1);
    G.audio.play('knock-clatter', { at: p, vol: 0.5 });
    const x1 = p.x + 2.2 + (i % 3) * 0.6, z1 = p.z + ((i * 7) % 5 - 2) * 0.3, y1 = G.collision.surface(x1, z1, p.y - 1).y + 0.01;
    const y0 = p.y, x0 = strip.position.x, z0 = strip.position.z, spin = 3 + (i % 4);
    const secs = Math.sqrt(Math.max(0.5, (y0 - y1)) / 4.9);
    G.clues.anims.push({ t: 0, secs, step: (k) => { strip.position.set(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k * k, z0 + (z1 - z0) * k); strip.quaternion.copy(q0).premultiply(qs.setFromAxisAngle(ax, -k * spin)); },   // tumbling out over the street
      done: () => { strip.quaternion.setFromAxisAngle(_v.set(0, 1, 0), Math.PI / 2 + i); strip.position.y = y1; G.audio.play('knock-clatter', { at: { x: x1, y: y1, z: z1 } }); G.particles.burst('dust', x1, y1 + 0.05, z1, 8, { spread: 0.4 }); G.later(45, () => strip.removeFromParent()); } });
  }

  install(ids) {
    for (const id of ids) if (this.st[id] !== 'cleared' && !this.G.state.flags['prickett.quit']) this.st[id] = 'installed';
    this.refresh();
  }

  clear(id) {
    this.st[id] = 'cleared';
    this.refresh();
    const s = this.sites.find((q) => q.id === id);
    if (s) { for (const p of s.points) this.G.particles.burst('sparkle', p.x, p.y + 0.1, p.z, 12); this.G.toast('Perch back!', { kind: 'stamp' }); }
  }

  /** Is the perch Gus just landed on spiked? */
  spikedAt(x, y, z) {
    for (const s of this.sites) {
      if (this.st[s.id] !== 'installed') continue;
      for (const p of s.points) if (Math.hypot(p.x - x, p.z - z) < 1.2 && Math.abs(p.y - y) < 0.8) return s;
      // fix-36: the whole ledge run is spiked (no gaps to land in between the strips)
      if (s.ledge && Math.abs(x - s.ledge.x) < 1.1 && Math.abs(y - s.ledge.y) < 0.8 && s.ledge.runs.some(([a, b]) => z > a - 1 && z < b + 1)) return s;
      if (!s.perches && Math.hypot(s.x - x, s.z - z) < s.r && y > this.G.terrain.heightAt(x, z) + 2) return s;
    }
    return null;
  }

  /** Gus's landing events: bounce off spikes. */
  onLanding(e) {
    const s = this.spikedAt(e.x, e.y, e.z);
    if (!s) return false;
    const G = this.G;
    G.gus.bounce();
    G.audio.synth('boing');
    G.toast('Spikes! Boing.', { kind: 'bad' });
    G.bus.emit('spikeBounce', { site: s.id });
    return true;
  }

  summary() { return { ...this.st }; }
}
