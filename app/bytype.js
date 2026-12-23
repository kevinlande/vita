// A publications section with headings by type: "Journal articles", "Book chapters"… The headings are
// ordinary groups (groups.js), so they print, move and rename as those do; the section remembers that
// they follow the type, so a new entry, or one whose type changes, goes under the right one.
//
// In the file:  s.byType = { mode: 'type' | 'refereed', names?: { chapter: 'Chapters' } }
//   'refereed': articles in two groups, refereed first; names: headings renamed by the user.

import { runAt } from './groups.js?v=2026-12-23.02';
import { dateKey } from './model.js?v=2026-12-23.02';

// In the order they're put on the CV.
const HEADS = [['book', 'Books'], ['edited', 'Edited volumes'], ['refereed', 'Refereed articles'], ['article', 'Journal articles'], ['chapter', 'Book chapters'],
  ['conference', 'Conference papers'], ['preprint', 'Preprints'], ['report', 'Reports'], ['dataset', 'Datasets and software'], ['patent', 'Patents'], ['review', 'Reviews'], ['other', 'Other publications'], ['wip', 'Work in progress']];
const rank = (k) => HEADS.findIndex(([x]) => x === k);

// Which heading an entry belongs under. (Work in progress: a status, and neither a year nor "Forthcoming".)
export function headKey(s, it) {
  if (['preprint', 'report', 'dataset', 'patent'].includes(it.type)) return it.type;   // (a patent only filed is still a patent)
  const y = String(it.year || '').trim();
  if (!y && String(it.status || '').trim() && !/forthcoming|in press|accepted|to appear/i.test(it.status)) return 'wip';
  if (it.type) return it.type;
  return s.byType.mode === 'refereed' && it.refereed ? 'refereed' : 'article';
}
export function headName(s, k) {
  return (s.byType.names && s.byType.names[k]) || (k === 'article' && s.byType.mode === 'refereed' ? 'Other articles' : HEADS[rank(k)][1]);
}

export const hasHeads = (s) => s.items.some((it) => it.group || it.subgroup);
// What the section's headings follow: 'none', 'own' (made by hand), 'type' or 'refereed'.
export const headMode = (s) => (s.byType ? s.byType.mode : hasHeads(s) ? 'own' : 'none');

// Set it: by type replaces the headings there are; 'own' keeps them but stops following; 'none' takes them off.
export function setHeads(s, mode) {
  if (mode === 'own' || mode === 'none') {
    delete s.byType;
    if (mode === 'none') for (const it of s.items) { delete it.group; delete it.subgroup; }
    return;
  }
  const names = s.byType && s.byType.names;
  s.byType = { mode, ...(names ? { names } : {}) };
  const at = new Map(s.items.map((it, i) => [it, [rank(headKey(s, it)), i]]));
  s.items = [...s.items].sort((a, b) => at.get(a)[0] - at.get(b)[0] || at.get(a)[1] - at.get(b)[1]);
  for (const it of s.items) { it.group = headName(s, headKey(s, it)); delete it.subgroup; }
}

// Put an entry under its heading, by date there; a heading not on the CV yet goes after the ones
// that come before it. Returns the heading's name if the entry moved.
export function placeByType(s, it) {
  if (!s.byType) return null;
  const k = headKey(s, it), name = headName(s, k); if (it.group === name) return null;
  const rest = s.items.filter((x) => x !== it), i = rest.findIndex((x) => x.group === name);
  let at = 0;
  if (i >= 0) {
    const [a, b] = runAt(rest, i, 'g'), d = dateKey(it);
    at = b;
    if (d < 0) at = a; else for (let j = a; j < b; j++) if (dateKey(rest[j]) <= d) { at = j; break; }
  } else rest.forEach((x, j) => { const r = HEADS.findIndex(([y]) => headName(s, y) === x.group); if (r >= 0 && r < rank(k)) at = j + 1; });
  it.group = name; delete it.subgroup;
  rest.splice(at, 0, it); s.items = rest;
  return name;
}
// An entry added under a heading (its +, or after an entry there) starts as that type.
export function typeFromHead(s, it) {
  const h = s.byType && HEADS.find(([k]) => headName(s, k) === it.group); if (!h || it.type) return;
  if (h[0] === 'refereed') it.refereed = true; else if (!['article', 'wip'].includes(h[0])) it.type = h[0];
}
// A year or a status typed: only into, or out of, Work in progress (an entry put elsewhere by hand stays).
export function placeByStage(s, it) {
  if (!s.byType || (headKey(s, it) === 'wip') === (it.group === headName(s, 'wip'))) return null;
  return placeByType(s, it);
}
// A heading renamed: the section goes on using the new name.
export function headRenamed(s, was, now) {
  if (!s.byType || !now) return;
  const h = HEADS.find(([k]) => headName(s, k) === was); if (h) s.byType.names = { ...(s.byType.names || {}), [h[0]]: now };
}
