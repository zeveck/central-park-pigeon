// #59 Dove: Gus's own models, repainted in the shader. One shared uniform switches
// both of Gus's materials (stand and fly) between Gus (0) and Dove (1), so every
// hand-measured fit in gus-rig.js (scarf, Santa hat, carrying, flight pose) stays as it is.
//
// The texture atlas is classified per texel by colour (no painted mask needed):
//   - grey feathers (most of it) -> warm white, keeping their light and dark as soft warm-grey shading
//   - the teal/purple neck sheen -> a pearly white with the faintest tint of the old hue
//   - the yellow-orange iris     -> a soft brown-black
//   - the coral legs and feet    -> rose
//   - near-black (pupils, the eye ring) stays as it is
// and by place: the beak and cere (around the measured beak tip, model space) -> a pale pink.
// Looks only: she moves and collides exactly like Gus.

import { addShaderPatch } from '../anim/shader-patch.js';

export const DOVE_LOOK = {
  scale: 0.95,                        // a few percent smaller, scaled as a whole (fits scale with her)
  shadeDark: [0.80, 0.775, 0.75],     // sRGB: the white's shadowed feathers (warm grey)
  shadeLight: [0.985, 0.97, 0.95],    // sRGB: the white's lit feathers
  eye: [0.20, 0.13, 0.11],            // sRGB: soft brown-black iris
  feet: [0.93, 0.58, 0.64],           // sRGB: rose legs and feet
  beak: [0.93, 0.74, 0.74],           // sRGB: pale pink beak and cere
  beakR: 0.034,                       // m (model space): the beak's reach back from its tip
};

const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;

/** Patch one of Gus's materials. `uniforms` is shared ({ uDove, uBeak }); `beak` is this model's beak tip (model space). */
export function patchDoveLook(material, uniforms, beakTip, key) {
  const uBeak = { value: beakTip.clone() };
  addShaderPatch(material, {
    key: 'dove-' + key,
    uniforms: { uDove: uniforms.uDove, uDoveBeak: uBeak },
    vertexHeader: 'varying vec3 vDovePos;',
    vertex: 'vDovePos = position;',
    fragmentHeader: /* glsl */ `
      uniform float uDove; uniform vec3 uDoveBeak; varying vec3 vDovePos;
      vec3 doveHue(vec3 c) {   // c in sRGB; returns hue 0..1, saturation, max
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn + 1e-5;
        float h = mx == c.r ? mod((c.g - c.b) / d, 6.0) : (mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0);
        return vec3(h / 6.0, (mx - mn) / (mx + 1e-4), mx);
      }`,
    fragmentAfterMap: /* glsl */ `
      if (uDove > 0.0) {
        vec3 lin = diffuseColor.rgb;
        vec3 c = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
        vec3 hs = doveHue(c);
        float h = hs.x, s = hs.y, L = dot(c, vec3(0.299, 0.587, 0.114));
        vec3 outc = mix(${v3(DOVE_LOOK.shadeDark)}, ${v3(DOVE_LOOK.shadeLight)}, smoothstep(0.04, 0.62, L));
        float iri = smoothstep(0.18, 0.4, s) * step(0.38, h) * step(h, 0.93);
        outc = mix(outc, outc * vec3(0.97 + 0.05 * cos(h * 6.283), 0.97 + 0.03 * sin(h * 6.283), 1.0), iri);
        float coral = smoothstep(0.3, 0.5, s) * max(step(h, 0.045), step(0.95, h));
        outc = mix(outc, ${v3(DOVE_LOOK.feet)} * (0.55 + 0.7 * L), coral);
        float iris = smoothstep(0.16, 0.34, s) * step(0.035, h) * step(h, 0.19) * smoothstep(0.3, 0.5, hs.z);   // his pale yellow-orange iris
        outc = mix(outc, ${v3(DOVE_LOOK.eye)} * (0.6 + 0.8 * L), iris);
        float beak = 1.0 - smoothstep(${(DOVE_LOOK.beakR * 0.7).toFixed(4)}, ${DOVE_LOOK.beakR.toFixed(4)}, distance(vDovePos, uDoveBeak));
        outc = mix(outc, ${v3(DOVE_LOOK.beak)} * (0.7 + 0.5 * L), beak * (1.0 - iris));   // never over the eye
        outc = mix(c, outc, smoothstep(0.05, 0.11, L));   // pupils and the eye's dark ring stay dark
        diffuseColor.rgb = mix(lin, pow(outc, vec3(2.2)), uDove);
      }`,
  });
  return uBeak;
}
