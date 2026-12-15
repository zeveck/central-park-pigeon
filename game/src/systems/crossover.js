// #58 Knit Knack crossover (the person's own issue; design/changes/fix-58-knit-knack.md has the contract).
//
// The two games live on different sites (centralparkpigeon.synapticnoise.com, knitknack.synapticnoise.com), so neither
// can read the other's localStorage. They talk through two small cookies on the parent domain (host-only on
// localhost, where cookies are shared across ports):
//
//   cpp_player=1        written here whenever this browser has a Central Park Pigeon save. Knit Knack reads it and
//                       offers its free "A Scarf for Gus" pattern.
//   kk_gus_scarf=<v>    written by Knit Knack when a Scarf for Gus is finished: the chart and its yarns (below).
//                       Read here: Gus gets that scarf ("Hand-knit in Knit Knack") in the Nest wardrobe.
//
// The scarf is copied into the save when it's seen (so it stays if the cookie goes), and a new or changed one goes on
// Gus the next time he plays. Switching away sticks: it only goes back on by itself when Knit Knack's scarf changes
// again (the person's rule). Replays and goal scripts never pick it up.
//
// kk_gus_scarf value (URI-encoded):  1.<W>.<H>.<yarns>.<cells>
//   W, H     the chart's width (stitches) and height (rows), 4..40 and 2..200, W*H <= 3000
//   yarns    the yarn of each colour slot A, B, C… as 6-digit hex without '#', joined by '-' (1..8 of them)
//   cells    W*H slot letters, row by row from the cast-on (bottom) row, each row left to right as seen from the front

import * as THREE from 'three';
import { hasSave } from '../save.js';

const PLAYER_COOKIE = 'cpp_player', SCARF_COOKIE = 'kk_gus_scarf';
const PARENT = 'synapticnoise.com';
const YEAR = 365 * 24 * 3600;

function cookieAttrs() {
  const h = location.hostname;
  const dom = h === PARENT || h.endsWith('.' + PARENT) ? `; Domain=${PARENT}` : '';
  return `${dom}; Path=/; Max-Age=${2 * YEAR}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}
function readCookie(name) {
  for (const part of (document.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

/** Parse a kk_gus_scarf value; null unless every part is well formed. */
export function parseKnitScarf(raw) {
  if (!raw || raw.length > 3600) return null;
  let s;
  try { s = decodeURIComponent(raw); } catch { return null; }
  const m = /^1\.(\d{1,2})\.(\d{1,3})\.([0-9a-fA-F]{6}(?:-[0-9a-fA-F]{6}){0,7})\.([A-H]+)$/.exec(s);
  if (!m) return null;
  const w = +m[1], h = +m[2], yarns = m[3].toLowerCase().split('-'), cells = m[4];
  if (w < 4 || w > 40 || h < 2 || h > 200 || w * h > 3000 || cells.length !== w * h) return null;
  for (const c of cells) if (c.charCodeAt(0) - 65 >= yarns.length) return null;
  return { w, h, yarns, cells, key: s };
}

// ------------------------------------------------------------------ the scarf's texture, knitted from the chart
const TILE = 512, ACROSS = 16, ROWS = 40;   // the shop scarves' tiles hold ~16 stitches by ~40 rows (scarf-*.jpg)
const hex = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const shade = ([r, g, b], k) => `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;

/** A seamless knit tile of the chart: whole repeats across and up, each stitch a shaded V in its yarn. */
export function knitCanvas(sc, size = TILE) {
  const reps = Math.max(1, Math.round(ACROSS / sc.w)), repsV = Math.max(1, Math.round(ROWS / sc.h));
  const cols = sc.w * reps, rows = sc.h * repsV;
  const cw = size / cols, rh = size / rows;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const rgb = sc.yarns.map(hex);
  for (let j = 0; j < rows; j++) {
    const r = j % sc.h, y = size - (j + 1) * rh;   // the cast-on row at the bottom
    for (let i = 0; i < cols; i++) {
      const col = rgb[sc.cells.charCodeAt(r * sc.w + (i % sc.w)) - 65];
      const x = i * cw;
      g.fillStyle = shade(col, 0.55);   // the gaps between the loops
      g.fillRect(x, y, cw + 0.5, rh + 0.5);
      for (const [dx, lean] of [[0.29, 1], [0.71, -1]]) {   // two leaning loops make a V
        const grd = g.createLinearGradient(x + cw * dx, y - rh * 0.1, x + cw * dx, y + rh * 1.1);
        grd.addColorStop(0, shade(col, 1.25));
        grd.addColorStop(0.55, shade(col, 1.0));
        grd.addColorStop(1, shade(col, 0.68));
        g.fillStyle = grd;
        g.beginPath();
        g.ellipse(x + cw * dx, y + rh * 0.5, cw * 0.23, rh * 0.66, lean * 0.55, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  return c;
}

// ------------------------------------------------------------------ the mod
export class Crossover {
  constructor(G) { this.G = G; this.texture = null; this.textureKey = ''; this.thumb = ''; }
  get st() { return this.G.state; }
  get scripted() { const G = this.G; return !!(G.replayer?.active || G.pilot?.active || G.testRun); }   // replays, goal scripts, fixtures
  /** The hand-knit scarf this save has (or null). */
  get scarf() { const k = this.st?.kk?.scarf; return k ? parseKnitScarf(k) : null; }

  build() {
    const G = this.G;
    G.crossover = this;
    try { if (hasSave()) this.markPlayer(); } catch { /* storage off */ }   // a player with a save: Knit Knack can tell, even before they press Continue
    const look = () => { if (!document.hidden && G.screen === 'play') this.check(); };
    addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
  }

  /** Say this browser plays Central Park Pigeon (Knit Knack offers its Scarf for Gus). Rewritten every time: Safari
   *  keeps a script-written cookie only 7 days, so each visit renews it. */
  markPlayer() { try { document.cookie = `${PLAYER_COOKIE}=1${cookieAttrs()}`; } catch { /* cookies off */ } }

  restore() {
    this.markPlayer();
    this.check({ quiet: true });
  }

  /** Read Knit Knack's cookie: a new or newer scarf goes into the save; the first one goes on. */
  check({ quiet = false } = {}) {
    const G = this.G, st = this.st;
    if (!st || this.scripted) return;
    let raw = null;
    try { raw = readCookie(SCARF_COOKIE); } catch { raw = null; }
    const sc = parseKnitScarf(raw);
    if (!sc) return;
    if (!st.kk || typeof st.kk !== 'object') st.kk = {};
    if (st.kk.scarf === sc.key) return;   // already seen: whatever he's wearing now was his choice
    // a new or changed scarf from Knit Knack goes on now, with the record that it was seen (so a quit can't split
    // them); switching away sticks until Knit Knack's scarf changes again. Only the toast waits for a quiet moment.
    const first = !st.kk.scarf;
    st.kk.scarf = sc.key;
    // #59: the scarf is Gus's. Dove out: it goes on Gus, waiting at the Nest
    const dove = st.player === 'dove';
    if (dove) { st.outfits = { ...(st.outfits || {}), gus: { scarf: 'knit-knack', hat: st.outfits?.gus?.hat || null } }; G.partner?.refresh(); }
    else G.setScarf('knit-knack', { quiet: true });
    G.autosave?.('scarf');
    const say = () => {
      if (this.st !== st || (dove ? st.outfits?.gus?.scarf : st.scarf) !== 'knit-knack') return;
      if (G.screen !== 'play' || G.menus?.open || G.cutscene?.locked || G.dialogue?.open) { G.later(2, say); return; }
      if (dove) G.toast(`${first ? 'Gus has the scarf you knit him in Knit Knack on' : 'Gus has your new scarf from Knit Knack on'}! He's waiting at the ${G.nestName(st.partnerAt)}.`, { kind: 'stamp' });
      else G.toast(first ? 'Gus is wearing the scarf you knit him in Knit Knack! (His others are in any Nest\'s wardrobe.)' : 'Gus is wearing your new scarf from Knit Knack!', { kind: 'stamp' });
    };
    G.later(quiet ? 3 : 0.5, say);
  }

  /** The THREE texture of this save's hand-knit scarf (cached per pattern). */
  textureFor() {
    const sc = this.scarf;
    if (!sc) return null;
    if (this.textureKey !== sc.key) {
      const c = knitCanvas(sc);
      this.texture?.dispose();
      this.texture = new THREE.CanvasTexture(c);
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.texture.anisotropy = 4;
      const t = document.createElement('canvas');
      t.width = t.height = 96;
      t.getContext('2d').drawImage(c, 0, 0, 192, 192, 0, 0, 96, 96);
      this.thumb = t.toDataURL('image/png');
      this.textureKey = sc.key;
    }
    return this.texture;
  }
  thumbUrl() { this.textureFor(); return this.thumb; }

  debug() { return { cookie: readCookie(SCARF_COOKIE), player: readCookie(PLAYER_COOKIE), saved: this.st?.kk || null, valid: !!this.scarf }; }
}
