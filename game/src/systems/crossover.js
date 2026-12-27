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
//
// #71, the seasonal hats: kk_gus_hat_<daisy|straw|acorn|santa>=<v>, one each, the same rules. A hat seen joins st.hats as
// 'knit-<kind>' (data/hats.js), brings its season like the one from the statues, and st.kk.hats keeps its chart.
//
// kk_gus_hat_* value (URI-encoded):  2.<W>.<H>.<yarns>.<trim>.<rows>
//   W, H     stitches round and rounds, 24..72 and 6..40
//   trim     the slot letter of the pom-pom or the acorn
//   rows     the rounds from the cast-on up, joined by '-': each run-length letters (A12B4…) adding up to W, or '*': as the
//            round before

import * as THREE from 'three';
import { hasSave } from '../save.js';
import { HATS } from '../data/hats.js';
import { dressKnitHat } from '../entities/knit-hats.js';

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

const HAT_COOKIE = (kind) => 'kk_gus_hat_' + kind;
const KNIT_HATS = HATS.filter((h) => h.knit);

/** Parse a kk_gus_hat_* value; null unless every part is well formed. */
export function parseKnitHat(raw) {
  if (!raw || typeof raw !== 'string' || raw.length > 3600) return null;
  let s;
  try { s = decodeURIComponent(raw); } catch { return null; }
  const m = /^2\.(\d{2})\.(\d{1,2})\.([0-9a-fA-F]{6}(?:-[0-9a-fA-F]{6}){0,7})\.([A-H])\.([A-H0-9*-]+)$/.exec(s);
  if (!m) return null;
  const w = +m[1], h = +m[2], yarns = m[3].toLowerCase().split('-'), at = (c) => c.charCodeAt(0) - 65, rows = m[5].split('-');
  if (w < 24 || w > 72 || h < 6 || h > 40 || rows.length !== h || at(m[4]) >= yarns.length) return null;
  let cells = '', prev = null;
  for (const r of rows) {
    if (r !== '*') { if (!/^(?:[A-H]\d{0,2})+$/.test(r)) return null; prev = r.replace(/([A-H])(\d*)/g, (_, c, n) => c.repeat(n ? +n : 1)); }
    if (!prev || prev.length !== w) return null;
    cells += prev;
  }
  for (const c of new Set(cells)) if (at(c) >= yarns.length) return null;
  return { w, h, yarns, cells, trim: yarns[at(m[4])], key: s };
}

// ------------------------------------------------------------------ the scarf's texture, knitted from the chart
const TILE = 512, ACROSS = 16, ROWS = 40;   // the shop scarves' tiles hold ~16 stitches by ~40 rows (scarf-*.jpg)
const hex = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const shade = ([r, g, b], k) => `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;

/** A seamless knit tile of the chart: whole repeats across and up, each stitch a shaded V in its yarn. */
export function knitCanvas(sc, size = TILE) {
  const reps = Math.max(1, Math.round(ACROSS / sc.w)), repsV = Math.max(1, Math.round(ROWS / sc.h));
  const cols = sc.w * reps, rows = sc.h * repsV;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawStitches(c, sc, cols, rows);
  return c;
}

/** Fill a canvas with cols x rows stitches of a chart (repeated), the cast-on row at the bottom. */
function drawStitches(c, sc, cols = sc.w, rows = sc.h) {
  const g = c.getContext('2d'), size = c.height, cw = c.width / cols, rh = size / rows;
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

  /** The hat's chart this save has (or null). */
  knitHat(kind) { return parseKnitHat(this.st?.kk?.hats?.[kind]); }
  /** Dress the shared models from the save's charts; a knitted hat without a readable chart goes. */
  #dressHats() {
    const st = this.st;
    if (!Array.isArray(st.hats)) st.hats = [];
    for (const H of KNIT_HATS) {
      const h = this.knitHat(H.kind);
      if (h) dressKnitHat(H.kind, h, drawStitches);
      if (!h && st.hats.includes(H.id)) st.hats = st.hats.filter((q) => q !== H.id);
      if (h && !st.hats.includes(H.id)) st.hats = [...st.hats, H.id];
    }
  }

  restore() {
    this.markPlayer();
    this.#dressHats();
    this.check({ quiet: true });
  }

  /** Read Knit Knack's cookie: a new or newer scarf goes into the save; the first one goes on. */
  check({ quiet = false } = {}) {
    if (!this.st || this.scripted) return;
    this.#checkScarf(quiet);
    this.#checkHats(quiet);
  }
  /** #71: new or changed hats join the save; one goes on (this month's, if it's among them), once, like the scarf. */
  #checkHats(quiet) {
    const G = this.G, st = this.st, fresh = [];
    for (const H of KNIT_HATS) {
      let h = null;
      try { h = parseKnitHat(readCookie(HAT_COOKIE(H.kind))); } catch { /* cookies off */ }
      if (!h || st.kk?.hats?.[H.kind] === h.key) continue;
      if (!this.#hatTime(quiet)) return;
      if (!st.kk || typeof st.kk !== 'object') st.kk = {};
      st.kk.hats = { ...(st.kk.hats || {}), [H.kind]: h.key };
      fresh.push(H);
    }
    if (!fresh.length) return;
    this.#dressHats();
    this.hatThumbs = {};
    const on = fresh.find((H) => H.season === G.season?.id) || fresh[0];
    if (quiet || !G.santa) st.hat = on.id;   // (a load: santa.js restore() puts it on, after this)
    else G.santa.wear(on.id, { quiet: true });
    G.autosave?.('hat');
    const say = () => {
      if (this.st !== st || st.hat !== on.id) return;
      if (G.screen !== 'play' || G.menus?.open || G.cutscene?.locked || G.dialogue?.open) { G.later(2, say); return; }
      const rest = fresh.length > 1 ? ` The other${fresh.length > 2 ? 's are' : ' is'} in any Nest's wardrobe.` : ' Take it off at any Nest\'s wardrobe.';
      G.toast(`${G.playerName()} is wearing the ${on.kind === 'santa' ? 'Santa hat' : on.kind === 'daisy' ? 'daisy band' : on.kind === 'straw' ? 'sun hat' : 'acorn beanie'} you knit in Knit Knack! It ${on.snow ? 'snows' : 'brings ' + on.brings} while it's on.${rest}`, { kind: 'stamp' });
    };
    G.later(quiet ? 5 : 1, say);
  }
  /** Not in the Prologue or mid-scene (a hat turns the season, and the first snow of a session fades the screen):
   *  the hats are looked for again every few seconds until then. */
  #hatTime(quiet) {
    const G = this.G, st = this.st;
    if (st.flags?.prologue && (quiet || !G.midScene?.())) return true;
    if (quiet || this.waiting !== st) {
      this.waiting = st;
      G.later(3, () => { if (this.waiting !== st || this.st !== st) return; this.waiting = null; this.check(); });
    }
    return false;
  }
  /** The wardrobe's picture of a knitted hat: its stitches. */
  hatThumb(kind) {
    const h = this.knitHat(kind);
    if (!h) return '';
    if (!(this.hatThumbs ||= {})[h.key]) {
      const c = document.createElement('canvas'), t = document.createElement('canvas');
      c.width = h.w * 16; c.height = h.h * 16; drawStitches(c, h);
      t.width = t.height = 96;
      const q = Math.min(c.width, c.height, 192);   // the front, from the brim up
      t.getContext('2d').drawImage(c, 0, c.height - q, q, q, 0, 0, 96, 96);
      this.hatThumbs[h.key] = t.toDataURL('image/png');
    }
    return this.hatThumbs[h.key];
  }
  #checkScarf(quiet) {
    const G = this.G, st = this.st;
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
    // #59: it goes on whichever bird is out (either can wear it: Knit Knack's "A Scarf for Gus/Dove")
    const dove = st.player === 'dove';
    G.setScarf('knit-knack', { quiet: true });
    G.autosave?.('scarf');
    const say = () => {
      if (this.st !== st || st.scarf !== 'knit-knack') return;
      if (G.screen !== 'play' || G.menus?.open || G.cutscene?.locked || G.dialogue?.open) { G.later(2, say); return; }
      if (dove) G.toast(first ? 'Dove is wearing the scarf you knit in Knit Knack! (Gus can wear it too: any Nest\'s wardrobe.)' : 'Dove is wearing your new scarf from Knit Knack!', { kind: 'stamp' });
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

  debug() { return { cookie: readCookie(SCARF_COOKIE), player: readCookie(PLAYER_COOKIE), saved: this.st?.kk || null, valid: !!this.scarf, hats: Object.fromEntries(KNIT_HATS.map((H) => [H.kind, { cookie: readCookie(HAT_COOKIE(H.kind)), saved: !!this.knitHat(H.kind) }])) }; }
}
