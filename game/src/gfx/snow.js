// #57 Santa hat: the snow. Looks only: nothing in play reads any of this.
//
//   cover     a shader patch on the world's lit materials (terrain, the batched statics, props, trees, streamed
//             landmarks, the far layer): every face that looks up turns to snow (tex-snow.jpg in world xz), patchy
//             at its edges, by snowU.uSnow (0..1). The terrain does its own (world/terrain.js): trodden, slushy paths.
//             The patch goes on the first time it snows (one compile behind the wardrobe twirl), never before, so a
//             park that never sees snow runs exactly as it did.
//   snowfall  one Points draw: flakes in a box that follows the camera, moved entirely in the vertex shader.

import * as THREE from 'three';
import { addShaderPatch } from '../anim/shader-patch.js';

const white = new THREE.DataTexture(new Uint8Array([240, 244, 250, 255]), 1, 1);
white.needsUpdate = true;

export const snowU = {
  uSnow: { value: 0 },
  tSnow: { value: white },
};

/** The snow tile (assets/textures/tex-snow.jpg), once it has loaded. */
export function setSnowTexture(t) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  snowU.tSnow.value = t;
}

const VERT_HEAD = 'varying vec3 vSnowW;';
const VERT_POS = /* glsl */ `
  {
    vec4 snP = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      snP = batchingMatrix * snP;
    #endif
    #ifdef USE_INSTANCING
      snP = instanceMatrix * snP;
    #endif
    vSnowW = (modelMatrix * snP).xyz;
  }
  #include <project_vertex>`;
const FRAG_HEAD = 'uniform float uSnow; uniform sampler2D tSnow; varying vec3 vSnowW;';
const FRAG = /* glsl */ `#include <normal_fragment_maps>
  if (uSnow > 0.001) {
    vec3 snN = inverseTransformDirection(normal, viewMatrix);   // world space (the mirror flips x only)
    float snMac = texture2D(tSnow, vSnowW.xz / 31.0 + 0.37).r;  // slow patches: snow lies thicker in places
    float snK = smoothstep(0.32 + 0.22 * snMac, 0.72, snN.y) * smoothstep(0.0, 0.85, uSnow * (0.75 + 0.5 * snMac)) * snowMatK;
    vec3 snC = texture2D(tSnow, vSnowW.xz / 3.0).rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb, snC * vec3(0.96, 0.97, 1.0), snK);
    #ifdef STANDARD
      roughnessFactor = mix(roughnessFactor, 0.78, snK);
    #endif
  }`;

/** Adds the snow patch to one material (idempotent). Skips what isn't a lit standard material or opts out. */
export function addSnowCover(mat) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.noSnow) return false;
  const ps = mat.userData.shaderPatches;
  if (ps?.some((p) => p.key.startsWith('snow'))) return false;
  // a material with its own onBeforeCompile that isn't the shared patcher's (the finale's climb) is left alone
  if (!ps && mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false;
  const k = mat.userData.snowK ?? 1;   // some surfaces hold less (the rink's ice holds none: noSnow)
  addShaderPatch(mat, {
    key: 'snow' + (k === 1 ? '' : k.toFixed(2)),
    uniforms: snowU,
    vertexHeader: VERT_HEAD,
    fragmentHeader: FRAG_HEAD + `\nconst float snowMatK = ${k.toFixed(3)};`,
    vertexReplace: [['#include <project_vertex>', VERT_POS]],
    fragmentReplace: [['#include <normal_fragment_maps>', FRAG]],
  });
  return true;
}

/** Keeps the snow patch on everything under some roots (streamed meshes arrive later: rescan() picks them up). */
export class SnowCover {
  constructor(roots) {
    this.roots = roots;
    this.on = false;
    this.seen = new WeakSet();
    this.t = 0;
  }
  /** First snow: patch everything now. */
  enable() { if (this.on) return; this.on = true; this.rescan(); }
  /** A mesh tree about to be added (a streamed landmark): patched now, so it's never drawn bare. */
  patch(obj) { if (!this.on) return; obj.traverse((o) => { if (!o.isMesh || this.seen.has(o)) return; this.seen.add(o); for (const m of Array.isArray(o.material) ? o.material : [o.material]) addSnowCover(m); }); }
  rescan() {
    let n = 0;
    for (const r of this.roots) r.traverse((o) => {
      if (!o.isMesh || this.seen.has(o)) return;
      this.seen.add(o);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (addSnowCover(m)) n++;
    });
    return n;
  }
  update(dt) { if (this.on && (this.t += dt) > 1.5) { this.t = 0; this.rescan(); } }
}

// ------------------------------------------------------------------ snowfall
const BOX = new THREE.Vector3(70, 34, 70);   // metres round the camera

export class Snowfall {
  constructor(count = 4000) {
    const seed = new Float32Array(count * 4);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) { seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));   // unused (all in the shader)
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.uniforms = {
      ...THREE.UniformsLib.fog,
      uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 },
      uBox: { value: BOX.clone() }, uScale: { value: 600 }, uTint: { value: new THREE.Color(0xffffff) },
    };
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uAmt, uScale; uniform vec3 uCam, uBox;
        varying float vA;
        #include <fog_pars_vertex>
        void main() {
          float fall = 0.9 + aSeed.w * 0.7;                       // m/s
          vec3 p = aSeed.xyz * uBox;
          p.y -= uTime * fall;
          p.x += sin(uTime * (0.4 + aSeed.w * 0.5) + aSeed.y * 40.0) * 0.6 + uTime * 0.35;   // a slow drift and a flutter
          p.z += cos(uTime * (0.3 + aSeed.x * 0.4) + aSeed.z * 40.0) * 0.5;
          p = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox + uCam;   // wrap round the camera
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float d = max(0.1, -mvPosition.z);
          // only some of the flakes in a light fall; all of them in a full one
          vA = step(aSeed.w, uAmt) * smoothstep(0.4, 1.6, d) * (1.0 - smoothstep(25.0, 34.0, d));
          gl_PointSize = max(1.5, (0.04 + aSeed.x * 0.04) * uScale / d);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vA;
        #include <fog_pars_fragment>
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.15, length(c)) * vA * 0.9;
          if (a < 0.02) discard;
          gl_FragColor = vec4(uTint, a);
          #include <fog_fragment>
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.name = 'snowfall';
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
  }
  setPixelScale(s) { this.uniforms.uScale.value = s; }
  /** amount 0..1; cam in data space (the world root's own space). */
  update(dt, amount, cam, night = 0) {
    this.points.visible = amount > 0.01;
    if (!this.points.visible) return;
    this.uniforms.uTime.value = (this.uniforms.uTime.value + dt) % 10000;
    this.uniforms.uAmt.value = amount;
    this.uniforms.uCam.value.copy(cam);
    this.uniforms.uTint.value.setRGB(1 - 0.35 * night, 1 - 0.32 * night, 1 - 0.2 * night);
  }
}
