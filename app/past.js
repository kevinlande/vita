// The CV as it read at the end of a past year, worked out from the entries' own dates (the
// Timeline's Career mode; docs/timeline-plan.md).
//
// - An entry is there from the year it began. A post read "2019–present" until it ended; an award's
//   term ("2019–24"), and any end still to come, was known from the start and stays as written.
// - A publication is there from its year, or as "Forthcoming" from the year its status was last
//   changed (statusAt), if that's earlier. Forthcoming without that, or no year (in progress): only now.
// - A dated section's undated rows ("Dissertation: …") go with the dated one above them, in its group.
// - A list's entries go by the first year in their words ("Fall 2022"), if they have one.
// - Everything else undated, and your details, are there throughout, as they are today.
//
// The open version is what's played, without its date filter, page limit and highlighting. The last
// year is the CV as it is.

import { startYear, endYear, visibleSections, talkTitle, secTitle, spans } from './model.js?v=2026-12-22.09';
import { toPlain } from './text.js?v=2026-12-22.09';

const EARLIEST = 1950;
const FIXED = /grant|fellowship|award|fund|prize|honou?r|scholarship/i;   // sections of things with a term
const OPEN = /[–-]\s*(present|current|now|ongoing|today)?\s*$/i;
const hasYear = (d) => { const y = startYear(d); return y != null && y >= EARLIEST ? y : null; };
const forthcoming = (y) => /forthcoming|press/i.test(y || '');

// How this CV writes an end that hasn't come ("present", or nothing): the section's way, or the CV's.
function openWord(s, all) {
  for (const x of [s, ...all]) for (const it of x.items) { const m = x.kind === 'entries' && OPEN.exec(it.date || ''); if (m) return (m[1] || '').trim(); }
  return 'present';
}

// A dated entry's date as it read at the end of year y. (fixed: its end was known all along.)
export function dateAt(date, y, now, word = 'present', fixed = false) {
  const d = String(date || '');
  // Several dates ("2019, 2021–23"): those begun by then.
  const bits = d.split(/\s*[,;]\s*/);
  if (bits.length > 1 && bits.every((b) => hasYear(b) != null)) {
    const sep = /[,;]\s*/.exec(d)[0];
    return bits.filter((b) => hasYear(b) <= y).map((b) => dateAt(b, y, now, word, fixed)).join(sep);
  }
  const e = endYear(d), m = /^(.*?)\s*[–-]\s*\S/.exec(d);
  if (fixed || !m || e == null || e === Infinity || e <= y || e > now) return d;
  return m[1] + '–' + word;
}

// The CV's years: { years, at(y), changes(y), counts, undated }.
//   at(y)      -> the CV then (a copy)
//   changes(y) -> what that year brought: [{ id, sec, text, op: 'add' | 'change', was?, is? }]
//   totals(y)  -> { pubs, talks, awards }
//   counts     -> entries that began in each year;  undated: entries there throughout
export function careerOf(cv, now) {
  const base = JSON.parse(JSON.stringify(cv)); delete base.since; delete base.history; base.highlight = null;
  for (const v of base.versions || []) { delete v.pageLimit; delete v.since; }
  const secs = visibleSections(base), first = [];
  for (const s of secs) for (const it of s.items) for (const x of it.events || [it]) { const y = hasYear(x.date || x.year); if (y != null) first.push(y); }
  const least = first.length ? Math.min(...first) : now;

  const list = [];   // { id, s, x, from, quiet, at(y) }: at -> what's different then, null when not there
  for (const s of secs) {
    const word = openWord(s, secs), fixed = FIXED.test(s.title);
    let above = null;   // the dated row above, for undated ones: { group, from }
    for (const it of s.items) {
      if (s.kind === 'talks') {
        for (const e of it.events) list.push({ id: e.id, s, x: e, talk: it, from: hasYear(e.date), at: () => ({}) });
        continue;
      }
      const t = { id: it.id, s, x: it, from: null, at: () => ({}) };
      list.push(t);
      if (s.kind === 'publications') {
        const y = hasYear(it.year), st = +String(it.statusAt || '').slice(0, 4) || null;
        if (y == null) { t.from = forthcoming(it.year) && st ? st : now; t.quiet = !forthcoming(it.year); }
        else {
          t.from = st && st < y ? st : y;
          t.at = (n) => (n >= y ? {} : { year: 'Forthcoming', venue: it.journal || it.type ? '' : it.venue });
        }
      } else if (s.kind === 'entries') {
        const y = hasYear(it.date), ends = /^\s*[–-]/.test(it.date || '');   // ("–Jun 2019": the end of the row above)
        const up = above && above.group === (it.group || '') ? above.from : null;
        if (y != null && !(ends && up != null)) { t.from = y; above = { group: it.group || '', from: y }; } else t.from = up ?? y;
        if (t.from == null) t.from = inWords(it.text);
        if (y != null) t.at = (n) => { const d = dateAt(it.date, n, now, word, fixed); return d === it.date ? {} : { date: d }; };
      } else if (s.kind === 'list') t.from = inWords(it.text);
    }
  }
  // The first year in an entry's words, if it's one from this career (not "Philosophy, 1900–1950").
  function inWords(text) {
    const ys = spans(toPlain(text)).map((x) => Math.floor(x.lo / 12)).filter((y) => y >= least && y <= now + 1);
    return ys.length ? Math.min(...ys) : null;
  }
  for (const t of list) if (t.from != null) t.from = Math.min(t.from, now);
  const start = Math.min(now, ...list.filter((t) => t.from != null && !t.quiet).map((t) => t.from));
  const years = []; for (let y = start; y <= now; y++) years.push(y);
  const there = (t, y) => (t.from != null && t.from > y ? null : y >= now ? {} : t.at(y));

  function at(y) {
    const out = JSON.parse(JSON.stringify(base)), by = new Map(list.map((t) => [t.id, there(t, y)]));
    const keep = (x) => !by.has(x.id) || by.get(x.id) !== null;   // (hidden ones stay hidden)
    for (const s of out.sections) {
      s.items = s.items.filter((it) => (it.events ? (it.events = it.events.filter(keep)).length > 0 : keep(it)));
      for (const it of s.items) if (!it.events) Object.assign(it, by.get(it.id) || {});
    }
    return out;
  }
  const words = (t) => {
    if (t.talk) return toPlain(talkTitle(t.talk, t.x)) + (t.x.venue ? ', ' + toPlain(t.x.venue) : '');
    if (t.s.kind === 'publications') return toPlain(t.x.title || '') + (t.x.journal || t.x.book ? ', ' + toPlain(t.x.journal || t.x.book) : '');
    return toPlain(t.x.text || '');
  };
  const dateOf = (t, w) => (t.s.kind === 'publications' ? w.year ?? t.x.year : w.date ?? t.x.date) || '';
  function changes(y) {
    const out = [];
    for (const t of list) {
      if (t.from == null || t.quiet) continue;
      const b = y > start ? there(t, y - 1) : null, a = there(t, y); if (!a) continue;
      const row = { id: t.id, sec: toPlain(secTitle(t.s)), text: words(t) };
      if (!b) out.push({ ...row, op: 'add', is: dateOf(t, a) });
      else if (dateOf(t, b) !== dateOf(t, a)) out.push({ ...row, op: 'change', was: dateOf(t, b), is: dateOf(t, a) });
    }
    return out;
  }
  const count = (y, f) => list.filter((t) => t.from != null && !t.quiet && t.from <= y && f(t)).length;
  return {
    years, at, changes,
    counts: years.map((y) => list.filter((t) => t.from === y && !t.quiet).length),
    totals: (y) => ({ pubs: count(y, (t) => t.s.kind === 'publications'), talks: count(y, (t) => !!t.talk), awards: count(y, (t) => t.s.kind === 'entries' && FIXED.test(t.s.title)) }),
    undated: list.filter((t) => t.from == null).length,
  };
}
