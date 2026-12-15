// #59: shown text names whoever is out (Gus or Dove). A line is written once, with tokens, and resolved where it is shown:
//   {Gus}                   the bird's name             Gus / Dove
//   {he} {He} {HE}          subject                     he / she
//   {him} {HIM}             object                      him / her
//   {his} {His} {HIS}       possessive                  his / her
//   {himself}               reflexive                   himself / herself
//   {sir} {Sir}             a polite address            sir / ma'am
//   {@for Gus|for Dove}     a line that needs rewording (no braces or | inside)
// Gus's output is byte-for-byte the text the tokens replaced: the replays type these lines at fixed times.
// Resolved in the dialogue box, toasts and bubbles (before the text is typed or measured), and by a net in
// main.js over all other page text, so a token never shows raw. Check hard-coded names: node game/tools/check-names.mjs

export const BIRDS = {
  gus: { Gus: 'Gus', he: 'he', He: 'He', HE: 'HE', him: 'him', HIM: 'HIM', his: 'his', His: 'His', HIS: 'HIS', himself: 'himself', sir: 'sir', Sir: 'Sir' },
  dove: { Gus: 'Dove', he: 'she', He: 'She', HE: 'SHE', him: 'her', HIM: 'HER', his: 'her', His: 'Her', HIS: 'HER', himself: 'herself', sir: 'ma\'am', Sir: 'Ma\'am' },
};

let who = () => 'gus';
/** main.js: how to find out who's out (G.state.player). */
export function setBirdSource(fn) { who = fn; }
export const currentBird = () => (who() === 'dove' ? 'dove' : 'gus');

const TOKEN = /\{(Gus|he|He|HE|him|HIM|his|His|HIS|himself|sir|Sir)\}|\{@([^|{}]*)\|([^{}]*)\}/g;
const HAS = /\{(?:Gus|he|He|HE|him|HIM|his|His|HIS|himself|sir|Sir|@)/;

/** Text with its tokens resolved for the bird that's out (`id` forces one: 'gus' | 'dove'). */
export function fill(text, id) {
  if (typeof text !== 'string' || !HAS.test(text)) return text;
  const b = id === 'dove' || (id !== 'gus' && who() === 'dove') ? 'dove' : 'gus';
  return text.replace(TOKEN, (m, k, a, d) => (k ? BIRDS[b][k] : b === 'dove' ? d : a));
}
