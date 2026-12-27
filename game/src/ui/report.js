// "Report a bug" (feedback.md; design: Feedback on). The form is gh-feedback
// (vendor/gh-feedback.js, the <gh-feedback id="report"> at the end of
// index.html), and the plumbing is gamegen's vendor/report.js, loaded before the
// game: the shortcut (Ctrl+Shift+L; L because F is Coo), holding Create on a
// controller for a second, ?feedback, the details and the picture sent. With no
// repo attribute there is no button anywhere and the shortcut does nothing.
//
// - The button is in Pause and Settings (screens.js asks G.reportAvailable()).
// - The screenshot is the play canvas taken as the game pauses (snapshot(),
//   called by G.openMenu before the pause screen goes up), rendered and read in
//   the same task, since WebGL's picture is gone once the frame ends.
// - While the form is open the game ignores every key, touch and controller
//   press (G.reportOpen(); input.js and touch.js check it); the form reads the
//   controller itself. Closing it leaves the game on its pause menu.
// - The form has one-press choices that fill the title (a controller can't type).

// Fixes-4 (#8): one press fills the title (a controller can't type)
const CHOICES = ['I\u2019m stuck', 'A button doesn\u2019t work', 'Something looks wrong', 'Confusing', 'I lost progress', 'Other'];

export function installReport(G) {
  const report = window.gameReport;
  const fb = document.getElementById('report');
  G.reportAvailable = () => !!report?.shown();
  G.reportOpen = () => !!report?.isOpen();
  /** True for input the game must ignore: anything aimed at the form, or anything while it's open. */
  G.reportOwns = (e) => !!fb && ((e && e.composedPath?.().includes(fb)) || G.reportOpen());
  if (!fb || !report) return;

  const canvas = G.renderer.domElement;
  // pause first (taking the picture), then open the form; the game stays paused after it closes
  const pauseFirst = () => { if (G.screen === 'play') G.pause(); };
  report.setup({
    game: 'Central Park Pigeon', key: 'cpp', visibility: 'on', letter: 'L',   // 'on' or 'hidden' (design/STATUS.md)
    state: () => reportState(G),
    pause: pauseFirst,
    // polish (P7): from the title or its Settings there's no park on the canvas (the screenshot row showed an empty frame)
    grab: () => {
      if (G.screen !== 'play') return null;
      try { G.render(); } catch { /* draw what's there */ }
      return new Promise((r) => canvas.toBlob(r, 'image/png'));
    },
    releaseAll: () => G.input?.releaseAll?.(),
  });
  G.openReport = () => {
    if (!G.reportAvailable()) return;
    pauseFirst();
    report.open();
  };
  // phones held sideways (~390 px tall): a tighter form, so "Continue on GitHub" shows without scrolling.
  // Added to the form's open shadow root as an adopted sheet (it survives the form's re-renders; the
  // vendored file stays unchanged).
  try {
    const sheet = new CSSStyleSheet();
    // polish (P7): the game's fonts and colours, a darker backdrop, no lone last word in the hint
    sheet.replaceSync(`.popup { font-family: 'Nunito', system-ui, sans-serif; }
      .header h2 { font-family: 'Fredoka', sans-serif; font-weight: 700; font-size: 22px; color: #26351f; }
      .type-pill, .severity-pill, .submit-btn { font-family: 'Fredoka', sans-serif; font-weight: 600; }
      .submit-btn { font-size: 17px; }
      .field label { font-family: 'Fredoka', sans-serif; font-weight: 600; font-size: 14px; }
      .backdrop { background: rgba(20, 24, 34, 0.6); }
      .link-hint { text-wrap: balance; }
      @media (max-height: 500px) {
      .header { margin-bottom: 6px; } .header h2 { font-size: 16px; }
      .type-selector, .severity-selector { margin-bottom: 6px; }
      .type-pill, .severity-pill { padding-top: 3px; padding-bottom: 3px; }
      .field { margin-bottom: 6px; } .field label { margin-bottom: 2px; }
      .field input { padding-top: 6px; padding-bottom: 6px; }
      .field textarea { height: 46px; min-height: 46px; padding-top: 6px; padding-bottom: 6px; }
      .char-count { display: none; }
      .shot { margin: 2px 0 6px; } .shot img { height: 34px; width: auto; }
      .submit-btn { padding-top: 7px; padding-bottom: 7px; }
      .link-hint { margin-top: 4px; }
    }
      /* Fixes-4 (#8): the one-press choices */
      .quick { margin: 0 0 12px; }
      .quick-label { font-family: 'Fredoka', sans-serif; font-weight: 600; font-size: 14px; margin-bottom: 6px; color: #26351f; }
      .quick-row { display: flex; flex-wrap: wrap; gap: 6px; }
      .quick-pill { font: 600 13px/1.2 'Fredoka', sans-serif; padding: 6px 11px; border-radius: 999px; cursor: pointer;
        border: 1.5px solid rgba(38, 53, 31, 0.25); background: #fffaf0; color: #26351f; }
      .quick-pill:hover { border-color: #E07B39; }
      .quick-pill.active { background: #E07B39; border-color: #E07B39; color: #fff; }
      @media (max-height: 820px) and (min-height: 501px) {
        .header { margin-bottom: 10px; }
        .type-selector, .severity-selector { margin-bottom: 10px; }
        .field { margin-bottom: 10px; }
        .field textarea { height: 58px; min-height: 58px; }
        .char-count { display: none; }
        .shot { margin: 4px 0 10px; } .shot img { height: 40px; width: auto; }
      }
      @media (max-height: 500px) {
        .quick { margin-bottom: 6px; } .quick-label { margin-bottom: 3px; font-size: 13px; }
        .quick-row { gap: 4px; } .quick-pill { padding-top: 3px; padding-bottom: 3px; }
      }`);
    if (fb.shadowRoot) fb.shadowRoot.adoptedStyleSheets = [...fb.shadowRoot.adoptedStyleSheets, sheet];
  } catch { /* older browsers: the form scrolls */ }
  installQuick(G, fb);
  // when the form closes, put the focus back on the menu underneath (controller and keys keep working)
  fb.addEventListener('focusout', () => setTimeout(() => {
    if (!G.reportOpen() && G.menus.open && !G.menus.top.el.contains(document.activeElement)) G.menus.focusFirst();
  }, 200));
}

function reportState(G) {
  let s = {};
  try { s = window.__game?.state?.({ measure: false }) ?? {}; } catch (e) { s = { error: e.message }; }
  const r1 = (v) => Math.round(v * 10) / 10;
  const p = s.player || {};
  return {
    screen: s.screen, loaded: s.progress, error: s.error, menu: s.menu, zone: s.zone, time: s.time,
    player: p.x != null ? `${p.bird === 'dove' ? 'Dove' : 'Gus'} ${r1(p.x)},${r1(p.y)},${r1(p.z)} ${p.mode}${p.vehicle ? ' in ' + p.vehicle : ''}` : undefined,
    crews: s.crews && `${s.crews.length}/17`, parts: s.parts && `${s.parts.length}/8`, feathers: s.feathers, crumbs: s.crumbs, flock: s.flock,
    tracked: s.tracked, step: s.goal ? `${s.goal.key}: ${s.goal.goal || ''}` : undefined, cutscene: s.cutscene, finale: G.finale?.stage || undefined,
    graphics: s.preset && `${s.preset.id}${s.preset.auto ? ' (auto)' : ''}`,
    input: s.input && `${s.input.device}${s.input.gamepad ? ' \u00b7 ' + s.input.gamepad : ''}`,
  };
}

// Fixes-4 (#8): the one-press choices, added to the form's open shadow root each time it opens, since the form
// re-renders itself when its attributes change.
function installQuick(G, fb) {
  const root = () => fb.shadowRoot;
  const ensure = () => {
    const sr = root();
    if (!sr) return;
    if (!sr.querySelector('.quick')) {
      const q = document.createElement('div');
      q.className = 'quick';
      q.setAttribute('role', 'group');
      q.setAttribute('aria-labelledby', 'quick-label');
      q.innerHTML = `<div class="quick-label" id="quick-label">What happened? Pick one, or type your own title.</div>
        <div class="quick-row">${CHOICES.map((c) => `<button type="button" class="quick-pill">${c}</button>`).join('')}</div>`;
      sr.querySelector('.header')?.after(q);
      q.querySelectorAll('.quick-pill').forEach((b) => b.addEventListener('click', () => pick(b)));
    }
    sr.querySelectorAll('.quick-pill').forEach((b) => b.classList.remove('active'));
  };
  const pick = (b) => {
    const sr = root();
    const title = sr?.querySelector('#ghf-title');
    if (!title) return;
    title.value = b.textContent;
    title.dispatchEvent(new Event('input', { bubbles: true }));   // the form clears its "title needed" error
    sr.querySelectorAll('.quick-pill').forEach((p) => p.classList.toggle('active', p === b));
    const send = sr.querySelector('.submit-btn');
    send?.focus();
    send?.scrollIntoView?.({ block: 'nearest' });
  };
  // Ctrl+Shift+L: the keyboard opened it (the game never sees that key, so its last device may still be the pad)
  let byKeys = false;
  for (const t of ['keydown', 'keyup']) addEventListener(t, (e) => { byKeys = e.ctrlKey && e.shiftKey; }, true);
  fb.addEventListener('gh-feedback:open', () => {
    ensure();
    // with a controller, focus starts on the first choice; otherwise the form focuses the title box itself (50 ms
    // later), so a keyboard player can type at once
    if (!byKeys && G.input?.device === 'gamepad') root()?.querySelector('.quick-pill')?.focus();
  });
  // nothing held as the form closes acts in the game (the form keeps its keyups from the game)
  fb.addEventListener('gh-feedback:close', () => G.input?.releaseAll?.());
}
