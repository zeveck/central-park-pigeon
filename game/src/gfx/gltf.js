// The GLB loader every model goes through (load speed, 2026-12-19). The models' geometry is meshopt-compressed
// (EXT_meshopt_compression, game/tools/compress-models.mjs): positions and UVs stay floats, normals, tangents, colours
// and skin weights are stored quantized. floatify() turns those back into plain Float32 attributes as each model
// loads, so the code that reads or merges geometry (bakes, morphs, rigs, the simplifier, snow) sees what it always did.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../vendor/meshopt_decoder.module.js';

export function makeLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

const done = new WeakSet();
const KEEP = new Set(['skinIndex']);   // joint indices stay integers
function toFloat(a) {
  if (!a || (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized)) return a;
  const n = a.count, k = a.itemSize, out = new Float32Array(n * k);
  const get = [(i) => a.getX(i), (i) => a.getY(i), (i) => a.getZ(i), (i) => a.getW(i)];
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) out[i * k + c] = get[c](i);   // getX… denormalize
  return new THREE.BufferAttribute(out, k, false);
}
/** Every mesh's quantized attributes (and morph targets) as plain floats. root: a scene, or a loaded gltf. */
export function floatify(root) {
  (root.scene || root).traverse((o) => {
    const g = o.geometry;
    if (!g || done.has(g)) return;
    done.add(g);
    for (const name of Object.keys(g.attributes)) if (!KEEP.has(name)) g.setAttribute(name, toFloat(g.attributes[name]));
    for (const name of Object.keys(g.morphAttributes)) g.morphAttributes[name] = g.morphAttributes[name].map(toFloat);
  });
  return root;
}
