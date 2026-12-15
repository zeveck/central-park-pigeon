// Ripples on the water (the person's change, after #66). Looks only: nothing in play reads them.
//
// A ring that spreads and fades: when Gus settles on the water (a wide one, then two smaller), when he waddles in off
// a bank, every stroke while he paddles (a soft wake behind him), and behind the ducks and geese near the camera as
// they swim. One instanced quad per ring in a fixed pool (one draw call; the oldest ring is reused when it's full),
// drawn just above the water's surface. None on the snow's ice rim (water.js iceAt).

import * as THREE from 'three';
import { iceAt } from '../world/water.js';

const N = 96;   // rings kept

export class Ripples {
  constructor() {
    const geo = new THREE.PlaneGeometry(2, 2);   // a unit radius; each ring's instance matrix scales it to its size
    geo.rotateX(-Math.PI / 2);
    this.born = new Float32Array(N).fill(-1e6);
    this.life = new Float32Array(N).fill(1);
    this.amp = new Float32Array(N).fill(0);
    geo.setAttribute('aBorn', new THREE.InstancedBufferAttribute(this.born, 1));
    geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(this.life, 1));
    geo.setAttribute('aAmp', new THREE.InstancedBufferAttribute(this.amp, 1));
    this.uniforms = { uNow: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial({ color: 0xeaf6f8, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.userData.noSnow = true;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = 'attribute float aBorn; attribute float aLife; attribute float aAmp; uniform float uNow; varying float vAge; varying float vAmp; varying vec2 vRp;\n'
        + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vAge = (uNow - aBorn) / aLife; vAmp = aAmp; vRp = position.xz;`);
      sh.fragmentShader = 'varying float vAge; varying float vAmp; varying vec2 vRp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {
    if (vAge < 0.0 || vAge > 1.0) discard;
    float d = length(vRp);                                   // 0 at the centre, 1 at the ring's full size
    float r = 0.12 + 0.88 * (1.0 - (1.0 - vAge) * (1.0 - vAge));   // spreads fast, then slows
    float th = 0.05 + 0.07 * vAge;                           // and thins out as it goes
    float ring = 1.0 - smoothstep(0.0, th, abs(d - r));
    ring += 0.35 * (1.0 - smoothstep(0.0, th * 0.8, abs(d - r * 0.62))) * (1.0 - vAge);   // a fainter inner ring
    diffuseColor.a = clamp(ring, 0.0, 1.0) * pow(1.0 - vAge, 1.4) * vAmp;
    if (diffuseColor.a < 0.01) discard;
  }`);
    };
    mat.customProgramCacheKey = () => 'ripples';
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.name = 'ripples';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 2;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, zero);
    this.i = 0;
    this.now = 0;
    this.lastEnd = -1;
    this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
  }

  /** One ring at (x, y, z) (y: the water's surface): radius m at full size, life s, amp its strength (0..1), delay s. */
  add(x, y, z, radius = 0.5, life = 1.6, amp = 0.55, delay = 0) {
    if (iceAt(x, z)) return;
    const i = this.i;
    this.i = (i + 1) % N;
    this._p.set(x, y + 0.006, z);
    this._s.set(radius, 1, radius);
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.born[i] = this.now + delay; this.life[i] = life; this.amp[i] = amp;
    const a = this.mesh.geometry.attributes;
    a.aBorn.needsUpdate = a.aLife.needsUpdate = a.aAmp.needsUpdate = true;
    this.lastEnd = Math.max(this.lastEnd, this.now + delay + life);
  }

  /** Settling on the water: a wide ring, then two smaller (hard: a fast arrival, wider and stronger). */
  settle(x, y, z, hard = false) {
    const k = hard ? 1.35 : 1;
    this.add(x, y, z, 1.1 * k, 1.9, 0.7, 0);
    this.add(x, y, z, 0.75 * k, 1.7, 0.55, 0.22);
    this.add(x, y, z, 0.45 * k, 1.5, 0.45, 0.45);
  }

  /** dt game seconds. Nothing is drawn once the last ring has faded. */
  update(dt) {
    this.now += dt;
    this.uniforms.uNow.value = this.now;
    this.mesh.visible = this.now < this.lastEnd;
  }

  clear() { this.born.fill(-1e6); this.mesh.geometry.attributes.aBorn.needsUpdate = true; this.lastEnd = -1; }
}
