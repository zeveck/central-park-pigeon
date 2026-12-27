// The menu screens: title, pause, settings, controls cards, credits, confirm,
// the Nest menu (Feather Up, Save, Nap, Scarf), Nap until…, the scarf
// wardrobe and the grate map. Each is plain HTML in a card; menu.js handles
// focus and the controller.

import { overlay, BACK_HINTS } from './menu.js';
import { icon, phaseIcon } from './icons.js';
import { glyph } from './glyphs.js';
import { PHASE_LABEL } from '../data/crews.js';
import { GRATES } from '../world/layout.js';
import { creditsHtml } from '../data/credits.js';
import { HATS, HAT } from '../data/hats.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const btn = (act, label, ic = null, cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}">${ic ? icon(ic) : ''}<span>${label}</span></button>`;
const hints = (pairs = BACK_HINTS) => `<div class="hints" data-auto='${typeof pairs === 'string' ? pairs : JSON.stringify(pairs)}'></div>`;

function wire(el, handlers) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled || b.classList.contains('dis')) return;
    const f = handlers[b.dataset.act];
    if (f) f(b);
  });
  el.addEventListener('mouseover', (e) => { const b = e.target.closest('button, [tabindex="0"]'); if (b && !b.disabled && el.contains(b) && document.activeElement !== b) b.focus({ preventScroll: true }); });
}

// ------------------------------------------------------------------ title
export function titleScreen(G) {
  const el = document.createElement('div');
  el.id = 'title';
  el.innerHTML = `
    <h1 class="logo">Central Park<br>Pigeon<small>ONE PIGEON. SEVENTEEN CREWS. ONE VERY LARGE ROBOT.</small></h1>
    <div class="menu"></div>
    <div class="press"></div>
    <div class="credit"><a class="ext" href="https://github.com/zeveck/central-park-pigeon" target="_blank" rel="noopener" title="Central Park Pigeon on GitHub: how it was made">GitHub</a></div>
    <a class="gallery ext" href="https://synapticnoise.com/" target="_blank" rel="noopener" title="More games at synapticnoise.com">synapticnoise.com</a>`;
  // Publish: the outbound links open in a new tab and never start the game or move menu focus.
  for (const a of el.querySelectorAll('a.ext')) for (const t of ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown']) a.addEventListener(t, (e) => e.stopPropagation());
  el.style.backgroundImage = "url('assets/ui/key-art.jpg')";
  document.body.appendChild(el);
  const menuEl = el.querySelector('.menu');
  const press = el.querySelector('.press');
  const s = {
    id: 'title', el, base: true,
    open() {
      s.drawMenu();
      s.updatePress();
      G.audio.setMusic('title');
      G.audio.setAmbience([]);
    },
    // Saves: Continue (the slot played last), Load (any slot), New Game. Redrawn when a screen above closes (a delete).
    drawMenu() {
      const has = G.hasSave();
      menuEl.innerHTML = (has ? btn('continue', 'Continue', 'play', 'primary') + btn('load', 'Load', 'save') : '') + btn('new', 'New Game', has ? 'feather' : 'play', has ? '' : 'primary') + btn('settings', 'Settings', 'settings') + btn('credits', 'Credits', 'postcard');
    },
    reopen() { s.drawMenu(); s.updatePress(); },
    updatePress() {
      const touch = G.input.device === 'touch' || (!/Windows NT/.test(navigator.userAgent) && matchMedia('(pointer: coarse)').matches);
      press.textContent = touch ? 'Tap to start' : 'Press any key or button';
      // Fixes-2: the menu is already up, so "Press any key or button" under it only read as a second, competing step
      // (any key or click still wakes the audio). Kept for a title without a menu (none today).
      press.classList.toggle('hidden', G.input.hadInput || !!menuEl.children.length);
    },
    back() { /* the title has nowhere to go back to */ },
    tick() { if (G.input.hadInput && !press.classList.contains('hidden')) s.updatePress(); },
    preferredFocus: () => menuEl.querySelector('.primary'),
  };
  wire(el, {
    continue: () => G.continueGame(),
    load: () => G.menus.push('slots', 'load'),
    // Saves: a free slot starts straight away; with all three taken, pick the one to replace (it asks first)
    new: () => { const id = G.saves.free(); if (id != null) G.newGame(id); else G.menus.push('slots', 'new'); },
    settings: () => G.menus.push('settings'),
    credits: () => G.menus.push('credits'),
  });
  return s;
}

// ------------------------------------------------------------------ save slots
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (!t || m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'an hour ago' : `${h} hours ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString();
};
const played = (secs) => { const m = Math.max(1, Math.round(secs / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
/** "Afternoon, 6 of 17 crews": how the slot is named when asking to replace or delete it. */
export const slotName = (r) => r.summary?.won ? 'Park won, all 17 crews' : `${PHASE_LABEL[r.summary?.phase] || 'Morning'}, ${r.summary?.crews ?? 0} of 17 crews`;

/** The Load screen ('load'), or the pick-a-slot-to-replace screen New Game opens when every slot is taken ('new'). */
export function slotsScreen(G) {
  const el = overlay('slots', `<h2>Load</h2><p class="muted sub"></p><div class="slot-list"></div>${hints()}<div class="row" style="margin-top:10px">${btn('back', 'Back', 'back')}</div>`, 'slots');
  const list = el.querySelector('.slot-list');
  let mode = 'load';
  const s = {
    id: 'slots', el,
    open(m) { mode = m || mode; s.draw(); },
    reopen() { s.draw(); },
    draw() {
      el.querySelector('h2').textContent = mode === 'new' ? 'New Game' : 'Load';
      el.querySelector('.sub').textContent = mode === 'new' ? 'Every save slot is in use. Pick one to replace.' : '';
      el.querySelector('.sub').classList.toggle('hidden', mode !== 'new');
      const last = G.saves.last();
      list.innerHTML = G.saves.list().map((r) => {
        const n = `Save ${r.id}`;
        if (r.empty) return `<div class="slot empty"><button type="button" class="btn slot-main" data-act="pick" data-id="${r.id}"><span class="slot-n">${n}</span><span class="slot-l1">Empty</span><span class="slot-l2">${mode === 'new' ? 'Start here' : 'Start a new game here'}</span></button></div>`;
        if (r.broken) return `<div class="slot broken"><div class="slot-main dis"><span class="slot-n">${n}</span><span class="slot-l1">This save can't be read</span><span class="slot-l2">Delete it to use the slot again</span></div><button type="button" class="btn slot-del" data-act="del" data-id="${r.id}" aria-label="Delete ${n}">${icon('close')}<span>Delete</span></button></div>`;
        const u = r.summary || {};
        const l1 = (u.won ? `${icon('shiny')}Park won · all 17 crews` : `${PHASE_LABEL[u.phase] || 'Morning'} · ${u.crews ?? 0} of 17 crews · ${u.parts ?? 0} of 8 parts`)
          + (u.lent ? ` · ${u.player === 'dove' ? 'Dove' : 'Gus'} is out` : '');   // #59: who's out (once Dove is lent)
        return `<div class="slot${r.id === last ? ' last' : ''}"><button type="button" class="btn slot-main" data-act="pick" data-id="${r.id}"><span class="slot-n">${n}${r.id === last ? ' <em>last played</em>' : ''}</span><span class="slot-l1">${l1}</span><span class="slot-l2">${played(u.time || 0)} played · ${ago(r.savedAt)}</span></button><button type="button" class="btn slot-del" data-act="del" data-id="${r.id}" aria-label="Delete ${n}">${icon('close')}<span>Delete</span></button></div>`;
      }).join('');
    },
    preferredFocus: () => list.querySelector('.slot.last .slot-main') || list.querySelector('.slot-main:not(.dis)'),
    back() { G.menus.pop(); },
  };
  const find = (id) => G.saves.list().find((r) => r.id === Number(id));
  wire(el, {
    back: () => G.menus.pop(),
    pick: (b) => {
      const r = find(b.dataset.id);
      if (!r || r.broken) return;
      if (r.empty) { G.newGame(r.id); return; }
      if (mode === 'load') { G.continueGame(r.id); return; }
      G.confirm({ title: `Replace Save ${r.id}?`, text: `${slotName(r)} will be gone for good. Gus starts again on his lamppost.`, yes: 'Replace', no: 'Keep it', onYes: () => G.newGame(r.id) });
    },
    del: (b) => {
      const r = find(b.dataset.id);
      if (!r) return;
      G.confirm({ title: `Delete Save ${r.id}?`, text: r.broken ? "This save can't be read, so nothing in it can be played." : `${slotName(r)} will be gone for good.`, yes: 'Delete', no: 'Keep it', onYes: () => {
        G.saves.remove(r.id);
        // the last save gone: nothing to load, so back to the title; otherwise the list shows the slot as Empty now
        // (the confirm closed and redrew the list before this ran)
        if (!G.saves.list().some((x) => !x.empty) && mode === 'load') G.menus.pop();
        else if (G.menus.top === s) { s.draw(); G.menus.focusFirst(); }
      } });
    },
  });
  return s;
}

// ------------------------------------------------------------------ pause
export function pauseScreen(G) {
  const el = overlay('pause', `
    <h2>Paused</h2>
    <p class="reason hidden"></p>
    <div class="list"></div>
    ${hints()}`);
  const list = el.querySelector('.list');
  const reason = el.querySelector('.reason');
  const s = {
    id: 'pause', el,
    open(why = '') {
      reason.textContent = why;
      reason.classList.toggle('hidden', !why);
      s.render();
    },
    reopen() { s.render(); },
    render() {
      const napWhy = G.napBlocked();
      list.innerHTML = btn('resume', 'Resume', 'play', 'primary')
        + `<button type="button" class="btn${napWhy ? ' dis' : ''}" data-act="nap">${icon('zzz')}<span>Nap until…</span>${napWhy ? `<span class="right">${esc(napWhy)}</span>` : ''}</button>`
        + btn('board', 'Scheme Board', 'board') + btn('map', 'Map', 'map') + btn('roster', 'Crews & Workshop', 'roster')
        // photo mode (#9): one row, Photo and Album side by side, once Gus has the camera
        + (G.photo?.unlocked() ? `<div class="split">${(() => { const why = G.photo.blockedReason(); return `<button type="button" class="btn${why ? ' dis' : ''}" data-act="photo" ${why ? `title="${esc(why)}"` : ''}>${icon('camera')}<span>Photo</span></button>`; })()}${btn('album', 'Album', 'album')}</div>` : G.photo?.hasPhotos() ? `<div class="split">${btn('album', 'Album', 'album')}</div>` : '')
        + btn('controls', 'Controls', 'controls') + btn('settings', 'Settings', 'settings')
        + btn('mute', G.settings.muted ? 'Sound: off' : 'Sound: on', G.settings.muted ? 'muted' : 'speaker')
        + btn('save', 'Save', 'save')
        + (G.reportAvailable?.() ? btn('report', 'Report a bug', 'bug') : '')
        + btn('quit', 'Save & quit to title', 'home');
      G.menus.refreshHints();
    },
    back() { G.resume(); },
  };
  wire(el, {
    resume: () => G.resume(),
    nap: () => G.menus.push('nap'),
    board: () => G.menus.push('board'),
    map: () => G.menus.push('map'),
    roster: () => G.menus.push('roster'),
    photo: () => { G.menus.closeAll(); G.photo.request(); },   // photo mode (#9)
    album: () => G.menus.push('album'),
    controls: () => G.menus.push('controls'),
    settings: () => G.menus.push('settings'),
    mute: () => { G.toggleMute(); s.render(); s.el.querySelector('[data-act="mute"]').focus(); },
    save: (b) => { const mid = G.midScene?.(), ok = !mid && G.saveNow(); b.querySelector('span').textContent = ok ? 'Saved' : mid ? 'Not mid-scene' : 'Could not save'; },   // Fixes-1
    report: () => G.openReport(),
    quit: () => { if (!G.midScene?.()) G.saveNow(); G.quitToTitle(); },   // Fixes-1: mid-scene, the last autosave stands
  });
  return s;
}

// ------------------------------------------------------------------ settings
// guidance (ui/guide.js): Subtle shows the marker near the target or on "Where to?" and suggests something to do after a
// long idle; Normal always marks the target and suggests sooner; Off leaves only the goal card
const GUIDANCE = [['subtle', 'Subtle'], ['normal', 'Normal'], ['off', 'Off']];
const HINTS = [['auto', 'Auto'], ['always', 'Always'], ['off', 'Off']];   // Flight hint / scarf: the flight control hints (Auto: each drops out once learnt)
export function settingsScreen(G) {
  const el = overlay('settings', `
    <h2>Settings</h2>
    <div class="set"></div>
    <p class="muted gfxnow"></p>
    <p class="muted offline hidden"></p>
    <div class="row more" style="margin-top:10px"></div>
    ${hints([['uiLeft', '−'], ['uiRight', '+'], ['uiOk', 'Select'], ['uiBack', 'Back']])}`);
  const box = el.querySelector('.set');
  const more = el.querySelector('.more');
  const offline = el.querySelector('.offline');
  const sliders = [
    ['music', 'Music volume', 0, 1, 0.1, (v) => `${Math.round(v * 100)}%`],
    ['sfx', 'Effects volume', 0, 1, 0.1, (v) => `${Math.round(v * 100)}%`],
    ['sensitivity', 'Camera sensitivity', 0.3, 2.5, 0.1, (v) => `${v.toFixed(1)}×`],
  ];
  const toggles = [['muted', 'Mute'], ['invertY', 'Invert camera Y'], ['autoFollow', 'Flight camera auto-follow'], ['flockFlies', 'Flock flies with you'], ['hudMin', 'Tuck the HUD away'], ['vibration', 'Vibration'], ['showFps', 'Show FPS']];   // Land/perf: the frame-rate readout
  const render = () => {
    const S = G.settings;
    box.innerHTML = sliders.map(([k, label, lo, hi, , fmt]) => `<label>${label}</label><div class="slider"><div class="track focusable" tabindex="0" data-slider="${k}"><div class="fill" style="width:${((S[k] - lo) / (hi - lo)) * 100}%"></div></div><span class="val">${fmt(S[k])}</span></div>`).join('')
      + toggles.map(([k, label]) => `<label>${label}</label><button type="button" class="btn small" data-toggle="${k}">${S[k] ? 'On' : 'Off'}</button>`).join('')
      + `<label>Guidance</label><div class="choice">${GUIDANCE.map(([g, l]) => `<button type="button" class="btn small ${(S.guidance || 'subtle') === g ? 'on' : ''}" data-guide="${g}">${l}</button>`).join('')}</div>`
      + `<label>Control hints</label><div class="choice">${HINTS.map(([g, l]) => `<button type="button" class="btn small ${(S.controlHints || 'auto') === g ? 'on' : ''}" data-hints="${g}">${l}</button>`).join('')}</div>`   // Flight hint / scarf
      + `<label>Graphics</label><div class="choice">${['auto', 'low', 'medium', 'high'].map((g) => `<button type="button" class="btn small ${S.graphics === g ? 'on' : ''}" data-gfx="${g}">${g[0].toUpperCase() + g.slice(1)}</button>`).join('')}</div>`;
    // Land/perf: say what is running (Auto may have stepped down)
    el.querySelector('.gfxnow').textContent = `Running: ${G.preset?.label || ''}${G.presetAuto ? ' (Auto)' : ''}. Changing the graphics reloads the park (your progress is saved first).`;
    more.innerHTML = btn('back', 'Back', 'back', 'primary') + btn('credits', 'Credits', 'postcard') + (G.reportAvailable?.() ? btn('report', 'Report a bug', 'bug') : '');
    s.refreshOffline();
  };
  const nudge = (k, dir) => {
    const def = sliders.find((x) => x[0] === k);
    const [, , lo, hi, step] = def;
    G.settings[k] = Math.round(Math.min(hi, Math.max(lo, G.settings[k] + dir * step)) * 100) / 100;
    G.applySettings();
    render();
    box.querySelector(`[data-slider="${k}"]`).focus();
  };
  const s = {
    id: 'settings', el,
    open() { render(); },
    onLeft() { const k = document.activeElement?.dataset?.slider; if (k) { nudge(k, -1); return true; } return false; },
    onRight() { const k = document.activeElement?.dataset?.slider; if (k) { nudge(k, 1); return true; } return false; },
    back() { G.menus.pop(); },
    reopen() { render(); },
    refreshOffline() {
      const off = G.offlineStatus?.();
      offline.textContent = off ? `Offline play: ${off}` : '';
      offline.classList.toggle('hidden', !off);
    },
  };
  wire(el, { back: () => G.menus.pop(), credits: () => G.menus.push('credits'), report: () => G.openReport() });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle], [data-gfx], [data-slider], [data-guide], [data-hints]');
    if (!t) return;
    if (t.dataset.hints) {   // Flight hint / scarf: Control hints Auto / Always / Off
      G.settings.controlHints = t.dataset.hints;
      G.applySettings();
      render();
      box.querySelector(`[data-hints="${t.dataset.hints}"]`).focus();
      return;
    }
    if (t.dataset.guide) {   // guidance: Subtle / Normal / Off (saved with the other settings)
      G.settings.guidance = t.dataset.guide;
      G.applySettings();
      render();
      box.querySelector(`[data-guide="${t.dataset.guide}"]`).focus();
    } else if (t.dataset.toggle) {
      const k = t.dataset.toggle;
      G.settings[k] = !G.settings[k];
      G.applySettings();
      render();
      box.querySelector(`[data-toggle="${k}"]`).focus();
    } else if (t.dataset.gfx) {
      // Fixes-3 (B4): compare with what is really running (Auto stepped down, or a stored preset), not the setting alone
      const cur = G.presetAuto && !/forced/.test(G.presetReason || '') ? 'auto' : G.preset.id;
      if (cur === t.dataset.gfx && G.settings.graphics === t.dataset.gfx) return;
      G.settings.graphics = t.dataset.gfx;
      G.applySettings();
      G.setGraphics(t.dataset.gfx);
    } else if (t.dataset.slider) {
      const k = t.dataset.slider;
      const def = sliders.find((x) => x[0] === k);
      const r = t.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      G.settings[k] = Math.round((def[2] + f * (def[3] - def[2])) * 10) / 10;
      G.applySettings();
      render();
      box.querySelector(`[data-slider="${k}"]`).focus();
    }
  });
  el.addEventListener('mouseover', (e) => { const b = e.target.closest('button, [tabindex="0"]'); if (b && document.activeElement !== b) b.focus({ preventScroll: true }); });
  return s;
}

// ------------------------------------------------------------------ controls cards
const CARDS = [
  { title: 'Move and fly', rows: [['move', 'Waddle / steer'], ['look', 'Camera'], ['flap', 'Tap to hop; hold to take off and climb'], ['dive', 'Land / Dive: tap when low to land, hold to dive'], ['sprint', 'Waddle-sprint; boost in the air']] },
  { title: 'Peck and coo', rows: [['peck', 'Peck: talk, pick up, give, flip a sign'], ['coo', 'Coo: tap to gather the flock, hold to swarm'], ['drop', 'Drop what you carry'], ['nap', 'Nap (on a perch, when it shows)']] },
  { title: 'Calling allies', rows: [['wheel', 'Hold the Ally wheel, pick, release'], ['peck', 'Peck an ally who is here: Ask'], ['board', 'Scheme Board'], ['map', 'Map'], ['where', 'Where to? Shows where your goal is']] },
  { title: 'Driving', rows: [['move', 'Steer'], ['flap', 'Gas'], ['dive', 'Brake, reverse'], ['coo', 'Horn (Dump / Spray on the Zamboni)'], ['peck', 'Get out']] },
];
// Fixes-1: on touch the cards name the on-screen controls (the key list made no sense on a phone)
const TOUCH_CARDS = [
  { title: 'Move and fly', rows: [['Stick', 'Waddle / steer; push to the edge to sprint'], ['Drag', 'Camera: drag on the right half'], ['Flap', 'Hop, take off; hold to climb'], ['Land', 'Land / Dive: tap when low to land, hold to dive'], ['Double-tap Flap', 'Boost in the air']] },
  { title: 'Peck and coo', rows: [['Peck', 'Talk, pick up, give, flip a sign'], ['Coo', 'Tap to gather the flock, hold to swarm'], ['Hold Peck', 'Drop what you carry'], ['Peck', 'Nap (on a perch, when it shows)']] },
  { title: 'Calling allies', rows: [['{Gus}', 'Tap {his} picture (top left): the Ally wheel'], ['Tap', 'Tap an ally on the wheel: Call or Ask'], ['Peck', 'Peck an ally who is here: Ask'], ['Board', 'Board and Map: the top-right buttons'], ['Compass', 'Tap the compass: where to next']] },
  { title: 'Driving', rows: [['Stick', 'Steer'], ['Gas', 'Gas (the Flap button)'], ['Brake', 'Brake, reverse (the Land button)'], ['Horn', 'Horn; Dump / Spray on the Zamboni (Coo)'], ['Out', 'Get out (Peck)']] },
];
export function controlsScreen(G) {
  const el = overlay('controls', `<h2>Controls</h2><div class="cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px"></div><p class="muted pad-note hidden">Controllers work best in Chrome or Edge.</p><p class="muted report-note hidden">Ctrl+Shift+L: report a bug</p>${hints([['uiBack', 'Back']])}<div class="row" style="margin-top:8px">${btn('back', 'Back', 'back')}</div>`);
  const grid = el.querySelector('.cards');
  const s = {
    keepTop: true, id: 'controls', el,
    open() {
      const d = G.input.device, f = G.input.gamepad.family;
      const card = (c, rows) => `<div style="background:#fff;border-radius:12px;padding:10px 14px"><h3 style="margin-top:0">${c.title}</h3>${rows}</div>`;
      const row = (g, l) => `<div style="display:flex;gap:10px;align-items:center;margin:6px 0">${g}<span>${l}</span></div>`;
      if (d === 'touch') grid.innerHTML = TOUCH_CARDS.map((c) => card(c, c.rows.map(([t, l]) => row(`<span class="padpill">${t}</span>`, l)).join(''))).join('');
      else grid.innerHTML = CARDS.map((c) => `<div style="background:#fff;border-radius:12px;padding:10px 14px"><h3 style="margin-top:0">${c.title}</h3>${c.rows.map(([a, l]) => `<div style="display:flex;gap:10px;align-items:center;margin:6px 0">${glyph(a, d, f)}<span>${l}</span></div>`).join('')}</div>`).join('');
      el.querySelector('.pad-note').classList.toggle('hidden', !(G.input.gamepad.connected && !G.input.gamepad.standard));
      const create = { playstation: 'Create', nintendo: '\u2212' }[f] || 'View';
      el.querySelector('.report-note').textContent = d === 'gamepad' && G.input.gamepad.standard ? `Hold ${create}: report a bug` : 'Ctrl+Shift+L: report a bug';
      el.querySelector('.report-note').classList.toggle('hidden', !G.reportAvailable?.() || G.input.device === 'touch');
    },
    onDevice() { const c = el.querySelector('.card'), top = c?.scrollTop || 0; s.open(); if (c) c.scrollTop = top; },   // polish (P19): live
    back() { G.menus.pop(); },
  };
  wire(el, { back: () => G.menus.pop() });
  return s;
}

// ------------------------------------------------------------------ credits
export function creditsScreen(G) {
  const el = overlay('credits', `<h2>Credits</h2>
    <div class="credits-wrap"><div class="credits-body" tabindex="0">${creditsHtml()}</div><div class="more">Scroll for more</div></div>
    <div class="row" style="margin-top:12px">${btn('back', 'Back', 'back', 'primary')}</div>${hints([['uiDown', 'Scroll'], ['uiBack', 'Back']])}`);
  const body = el.querySelector('.credits-body');
  // polish (P19): a soft fade where the roll is cut off, and a "Scroll for more" cue until the end is reached
  const wrapEl = el.querySelector('.credits-wrap');
  const atEnds = () => { wrapEl.classList.toggle('top', body.scrollTop < 4); wrapEl.classList.toggle('end', body.scrollTop + body.clientHeight >= body.scrollHeight - 4); };
  body.addEventListener('scroll', atEnds);
  const s = {
    keepTop: true, id: 'credits', el,
    open() { body.scrollTop = 0; requestAnimationFrame(atEnds); },
    // the stick and arrows scroll the roll; Back is the only button
    handleInput(inp) {
      if (inp.pressed('uiUp') || inp.held('uiUp')) body.scrollTop -= inp.pressed('uiUp') ? 60 : 8;
      if (inp.pressed('uiDown') || inp.held('uiDown')) body.scrollTop += inp.pressed('uiDown') ? 60 : 8;
      return false;
    },
    preferredFocus: () => el.querySelector('[data-act="back"]'),
    back() { G.menus.pop(); },
  };
  wire(el, { back: () => G.menus.pop() });
  return s;
}

// ------------------------------------------------------------------ confirm
export function confirmScreen(G) {
  const el = overlay('confirm', `<h2></h2><p class="txt"></p><div class="row" style="margin-top:14px"></div>${hints()}`);
  let cfg = null;
  const s = {
    id: 'confirm', el,
    open(c) {
      cfg = c;
      el.querySelector('h2').textContent = c.title;
      el.querySelector('.txt').textContent = c.text || '';
      el.querySelector('.row').innerHTML = btn('no', c.no || 'Cancel', 'close', 'primary') + btn('yes', c.yes || 'OK', 'play');
    },
    back() { G.menus.pop(); cfg?.onNo?.(); },
  };
  wire(el, { yes: () => { const c = cfg; G.menus.pop(); c?.onYes?.(); }, no: () => s.back() });
  return s;
}

// ------------------------------------------------------------------ nap until…
export function napScreen(G) {
  const el = overlay('nap', `<h2>Nap until…</h2><p class="muted">Rangers fix any sign that isn't permanent while you sleep. Uneaten crumbs, slices on the ground and allies you called don't wait.</p><div class="list"></div>${hints()}`);
  const list = el.querySelector('.list');
  const s = {
    id: 'nap', el,
    open() {
      const cur = G.state.phase;
      // fun pass (P10): what a nap would cost right now, in numbers (the first time it matters)
      const flips = Object.values(G.signs.st || {}).filter((q) => q.flipped && !q.permanent).length, piles = G.food.piles?.length || 0;
      el.querySelector('p.muted').textContent = flips || piles ? `Nap? ${flips ? `Your ${flips} flipped sign${flips > 1 ? 's' : ''} will be fixed` : ''}${flips && piles ? ' and ' : ''}${piles ? `${piles} crumb pile${piles > 1 ? 's' : ''} will go` : ''}. Slices on the ground and allies you called don't wait either.` : 'Rangers fix any sign that isn\'t permanent while you sleep. Uneaten crumbs, slices on the ground and allies you called don\'t wait.';
      list.innerHTML = ['morning', 'afternoon', 'dusk', 'night'].filter((p) => p !== cur).map((p) => `<button type="button" class="btn" data-act="p" data-phase="${p}">${phaseIcon(p)}<span>${PHASE_LABEL[p]}</span></button>`).join('') + btn('cancel', 'Stay awake', 'close');
    },
    back() { G.menus.pop(); },
  };
  wire(el, { p: (b) => { G.menus.closeAll(); G.nap(b.dataset.phase); }, cancel: () => G.menus.pop() });
  return s;
}

// ------------------------------------------------------------------ the Nest
export function nestScreen(G) {
  const el = overlay('nest', `<h2>The Nest</h2><p class="muted where"></p><div class="list"></div>${hints()}`);
  const list = el.querySelector('.list');
  const s = {
    id: 'nest', el,
    open() { s.render(); },
    reopen() { s.render(); },
    render() {
      const st = G.state;
      el.querySelector('.where').textContent = G.nestName() + ' · a save point';
      const full = st.feathers >= 3, poor = st.crumbs < 15;
      list.innerHTML = `<button type="button" class="btn${full || poor ? ' dis' : ''}" data-act="feather">${icon('featherOn')}<span>Feather Up</span><span class="right">${full ? 'feathers full' : '15 crumbs'}</span></button>`
        + btn('save', 'Save', 'save')
        + `<button type="button" class="btn${G.napBlocked() ? ' dis' : ''}" data-act="nap">${icon('zzz')}<span>Nap until…</span></button>`
        + btn('scarf', (st.hats || []).length ? 'Scarf & hat' : 'Scarf', 'scarf')   // #57: the Santa hat
        + (st.doveLent && G.switchBlocked ? `<button type="button" class="btn" data-act="who">${icon('pigeon')}<span>Who's going out?</span><span class="right">${G.playerName()} is out</span></button>` : '')   // #59 (only once Dove is lent: a replay's menu presses never meet it)
        + btn('close', 'Back to the park', 'play');
      G.menus.refreshHints();
    },
    back() { G.menus.closeAll(); G.resume(); },
  };
  wire(el, {
    feather: () => { G.featherUp(); s.render(); },
    save: (b) => { const mid = G.midScene?.(), ok = !mid && G.saveNow(); b.querySelector('span').textContent = ok ? 'Saved' : mid ? 'Not mid-scene' : 'Could not save'; },   // Fixes-1
    nap: () => G.menus.push('nap'),
    scarf: () => G.menus.push('scarf'),
    who: () => G.menus.push('who'),
    close: () => s.back(),
  });
  return s;
}

// ------------------------------------------------------------------ #59: who's going out? (Gus or Dove)
export function whoScreen(G) {
  const el = overlay('who', `<h2>Who's going out?</h2><p class="muted">The other one waits here at the Nest. Whatever you carry is handed across, and called allies carry on.</p><div class="list"></div>${hints()}`);
  const list = el.querySelector('.list'), note = el.querySelector('p.muted');
  const s = {
    id: 'who', el,
    open() { s.render(); },
    reopen() { s.render(); },
    render() {
      const st = G.state, why = G.switchBlocked();
      note.textContent = why ? `${why}: you can swap birds at a Nest when nothing else is going on.` : 'The other one waits here at the Nest. Whatever you carry is handed across, and called allies carry on.';
      list.innerHTML = ['gus', 'dove'].map((id) => {
        const out = st.player === id, pic = out ? G.gusPortrait() : (G.birdPortrait?.(id) || id);
        return `<button type="button" class="btn${out ? ' primary' : why ? ' dis' : ''}" data-act="go" data-id="${id}"><img src="assets/portraits/${pic}.webp" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover"><span>${G.playerName(id)}</span><span class="right">${out ? 'Out now' : 'Waiting at the Nest'}</span></button>`;
      }).join('') + btn('back', 'Back', 'back');
    },
    back() { G.menus.pop(); },
  };
  wire(el, {
    go: (b) => { if (b.dataset.id === G.state.player) { G.menus.pop(); return; } if (G.switchBird(b.dataset.id)) G.menus.pop(); else s.render(); },
    back: () => G.menus.pop(),
  });
  return s;
}

// ------------------------------------------------------------------ scarf wardrobe (Ledger's Scarf Stash)
export const SCARVES = [
  { id: 'slice-orange', name: 'Slice orange', how: 'Your own' },
  { id: 'taxi-checker', name: 'Taxi checker', how: 'Ledger sells it (falafel)' },
  { id: 'subway-blue', name: 'Deep subway blue', how: 'Ledger sells it (falafel)' },
  { id: 'maple-stripes', name: 'Autumn maple stripes', how: 'Ledger sells it (falafel)' },
  { id: 'ramble-cable', name: 'Ramble-green cable knit', how: 'Ledger sells it (falafel)' },
  { id: 'cream-mohair', name: 'Fluffy cream mohair', how: 'Ledger sells it (falafel)' },
  { id: 'rainbow-stripe', name: "The Choir's rainbow stripe", how: 'A gift when the Choir joins' },
  { id: 'racing-red', name: "Ringo's racing red", how: 'After the Rink Job' },
  { id: 'wedding-white', name: "Dove's wedding white", how: 'After the Wedding' },
  { id: 'bread-print', name: 'Bread-print (the FEED THE BIRDS scarf)', how: 'All 30 signs PERMANENT' },
  { id: 'everything-bagel', name: 'Everything bagel', how: "Mama Mask's thank-you" },   // #44: The Jumbo Order
];
// #59: the birds' own scarves (not Ledger's: the Completionist counts SCARVES). Dove's is the cream mohair knit, tinted
// rose (tex + tint: main.js G.scarfLook). It's in the wardrobe once she's lent, for either bird.
export const BIRD_SCARVES = [
  { id: 'rose-mohair', name: "Dove's rose mohair", how: "Dove's own", tex: 'cream-mohair', tint: [1.0, 0.5, 0.62] },
];
export function scarfScreen(G) {
  // #57, #70: the hat row (data/hats.js)
  const el = overlay('scarf', `<h2>Scarf</h2><p class="muted sub">Ledger's Scarf Stash. Pick one and {Gus} swaps it with a twirl.</p><div class="hats" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin-bottom:10px"></div><div class="list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px"></div><div class="row" style="margin-top:10px">${btn('back', 'Back', 'back')}</div>${hints()}`);
  const list = el.querySelector('.list'), hats = el.querySelector('.hats'), h2 = el.querySelector('h2');
  const s = {
    id: 'scarf', el,
    open() {
      const st = G.state;
      // the hats he has, and the one the statues wear this month (a replay's menu presses never meet the row)
      const has = (h) => (st.hats || []).includes(h.id), own = HATS.some(has);
      const show = HATS.filter((h) => has(h) || (G.santa?.offer === h && !G.santa.scripted));
      h2.textContent = own ? 'Scarf & hat' : 'Scarf';
      el.querySelector('.sub').textContent = `Ledger's Scarf Stash. Pick one and ${G.playerName()} swaps it with a twirl.`;   // #59
      hats.style.display = show.length ? 'grid' : 'none';
      hats.innerHTML = show.map((h) => `<button type="button" class="btn small${has(h) ? '' : ' dis'}${st.hat === h.id ? ' primary' : ''}" data-act="hat" data-id="${h.id}"><img src="${h.knit ? G.crossover?.hatThumb(h.kind) : `assets/textures/hat-${h.id}.jpg`}" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover"><span><span style="display:block">${h.name}</span><small style="display:block;opacity:.75">${has(h) ? (st.hat === h.id ? `Wearing (${h.brings})` : h.knit ? 'Knit in Knit Knack' : 'Owned') : h.how}</small></span></button>`).join('')
        + (own ? `<button type="button" class="btn small${st.hat ? '' : ' primary'}" data-act="hat" data-id=""><span><span style="display:block">No hat</span><small style="display:block;opacity:.75">${st.hat ? `Take it off (${HAT[st.hat]?.off || ''})` : 'Wearing'}</small></span></button>` : '');
      list.innerHTML = SCARVES.map((sc) => {
        const own = st.scarves.includes(sc.id);
        return `<button type="button" class="btn small${own ? '' : ' dis'}${st.scarf === sc.id ? ' primary' : ''}" data-act="pick" data-id="${sc.id}"><img src="assets/textures/scarf-${sc.id}.jpg" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover"><span><span style="display:block">${sc.name}</span><small style="display:block;opacity:.75">${own ? (st.scarf === sc.id ? 'Wearing' : 'Owned') : sc.how}</small></span></button>`;
      }).join('')
        // #58: the scarf knitted for Gus in Knit Knack (systems/crossover.js), when this save has one
        // #59: the birds' own scarves (Dove's rose mohair, once she's lent: the cream mohair thumbnail, tinted)
        + (st.doveLent ? BIRD_SCARVES.map((sc) => `<button type="button" class="btn small${st.scarf === sc.id ? ' primary' : ''}" data-act="pick" data-id="${sc.id}"><span style="display:inline-block;flex:none;width:34px;height:34px;border-radius:8px;background:url(assets/textures/scarf-${sc.tex}.jpg) center/cover,rgb(${sc.tint.map((v) => Math.round(Math.min(1, v) * 255)).join(',')});background-blend-mode:multiply"></span><span><span style="display:block">${sc.name}</span><small style="display:block;opacity:.75">${st.scarf === sc.id ? 'Wearing' : sc.how}</small></span></button>`).join('') : '')
        // #58: the scarf knitted for Gus in Knit Knack (systems/crossover.js), when this save has one (#59: either bird can wear it)
        + (G.crossover?.scarf && !G.crossover.scripted ? `<button type="button" class="btn small${st.scarf === 'knit-knack' ? ' primary' : ''}" data-act="pick" data-id="knit-knack"><img src="${G.crossover.thumbUrl()}" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover"><span><span style="display:block">Hand-knit in Knit Knack</span><small style="display:block;opacity:.75">${st.scarf === 'knit-knack' ? 'Wearing' : 'Owned'}</small></span></button>` : '');
    },
    back() { G.menus.pop(); },
  };
  wire(el, { pick: (b) => { G.setScarf(b.dataset.id); s.open(); }, hat: (b) => { G.santa?.wear(b.dataset.id || null); G.autosave('hat'); s.open(); }, back: () => G.menus.pop() });
  return s;
}

// ------------------------------------------------------------------ the grates (rats' fast travel)
export function grateScreen(G) {
  const el = overlay('grates', `<h2>Grate travel</h2><p class="muted">Express punches your ticket. Whatever you carry comes too.</p><div class="list"></div>${hints()}`);
  const list = el.querySelector('.list');
  let from = null;
  const s = {
    id: 'grates', el,
    open(id) {
      from = id;
      list.innerHTML = GRATES.filter((g) => g.id !== id).map((g) => {
        const why = G.grateBlocked(g.id);
        return `<button type="button" class="btn${why ? ' dis' : ''}" data-act="go" data-id="${g.id}">${icon('grate')}<span>${g.name}</span>${why ? `<span class="right">${why}</span>` : ''}</button>`;
      }).join('') + btn('cancel', 'Stay here', 'close');
    },
    back() { G.menus.closeAll(); G.resume(); },
  };
  wire(el, { go: (b) => { G.menus.closeAll(); G.grateTravel(from, b.dataset.id); }, cancel: () => s.back() });
  return s;
}
