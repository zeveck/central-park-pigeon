#!/usr/bin/env node
// Load speed (2026-12-19): meshopt-compress the models' geometry in place (EXT_meshopt_compression). Positions and UVs
// stay floats (no node or texture transforms appear: code that reads geometry is unchanged); normals (10 bits),
// tangents, colours (8) and skin weights (8) are quantized; the vertex order is kept (no reorder: scarf anchors,
// morphs). gfx/gltf.js decodes them and turns the quantized attributes back into floats at load. A model that is
// already compressed is skipped, so run it after adding models (on Pages, gzip: 57 MB -> 44 MB for the 116 models).
//
//   needs: npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
//   node game/tools/compress-models.mjs [files…]   (default: every game/assets/models/*.glb)
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../assets/models');
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => path.join(dir, f));
let before = 0, after = 0, skipped = 0;
for (const f of files) {
  const doc = await io.read(f);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression')) { skipped++; continue; }
  const b0 = fs.statSync(f).size;
  await doc.transform(quantize({ pattern: /^(NORMAL|TANGENT|COLOR_\d|WEIGHTS_\d)$/, quantizeNormal: 10, quantizeColor: 8, quantizeWeight: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(f, doc);
  before += b0; after += fs.statSync(f).size;
}
console.log(`compressed ${files.length - skipped} (${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} MB), already compressed ${skipped}`);
