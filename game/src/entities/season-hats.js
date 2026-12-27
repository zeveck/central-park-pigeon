// #70: a hat for each season, drawn in code like the Santa hat (systems/santa.js): unit size (the head's ring at radius 1,
// y 0 at the brim), one mesh and one vertex-coloured material each, so a hat is one draw.
//   daisy   spring: a daisy crown on a twisted green vine
//   straw   summer: a straw sun hat, wide wavy brim, coral ribbon
//   acorn   autumn: a ribbed knit beanie with an acorn on top
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = (h) => new THREE.Color(h);
/** Paint a geometry: one colour, or (x, y, z, i) => Color. */
function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, col = new Float32Array(p.count * 3), one = typeof c !== 'function' && C(c);
  for (let i = 0; i < p.count; i++) { const q = one || c(p.getX(i), p.getY(i), p.getZ(i), i); col.set([q.r, q.g, q.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
const wobble = (g, f) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };

function daisy() {
  const out = [], up = new THREE.Vector3(0, 0, 1);
  for (const s of [0, Math.PI]) {   // two strands, twisted
    const pts = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, t = a * 7 + s; return new THREE.Vector3(Math.cos(a) * (1 + Math.cos(t) * 0.07), 0.12 + Math.sin(t) * 0.07, Math.sin(a) * (1 + Math.cos(t) * 0.07)); });
    out.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 56, 0.065, 5, true), s ? '#5f9a3a' : '#4a8230'));
  }
  const N = 9;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2 + 0.17, size = k % 2 ? 0.36 : 0.44, parts = [];
    for (let j = 0; j < 11; j++) {
      const petal = new THREE.SphereGeometry(1, 6, 4).scale(0.13, 0.33, 0.045).translate(0, 0.6, 0).rotateX(0.22).rotateZ((j / 11) * Math.PI * 2);
      parts.push(paint(petal, j % 3 ? '#ffffff' : '#f3eef6'));
    }
    parts.push(paint(new THREE.SphereGeometry(0.3, 10, 6).scale(1, 1, 0.6).translate(0, 0, 0.05), '#f6b81f'));
    const dir = new THREE.Vector3(Math.cos(a), 0.62, Math.sin(a)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    for (const g of parts) out.push(g.scale(size, size, size).applyQuaternion(q).translate(Math.cos(a) * 1.06, 0.2 + (k % 2) * 0.05, Math.sin(a) * 1.06));
    const b = a + Math.PI / N, leaf = new THREE.SphereGeometry(1, 6, 4).scale(0.1, 0.26, 0.03).translate(0, 0.2, 0);
    out.push(paint(leaf.applyQuaternion(q.clone().setFromUnitVectors(up, new THREE.Vector3(Math.cos(b), 0.3, Math.sin(b)).normalize())).translate(Math.cos(b) * 1.05, 0.1, Math.sin(b) * 1.05), '#6fae45'));
  }
  return out;
}

function straw() {
  const A = C('#edcf86'), B = C('#d3a955');
  const weave = (x, y, z) => { const r = Math.hypot(x, z), ring = Math.floor((r + y * 0.9) * 9), a = Math.floor((Math.atan2(z, x) / Math.PI) * 26); return ((ring + a) & 1 ? A : B); };
  const pts = [[0.001, 1.02], [0.3, 1.0], [0.58, 0.93], [0.8, 0.78], [0.92, 0.56], [0.98, 0.3], [1.02, 0.06], [1.25, 0.0], [1.5, -0.03], [1.75, -0.09], [1.98, -0.2], [2.02, -0.24], [1.96, -0.25], [1.7, -0.14], [1.3, -0.05], [0.98, 0.0]];
  const g = wobble(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 44), (v) => {
    const r = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x), k = Math.max(0, r - 1.05); v.y += k * (Math.sin(a * 3 + 0.6) * 0.11 + Math.sin(a * 5) * 0.05);
  });
  const band = new THREE.LatheGeometry([[1.045, 0.06], [1.05, 0.2], [1.02, 0.33], [0.97, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const out = [paint(g, weave), paint(band, '#e8604c')];
  for (const s of [-1, 1]) {   // a bow at the side
    out.push(paint(new THREE.SphereGeometry(1, 10, 6).scale(0.07, 0.15, 0.24).rotateX(s * 0.35).translate(1.1, 0.23, s * 0.22), '#ef7461'));
    out.push(paint(new THREE.BoxGeometry(0.03, 0.34, 0.12).rotateX(s * 0.5).translate(1.12, 0.05, s * 0.14), '#d94f3d'));
  }
  out.push(paint(new THREE.SphereGeometry(0.09, 8, 6).translate(1.13, 0.22, 0), '#d94f3d'));
  return out;
}

function acorn() {
  const rust = C('#b9552b'), deep = C('#96401f'), cream = C('#efd9b4'), RIBS = 22;
  const dome = wobble(new THREE.SphereGeometry(1, 88, 18, 0, Math.PI * 2, 0, Math.PI / 2), (v) => {
    const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), k = 1 + 0.045 * Math.cos(a * RIBS) * Math.min(1, r * 1.6); v.x *= k; v.z *= k; v.y = v.y * 1.18 + 0.12;
  });
  const cuff = wobble(new THREE.TorusGeometry(1.0, 0.17, 10, 88).rotateX(Math.PI / 2).scale(1, 1.45, 1), (v) => { const a = Math.atan2(v.z, v.x), k = 1 + 0.035 * Math.cos(a * RIBS); v.x *= k; v.z *= k; v.y += 0.14; });
  const rib = (hi, lo) => (x, y, z) => (Math.cos(Math.atan2(z, x) * RIBS) > -0.2 ? hi : lo);
  const stripe = (x, y, z) => (y > 0.66 && y < 0.84 ? cream : rib(rust, deep)(x, y, z));
  const cap = wobble(new THREE.SphereGeometry(0.33, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(Math.PI).scale(1, 0.8, 1), (v) => { v.y += 1.52; });
  const scale = (x, y, z) => ((Math.floor(Math.atan2(z, x) * 5) + Math.floor(y * 16)) & 1 ? C('#7a5230') : C('#5d3c21'));
  const nut = new THREE.LatheGeometry([[0.27, 0], [0.285, 0.12], [0.25, 0.28], [0.16, 0.42], [0.05, 0.5], [0.001, 0.58]].map(([x, y]) => new THREE.Vector2(x, y)), 16).translate(0, 1.5, 0);
  return [paint(dome, stripe), paint(cuff, rib(cream, C('#d9bd90'))), paint(cap, scale), paint(nut, (x, y) => (y > 1.98 ? C('#8a4d1c') : C('#c98a3c')))];
}

const BUILD = { daisy, straw, acorn };
const GEO = {};
let MAT = null;
export const SEASON_HATS = ['daisy', 'straw', 'acorn'];

/** How they sit on Gus (systems/santa.js poseGusHat; Dove's: dove-rig.js DOVE_SEASON_HAT). Sized to the head measured where
 *  the band sits: his is 0.036 m from the middle to the side there, standing and flying (the Santa hat's 0.045 stood out all
 *  round), and its middle is 0.012 m ahead of the crown's highest point. */
export const GUS_SEASON_HAT = { s: 0.036, sink: 0.026, back: -0.012, tilt: -0.12, yaw: 0.35, side: 0, flySink: 0.022, flySinkOf: { straw: 0.015 }, flyBack: 0, flyTilt: 0.4, flyLean: -0.28 };

export function makeSeasonHat(id) {
  if (!GEO[id]) { const parts = BUILD[id](); GEO[id] = mergeGeometries(parts, false); }
  if (!MAT) { MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); MAT.userData.noSnow = true; }
  const g = new THREE.Group(), m = new THREE.Mesh(GEO[id], MAT);
  g.name = 'hat-' + id; m.castShadow = true; g.add(m);
  return g;
}
