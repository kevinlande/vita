// How an entry reads in the editor's list: publications by title, with who and where in grey
// (the page keeps the citation style), and what Find looks in, counts and marks.

import { KINDS } from './model.js?v=2026-12-21.04';
import { toPlain } from './text.js?v=2026-12-21.04';
import { authorMatches, inBook, isBook } from './cvstyle.js?v=2026-12-21.04';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// { title, rest }: "Structural Representations", "Lande, Addleman, Buehler & Baker · Neuroscience and Philosophy".
// Authors only when there's more than one. The title's empty when the entry has none.
export function pubLine(it, citeName = '') {
  const title = toPlain(it.title || '').trim(), all = authorMatches(it.authors).map((m) => toPlain(m[1]).trim());
  const mine = String(citeName).split(',')[0].trim();
  let who = all.length ? all : [toPlain(it.authors || '').trim()].filter(Boolean);
  if (who.length === 1 && mine && who[0].split(',')[0].trim() === mine) who = [];
  who = who.length > 4 ? who.slice(0, 3).join(', ') + ' et al.' : who.length > 1 ? who.slice(0, -1).join(', ') + ' & ' + who[who.length - 1] : who[0] || '';
  // (Imported papers may have the journal inside the volume: "*Noûs, 55*(3), 649–677".)
  const ital = /(?:^|[^*])\*([^*]+)\*(?!\*)/.exec(String(it.venue || ''));
  const place = inBook(it) ? it.book : isBook(it) ? it.publisher : it.journal || (ital ? ital[1].replace(/,\s*\d[\d\s–-]*$/, '') : it.venue);
  return { title, rest: [who, toPlain(place || '').trim(), toPlain(it.status || '').trim()].filter(Boolean).join(' · ') };
}

const words = (o, keys) => keys.map((k) => toPlain(String(o[k] ?? ''))).join(' ');
const evText = (e) => words(e, ['date', 'venue', 'with', 'title', 'format']).toLowerCase();
// The words a search looks in: what you see, not field names or ids.
export function matchText(it, kind) {
  if (kind === 'talks') return toPlain(it.title || '').toLowerCase() + ' ' + (it.events || []).map(evText).join(' ');
  return words(it, [...KINDS[kind].fields, 'group', 'subgroup']).toLowerCase();
}
// A talk's presentations that have the words (all of them when its title does).
export const eventsFound = (t, f) => (!f || toPlain(t.title || '').toLowerCase().includes(f) ? t.events || [] : (t.events || []).filter((e) => evText(e).includes(f)));
export const countOf = (s) => (s.kind === 'talks' ? s.items.reduce((a, t) => a + (t.events || []).length, 0) : s.items.length);
// How many of a section's entries have the words in them (a talk found by its title: all its presentations).
export function foundIn(s, f) {
  if (s.kind !== 'talks') return s.items.filter((it) => matchText(it, s.kind).includes(f)).length;
  return s.items.reduce((a, t) => a + eventsFound(t, f).length, 0);
}
// The text as HTML, with the words being looked for marked.
export function marked(text, f) {
  const t = String(text ?? ''), low = t.toLowerCase();
  if (!f || low.length !== t.length) return esc(t);
  let h = '', at = 0;
  for (let i = low.indexOf(f); i >= 0; i = low.indexOf(f, at)) { h += esc(t.slice(at, i)) + '<mark>' + esc(t.slice(i, i + f.length)) + '</mark>'; at = i + f.length; }
  return h + esc(t.slice(at));
}
