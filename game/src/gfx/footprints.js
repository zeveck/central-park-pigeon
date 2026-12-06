// Gus's footprints in the snow (the person's change, after #57). Looks only.
//
// Each time one of his feet is planted (entities/gus-skin.js onPlant) while the park is white, a small three-toed
// print is pressed into the surface there: one instanced quad, laid on the ground's slope, in a pressed-snow blue-grey.
// Prints fade after a while (and with the thaw); the oldest is reused when the pool is full.

import * as THREE from 'three';

const N = 220;          // prints kept
const LIFE = 45;        // s (game time) before a print has faded out
const SIZE = 0.1;       // m: a pigeon's print, toes to hind toe (a little larger than life, to read)

/** The print: three toes forward and a hind toe, soft edged (grey: the alpha map reads green). */
function printTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 6.5;
  g.filter = 'blur(1.2px)';
  const heel = [32, 40];
  for (const [x, y] of [[32, 6], [14, 14], [50, 14], [32, 60]]) {   // middle, outer toes, hind toe (up = forward)
    g.beginPath(); g.moveTo(...heel); g.lineTo(x, y); g.stroke();
  }
  g.beginPath(); g.arc(...heel, 5.5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class Footprints {
  constructor() {
    const geo = new THREE.PlaneGeometry(SIZE, SIZE);
    geo.rotateX(-Math.PI / 2);   // lies flat, its texture's up toward -z… turned to Gus's heading per print
    this.born = new Float32Array(N).fill(-1e6);
    geo.setAttribute('aBorn', new THREE.InstancedBufferAttribute(this.born, 1));
    this.uniforms = { uNow: { value: 0 }, uAmt: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial({ color: 0x6f84a0, alphaMap: printTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.userData.noSnow = true;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = 'attribute float aBorn; uniform float uNow; varying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>\n  float age = uNow - aBorn;\n  vFade = (1.0 - smoothstep(${(LIFE * 0.55).toFixed(1)}, ${LIFE.toFixed(1)}, age)) * step(0.0, age);`);
      sh.fragmentShader = 'uniform float uAmt; varying float vFade;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>',
        '#include <alphamap_fragment>\n  diffuseColor.a *= vFade * smoothstep(0.45, 0.9, uAmt) * 0.8;');
    };
    mat.customProgramCacheKey = () => 'footprints';
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.name = 'footprints';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.visible = false;
    this.i = 0;
    this.now = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion();
    this._p = new THREE.Vector3(); this._n = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._up = new THREE.Vector3(0, 1, 0);
  }

  /** Press one print: x, y, z in the world root's space, yaw his heading, n the ground's normal (or up). */
  add(x, y, z, yaw, n = null) {
    this._p.set(x, y + 0.004, z);
    this._q.setFromAxisAngle(this._up, yaw + Math.PI);   // the texture's toes (−z) point along his heading (+z)
    if (n) { this._q2.setFromUnitVectors(this._up, this._n.copy(n).normalize()); this._q.premultiply(this._q2); }
    this._m.compose(this._p, this._q, this._s);
    const i = this.i;
    this.i = (i + 1) % N;
    this.mesh.setMatrixAt(i, this._m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.born[i] = this.now;
    this.mesh.geometry.attributes.aBorn.needsUpdate = true;
  }

  /** dt game seconds; amount the snow (0..1). */
  update(dt, amount) {
    this.now += dt;
    this.uniforms.uNow.value = this.now;
    this.uniforms.uAmt.value = amount;
    this.mesh.visible = amount > 0.45 && this.now - this.born[(this.i + N - 1) % N] < LIFE;   // the newest print gone: nothing drawn
  }

  clear() { this.born.fill(-1e6); this.mesh.geometry.attributes.aBorn.needsUpdate = true; }
}
