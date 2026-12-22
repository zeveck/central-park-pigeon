// Fails when shown text hard-codes the bird's name. Since #59 the player is Gus or Dove, so a line the player
// can see says {Gus} (and {he} {He} {him} {his} {His} {himself}, or {@Gus words|Dove words}), resolved by data/bird.js.
// This scans the string literals (not comments) under src/ for the bare word "Gus" and "he/him/his" tokens are not
// checked (too many other characters), only the name. Deliberate ones are listed in ALLOW below.
//   node game/tools/check-names.mjs          (exit 1 and a list when something is hard-coded)
//   node game/tools/check-names.mjs --all    (also list the allowed ones)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const SKIP_DIRS = new Set(['debug']);   // debug/test pilots: never shown to a player

// [file suffix, substring of the string literal]: lines that really are about Gus himself (not whoever is out).
export const ALLOW = [
  ['systems/crossover.js', 'Knit Knack'],   // the scarf Gus wears at home: Gus specifically
  ['systems/partner.js', 'Gus'],            // the waiting partner's own lines
  ['setpieces/wedding.js', "name: 'Gus'"],  // #59: the wedding as Dove: Gus on the bridge rail
  ['world/water.js', 'the ice is solid for Gus'],   // a comment inside the water shader's GLSL (never shown)
  ['data/credits.js', 'Starring'],          // the credits name both birds, whoever is out
  ['ui/screens.js', "Who's going out"],
  ['ui/screens.js', 'is out'],              // the save slot says which bird is out: names each bird
  ['ui/screens.js', 'starts again on his lamppost'],   // a replaced save starts a new game, always as Gus
  ['ui/screens.js', 'Knit for Gus'],        // the Knit Knack scarf is Gus's
  ['data/crews.js', "role: 'player'"],      // Gus's own roster entry
  ['main.js', 'models are missing'],        // a load error
  ['main.js', 'G.playerName'],              // the name table itself
  ['ui/photo.js', "playerName"],            // fallback if the name table is missing
  ['ui/report.js', "p.bird === 'dove'"],    // the debug state report
  ['world/layout.js', "'gus-flying'"],      // a debug preset
  ['data/bird.js', "Gus: 'Gus'"],             // the name table
  ['world/terrain.js', 'snow while Gus wears'],   // a comment inside the shader source
  ['world/layout.js', 'Nobody checks'],     // the Bow Bridge postcard: the {@Gus|Dove} wording, Gus's half
];

function* files(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (!SKIP_DIRS.has(f)) yield* files(p); } else if (f.endsWith('.js')) yield p;
  }
}

/** String-literal chunks [{text, line}] of a JS source (comments skipped; template ${} nested). */
export function strings(src) {
  const out = []; let i = 0, line = 1; const stack = [];   // stack of template-brace depths
  const n = src.length;
  const readStr = (q) => {
    let s = '', l0 = line, st = i + 1; i++;
    while (i < n && src[i] !== q) { if (src[i] === '\\') { s += src[i++]; } if (src[i] === '\n') line++; s += src[i++]; if (q !== '`' && src[i] === '\n') break; }
    i++; out.push({ text: s, line: l0, start: st });
  };
  const readTpl = () => {   // at a backtick or after a closing } of ${}
    let s = '', l0 = line, st = i;
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') { s += src[i++]; }
      else if (src[i] === '$' && src[i + 1] === '{') { out.push({ text: s, line: l0, start: st }); i += 2; stack.push(1); return 'expr'; }
      if (src[i] === '\n') line++;
      s += src[i++];
    }
    i++; out.push({ text: s, line: l0, start: st }); return 'done';
  };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; }
    else if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; }
    else if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; }
    else if (c === '/' && /[(,=:[!&|?{};+]$|^$/.test(src.slice(Math.max(0, i - 40), i).trimEnd().slice(-1))) {   // a regex literal (may hold quotes)
      i++; let cls = false; while (i < n && src[i] !== '\n' && (cls || src[i] !== '/')) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++;
    }
    else if (c === "'" || c === '"') readStr(c);
    else if (c === '`') { i++; readTpl(); }
    else if (stack.length && c === '{') { stack[stack.length - 1]++; i++; }
    else if (stack.length && c === '}') { if (--stack[stack.length - 1] === 0) { stack.pop(); readTpl(); } else i++; }
    else i++;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const showAll = process.argv.includes('--all');
  let bad = 0;
  for (const f of files(SRC)) {
    const rel = relative(SRC, f).replace(/\\/g, '/');
    const lines = readFileSync(f, 'utf8').split('\n');
    for (const s of strings(readFileSync(f, 'utf8'))) {
      if (!/\bGus\b/.test(s.text.replace(/\{Gus\}|\{@[^}]*\}/g, ''))) continue;
      // (a lone `gus` id, a file name like gus-santa.webp or a key is lower-case: never matched)
      const full = s.text + ' ' + (lines[s.line - 1] || '');
      const ok = ALLOW.some(([file, sub]) => rel.endsWith(file) && full.includes(sub));
      if (ok && !showAll) continue;
      if (!ok) bad++;
      console.log(`${ok ? 'allowed' : 'HARD-CODED'}  ${rel}:${s.line}  ${JSON.stringify(s.text.slice(0, 100))}`);
    }
  }
  if (bad) { console.log(`\n${bad} hard-coded "Gus" in shown text. Write {Gus} (see data/bird.js) or add a deliberate one to ALLOW.`); process.exit(1); }
  console.log('check-names: ok');
}
