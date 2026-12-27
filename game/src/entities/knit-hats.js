// #71: the hats knitted in Knit Knack (systems/crossover.js reads them), stitch for stitch: each shape is a tube whose v runs
// from the cast-on round (0) to the last (1), under a picture of the chart as it was knit. Unit size, like the season hats:
// the head's ring at radius 1. There's one of each kind in a save, so every bird's copy shares its geometry and materials;
// dressKnitHat() redraws them.
import * as THREE from 'three';

const lerp = (a, b, t) => a + (b - a) * t, ss = THREE.MathUtils.smoothstep;
// v (0..1) → [radius, height]; `brim` is the share of the rounds before the crown's body starts
const PROFILE = {
  daisy: (t) => [1.03 + 0.06 * Math.sin(Math.PI * t), 0.86 * t],
  straw: (t) => (t < 0.31 ? [lerp(1.95, 1.02, t / 0.31), lerp(-0.2, 0.02, Math.sqrt(t / 0.31))] : dome((t - 0.31) / 0.69, 1.02, 0.02, 0.98)),
  acorn: (t) => (t < 0.25 ? [1.0 + 0.14 * Math.sin((Math.PI * t) / 0.25), 0.42 * (t / 0.25)] : dome((t - 0.25) / 0.75, 1.0, 0.42, 0.95)),
  santa: (t) => (t < 0.22 ? [1.0 + 0.2 * Math.sin((Math.PI * t) / 0.22), 0.36 * (t / 0.22)] : [lerp(0.98, 0.05, ((t - 0.22) / 0.78) ** 0.95), 0.36 + 1.85 * ((t - 0.22) / 0.78)]),
};
function dome(k, r, y, h) { const a = k * Math.PI * 0.5; return [Math.max(0.02, r * Math.cos(a) ** 0.8), y + h * Math.sin(a)]; }

const KIT = {};
function kit(kind) {
  if (KIT[kind]) return KIT[kind];
  const f = PROFILE[kind], n = 30, pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(...f(i / n)));
  const body = new THREE.LatheGeometry(pts, 36), tip = new THREE.Vector3(0, pts[n].y, 0), geos = [];
  if (kind === 'straw' || kind === 'santa') {   // the sun hat's wavy brim, the Santa hat's drooping point
    const p = body.attributes.position, v = new THREE.Vector3(), bend = (q) => {
      if (kind === 'straw') { const r = Math.hypot(q.x, q.z), a = Math.atan2(q.z, q.x); q.y += Math.max(0, r - 1.05) * (Math.sin(a * 3 + 0.6) * 0.11 + Math.sin(a * 5) * 0.05); return q; }
      const h = 0.75, r = q.y - h, k = ss(q.y, h, 2.21), a = k * k * 1.7;
      if (r > 0) { q.x += Math.sin(a) * r; q.y = h + Math.cos(a) * r; q.z -= k * k * 0.2; }
      return q;
    };
    for (let i = 0; i < p.count; i++) { bend(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
    body.computeVertexNormals();
    bend(tip);
  }
  // (full size from the start: the boot warm-up uploads it, and a texture on the graphics card can't change size)
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  const wool = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  for (const m of [wool, trim]) m.userData.noSnow = true;
  if (kind === 'santa') geos.push(new THREE.IcosahedronGeometry(0.27, 2).translate(tip.x, tip.y, tip.z));
  if (kind === 'acorn') geos.push(new THREE.LatheGeometry([[0.001, -0.08], [0.24, -0.04], [0.33, 0.1], [0.3, 0.2], [0.27, 0.21], [0.25, 0.36], [0.15, 0.5], [0.05, 0.57], [0.001, 0.64]].map(([x, y]) => new THREE.Vector2(x, y + tip.y)), 16));
  return (KIT[kind] = { tex, wool, trim, body, geos, key: '' });
}

export function makeKnitHat(kind) {
  const K = kit(kind), g = new THREE.Group();
  g.name = 'hat-knit-' + kind;
  g.add(new THREE.Mesh(K.body, K.wool), ...K.geos.map((q) => new THREE.Mesh(q, K.trim)));
  return g;
}

/** Draw a hat as it was knit. h: a parsed cookie (crossover.js parseKnitHat); draw(canvas, h): its stitches. */
export function dressKnitHat(kind, h, draw) {
  const K = kit(kind);
  if (K.key === h.key) return;
  K.key = h.key;
  draw(K.tex.image, h);
  K.tex.needsUpdate = true;
  K.trim.color.set('#' + h.trim);
}
