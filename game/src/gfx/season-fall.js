// #70: what the season hats bring down with them (looks only; the Santa hat's snow is gfx/snow.js).
//   spring   petals on the breeze, and now and then a gentle shower (SHOWER)
//   autumn   falling leaves
// Two draws at most: one Points (petals or leaves) and one LineSegments (rain), both in a box that follows the camera and
// moved entirely in the vertex shader. Nothing here touches the game's random streams or its clock.
import * as THREE from 'three';

const BOX = new THREE.Vector3(60, 26, 60);
const PALETTE = {
  spring: ['#F7AEC9', '#FBDDE6', '#FFF3F3', '#F08DB3'],
  autumn: ['#E8A33D', '#C44A2E', '#E07B39', '#B88C33'],
};
export const SHOWER = { first: 25, every: 150, secs: 24, fade: 4 };   // s, while the daisy crown is on

function seeds(n, per = 1) {
  const a = new Float32Array(n * per * 4);
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { const v = [rnd(), rnd(), rnd(), rnd()]; for (let k = 0; k < per; k++) a.set(v, (i * per + k) * 4); }
  return a;
}

export class SeasonFall {
  constructor(count) {
    const common = () => ({ ...THREE.UniformsLib.fog, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uBox: { value: BOX.clone() }, uDim: { value: 1 } });
    // petals and leaves
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds(count), 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.u = { ...common(), uScale: { value: 600 }, uSize: { value: 0.09 }, uPal: { value: PALETTE.spring.map((c) => new THREE.Color(c)) } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uAmt, uScale, uSize; uniform vec3 uCam, uBox, uPal[4];
        varying float vA, vTurn, vFlat; varying vec3 vCol;
        #include <fog_pars_vertex>
        void main() {
          float t = uTime + aSeed.y * 90.0;
          vec3 p = aSeed.xyz * uBox;
          p.y -= uTime * (0.45 + aSeed.w * 0.5);
          p.x += sin(t * (0.7 + aSeed.w * 0.6)) * 0.9 + uTime * 0.5;   // a sway from side to side, on a light breeze
          p.z += cos(t * (0.5 + aSeed.x * 0.5)) * 0.7;
          p = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox + uCam;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float d = max(0.1, -mvPosition.z);
          vA = step(aSeed.w, uAmt) * smoothstep(0.5, 1.8, d) * (1.0 - smoothstep(20.0, 29.0, d));
          vTurn = t * (0.8 + aSeed.z);
          vFlat = 0.35 + 0.65 * abs(sin(t * (1.1 + aSeed.x)));   // it tumbles: now face on, now edge on
          int k = int(aSeed.z * 3.99);
          vCol = k == 0 ? uPal[0] : k == 1 ? uPal[1] : k == 2 ? uPal[2] : uPal[3];
          gl_PointSize = max(2.0, uSize * (0.7 + 0.6 * aSeed.x) * uScale / d);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDim; varying float vA, vTurn, vFlat; varying vec3 vCol;
        #include <fog_pars_fragment>
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          c = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * c;
          float r = length(vec2(c.x * 1.7 / vFlat, c.y));   // a pointed oval
          if (vA < 0.02 || r > 0.46 - 0.5 * c.x * c.x) discard;
          gl_FragColor = vec4(vCol * uDim * (0.82 + 0.36 * (c.y + 0.5)), vA);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    // rain: short slanted streaks
    const n = Math.round(count * 2), rg = new THREE.BufferGeometry(), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) end[i * 2 + 1] = 1;
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    rg.setAttribute('aSeed', new THREE.BufferAttribute(seeds(n, 2), 4));
    rg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    rg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.r = common();
    this.r.uBox.value.set(36, 22, 36);
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, uniforms: this.r,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute float aEnd;
        uniform float uTime, uAmt; uniform vec3 uCam, uBox;
        varying float vA;
        #include <fog_pars_vertex>
        void main() {
          vec3 p = aSeed.xyz * uBox;
          p.y -= uTime * (8.0 + aSeed.w * 2.0); p.x += uTime * 0.8;
          p = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox + uCam;
          p += aEnd * vec3(-0.03, 0.34, 0.0);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float d = max(0.1, -mvPosition.z);
          vA = step(aSeed.w, uAmt) * smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(12.0, 18.0, d)) * 0.6;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDim; varying float vA;
        #include <fog_pars_fragment>
        void main() {
          if (vA < 0.02) discard;
          gl_FragColor = vec4(vec3(0.82, 0.88, 0.95) * uDim, vA);
          #include <fog_fragment>
        }`,
    }));
    this.points.name = 'season-fall'; this.rain.name = 'season-rain';
    this.group = new THREE.Group();
    this.group.name = 'season-weather';
    for (const o of [this.points, this.rain]) { o.frustumCulled = false; o.renderOrder = 5; o.visible = false; this.group.add(o); }
    this.kind = null; this.amount = 0; this.t = 0; this.shower = 0;
  }
  setPixelScale(s) { this.u.uScale.value = s; }

  /** One update: which season's hat is on ('spring', 'autumn', else nothing falls). Returns true while the shower's strength moves. */
  update(dt, season) {
    const want = PALETTE[season] ? season : null;
    if (want && want !== this.kind && this.amount <= 0) { this.kind = want; this.t = 0; PALETTE[want].forEach((c, i) => this.u.uPal.value[i].set(c)); this.u.uSize.value = want === 'autumn' ? 0.15 : 0.085; }
    const on = want && want === this.kind;
    this.amount = Math.max(0, Math.min(1, this.amount + (on ? dt : -dt) / 4));
    if (!on && this.amount <= 0) this.kind = null;
    if (on) this.t += dt;
    const k = on && this.kind === 'spring' ? (this.t - SHOWER.first) % SHOWER.every : -1, was = this.shower;
    const raining = this.t >= SHOWER.first && k >= 0 && k < SHOWER.secs;
    this.shower = Math.max(0, Math.min(1, this.shower + (raining ? dt : -dt) / SHOWER.fade));
    return this.shower !== was;
  }
  /** At once, as a load has it. */
  restore(season) { this.kind = null; this.amount = 0; this.shower = 0; this.t = 0; this.update(0, season); if (this.kind) this.amount = 1; }

  /** Once per drawn frame. cam: the camera in data space; night 0..1. */
  pose(dt, cam, night = 0) {
    for (const [o, u, a] of [[this.points, this.u, this.amount], [this.rain, this.r, this.shower]]) {
      o.visible = a > 0.01;
      if (!o.visible) continue;
      u.uTime.value = (u.uTime.value + dt) % 10000; u.uAmt.value = a; u.uCam.value.copy(cam); u.uDim.value = 1 - 0.55 * night;
    }
  }
}
