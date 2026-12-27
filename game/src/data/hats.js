// The hats (#57 the Santa hat, #70 one for each other season). Wearing one brings its season to the park in any month
// (gfx/season.js; systems/santa.js runs them). months: when the park's statues wear it. st.hats holds the ids a save has,
// st.hat the one the bird who's out wears.

export const HATS = [
  { id: 'daisy', name: 'Daisy crown', season: 'spring', months: [3, 4, 5],
    brings: 'spring', off: 'back to the park\'s own season', how: 'Some statues wear one this spring',
    got: 'The daisy crown is yours! It\'s spring while you wear it.', tell: 'It\'s spring: some of the park\'s statues are wearing daisy crowns.' },
  { id: 'straw', name: 'Straw sun hat', season: 'summer', months: [6, 7, 8],
    brings: 'summer', off: 'back to the park\'s own season', how: 'Some statues wear one this summer',
    got: 'The straw sun hat is yours! It\'s summer while you wear it.', tell: 'It\'s summer: some of the park\'s statues are wearing straw sun hats.' },
  { id: 'acorn', name: 'Acorn beanie', season: 'autumn', months: [9, 10, 11],
    brings: 'autumn', off: 'back to the park\'s own season', how: 'Some statues wear one this autumn',
    got: 'The acorn beanie is yours! It\'s autumn while you wear it.', tell: 'It\'s autumn: some of the park\'s statues are wearing acorn beanies.' },
  { id: 'santa', name: 'Santa hat', season: 'winter', months: [12], snow: true,
    brings: 'it snows', off: 'the snow melts', how: 'Some statues wear one this December',
    got: 'The Santa hat is yours! It snows while you wear it.', tell: 'It\'s December: some of the park\'s statues are wearing Santa hats.' },
  // #71: the same four, knitted in Knit Knack (systems/crossover.js). No statue has one; each comes from its cookie.
  ...[['daisy', 'Daisy band', 'spring', 'spring'], ['straw', 'Knitted sun hat', 'summer', 'summer'], ['acorn', 'Knitted acorn beanie', 'autumn', 'autumn'], ['santa', 'Knitted Santa hat', 'winter', 'it snows']]
    .map(([kind, name, season, brings]) => ({ id: 'knit-' + kind, kind, knit: true, name, season, months: [], snow: kind === 'santa', brings, off: kind === 'santa' ? 'the snow melts' : 'back to the park\'s own season' })),
];
export const HAT = Object.fromEntries(HATS.map((h) => [h.id, h]));

/** The hat a save's outfit really has on (null for none, or one this save or this build doesn't have). */
export const hatWorn = (id, owned) => (id && HAT[id] && (owned || []).includes(id) ? id : null);
/** The hat the statues wear in a month (1-12), or null (January and February). */
export const hatOfMonth = (m) => HATS.find((h) => h.months.includes(m)) || null;
/** A bird's portrait file with its hat on: 'gus' → 'gus-santa', 'dove-rose-mohair' → 'dove-rose-mohair-daisy'. */
export const hatPortrait = (p, id) => (id && HAT[id] ? `${p}-${HAT[id].kind || id}` : p);   // (a knitted hat: its kind's)
