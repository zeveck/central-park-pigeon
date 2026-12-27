// #68 Seasons: the park follows the real month (?month=N to test): spring Mar-May, summer Jun-Aug, autumn Sep-Nov,
// winter Dec-Feb. The Santa hat brings winter in any month (systems/santa.js sends how far its snow has come in, and
// the season's colours give way with it). Looks only: nothing in play reads any of this, and no random stream is drawn
// from (each tree's spring and summer colours come from a hash of its place).
//
//   spring   pink and white blossom (and some fresh new green) on the trees, petals in the grass under them, on the
//            water and in the burst when Gus flies through a tree
//   summer   full green, leafy green ground under the trees, green leaves
//   autumn   the park's first look, untouched: both weights of uSeason are 0
//   winter   the autumn colours, and bare trees (#69): uBare, 1 in a winter month, else how far the hat's snow has come in

import * as THREE from 'three';
import { addShaderPatch } from '../anim/shader-patch.js';

/** The month (1-12): the player's clock, or ?month=N. */
export function monthNow() {
  const q = Number(new URLSearchParams(location.search).get('month'));
  return q >= 1 && q <= 12 ? Math.floor(q) : new Date().getMonth() + 1;
}
export const seasonOf = (m) => (m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter');

/** x: how far into spring, y: into summer (0..1; both 0 = the autumn colours). Shared by every season shader. */
export const seasonU = { uSeason: { value: new THREE.Vector2(0, 0) } };
/** #69: how bare the trees are (0..1). */
export const bareU = { uBare: { value: 0 } };

/** Landmark models with autumn leaves painted in their textures (the ivy on Belvedere's rock, the leaves in Bethesda
 *  Fountain's basin, the urns on Bow Bridge), and how far up the model (0..1) the leaves start: Bow Bridge's deck is as
 *  orange as they are. paintSeason turns them to blossom or green, by colour. */
export const SEASON_PAINT = { 'belvedere-castle': 0, 'bethesda-fountain': 0, 'bow-bridge': 0.68 };
export function paintSeason(mesh, from) {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  addShaderPatch(mesh.material, {
    key: 'season-paint',
    uniforms: { ...seasonU, uLeafY: { value: from > 0 ? b.min.y + (b.max.y - b.min.y) * from : -1e6 } },
    vertexHeader: 'varying float vLeafY;', vertex: 'vLeafY = position.y;',
    fragmentHeader: 'uniform vec2 uSeason; uniform float uLeafY; varying float vLeafY;',
    fragmentAfterMap: /* glsl */ `
      float green = uSeason.x + uSeason.y;
      if (green > 0.001 && vLeafY > uLeafY) {
        vec3 c = diffuseColor.rgb;
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
        float leaf = smoothstep(0.8, 0.92, (mx - mn) / max(mx, 0.001)) * smoothstep(0.06, 0.16, c.r - c.b);
        vec3 bloom = mix(vec3(0.16, 0.36, 0.07), mix(vec3(0.86, 0.36, 0.5), vec3(0.95, 0.78, 0.84), smoothstep(0.15, 0.5, c.g)), uSeason.x / green * smoothstep(0.1, 0.3, mx));
        diffuseColor.rgb = mix(c, bloom * (0.45 + 0.75 * mx), leaf * green);
      }`,
  });
}

const PALETTE = {
  spring: {
    elm: ['#F8EDF0', '#FBF4F1', '#F4D3DF', '#F7E4EA', '#B5CF6B'],
    maple: ['#F09ABA', '#EC86AC', '#F5B7CC', '#F3C6D6', '#F09ABA'],
    oak: ['#A9CB58', '#F3C9D8', '#F9EFF0', '#97BF4E', '#EE9DBB'],
  },
  summer: {
    elm: ['#6FA43C', '#7BAE46', '#63983A', '#86B350'],
    maple: ['#4F9038', '#458433', '#5C9B40', '#539639'],
    oak: ['#4A7F35', '#568A39', '#3F7432', '#6A9540'],
  },
};
const LEAVES = {   // the leaf burst (fx/particles.js): four each, like the autumn ones, so the same random draws pick them
  spring: [[0.97, 0.68, 0.79], [0.98, 0.86, 0.9], [1.0, 0.95, 0.95], [0.94, 0.55, 0.7]],
  summer: [[0.36, 0.6, 0.22], [0.46, 0.68, 0.28], [0.29, 0.5, 0.2], [0.56, 0.72, 0.33]],
};

const SNOW_PUFF = [[0.95, 0.97, 1], [0.88, 0.93, 1], [1, 1, 1], [0.92, 0.95, 0.98]];   // #69: a crown brushed in winter (four, as above)

const hash = (a, b, k) => { const s = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const _hsl = {};

export class Season {
  constructor() {
    this.id = seasonOf(monthNow());   // the month's (a hat's winter only covers it)
    this.k = 1;                       // how much of it shows (the Santa hat's snow takes it to 0)
    this.trees = null; this.onColours = [];
    this.bare = bareU.uBare.value = this.id === 'winter' ? 1 : 0;   // #69
    this.#uniform();
  }

  get weight() { return this.id === 'spring' || this.id === 'summer' ? this.k : 0; }
  /** Full green or blossom underfoot: what the far ground's woods take. */
  #uniform() { const w = this.weight; seasonU.uSeason.value.set(this.id === 'spring' ? w : 0, this.id === 'summer' ? w : 0); }

  /** The planted trees: each keeps its autumn colour and gets this season's; t.tint is the one drawn. */
  plant(trees) {
    this.trees = trees;
    const pal = PALETTE[this.id];
    if (!pal) return;
    for (const t of trees) {
      const p = pal[t.species];
      t.tintAutumn = t.tint.clone();
      t.tintSeason = new THREE.Color(p[Math.floor(hash(t.x, t.z, 1) * p.length)]);
      t.tintSeason.getHSL(_hsl);
      t.tintSeason.setHSL(_hsl.h + (hash(t.x, t.z, 2) - 0.5) * 0.02, _hsl.s, Math.min(0.97, _hsl.l + (hash(t.x, t.z, 3) - 0.5) * 0.05));
    }
    this.#tint();
  }
  #tint() { if (PALETTE[this.id]) for (const t of this.trees || []) t.tint.copy(t.tintAutumn).lerp(t.tintSeason, this.k); }

  /** snow: 0..1, the Santa hat's winter (santa.js). Recolours in small steps, as it fades in or out. */
  winter(snow) {
    const k = 1 - Math.round(snow * 12) / 12;
    if (k === this.k) return;
    this.k = k;
    this.bare = bareU.uBare.value = this.id === 'winter' ? 1 : 1 - k;   // #69
    if (PALETTE[this.id]) { this.#uniform(); this.#tint(); }
    for (const f of this.onColours) f();
  }

  /** #69: the leaves the trees drop as they go bare (null: the autumn ones). */
  get shed() { return LEAVES[this.id] || null; }

  /** The leaf burst's colours now (null: the autumn ones). */
  get leaves() { return this.bare > 0.5 ? SNOW_PUFF : this.weight > 0.5 ? LEAVES[this.id] : null; }
}
