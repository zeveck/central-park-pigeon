// #59 step 6: small one-bird touches while Dove is out. Cosmetic only: nothing here changes what's possible, a flag
// the schemes read, an item, crumbs or progress. None of it runs while Gus is out (every recorded playthrough plays as
// Gus), in a replay, an autopilot run or a test.
//
//   the wedding party   brides, guests, the planner and the photographer on Bow Bridge take Dove for a dove: a bubble
//                       over the nearest of them when she's close (one every few seconds, never in a cutscene)
//   Vinnie              knows Gus, not her: a "Do I know you?" brush-off when she comes up to his cart. (He has no
//                       Gus-only exchange to keep: his slice and his cart are the Slice Run's, and work as before.)
//   Mimi's coo lesson   once Mimi's crew has joined, talking to Mimi as Dove: Mimi teases, then teaches her a proper
//                       dove's coo (flag dove.coo, once). After it, Dove's Coo is a little lower (main.js coo()).

const WEDDING = { x: -33, z: 299, r: 26 };   // Bow Bridge's south landing (data/people.js: the wedding shoot)
const NEAR = 6;          // m: a wedding guest notices Dove this close
const GAP = 7;           // s between their bubbles
const LINES = {
  bride: ['A white dove? At MY wedding? It\'s a SIGN.', 'Oh, she\'s PERFECT. Is she ours?'],
  groom: ['Huh. Did we pay for a dove?'],
  planner: ['Who booked a dove? …Whoever it was, it\'s on budget.'],
  photographer: ['Hold it, little dove. Hold it… GORGEOUS.'],
  guest: ['Look! A real dove!', 'A dove! That\'s good luck, isn\'t it?', 'Aww, a dove! Somebody get a picture!'],
};
LINES.wguest = LINES.guest;
const VINNIE = ['Do I know you? …No. The gray one, HIM I know.', 'White, gray, I don\'t care. No free hot dogs.'];

export class DoveTouches {
  constructor(G) { this.G = G; this.wait = 0; this.n = {}; this.vin = { near: false, i: 0 }; }
  get st() { return this.G.state; }
  get on() { const G = this.G; return this.st?.player === 'dove' && !(G.replayer?.active || G.pilot?.active || G.testRun); }

  build() {
    const G = this.G;
    G.bus.on('talk', (t, e) => {
      if (e.who !== 'mimi' || !this.on || this.st.flags['dove.coo'] || !this.st.crews.includes('songbirds')) return;
      // not when something else has a word with Mimi first: a scheme step waiting on her, her Mecha line, an open box
      const S = G.schemes, waits = S.activeList().some((id) => { const sp = S.step(id); return sp && [sp.on, ...(sp.alts || []).map((x) => x.on)].some((o) => o?.type === 'talk' && o.who === 'mimi'); });
      if (waits || (this.st.parts.length && !this.st.flags['said.mecha.mimi']) || G.dialogue.open || G.cutscene.locked) return;
      e.quiet = true;   // entities/characters.js talk: her usual lines stay unsaid
      this.st.flags['dove.coo'] = true;
      G.say([
        { who: 'gus', text: 'Mimi, darling. I need a proper dove\'s coo. For the act.' },
        { who: 'mimi', text: '*a flawless mourning dove* Like that, sweetie? Ha! Your FACE!' },
        { who: 'mimi', text: 'Fine. Low, then up, then let it fall. Sad, but expensive.' },
        { who: 'gus', text: 'Coo-OOH-oo.' },
        { who: 'mimi', text: 'More heartbreak, darling. You\'ve been jilted. At the altar.' },
        { who: 'gus', text: 'Coo-OOH-ooo…' },
        { who: 'mimi', text: 'THERE she is. Not one bride will check.' },
        { who: 'gus', text: 'Darling, they never do.' },
      ]);
    });
  }

  update(dt) {
    const G = this.G;
    if (!this.on) return;
    this.wait = Math.max(0, this.wait - dt);
    const g = G.gus.position, busy = G.dialogue.open || G.cutscene.locked || G.menus?.open;
    // Vinnie: a brush-off once each time she comes up to his cart (not mid-fight)
    const vin = G.humans.agents.find((a) => a.out && a.role === 'vinnie');
    const dv = vin ? Math.hypot(vin.x - g.x, vin.z - g.z) : 1e9;
    if (dv > 12) this.vin.near = false;
    else if (!this.vin.near && dv < 4.5 && !busy && !G.fights?.f && !vin.script) {
      this.vin.near = true;
      G.bubbles.add(VINNIE[this.vin.i++ % VINNIE.length], { at: () => ({ x: vin.x, y: (vin.y ?? 0) + 2.1, z: vin.z }), ttl: 3, range: 60 });
    }
    // the wedding party: "A real dove!"
    if (this.wait > 0 || busy || this.st.flags['wedding.cleared'] || Math.hypot(g.x - WEDDING.x, g.z - WEDDING.z) > WEDDING.r + NEAR) return;
    let best = null, bd = NEAR;
    for (const a of G.humans.agents) {
      if (!a.out || a.script || a.busy || !LINES[a.role] || Math.hypot(a.x - WEDDING.x, a.z - WEDDING.z) > WEDDING.r) continue;
      const d = Math.hypot(a.x - g.x, (a.y ?? 0) + 1.2 - g.y, a.z - g.z);
      if (d < bd) { bd = d; best = a; }
    }
    if (!best) return;
    const L = LINES[best.role], i = (this.n[best.role] = (this.n[best.role] ?? -1) + 1);
    G.bubbles.add(L[i % L.length], { at: () => ({ x: best.x, y: (best.y ?? 0) + 2.1, z: best.z }), ttl: 2.6, range: 60 });
    this.wait = GAP;
  }
}
