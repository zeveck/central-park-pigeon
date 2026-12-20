// Stylized water for all eight bodies (the Pond, the Lake, Turtle Pond,
// Conservatory Water, the Reservoir, the Pool, the Loch and Harlem Meer).
// Each body is a flat grid mesh at its level, a little wider than its outline
// so the shore hides the edge. A vertex attribute carries the distance to the
// shore: the shader shades shallow to deep, draws a lapping foam line and
// floating leaves (petals in spring), ripples the normal and mixes in the sky by fresnel.
// While it snows (#57's snowU.uSnow) every body freezes at its edges: a rim of
// frosted ice, snow-dusted and cracked, grows in from the shore; open water stays
// in the middle for the ducks. Looks only: the water is still water.
// #62: the water is cut where the full-detail ground stands above it (aDry), so a bank drawn coarsely far off never
// lets the margin ring's square cells show past the shore.

import * as THREE from 'three';
import { waterReach, shoreDist, offsetClosed, pointInPoly, polyBounds } from '../core/geo.js';
import { addShaderPatch } from '../anim/shader-patch.js';
import { U } from '../gfx/materials.js';
import { WATERFALLS } from './layout.js';
import { snowU } from '../gfx/snow.js';
import { seasonU } from '../gfx/season.js';

export const waterUniforms = {
  uSkyTint: { value: new THREE.Color(0x9fd0f0) },
  uWaterDeep: { value: new THREE.Color(0x2c6a7c) },
  uWaterShallow: { value: new THREE.Color(0x6ea596) },
};

export function createWaterMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0 });
  addShaderPatch(mat, {
    key: 'water',
    uniforms: { uTime: U.uTime, uSnow: snowU.uSnow, ...seasonU, ...waterUniforms },
    vertexHeader: 'attribute float aShore; attribute vec2 aIce; attribute vec2 aDry; varying float vShore; varying vec2 vIce; varying vec3 vWWPos; varying vec2 vDry;',
    vertex: 'vShore = aShore; vIce = aIce; vWWPos = transformed; vDry = aDry;',
    fragmentHeader: /* glsl */ `
      uniform float uTime, uSnow; uniform vec2 uSeason; uniform vec3 uSkyTint, uWaterDeep, uWaterShallow;
      varying float vShore; varying vec2 vIce; varying vec3 vWWPos; varying vec2 vDry;
      float wIce = 0.0;   // the frozen rim (set after the map, read by the normal and light chunks)
      float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
      }`,
    fragmentAfterMap: /* glsl */ `
      // #62: the margin ring's 2 m cells showed as stairs past the shore. Cut it on smooth lines instead: at the drawn
      // water's real reach (the outline pushed out by the margin, as collision has it: vDry.y < 0), and where the real
      // ground stands above the water (vDry.x: the terrain drawn far off is coarser and rounds the banks down)
      if (vDry.x > 0.12 || vDry.y < 0.0) discard;
      vec2 wp = vWWPos.xz;
      float t = uTime;
      float depthK = smoothstep(0.0, 9.0, vShore);
      vec3 wcol = mix(uWaterShallow, uWaterDeep, depthK);
      // soft painted bands of light on the surface
      float band = wNoise(wp * 0.11 + vec2(t * 0.03, t * 0.02)) * 0.6 + wNoise(wp * 0.37 - vec2(t * 0.05, 0.0)) * 0.4;
      wcol *= 0.9 + 0.22 * smoothstep(0.45, 0.8, band);
      // lapping foam at the shore
      float lap = 0.5 + 0.5 * sin(t * 1.4 - vShore * 3.0 + wNoise(wp * 0.6) * 4.0);
      float foam = (1.0 - smoothstep(0.15, 0.9 + 0.35 * lap, vShore)) * step(0.0, vShore);
      wcol = mix(wcol, vec3(0.93, 0.95, 0.9), foam * 0.75);
      // floating leaves (late autumn); #68: petals in spring, more of them; a few green leaves in summer
      vec2 lc = floor(wp * 1.6 + vec2(t * 0.05, t * 0.02));
      float lh = wHash(lc);
      vec2 lf = fract(wp * 1.6 + vec2(t * 0.05, t * 0.02)) - 0.5;
      float leaf = step(0.985 - 0.035 * uSeason.x + 0.008 * uSeason.y, lh) * (1.0 - smoothstep(0.08, 0.16, length(lf * vec2(1.0, 1.7))));
      vec3 leafC = mix(vec3(0.91, 0.64, 0.24), vec3(0.77, 0.29, 0.18), fract(lh * 37.0));
      leafC = mix(leafC, mix(vec3(0.95, 0.6, 0.72), vec3(0.98, 0.88, 0.91), fract(lh * 37.0)), uSeason.x);
      leafC = mix(leafC, mix(vec3(0.2, 0.42, 0.1), vec3(0.36, 0.55, 0.17), fract(lh * 37.0)), uSeason.y);
      wcol = mix(wcol, leafC, leaf);
      // the frozen rim while it snows: grows in from the shore over the snow's fade-in, its edge wobbling
      if (uSnow > 0.001) {
        float iceK = smoothstep(0.1, 0.9, uSnow);
        // vIce.x: metres from the visible bank; vIce.y: the rim's full width here (water.js iceWidth, the same numbers
        // iceAt() walks on: #66 the ice is solid for Gus), plus a fine wobble of a few cm for the look
        float w = iceK * (vIce.y + 0.165 * (wNoise(wp * 1.3) - 0.5));
        wIce = (1.0 - smoothstep(w - 0.12, w + 0.04, vIce.x)) * step(0.02, iceK);
        float inK = clamp(vIce.x / max(w, 0.3), 0.0, 1.0);   // 0 at the bank, 1 at the ice's edge
        float dust = smoothstep(0.5, 0.85, wNoise(wp * 0.8) * 0.65 + wNoise(wp * 3.1) * 0.35 + (1.0 - inK) * 0.3);   // snow drifted onto it, thickest by the shore
        vec3 ice = mix(vec3(0.74, 0.87, 0.93), vec3(0.52, 0.71, 0.81), inK);   // thick and pale at the shore, clearer out toward the water
        float crack = 1.0 - smoothstep(0.0, 0.03, abs(wNoise(wp * 0.9 + 7.3) - 0.5));
        crack = max(crack, (1.0 - smoothstep(0.0, 0.025, abs(wNoise(wp * 2.4 - 3.1) - 0.5))) * 0.6);
        ice = mix(ice, vec3(0.9, 0.96, 1.0), crack * 0.7);   // white cracks
        ice = mix(ice, vec3(0.94, 0.96, 0.99), dust);
        float rim = smoothstep(w - 0.3, w - 0.04, vIce.x);   // a bright broken edge where it meets the water
        ice = mix(ice, vec3(0.92, 0.97, 1.0), rim * 0.75);
        wcol = mix(wcol, ice, wIce);
      }
      diffuseColor.rgb = wcol;`,
    fragmentReplace: [
      ['#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 q = vWWPos.xz;
          float e = 0.35;
          float n0 = wNoise(q * 0.9 + vec2(uTime * 0.35, uTime * 0.21)) + 0.5 * wNoise(q * 2.3 - vec2(uTime * 0.5, uTime * 0.12));
          float nx = wNoise((q + vec2(e, 0.0)) * 0.9 + vec2(uTime * 0.35, uTime * 0.21)) + 0.5 * wNoise((q + vec2(e, 0.0)) * 2.3 - vec2(uTime * 0.5, uTime * 0.12));
          float nz = wNoise((q + vec2(0.0, e)) * 0.9 + vec2(uTime * 0.35, uTime * 0.21)) + 0.5 * wNoise((q + vec2(0.0, e)) * 2.3 - vec2(uTime * 0.5, uTime * 0.12));
          vec3 pert = vec3(n0 - nx, 0.0, n0 - nz) * 0.55;
          normal = normalize(normal + (viewMatrix * vec4(pert * (1.0 - wIce * 0.92), 0.0)).xyz);   // the ice lies still
          roughnessFactor = mix(roughnessFactor, 0.22, wIce);
        }`],
      ['#include <lights_fragment_begin>', /* glsl */ `
        {
          float fres = pow(1.0 - clamp(dot(normalize(-vViewPosition), normal), 0.0, 1.0), 3.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uSkyTint, clamp(fres, 0.0, 0.65));
        }
        #include <lights_fragment_begin>`],
    ],
  });
  return mat;
}

/** fix-27: how far the drawn water reaches past a body's outline (its shore is drawn by the terrain rising through it).
 *  Collision uses the same reach (main.js addWater), so the water you see is the water you're in. */
export const waterMargin = (wb) => (wb.stone ? 0.6 : 2.5);

/** Build every water body mesh; returns { group, bodies: [{id, name, level, poly}] }. */
export function buildWater(shapes, material, heightAt = null) {
  const group = new THREE.Group();
  group.name = 'water';
  const bodies = [];
  ICE.length = 0;
  for (const wb of shapes.water) {
    const geo = waterGeometry(wb, waterMargin(wb), 2, heightAt);
    const m = new THREE.Mesh(geo, material);
    m.name = 'water:' + wb.id;
    if (geo.userData.ice) ICE.push(geo.userData.ice);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    bodies.push({ id: wb.id, name: wb.name, level: wb.level, poly: wb.poly });
  }
  for (const f of WATERFALLS) group.add(waterfall(f));
  // #62: a small fall at each step between reaches that has none yet (Glen Span already falls from the Pool)
  for (const s of shapes.waterSteps || []) {
    if (WATERFALLS.some((f) => Math.hypot(f.x - s.x, f.z - s.z) < 3)) continue;
    group.add(waterfall({ id: `${s.up}-${s.down}`, x: s.x, z: s.z, yaw: Math.atan2(s.dx, s.dz), top: s.top, bottom: s.bottom, width: s.width }));
  }
  return { group, bodies };
}

function waterGeometry(wb, margin, step = 2, heightAt = null) {
  const { poly, level, cuts } = wb;
  const outer = offsetClosed(poly, margin);
  const b = polyBounds(outer);
  const x0 = Math.floor(b.x0 / step) * step, z0 = Math.floor(b.z0 / step) * step;
  const nx = Math.ceil((b.x1 - x0) / step) + 1, nz = Math.ceil((b.z1 - z0) / step) + 1;
  const inside = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) inside[j * nx + i] = pointInPoly(x0 + i * step, z0 + j * step, outer) ? 1 : 0;
  const map = new Int32Array(nx * nz).fill(-1);
  const pos = [], shore = [], idx = [];
  const vert = (i, j) => {
    const k = j * nx + i;
    if (map[k] >= 0) return map[k];
    const x = x0 + i * step, z = z0 + j * step;
    map[k] = pos.length / 3;
    pos.push(x, level, z);
    const d = shoreDist(wb, x, z);   // (#62: a reach's ends at a step are no shore: no foam across the stream there)
    shore.push(pointInPoly(x, z, poly) ? d : -d);
    return map[k];
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    if (!(inside[k] || inside[k + 1] || inside[k + nx] || inside[k + nx + 1])) continue;
    const a = vert(i, j), bq = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
    idx.push(a, c, bq, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  const ice = iceRim(pos, shore, level, heightAt);
  g.setAttribute('aIce', new THREE.Float32BufferAttribute(ice, 2));
  // #66: the rim per grid point, so iceAt() can interpolate it exactly as the GPU does across each quad's two triangles
  const D = new Float32Array(nx * nz).fill(NaN), Wd = new Float32Array(nx * nz).fill(NaN);
  for (let k = 0; k < map.length; k++) if (map[k] >= 0) { D[k] = ice[map[k] * 2]; Wd[k] = ice[map[k] * 2 + 1]; }
  g.userData.ice = { x0, z0, step, nx, nz, D, W: Wd, level, x1: x0 + (nx - 1) * step, z1: z0 + (nz - 1) * step };
  // #62: per vertex, how far the real (full-detail) ground stands above the water, and how far inside the drawn reach
  // (outline + margin) it is; the shader cuts the water where either says so
  const dry = new Float32Array(shore.length * 2);
  for (let i = 0; i < shore.length; i++) {
    dry[i * 2] = heightAt ? heightAt(pos[i * 3], pos[i * 3 + 2]) - level : -1;
    dry[i * 2 + 1] = cuts ? waterReach(wb, pos[i * 3], pos[i * 3 + 2], margin) : shore[i] + margin;   // (near a step into the next reach, the widening narrows)
  }
  g.setAttribute('aDry', new THREE.Float32BufferAttribute(dry, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** The snow's ice rim (#57 change): per vertex, metres from the visible bank (the nearest point where the ground is
 *  above the water, sampled every 0.5 m along the outline and its margin ring), and the body's widest such distance. */
function iceRim(pos, shore, level, heightAt) {
  const n = shore.length, out = new Float32Array(n * 2);
  if (!heightAt) { let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, shore[i]); for (let i = 0; i < n; i++) { out[i * 2] = Math.max(0, shore[i]); out[i * 2 + 1] = iceWidth(pos[i * 3], pos[i * 3 + 2], mx); } return out; }
  // dry points: vertices (and between them) where the ground rises above the water
  const dry = [];
  for (let i = 0; i < n; i++) if (heightAt(pos[i * 3], pos[i * 3 + 2]) > level + 0.02) dry.push(pos[i * 3], pos[i * 3 + 2]);
  const CAP = 12;
  let mx = 0;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], z = pos[i * 3 + 2];
    let d = CAP;
    if (heightAt(x, z) > level + 0.02) d = 0;
    else if (shore[i] < CAP) for (let k = 0; k < dry.length; k += 2) { const dx = dry[k] - x, dz = dry[k + 1] - z; if (Math.abs(dx) < d && Math.abs(dz) < d) d = Math.min(d, Math.hypot(dx, dz)); }
    if (!dry.length) d = Math.max(0, Math.min(CAP, shore[i]));   // a stone basin: its wall is the outline
    out[i * 2] = d === CAP ? d : Math.max(0, d - 0.9);   // the bank itself is ~a half grid step short of the first dry vertex
    mx = Math.max(mx, d);
  }
  for (let i = 0; i < n; i++) out[i * 2 + 1] = iceWidth(pos[i * 3], pos[i * 3 + 2], mx);
  return out;
}

/** #66: the ice rim's full width at (x, z) (before the snow's fade-in scales it): 1.8-3.2 m with a slow wobble, at most
 *  0.28 of the body's widest distance from a bank (a stream gets a thin rim). Was computed in the shader with a GPU
 *  hash that JavaScript can't reproduce; now one set of numbers serves the picture and the ice Gus walks on. */
function iceWidth(x, z, mx) {
  const wob = iceNoise(x * 0.35, z * 0.35) * 1.1 + 0.175;
  return Math.min(1.8 + 1.1 * wob, 0.28 * mx);
}
function iceHash(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function iceNoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z); let fx = x - i, fz = z - j;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = iceHash(i, j), b = iceHash(i + 1, j), c = iceHash(i, j + 1), d = iceHash(i + 1, j + 1);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
}

const ICE = [];   // #66: every body's rim grid (buildWater)
/** #66: is (x, z) on the snow's ice rim right now? The drawn ice's edge (its smoothstep's middle), interpolated the
 *  way the GPU does (each grid quad split a-c-b / a-d-c). False when it isn't snowing. */
export function iceAt(x, z) {
  const u = snowU.uSnow.value; if (u <= 0.1) return false;
  const t = Math.min(1, (u - 0.1) / 0.8), k = t * t * (3 - 2 * t);
  if (k < 0.02) return false;
  for (const R of ICE) {
    if (x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1) continue;
    const gx = (x - R.x0) / R.step, gz = (z - R.z0) / R.step;
    const i = Math.min(R.nx - 2, Math.floor(gx)), j = Math.min(R.nz - 2, Math.floor(gz)), fx = gx - i, fz = gz - j;
    const A = j * R.nx + i, B = A + 1, C = A + R.nx + 1, Dd = A + R.nx;
    const v = (arr) => fx >= fz ? arr[A] + fx * (arr[B] - arr[A]) + fz * (arr[C] - arr[B]) : arr[A] + fz * (arr[Dd] - arr[A]) + fx * (arr[C] - arr[Dd]);
    const d = v(R.D), w = v(R.W);
    if (Number.isNaN(d) || Number.isNaN(w)) continue;
    if (d < k * w - 0.04) return true;
  }
  return false;
}

function waterfall(f) {
  const h = f.top - f.bottom + 0.4;
  const geo = new THREE.PlaneGeometry(f.width, h, 1, 4);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, transparent: true, depthWrite: false });
  addShaderPatch(mat, {
    key: 'waterfall',
    uniforms: { uTime: U.uTime },
    fragmentHeader: 'uniform float uTime; varying vec2 vFall;',
    fragmentAfterMap: /* glsl */ `
      vec2 fu = vFall;
      float streak = fract(sin(floor(fu.x * 18.0) * 91.7) * 4375.5);
      float flow = fract(fu.y * 2.0 + uTime * (1.2 + streak));
      diffuseColor.rgb = mix(vec3(0.55, 0.75, 0.78), vec3(0.97), smoothstep(0.55, 1.0, flow) * 0.8);
      diffuseColor.a = 0.82;`,
    vertexHeader: 'varying vec2 vFall;',
    vertex: `vFall = vec2(position.x / ${f.width.toFixed(2)} + 0.5, position.y / ${h.toFixed(2)} + 0.5);`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(f.x, (f.top + f.bottom) / 2, f.z);
  m.rotation.set(-0.25, f.yaw, 0, 'YXZ');
  m.name = 'waterfall:' + f.id;
  return m;
}
