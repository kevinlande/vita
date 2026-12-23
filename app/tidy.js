// The check-up: what in the CV could be tidied, each with a suggested answer. Everything is found
// from the CV itself; only lookUp asks Crossref (when the user says so). The sheet is tidysheet.js.
//
// In the file:  cv.tidy = { no: ['doi:<id>', …], looked: { 'out:<id>': '2026-12-21' } }
//   no: not to be asked again; looked: asked Crossref then and it knew nothing (asked again later).

import { splitVenue, pubVenue, sortInGroups, dashDate } from './model.js?v=2026-12-23.06';
import { splitDate, applyParts } from './parts.js?v=2026-12-23.06';
import { crossrefWork, crossrefSearch, changesFor, toRef, normDoi } from './orcid.js?v=2026-12-23.06';
import { toPlain } from './text.js?v=2026-12-23.06';
import { placeByType, placeByStage } from './bytype.js?v=2026-12-23.06';

const str = (x) => String(x ?? '').trim();
const AGAIN = 90;   // days before Crossref is asked about the same thing again
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const online = (it) => /advance(d)? online|online first|early view/i.test(pubVenue(it));
const soon = (it) => !/^\d{4}/.test(str(it.year)) && /forthcoming|in press|accepted|to appear/i.test(str(it.year) + ' ' + str(it.status));
const out = (it) => /^\d{4}/.test(str(it.year));

// "In F. Roy and A. Lee (Eds.), *Vision* (pp. 3–20). MIT Press" -> { editors, book, pages, publisher },
// or null when any of it would be lost. (Also "In *Vision*, edited by F. Roy, 3–20. MIT Press".)
export function chapterParts(venue) {
  const m = /^In:?\s+(?:([^*]+?),?\s*\((?:eds?|editors?)\.?\)[,:]?\s*)?\*([^*]+)\*\s*(.*)$/i.exec(str(venue));
  if (!m) return null;
  const p = { editors: str(m[1]), book: str(m[2]).replace(/[,.]$/, ''), pages: '', publisher: '' };
  let rest = str(m[3]), x;
  if (!p.editors && (x = /^,?\s*(?:edited by|ed\.|eds\.)\s+(.+?)(?=,\s*(?:pp?\.\s*)?\d|(?<!\b\p{L})\.\s+\p{L}|\.?$)/iu.exec(rest))) { p.editors = str(x[1]); rest = rest.slice(x[0].length); }
  if ((x = /^\s*\(((?:vols?\.|\d+(?:st|nd|rd|th) ed)[^)]*)\)/i.exec(rest))) { p.book += ' (' + x[1] + ')'; rest = rest.slice(x[0].length); }
  if ((x = /^[\s,.]*(?:\(\s*pp?\.\s*([\d–—\-ivxlc]+)\s*\)|(?:pp?\.\s*)?(\d+\s*[–—-]+\s*\d+))/i.exec(rest))) { p.pages = (x[1] || x[2]).replace(/\s*[-–—]+\s*/g, '–'); rest = rest.slice(x[0].length); }
  p.publisher = rest.replace(/^[\s,.;]+|[\s.]+$/g, '');
  // (Brackets or numbers left over: it wasn't understood.)
  if (/[()*[\]\d]/.test(p.publisher) || p.publisher.length > 80) return null;
  return p;
}
const asChapter = (it) => {
  const p = chapterParts(it.venue); if (!p) return null;
  const { venue, journal, ...rest } = it;
  return { ...rest, type: 'chapter', ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)), venue: '' };
};
const lacksJournal = (it) => !it.type && !str(it.journal) && splitVenue(it) !== it;

// Entries with no date in a section where nearly all have one. One under a dated entry is taken for
// part of it ("Dissertation: …" under a degree), and left alone.
function undated(s) {
  const has = (x) => !!str(x.date);
  if (s.items.length < 4 || s.items.filter(has).length / s.items.length < 0.6) return [];
  const seen = new Set();
  return s.items.filter((it) => { const k = (it.group || '') + '\u0001' + (it.subgroup || ''); if (has(it)) { seen.add(k); return false; } return str(it.text) && !seen.has(k); });
}

// What there is to tidy: [{ kind, rows: [{ key, s, it, ev?, to? }] }], in the order to ask.
export function findTidy(cv, today) {
  const no = new Set((cv.tidy && cv.tidy.no) || []), looked = (cv.tidy && cv.tidy.looked) || {};
  const got = { out: [], chapter: [], journal: [], date: [], doi: [], refereed: [] };
  const put = (kind, r) => {
    const key = kind + ':' + (r.ev || r.it).id;
    if (no.has(key) || (looked[key] && days(looked[key], today) < AGAIN)) return;
    got[kind].push({ key, ...r });
  };
  for (const s of cv.sections) {
    if (s.kind === 'entries') for (const it of undated(s)) put('date', { s, it });
    if (s.kind === 'talks') for (const it of s.items) for (const ev of it.events || []) if (!str(ev.date) && (str(ev.venue) || str(it.title))) put('date', { s, it, ev });
    if (s.kind !== 'publications') continue;
    for (const it of s.items) {
      if (!str(it.title)) continue;
      if (soon(it) || online(it)) put('out', { s, it });
      const to = !it.type && !str(it.journal) ? asChapter(it) : null;
      if (to) put('chapter', { s, it, to });
      if (lacksJournal(it)) put('journal', { s, it, to: splitVenue(it) });
      if (!str(it.year) && !str(it.status) && str(it.venue || it.journal)) put('date', { s, it });
      if (out(it) && !str(it.doi) && !['book', 'edited', 'other', 'patent', 'report', 'dataset'].includes(it.type || '')) put('doi', { s, it });
      if ((out(it) || soon(it)) && !it.refereed && !['edited', 'review', 'other', 'preprint', 'patent', 'report', 'dataset'].includes(it.type || '')) put('refereed', { s, it, likely: !it.type && !to && !!str(it.journal || it.venue) });
    }
  }
  return Object.entries(got).filter(([, rows]) => rows.length).map(([kind, rows]) => ({ kind, rows }));
}

const mem = (cv) => { cv.tidy = cv.tidy || {}; return cv.tidy; };
export function dontAsk(cv, keys) { const t = mem(cv); t.no = [...new Set([...(t.no || []), ...keys])]; }
export function noteLooked(cv, keys, today) { const t = mem(cv); t.looked = { ...(t.looked || {}) }; for (const k of keys) t.looked[k] = today; }
export function askAgain(cv) { delete cv.tidy; }
export const setAside = (cv) => (cv.tidy ? (cv.tidy.no || []).length : 0);

// Put a row's answer in the CV. value: the date typed, for a date; the changes found, for a look-up.
export function fix(kind, r, value) {
  put(kind, r, value);
  if (r.s.byType) (kind === 'chapter' || (kind === 'refereed' && r.s.byType.mode === 'refereed') ? placeByType : placeByStage)(r.s, r.it);
}
function put(kind, r, value) {
  const { s, it, ev, to } = r;
  if (kind === 'chapter' || kind === 'journal') { for (const k of Object.keys(it)) if (!(k in to)) delete it[k]; Object.assign(it, to); return; }
  if (kind === 'refereed') { it.refereed = true; return; }
  if (kind === 'date') {
    const d = dashDate(str(value));
    if (ev) { ev.date = d; return; }
    if (s.kind === 'publications') it.year = d;
    else { it.date = d; if (it.parts) { const { from, to: end, now, ...rest } = it.parts; it.parts = { ...rest, ...splitDate(d) }; applyParts(it, s); } }
    if (s.keepDate) s.items = sortInGroups(s.items);
    return;
  }
  // (A new venue replaces the journal and volume both.)
  for (const [k, [, now]] of Object.entries(value)) {
    if (k === 'venue') { delete it.journal; Object.assign(it, splitVenue({ venue: now })); } else if (now) it[k] = now; else delete it[k];
  }
}

// Ask Crossref about one row -> { changes, meta }, or null when it has nothing (new) to say.
export async function lookUp(kind, { it }, fetchFn = fetch) {
  const doi = normDoi(it.doi), who = toPlain(str(it.authors)).split(',')[0].trim();
  const meta = doi ? { ...(await crossrefWork(doi, fetchFn)), doi } : await crossrefSearch(toPlain(it.title), who, fetchFn);
  if (!meta || !meta.doi) return null;
  if (kind === 'doi') return { changes: { doi: ['', meta.doi] }, meta };
  if (meta.type === 'posted-content') return null;   // (a preprint isn't it being out)
  const changes = changesFor(it, toRef({ title: meta.title, doi: meta.doi, year: meta.year }, meta));
  if (it.type) delete changes.venue;   // (a chapter's book has fields of its own)
  // Only a DOI, or a year for a paper still online first, isn't news of it being out.
  if (!changes.year && !changes.venue) return null;
  if (changes.year && /forthcoming|in press|accepted|to appear/i.test(str(it.status))) changes.status = [it.status, ''];
  return { changes, meta };
}
