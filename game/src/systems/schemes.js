// The scheme engine: reads src/data/schemes.js (the same data the Board, the
// compass, the nudges, the Elders, the save and tools/check-schemes.mjs read).
//
//   open schemes   every scheme whose opensWhen holds and that isn't done
//   steps          each scheme's current step completes when its `on` event (or
//                  condition) happens while its needs hold (or one alternative's)
//   does           setFlags, give, take, and an optional script (a cutscene;
//                  the step completes when the script calls done())
//   lanes          a thread's lane appears on the Board (and its meter on the HUD)
//                  when its first card opens, with a 5 s antagonist intro
//   hints          card (goal + obstacle) → after ~3 min on a step, a regular's
//                  nudge → on request, the Elders' answer (once the turtles join)
// Thread meters are computed from state (gamestate.derived).

import { SCHEMES, SCHEME } from '../data/schemes.js';
import { THREAD } from '../data/threads.js';
import { CREW, CHARACTERS, phaseList, PHASE_LABEL, awakeReason, HAULERS } from '../data/crews.js';
import { PLACES, SIGNS, CLUES, TRADES, SLICE } from '../world/layout.js';
import { derived } from '../state/gamestate.js';
import { FEUDS } from '../data/crews.js';
import { ITEM_SOURCES, KEEP } from '../data/item-sources.js';   // fix-23
import { theItem } from './items.js';   // fix-40

const NUDGE_AFTER = 180;   // game seconds on one step
// Fun pass (P7): the nudge clock counts time spent stuck, not time flying about: only within NEAR m of one of the step's
// places (or its targets), and a failure (a cling, a shoo, a cold slice, a wrong-place Call, a lost race or fight) brings
// the nudge to at most AFTER_FAIL seconds away.
const NEAR = 80, AFTER_FAIL = 60;
// #42: an item put down within BESIDE m of the step's target keeps the compass on the target
const BESIDE = 3;
// #42 review: a cold slice lying about, where a hot one is wanted, ranks as this many metres further than it is (griddle trip)
const COLD_EXTRA = 150;
/** Does this item id fit what a step wants (needsReason's rule: any slice will do where a plain one is wanted)? */
const fitsWant = (want, id) => !!id && (id === want || (want === 'slice' && id.startsWith('slice')));

export class SchemeEngine {
  constructor(G) {
    this.G = G;
    this.scripts = {};       // name → (ctx, done) => void
    this.busy = new Set();   // schemes whose step script is running
    this.pollT = 0;
    this.stepTime = {};      // scheme → game seconds on its current step
    this.lastOpen = [];
    G.bus.on('*', (type, e) => this.onEvent(type, e));
    G.bus.on('fail', () => this.failed());
    G.bus.on('refused', () => this.failed());
    G.bus.on('raceEnd', (t, e) => { if (!e.won) this.failed(); });
  }

  /** Fun pass (P1, P7): which nudges have been shown ('scheme.sN' → true). In the save, so the Board's ally names stay
   *  revealed after a load. */
  get nudged() { return this.st.nudged || (this.st.nudged = {}); }
  set nudged(v) { /* (applyState / reseed used to clear a runtime map here: the map now lives in the loaded state) */ }

  /** Fun pass (P7): something the player tried on the tracked step didn't work: its nudge comes within a minute. */
  failed(id = this.st.tracked) {
    if (!id || !this.isOpen(id)) return;
    this.stepTime[id] = Math.max(this.stepTime[id] || 0, NUDGE_AFTER - AFTER_FAIL);
  }

  /** Fun pass (P7): is Gus near enough to the tracked step's places (needs and alternatives) or targets to be working on it? */
  nearStep(id) {
    const step = this.step(id);
    if (!step) return false;
    const pts = [];
    for (const n of [step.needs, ...(step.alts || []).map((a) => a.needs)]) if (n?.place && PLACES[n.place]) pts.push({ ...PLACES[n.place] });
    const tg = step.target || {};
    for (const sid of tg.signs || (tg.sign ? [tg.sign] : [])) { const s = SIGNS.find((q) => q.id === sid); if (s) pts.push({ x: s.x, z: s.z, r: 0 }); }
    if (tg.who) { const c = this.G.chars?.find(tg.who); if (c) pts.push({ x: c.x, z: c.z, r: 0 }); }
    if (tg.at) pts.push({ x: tg.at.x, z: tg.at.z, r: 0 });
    if (!pts.length) return true;
    const g = this.G.gus.position;
    return pts.some((p) => Math.hypot(g.x - p.x, g.z - p.z) <= (p.r || 0) + NEAR);
  }

  registerScript(name, fn) { this.scripts[name] = fn; }

  get st() { return this.G.state; }
  flag(f) { return !!this.st.flags[f]; }
  done(id) { return this.flag(id); }
  stepIndex(id) { return this.st.steps[id] ?? 0; }
  step(id) { const s = SCHEME[id]; return s ? s.steps[this.stepIndex(id)] || null : null; }

  opensWhen(s) {
    const w = s.opensWhen || {};
    const st = this.st;
    if (w.flags && !w.flags.every((f) => this.flag(f))) return false;
    if (w.anyOf && !w.anyOf.every((group) => group.some((f) => this.flag(f)))) return false;
    if (w.atLeast && w.atLeast.of.filter((f) => this.flag(f)).length < w.atLeast.n) return false;
    if (w.crews != null && st.crews.length < w.crews) return false;
    if (w.parts != null && st.parts.length < w.parts) return false;
    if (w.flock != null && derived(st).flock < w.flock) return false;
    return true;
  }

  visible(s) { return s.id !== 'prologue' || this.flag('prologue.card') || this.flag('prologue'); }
  isOpen(id) { const s = SCHEME[id]; return !!s && !this.done(id) && this.opensWhen(s); }
  /** Open schemes the player can see (the Board, the HUD). */
  openList() { return SCHEMES.filter((s) => !this.done(s.id) && this.opensWhen(s) && this.visible(s)).map((s) => s.id); }
  /** Open schemes the engine runs (the Prologue's first step runs before its card shows). */
  activeList() { return SCHEMES.filter((s) => !this.done(s.id) && this.opensWhen(s)).map((s) => s.id); }
  doneList() { return SCHEMES.filter((s) => this.done(s.id)).map((s) => s.id); }

  // ------------------------------------------------------------ needs
  /** Why a step's needs don't hold right now (a short reason), or null. */
  needsReason(needs = {}, ctx = {}) {
    const G = this.G, st = this.st;
    if (needs.phase && !phaseList(needs.phase).includes(st.phase)) return 'Nap until ' + PHASE_LABEL[phaseList(needs.phase)[0]];
    if (needs.flags && !needs.flags.every((f) => this.flag(f))) return 'Not yet';
    if (needs.gear && !st.gear.includes(needs.gear)) return 'Needs the ' + needs.gear;
    if (needs.crumbs && st.crumbs < needs.crumbs) return `Needs ${needs.crumbs} crumbs`;
    if (needs.flock && derived(st).flock < needs.flock) return `Flock ${needs.flock} needed: you have ${derived(st).flock}`;
    if (needs.dove && !st.crews.includes('swells') && !st.doveLent) return 'Needs Dove in your flock';   // #59: or lent to you (out flying, or waiting at a Nest)
    if (needs.item) {
      const c = st.carried;
      const want = needs.item;
      const ok = c && (c.id === want || (want === 'slice' && c.id.startsWith('slice')));
      if (!ok && !ctx.ignoreItem) return 'Needs ' + want;
      if (ok && needs.hot && !G.items.isHot(c)) return "It's COLD.";
    }
    if (needs.signs && !needs.signs.every((id) => G.signs.live(id))) return 'Not all live';
    if (needs.human && G.humans.isOut && !G.humans.isOut(needs.human)) return 'Not around right now';
    if (needs.place && !ctx.anywhere && !this.atPlace(needs.place)) return 'Somewhere else';
    return null;
  }

  atPlace(placeId, p = this.G.gus.position) {
    const pl = PLACES[placeId];
    if (!pl) return true;
    return Math.hypot(p.x - pl.x, p.z - pl.z) <= pl.r + 6;
  }

  // ------------------------------------------------------------ events
  matches(on, type, e) {
    if (!on || on.type !== type) return false;
    switch (type) {
      case 'flip': return !on.sign || on.sign === e.sign;
      case 'talk': return on.who === e.who;
      case 'give': return (on.item === e.item || (on.item === 'slice' && e.item?.startsWith('slice'))) && on.to === e.to && (!on.hot || e.hot);
      case 'pickup': return on.item === e.item || (on.item === 'slice' && e.item?.startsWith('slice') && on.item !== 'slice-anchovy');
      case 'ask': return this.allyFits(on.ally, e.ally) && (!on.place || this.atPlace(on.place, e)) && (!on.clue || on.clue === e.clue);
      case 'talent': return (!on.clue || on.clue === e.clue) && (!on.ally || this.allyFits(on.ally, e.ally)) && (!on.talent || on.talent === e.talent) && (!on.place || this.atPlace(on.place, e));
      case 'haul': return (!on.item || on.item === e.item) && (!on.ally || this.allyFits(on.ally, e.ally));
      case 'trade': return on.id === e.id;
      case 'fed': return !on.sign || on.sign === e.sign;
      case 'boxOpened': return !on.place || this.atPlace(on.place, e);
      case 'coo': return (!on.hold || e.hold) && (!on.place || this.atPlace(on.place));
      case 'peck': return on.target === e.target;
      case 'drop': return on.item === e.item && (!on.place || this.atPlace(on.place, e));
      default: return false;
    }
  }

  /** Does the ally who acted fit the step's ally? 'haul' (any hauler), 'haul-road' (horses only by a road), 'haul-water' (fliers). */
  allyFits(want, got) {
    if (!want || want === got) return true;
    if (!want.startsWith?.('haul')) return false;
    return HAULERS.some((h) => h.crew === got && (want !== 'haul-water' || h.flier));
  }

  /** A counted event (three slices for Big Sal, two pipes): true once the count is reached. */
  #counted(id, idx, on) {
    if (!on.count || on.count <= 1) return true;
    const k = `${id}.s${idx + 1}`;
    const c = this.st.counts || (this.st.counts = {});
    c[k] = (c[k] || 0) + 1;
    if (c[k] < on.count) { this.G.toast(`${c[k]} of ${on.count}`); return false; }
    return true;
  }

  onEvent(type, e) {
    if (type === 'tick') return;
    if (type === 'pickup') this.#noteHad();   // #42 (before the step it may complete moves on)
    for (const id of this.activeList()) {
      if (this.busy.has(id)) continue;
      const step = this.step(id);
      if (!step) continue;
      const opts = step.alts ? step.alts.map((a, i) => ({ ...a, i })) : [{ needs: step.needs, on: step.on, does: step.does, reachNeeds: step.reachNeeds, i: -1 }];
      for (const o of opts) {
        if (!this.matches(o.on, type, e)) continue;
        if (this.needsReason(o.needs, { anywhere: true, ignoreItem: type === 'give' || type === 'drop' || type === 'pickup' || type === 'trade' || type === 'talent' || type === 'haul' })) continue;
        if (!this.#counted(id, this.stepIndex(id), o.on)) { e.counted = true; break; }
        this.complete(id, o);
        e.completed = true;
        break;
      }
    }
  }

  /** Conditions that are states, not events: signs live at once, flags a script set, places reached, auto steps. */
  #poll() {
    for (const id of this.activeList()) {
      if (this.busy.has(id)) continue;
      const step = this.step(id);
      if (!step) continue;
      const opts = step.alts ? step.alts.map((a, i) => ({ ...a, i })) : [{ needs: step.needs, on: step.on, does: step.does, reachNeeds: step.reachNeeds, i: -1 }];
      for (const o of opts) {
        const on = o.on || {};
        let hit = false;
        if (on.type === 'signsLive') hit = on.signs.every((s) => this.G.signs.live(s)) && !this.needsReason({ ...o.needs, signs: null, place: null });
        else if (on.type === 'flag') hit = this.flag(on.flag);
        else if (on.type === 'auto') hit = !this.needsReason(o.needs || {}, { anywhere: true });
        else if (on.type === 'reach') hit = this.atPlace(on.place) && (!on.vehicle || this.G.vehicles.driving?.id === on.vehicle) && !this.needsReason({ ...o.needs, ...(o.reachNeeds || {}), place: null });
        if (hit) { this.complete(id, o); break; }
      }
    }
  }

  complete(id, opt) {
    const G = this.G, s = SCHEME[id];
    const idx = this.stepIndex(id);
    const step = s.steps[idx];
    const does = { ...(step.does || {}), ...(opt?.does || {}) };
    const finish = () => {
      this.busy.delete(id);
      this.#apply(does);
      G.state.flags[`${id}.s${idx + 1}`] = true;
      G.state.steps[id] = idx + 1;
      this.stepTime[id] = 0;
      // Fixes-3 (R10): the scheme the player is working on is the one the HUD follows: its first step done, it's tracked
      (G.state.progressAt ||= {})[id] = G.state.time;
      if (idx === 0 && idx + 1 < s.steps.length && this.visible(s)) G.state.tracked = id;
      if (idx + 1 >= s.steps.length) this.#finishScheme(s);
      else { G.audio.play('scheme-step-chime'); if (id !== 'prologue') G.toast(`${s.title}: step ${idx + 1} of ${s.steps.length} done`); }
      G.bus.emit('step', { scheme: id, step: idx + 1 });
      G.autosave('step');
      this.refreshLanes();
    };
    if (does.script) {
      const fn = this.scripts[does.script];
      // abort(): the script gave up (Ruffled, fled the fight); the step stays where it was and can start again
      if (fn) { this.busy.add(id); fn({ scheme: id, step: idx, opt, abort: () => this.busy.delete(id) }, finish); return; }
      console.info('scheme script not built yet (milestone 3):', does.script);
    }
    finish();
  }

  #apply(does) {
    const G = this.G, st = this.st;
    for (const f of does.setFlags || []) st.flags[f] = true;
    const t = does.take || {};
    if (t.crumbs) st.crumbs = Math.max(0, st.crumbs - t.crumbs);
    if (t.item && st.carried?.id === t.item) G.items.take();
    const g = does.give || {};
    if (g.item) G.items.give(g.item);
    if (g.gear && !st.gear.includes(g.gear)) st.gear.push(g.gear);
    if (g.deal) st.deals += g.deal;
  }

  #finishScheme(s) {
    const G = this.G, st = this.st, g = s.gives || {};
    st.flags[s.id] = true;
    for (const f of g.setFlags || []) st.flags[f] = true;
    if (g.crew && !st.crews.includes(g.crew)) {
      st.crews.push(g.crew);
      if (g.flock) { st.flockFrom[g.crew] = g.flock; G.flock?.setRoster(st.flockFrom); }
      if (g.talent && !st.talents.includes(g.talent)) st.talents.push(g.talent);
      const c = CREW[g.crew];
      G.audio.play('crew-joined-jingle');
      G.polaroid?.({ title: '+1 CREW', name: c.name, portrait: c.boss });
      G.crowds?.setFriendly(g.crew, true);
      const boss = CHARACTERS[c.boss];
      if (boss?.voice) G.later(0.6, () => { if (!G.audio.playedRecently(boss.voice + '-join', 90)) G.audio.voice(boss.voice + '-join'); });   // #43: not again if the join scene's line just said it
    }
    if (g.part && !st.parts.includes(g.part)) { st.parts.push(g.part); G.audio.play('part-fanfare'); }   // polish (P3): no bare "+ PART" toast: the Workshop cutaway's polaroid and note say which part
    if (g.gear && !st.gear.includes(g.gear)) st.gear.push(g.gear);
    if (g.line && !st.lines.includes(g.line)) { st.lines.push(g.line); G.toast(`Slice Lines ${st.lines.length}/3`); G.audio.synth('meterTick'); }
    if (g.truce && !st.truces.includes(g.truce)) { st.truces.push(g.truce); G.toast(`Truces ${st.truces.length}/${THREAD.feuds.meter.max}`); G.audio.synth('meterTick'); }
    if (g.deal) st.deals += g.deal;
    if (g.scarf && !st.scarves.includes(g.scarf)) st.scarves.push(g.scarf);
    G.bus.emit('schemeDone', { scheme: s.id });
    // Fixes-3 (R10): finishing the tracked scheme tracks the open one most recently moved on (else the first open)
    if (st.tracked === s.id) {
      const at = st.progressAt || {}, open = this.openList();
      st.tracked = [...open].sort((a, b) => (at[b] ?? -1) - (at[a] ?? -1))[0] || null;
    }
  }

  // ------------------------------------------------------------ Fixes-3 (bughunter-2 B1, B5): repairs on Continue
  /** A step whose trigger is already spent but which isn't done can never complete. Saves made by the old autosave
   *  right after a give / talent / trade / haul (while the step's scene was still playing) are exactly that: the item or
   *  clue gone, the step not done. Autosaves now wait for the scene (main.js G.autosave), so this is the backstop for
   *  saves made before that, and for anything that slips through. It gives the trigger back:
   *    talent   the clue is re-armed (its `clue.<id>` flag and the flags it set that would hide it are cleared)
   *    trade    the trade is re-armed, the item it took is handed back, Vesper's fee refunded
   *    haul     a parked huge item can be hauled again; a counted haul/give that reached its count is set one short
   *    pickup   an item already in Gus's beak is put down at his feet (picking it up fires the step)
   *    give     (old saves only: they carry no saveRev) a scripted give whose item is neither carried nor lying in the
   *             park hands the item back (hot, if it's a slice)
   *  A scheme left on a step index past its last step (old part-power step-4 saves) is finished now. Returns notes. */
  repairSpent({ old = false } = {}) {
    const G = this.G, st = this.st, notes = [];
    const fits = (want, id) => !!id && (want === id || (want === 'slice' && id.startsWith('slice') && id !== 'slice-anchovy'));
    const inWorld = (want) => G.items.world.some((w) => fits(want, w.id));
    const carrying = (want) => fits(want, st.carried?.id);
    const handBack = (item) => {
      if (carrying(item) || inWorld(item)) return;
      if (!st.carried) G.items.give(item);
      else { const p = G.gus.position; G.items.spawn(item, p.x + 0.6, p.z + 0.4, { born: item.startsWith('slice') ? st.time : null }); }
    };
    for (const s of SCHEMES) {
      if (this.done(s.id) || !this.opensWhen(s)) continue;
      const idx = this.stepIndex(s.id);
      if (idx >= s.steps.length) { this.#finishScheme(s); notes.push(`${s.id}: finished (step ${idx + 1} of ${s.steps.length})`); continue; }
      const step = s.steps[idx];
      for (const o of step.alts || [step]) {
        const on = o.on || {}, does = { ...(step.does || {}), ...(o.does || {}) };
        const k = `${s.id}.s${idx + 1}`;
        if (on.type === 'talent' && on.clue) {
          const def = CLUES.find((c) => c.id === on.clue);
          if (!def) continue;
          const used = def.perPhase ? st.phaseUsed?.[def.id] : st.flags[`clue.${def.id}`];
          if (!used) continue;
          if (def.perPhase) delete st.phaseUsed[def.id]; else delete st.flags[`clue.${def.id}`];
          for (const f of def.does?.flags || []) if (def.active?.not?.includes(f)) delete st.flags[f];
          // the item it brought up (if it is lying about, not carried) goes back where it came from
          const it = def.does?.item && G.items.world.filter((w) => w.id === def.does.item).pop();
          if (it && !carrying(def.does.item)) G.items.remove(it);
          notes.push(`${k}: clue ${def.id} re-armed`);
        } else if (on.type === 'trade') {
          const def = TRADES.find((t) => t.id === on.id);
          if (!def || !st.flags[`trade.${def.id}`]) continue;
          delete st.flags[`trade.${def.id}`];
          handBack(def.wants);
          st.crumbs += def.crumbs || 0;
          notes.push(`${k}: trade ${def.id} re-armed`);
        } else if (on.type === 'haul' && on.item) {
          if (on.count > 1 && (st.counts?.[k] || 0) >= on.count) { st.counts[k] = on.count - 1; notes.push(`${k}: haul count set to ${on.count - 1}`); }
          for (const w of G.items.world) if (w.id === on.item && w.parked) {
            w.parked = false;
            const sv = st.items.find((q) => q.uid === w.uid); if (sv) sv.parked = false;
            notes.push(`${k}: ${on.item} can be hauled again`);
          }
        } else if (on.type === 'pickup' && on.item && carrying(on.item)) {
          G.items.drop();
          notes.push(`${k}: ${on.item} put down (pick it up again)`);
        } else if (on.type === 'give' && on.item) {
          if (on.count > 1 && (st.counts?.[k] || 0) >= on.count) { st.counts[k] = on.count - 1; handBack(on.item); notes.push(`${k}: give count set to ${on.count - 1}, item handed back`); }
          // (the old autosave was made the moment the item changed hands: Gus stands right by whoever took it)
          else if (old && does.script && !carrying(on.item) && !inWorld(on.item) && this.#byTaker(on.to)) { handBack(on.item); notes.push(`${k}: ${on.item} handed back (old save)`); }
        }
      }
    }
    this.#keep(0, notes);   // fix-23: a one-time item lost in an old save (den-ducks step 3 with no peas, …) is put back
    if (notes.length) { G.clues?.refresh(); this.refreshLanes(); }
    return notes;
  }
  // ------------------------------------------------------------ fix-23: the item keeper
  /** The ITEM_SOURCES rule for this item on its scheme's current step (and its flag set), or null. */
  keeperRule(item) {
    return ITEM_SOURCES.find((r) => r.item === item && this.isOpen(r.scheme) && !this.busy.has(r.scheme) && r.steps.includes(this.stepIndex(r.scheme) + 1) && (!r.flag || this.flag(r.flag))) || null;
  }
  /** Where a rule's item comes back to (on dry ground for a source out on the water). */
  keeperSpot(r) {
    // fix-40 review: cached (the world doesn't move; the keeper asks every half second, and dryNear now searches standable ground)
    const memo = this.keeperSpots || (this.keeperSpots = new Map());
    if (!memo.has(r)) memo.set(r, r.dry ? this.G.dryNear(r.at.x, r.at.z) : r.at);
    const at = memo.get(r);
    return { x: at.x, z: at.z, label: r.label };
  }
  /** fix-23: a one-time quest item that's nowhere (lost in water, eaten, taken by Ruffled) is put back at its source; one
   *  left lying out of reach (in water) or with Gus far away for KEEP.awaySecs floats back too. A toast names the place.
   *  notes (repairSpent on Continue): only the missing ones, listed. */
  #keep(dt, notes = null) {
    const G = this.G, st = this.st, g = G.gus.position;
    if (this.keepFor !== st) { this.keepFor = st; this.keepAway = {}; this.keepMissing = {}; }   // (a load or New Game starts clean)
    for (const r of ITEM_SOURCES) {
      if (r !== this.keeperRule(r.item)) continue;
      const k = r.scheme + ':' + r.item;
      if (st.carried?.id === r.item) { this.keepAway[k] = 0; this.keepMissing[k] = 0; continue; }
      const it = G.items.world.find((w) => w.id === r.item);
      const name = theItem(G.items.def(r.item).name, true);
      if (!it) {
        // an ally is bringing it back (a duck's dive, a squirrel's dig): not missing, for up to 30 s (a fetch cut off is still covered)
        const f = G.clues?.fetching?.get(r.item);
        if (f != null && G.state.time - f < 30) { this.keepMissing[k] = 0; continue; }
        // (a beat's grace: a scene or clue may be about to put it down)
        if (!notes && (this.keepMissing[k] = (this.keepMissing[k] || 0) + dt) < 1.5) continue;
        this.keepMissing[k] = 0;
        const at = this.keeperSpot(r);
        G.items.spawn(r.item, at.x, at.z, { origin: { x: at.x, z: at.z } });
        if (notes) notes.push(`${r.scheme}: ${r.item} put back at ${r.label}`);
        else G.toast(`${name} ${['peas', 'spectacles'].includes(r.item) ? 'are' : 'is'} back at ${r.label}.`, { seconds: 4.5 });
        continue;
      }
      this.keepMissing[k] = 0;
      if (notes) continue;
      const at = this.keeperSpot(r);
      if (Math.hypot(it.x - at.x, it.z - at.z) < 3) { this.keepAway[k] = 0; continue; }
      const wet = G.wetAt(it.x, it.z, it.y) && G.items.def(r.item).cls !== 'huge';   // (by its height: a bridge deck is dry)
      // (review: no far timer while it lies where the step needs it: the step's place, or by whoever it's for)
      const far = Math.hypot(g.x - it.x, g.z - it.z) > KEEP.awayR && !this.#parked(r.scheme, it);
      this.keepAway[k] = far ? (this.keepAway[k] || 0) + dt : 0;
      if (wet || this.keepAway[k] > KEEP.awaySecs) {
        this.keepAway[k] = 0;
        G.items.remove(it);
        G.items.spawn(r.item, at.x, at.z, { origin: { x: at.x, z: at.z } });
        G.toast(`${name} floated back to ${r.label}.`, { seconds: 4.5 });
      }
    }
  }

  /** fix-23 review: is this item lying where its scheme's current step uses it (needs/on place, or within 8 m of a give's taker)? */
  #parked(id, it) {
    const step = this.step(id);
    if (!step) return false;
    for (const o of [step, ...(step.alts || [])]) {
      for (const pl of [o.needs?.place, o.on?.place]) if (pl && PLACES[pl] && this.atPlace(pl, it)) return true;
      if (o.on?.type === 'give' && o.on.to) { const c = this.G.chars?.find(o.on.to); if (c && Math.hypot(c.x - it.x, c.z - it.z) < 8) return true; }
    }
    return false;
  }

  /** Is Gus within 5 m of this taker (a character id, or a human role)? */
  #byTaker(to) {
    const G = this.G, p = G.gus.position;
    const c = G.chars?.find(to);
    const a = c ? null : G.humans.agents.find((h) => h.role === to && h.out);
    const t = c || a;
    return !!t && Math.hypot(t.x - p.x, t.z - p.z) < 5;
  }

  // ------------------------------------------------------------ lanes, nudges, the fixed update
  refreshLanes() {
    const G = this.G, st = this.st;
    for (const id of [...this.openList(), ...this.doneList()]) {
      const t = SCHEME[id].thread;
      if (!t || st.lanes.includes(t)) continue;
      st.lanes.push(t);
      G.bus.emit('lane', { thread: t });
      const th = THREAD[t];
      if (G.cutscene?.name !== 'prologue-end') G.toast(`New on your Scheme Board: ${th.name}`, { kind: 'stamp', seconds: 5 });
      G.laneIntro?.(t);
    }
    if (!st.tracked || this.done(st.tracked) || !this.isOpen(st.tracked)) st.tracked = this.openList()[0] || null;
  }

  update(dt) {
    const G = this.G;
    this.pollT += dt;
    if (this.pollT >= 0.25) { this.pollT = 0; this.#poll(); }
    if ((this.keepT = (this.keepT || 0) + dt) >= 0.5) { this.#noteHad(); if (!G.midScene?.()) this.#keep(this.keepT); this.keepT = 0; }   // fix-23; #42
    // the nudge timer for the tracked step
    if (!this.st.tracked && this.activeList().includes('prologue')) this.st.tracked = 'prologue';
    const id = this.st.tracked;
    if (id && !this.busy.has(id)) {
      if (this.stepTime[id] >= NUDGE_AFTER - AFTER_FAIL || this.nearStep(id)) this.stepTime[id] = (this.stepTime[id] || 0) + dt;   // fun pass (P7)
      const step = this.step(id);
      const key = `${id}.s${this.stepIndex(id) + 1}`;
      if (step?.nudge && this.stepTime[id] > NUDGE_AFTER && !this.nudged[key]) {
        this.nudged[key] = true;
        const who = CHARACTERS[step.nudge.by];
        G.toast(`${who?.name || 'Someone'} has a hint for you (Scheme Board).`, { seconds: 4 });
        G.bubbles.add(step.nudge.text, { at: () => ({ x: G.gus.position.x, y: G.gus.position.y + 0.9, z: G.gus.position.z }), ttl: 6, range: 200 });
      }
    }
  }

  nudgeShown(id) { return !!this.nudged[`${id}.s${this.stepIndex(id) + 1}`]; }

  /** "Ask the Elders": the current step's answer, once the turtles have joined. */
  eldersAnswer(id = this.st.tracked) {
    if (!this.st.crews.includes('turtles')) return { locked: true, text: 'The Elders haven\'t joined yet. Something is on their rock.' };
    const step = this.step(id);
    if (!step) return { text: 'Nothing to ask about.' };
    return { text: step.answer?.text || `${step.goal} ${step.obstacle || ''}`.trim(), icon: step.answer?.icon || null };
  }

  /** The HUD's one-line goal for the tracked scheme. */
  goal() {
    const id = this.st.tracked;
    if (!id || !this.visible(SCHEME[id])) return null;
    if (this.busy.has(id)) return null;   // Fixes-2 (P8): the step just done is playing out; its old goal would be stale
    const step = this.step(id);
    if (!step) return null;
    const cold = this.coldSlice(step);   // fix-19: a cold slice where a hot one is wanted: the card says where to warm it
    return { key: `${id}.${this.stepIndex(id)}${cold ? '.cold.' + this.st.phase : ''}`, goal: step.goal, obstacle: cold ? cold.text : step.obstacle, scheme: id };
  }

  /** fix-19: Gus carries a cold slice and this step (or one of its alternatives) wants a hot one: { text, griddle } (griddle:
   *  where the halal cart is this phase, or null). UI only (the goal card and the compass). */
  coldSlice(step) {
    const G = this.G, c = this.st.carried;
    if (!step || !c?.id?.startsWith('slice') || G.items.isHot(c)) return null;
    // (review: only for the slice the step wants: a plain slice is no use where Queenie wants anchovy)
    if (![step.needs, ...(step.alts || []).map((a) => a.needs)].some((n) => n?.hot && (n.item === c.id || (n.item === 'slice' && c.id.startsWith('slice'))))) return null;
    const gr = SLICE.griddle[this.st.phase];
    const at = { afternoon: 'at Grand Army Plaza', dusk: 'at 110th & Fifth' }[this.st.phase];
    return { griddle: gr || null, text: gr ? `Cold. The halal cart's griddle ${at} will warm\u00a0it.` : 'Cold. The halal cart\'s griddle will warm it: Grand Army Plaza in the Afternoon, 110th & Fifth at\u00a0Dusk.' };
  }

  /** Compass targets for the tracked step (or, Fixes-2, any open scheme's current step: the map's dim rings). */
  targets(id = this.st.tracked) {
    const step = id ? this.step(id) : null;
    const out = [];
    if (!step || this.busy.has(id)) return out;
    const tg = step.target || {};
    const signs = tg.signs || (tg.sign ? [tg.sign] : []);
    // guidance: y (where the world marker sits, ui/guide.js) and sign (its id) ride along; the compass reads x, z only
    for (const sid of signs) if (!this.G.signs.live(sid)) { const s = SIGNS.find((q) => q.id === sid), b = this.G.signs.byId?.[sid]; out.push({ x: s.x, z: s.z, y: (b?.y ?? 0) + 1.9, sign: sid, icon: 'target', label: s.name }); }
    // fun pass (first-15 check): a talk or give step with no target of its own points at whoever it's for (the compass
    // showed only the place, and vanished on arrival: "Meet Subway Sue" left a new player circling Columbus Circle)
    if (tg.at) out.push({ x: tg.at.x, z: tg.at.z, y: this.G.terrain.heightAt(tg.at.x, tg.at.z) + 2.5, icon: 'target', label: tg.at.label });   // fun pass: a spot (the tourist's bench, the picnic)
    const who = tg.who || [step.on, ...(step.alts || []).map((a) => a.on)].map((o) => (o?.type === 'talk' ? o.who : o?.type === 'give' ? o.to : null)).find((w) => w && CHARACTERS[w]);
    if (who) { const c = this.G.chars?.find(who); if (c) out.push({ x: c.x, z: c.z, y: (c.y ?? this.G.terrain.heightAt(c.x, c.z)) + 1.1, icon: 'target', label: CHARACTERS[who].name }); }
    const cold = this.coldSlice(step);   // fix-19: the griddle, while the slice is cold
    if (cold?.griddle) out.push({ x: cold.griddle.x, z: cold.griddle.z, y: this.G.terrain.heightAt(cold.griddle.x, cold.griddle.z) + 2.2, icon: 'target', label: 'The halal griddle' });
    if (!out.length && step.needs?.place && !this.atPlace(step.needs.place)) { const p = PLACES[step.needs.place]; out.push({ x: p.x, z: p.z, y: this.G.terrain.heightAt(p.x, p.z) + 3, icon: 'target', label: p.name }); }
    // #42: the item the step needs isn't in Gus's beak: point where he can get one now (it replaces the delivery target
    // when every route needs the item; beside the others when one route needs none)
    const place = step.needs?.place && PLACES[step.needs.place];
    const it = this.#itemTarget(id, step, place ? [...out, place] : out);
    if (it) {
      const every = this.#wants(step).every(Boolean);
      return every ? [...out.filter((t) => t.sign), it] : [...out, it];
    }
    return out;
  }

  // ------------------------------------------------------------ #42: the compass after a dropped, lost or cold item
  /** Each option's item that must be in Gus's beak ({ item, hot }), or null for an option that needs none. Read from the
   *  step data: needs.item, reachNeeds.item, a give's or drop's on.item, does.take.item. */
  #wants(step) {
    return (step.alts || [step]).map((o) => {
      const on = o.on || {};
      const item = o.needs?.item || o.reachNeeds?.item || (on.type === 'give' || on.type === 'drop' ? on.item : null) || o.does?.take?.item || step.does?.take?.item || null;
      return item ? { item, hot: !!(o.needs?.hot || on.hot) } : null;
    });
  }

  /** The items Gus has carried on each step ('scheme.sN' → [item ids]): in the save, so the compass still knows after a load
   *  that the slice on the pavement is the one he dropped. */
  get had() { return this.st.had || (this.st.had = {}); }
  #noteHad() {
    const c = this.st.carried;
    if (!c) return;
    for (const id of this.activeList()) {
      const step = this.step(id);
      if (!step || !this.#wants(step).some((w) => w && fitsWant(w.item, c.id))) continue;
      const l = this.had[`${id}.s${this.stepIndex(id) + 1}`] ||= [];
      if (!l.includes(c.id)) l.push(c.id);
    }
  }

  /** Where an earlier step of this scheme had Gus pick the item up (its target, or its place), or null. */
  #pickedAt(id, item) {
    const s = SCHEME[id], G = this.G;
    for (let i = this.stepIndex(id) - 1; i >= 0; i--) {
      const st = s.steps[i];
      const o = (st.alts || [st]).find((q) => q.on?.type === 'pickup' && fitsWant(item, q.on.item));
      if (!o) continue;
      const tg = st.target || {};
      if (tg.at) return { x: tg.at.x, z: tg.at.z, label: tg.at.label };
      const c = tg.who && G.chars?.find(tg.who);
      if (c) return { x: c.x, z: c.z, label: CHARACTERS[tg.who].name };
      const p = PLACES[o.needs?.place || st.needs?.place];
      if (p) return { x: p.x, z: p.z, label: p.name };
    }
    return null;
  }

  /** A step's item Gus has had (carried on this step, picked up on an earlier one), that the item keeper looks after, or
   *  that's the pizza economy (slices and boxes: always about, never the puzzle themselves). Any other item he has never
   *  had keeps the step's own target: finding it may be the puzzle (a glint on a roof). */
  #known(id, w) {
    if (this.keeperRule(w.item) || this.G.items.def(w.item).slice || w.item === 'box') return true;
    if ((this.had[`${id}.s${this.stepIndex(id) + 1}`] || []).some((q) => fitsWant(w.item, q))) return true;
    return !!this.#pickedAt(id, w.item);
  }

  /** #42: the compass target for the step's item when Gus isn't carrying one that fits, or null (the step's own targets):
   *    lying within BESIDE m of a target  null (put down right by whoever it's for: stay on them)
   *    lying within reach (hot or cold),  the nearest of these (a cold slice where a hot one is wanted counts COLD_EXTRA m
   *    or a live source                   further): the item; someone holding one; a Slice Line with one waiting
   *    an ally is fetching it             null
   *    out of reach (water) or gone       where the item keeper puts it back ("The peas: back at …")
   *    else                               where an earlier step had Gus pick it up
   *  Not counted: a different item (a plain slice where the anchovy is wanted), one still guarded (Pickles' sill, the
   *  picnickers' tub), a huge one (haulers move those), one Gus has never moved (a glint's shiny, unless keeper/economy).
   *  On a step where one route needs no item, only an item Gus has had on this step. */
  #itemTarget(id, step, base) {
    const G = this.G, c = this.st.carried;
    const wants = this.#wants(step), need = wants.filter(Boolean);
    if (!need.length || (c && need.some((w) => fitsWant(w.item, c.id)))) return null;   // carried: the target (or, cold, the griddle)
    // review: where one route needs no item (den-raccoons s2, part-body s1, den-meermob s2), only an item Gus has had on this
    // step (else every alt step with a slice bribe would point at the nearest slice from the start)
    const had = this.had[`${id}.s${this.stepIndex(id) + 1}`] || [];
    const known = need.filter((w) => this.#known(id, w) && (wants.every(Boolean) || had.some((q) => fitsWant(w.item, q))));
    if (!known.length) return null;
    const fits = (wid) => known.some((w) => fitsWant(w.item, wid));
    const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), g = G.gus.position;
    const tgt = (p, label, item, dy = 1.5) => ({ x: p.x, z: p.z, y: (p.y ?? G.terrain.heightAt(p.x, p.z)) + dy, icon: 'target', label, item });
    // review: an item Gus has never moved (still where it was found, or still a live clue's own item) isn't pointed out unless
    // it's the economy or the keeper's: a glint's shiny on a roof stays the puzzle even once he's carried some other shiny
    const clueItem = (w) => !w.placed && G.clues?.list?.some((q) => q.active && q.itemUid === w.uid);
    const unmoved = (w) => !this.keeperRule(w.id) && !G.items.def(w.id).slice && w.id !== 'box' && ((w.origin && d(w, w.origin) < 0.5) || clueItem(w));
    const lying = G.items.world.filter((w) => fits(w.id) && !w.sill && G.items.def(w.id).cls !== 'huge' && !G.items.guardReason(w, true) && !unmoved(w));
    if (lying.some((w) => base.some((t) => d(t, w) <= BESIDE))) return null;
    const name = (id) => G.items.def(id).name;
    // review: lying items and live sources ranked together by distance; a cold slice where a hot one is wanted counts as
    // COLD_EXTRA m further (it still needs the griddle)
    const hotOnly = (wid) => known.filter((w) => fitsWant(w.item, wid)).every((w) => w.hot);
    const cands = [];
    for (const w of lying) if (!G.wetAt(w.x, w.z, w.y ?? 400)) cands.push({ p: w, cost: d(w, g) + (G.items.def(w.id).slice && !G.items.isHot(w) && hotOnly(w.id) ? COLD_EXTRA : 0), label: theItem(name(w.id), true), item: w.id, dy: 0.9 });
    for (const a of G.humans?.agents || []) if (a.out && a.holds && fits(a.holds)) cands.push({ p: a, cost: d(a, g), label: `Someone with ${theItem(name(a.holds)).replace(/^the ([aeiou])?/, (m, v) => (v ? 'an ' + v : 'a '))}`, item: a.holds, dy: 1.9 });
    if (fits('slice')) for (const L of G.slices?.waitingDrops?.() || []) cands.push({ p: L, cost: d(L, g), label: L.label, item: 'slice', dy: 1.9 });
    if (cands.length) { const b = cands.sort((x, y) => x.cost - y.cost)[0]; return tgt(b.p, b.label, b.item, b.dy); }
    if (known.some((w) => { const f = G.clues?.fetching?.get(w.item); return f != null && G.state.time - f < 30; })) return null;
    for (const w of known) {
      const r = this.keeperRule(w.item);
      if (r) { const at = this.keeperSpot(r); return tgt(at, `${theItem(name(w.item), true)}: back at ${at.label}`, w.item); }
    }
    for (const w of known) { const p = this.#pickedAt(id, w.item); if (p) return tgt(p, p.label, w.item, 2.2); }
    return null;
  }

  /** What a card shows: phase need, cost, other threads' friends. */
  cardInfo(id) {
    const s = SCHEME[id];
    const step = this.step(id);
    const needs = step?.needs || step?.alts?.[0]?.needs || {};
    const phases = needs.phase ? phaseList(needs.phase) : null;
    const napTo = phases && !phases.includes(this.st.phase) ? phases[0] : null;
    const allies = [needs.ally, ...(needs.allies || [])].filter(Boolean).filter((a) => CREW[a]);
    const tags = allies.map((a) => ({ crew: a, thread: CREW[a].thread, other: CREW[a].thread !== s.thread }));
    // Fun pass (P1): working out WHO fits the clue is the puzzle, so the ally's name shows only once the nudge has (or the
    // Elders were asked); before that a friend from another thread is "a friend from the Slice Run", and the flock size
    // only when the size itself is the obstacle (more than the Swells' 6)
    const revealed = this.nudgeShown(id) || this.G.ui?.eldersFor === id;
    return { phases, napTo, crumbs: needs.crumbs || 0, flock: needs.flock > 6 ? needs.flock : 0, tags, revealed, awake: allies.map((a) => awakeReason(a, this.st.phase)).filter(Boolean) };
  }

  /** Fixes-2 (P2): the places the open cards name (each one's current step, alternatives included), for the map. */
  cardPlaces() {
    const out = new Map();
    for (const id of this.openList()) {
      const step = this.step(id);
      if (!step) continue;
      for (const n of [step.needs, ...(step.alts || []).map((a) => a.needs)]) if (n?.place && PLACES[n.place]) {
        const e = out.get(n.place) || { place: n.place, ...PLACES[n.place], tracked: false };
        if (id === this.st.tracked) e.tracked = true;
        out.set(n.place, e);
      }
    }
    return [...out.values()];
  }

  summary() {
    return {
      open: this.openList(), done: this.doneList(), tracked: this.st.tracked,
      steps: Object.fromEntries(this.openList().map((id) => [id, this.stepIndex(id)])),
      busy: [...this.busy],
    };
  }
}

export { FEUDS };
