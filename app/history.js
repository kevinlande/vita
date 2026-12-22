// When things went on the CV, and what changed (docs/timeline-plan.md, stage 1).
//
// Every entry, talk and presentation carries `added` (YYYY-MM-DD). Two marks say how it's known:
//   via: 'import'  it came in from a file that day (it was on a CV before);
//   about: true    it was on the CV by that day, perhaps long before.
//
// cv.history = { from: 'YYYY-MM-DD' (kept since), filled: true (looked back once), log: [record] }
//   record: { d: day, op: 'edit' | 'remove' | 'back', of?: 'section' | 'talk' | 'event' | 'person',
//             id, sec, talk?, was: { the old values of what changed; all of them when removed },
//             from?: the section (or, for a presentation, the talk) it was in before }
// One record per entry per day, against how it stood when the day began: put back as it was, the
// record goes. What's added and changed on one day is only `added`. The log never prints.
//
// It is worked out by comparing the CV with the copy last saved, as it's saved (record), so every
// way of changing the CV, undo included, is covered. Old records and dates come from the daily
// backups and snapshots, once (backfill).

import { dashDate } from './model.js?v=2026-12-22.08';

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
// Not the entry's words: how it shows, what's worked out from other fields, and these dates.
const SKIP = new Set(['id', 'hidden', 'hl', 'parts', 'n', 'events', 'items', 'added', 'about', 'via', 'statusAt']);
const SECTION = ['title', 'note', 'kind'], PERSON = ['name', 'pronouns', 'address', 'address2', 'email', 'phone', 'website', 'orcid', 'links'];

const fieldsOf = (x, only) => {
  const out = {};
  for (const k of only || Object.keys(x)) if (only || !SKIP.has(k)) { const v = x[k]; if (v != null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)) out[k] = v; }
  return out;
};
const same = (k, a, b) => {
  if (k === 'date' && typeof a === 'string' && typeof b === 'string') return dashDate(a) === dashDate(b);
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
};
const keyOf = (r) => (r.of || '') + ':' + r.id;

// Everything with words of its own, by key.
function index(cv) {
  const m = new Map(), put = (t) => { const k = keyOf(t); if (t.id && !m.has(k)) m.set(k, t); };
  if (cv.person) put({ of: 'person', id: 'person', x: cv.person, f: fieldsOf(cv.person, PERSON) });
  for (const s of cv.sections || []) {
    put({ of: 'section', id: s.id, x: s, f: fieldsOf(s, SECTION) });
    (s.items || []).forEach((it, i) => {
      if (!Array.isArray(it.events)) { put({ id: it.id, sec: s.id, x: it, i, f: fieldsOf(it) }); return; }
      put({ of: 'talk', id: it.id, sec: s.id, x: it, i, f: fieldsOf(it) });
      for (const e of it.events) put({ of: 'event', id: e.id, sec: s.id, talk: it.id, x: e, f: fieldsOf(e) });
    });
  }
  return m;
}
const place = (t) => (t.of === 'event' ? t.talk : t.sec);
const dates = (to, x) => { for (const k of ['added', 'about', 'via']) if (x[k] != null) to[k] = x[k]; };
const newThatDay = (x, day) => x.added === day && !x.about;

// Bring cv's dates and history up to date with what changed since prev (the copy last saved,
// whose history it carries on).
export function record(prev, cv, day) {
  const P = index(prev), C = index(cv), h = clone(prev.history) || { from: day, log: [] };
  let log = h.log || [];
  const drop = (k, op) => { const i = log.findIndex((r) => r.d === day && r.op === op && keyOf(r) === k); return i < 0 ? null : log.splice(i, 1)[0]; };
  const edited = (k, c, was, from) => {   // was: field -> how it stood when the day began
    for (const f of Object.keys(was)) if (same(f, was[f], c.f[f])) delete was[f];
    if (from != null && from === place(c)) from = null;
    if (!Object.keys(was).length && from == null) return;
    const r = { d: day, op: 'edit', ...(c.of ? { of: c.of } : {}), id: c.id };
    if (c.sec) r.sec = c.sec;
    if (c.talk) r.talk = c.talk;
    r.was = was; if (from != null) r.from = from;
    log.push(r);
  };
  for (const [k, c] of C) {
    const p = P.get(k);
    if (!p) {
      const gone = drop(k, 'remove');
      if (gone) {   // taken off today and put back
        if (!c.x.added) dates(c.x, gone.was);
        const { added, about, via, ...was } = gone.was;
        for (const f of Object.keys(c.f)) if (!(f in was)) was[f] = null;
        edited(k, c, was, gone.of === 'event' ? gone.talk : gone.sec);
        continue;
      }
      const last = log.filter((r) => r.op !== 'edit' && keyOf(r) === k).pop();
      if (last && last.op === 'remove') {
        if (!c.x.added) dates(c.x, last.was);
        log.push({ d: day, op: 'back', ...(c.of ? { of: c.of } : {}), id: c.id, ...(c.sec ? { sec: c.sec } : {}), ...(c.talk ? { talk: c.talk } : {}) });
        continue;
      }
      // (Vita dates what's made in it; an entry without a date came from a file.)
      if (!c.x.added && c.of !== 'person') { c.x.added = day; if (!c.of || c.of === 'event') c.x.via = 'import'; }
      continue;
    }
    if (!c.x.added && p.x.added) dates(c.x, p.x);
    if (newThatDay(c.x, day)) { drop(k, 'edit'); continue; }
    const r = drop(k, 'edit'), was = r ? r.was : {};
    for (const f of new Set([...Object.keys(p.f), ...Object.keys(c.f)])) {
      if (f in was || same(f, p.f[f], c.f[f])) continue;
      if (c.of === 'person' && p.f[f] == null) continue;   // (details filled in for the first time)
      was[f] = clone(p.f[f]) ?? null;
    }
    edited(k, c, was, r && r.from != null ? r.from : place(p) !== place(c) ? place(p) : null);
  }
  for (const [k, p] of P) {
    if (C.has(k)) continue;
    const back = drop(k, 'back'), e = drop(k, 'edit');
    if (back || newThatDay(p.x, day)) continue;   // came and went in a day
    const was = { ...clone(p.f), ...((e && e.was) || {}) };
    for (const f of Object.keys(was)) if (was[f] == null) delete was[f];
    dates(was, p.x);
    const r = { d: day, op: 'remove', ...(p.of ? { of: p.of } : {}), id: p.id };
    if (p.sec) r.sec = p.of !== 'event' && e && e.from != null ? e.from : p.sec;
    if (p.talk) r.talk = e && e.from != null ? e.from : p.talk;
    if (p.i != null) r.i = p.i;
    r.was = was; log.push(r);
  }
  h.log = log; cv.history = h;
  return cv;
}

// A CV just made, from a file or a template: what's in it came in today.
export function begin(cv, day) {
  if (cv.history) return cv;
  record({ sections: [] }, cv, day);
  cv.history = { from: day, filled: true, log: [] };
  return cv;
}

const usable = (c) => c && c.version === 2 && Array.isArray(c.sections);

// Look back, once, for a CV from before dates and history were kept.
// backups: [{ date, cv }] oldest first. Vita copies the CV just before the first save of a day,
// so each is how it stood that morning, and what differs from the next was changed that day.
// snaps: [{ date, cv }], for what was there before the first backup.
export function backfill(cv, backups, snaps, day) {
  const kept = cv.history, until = kept ? kept.from : day;
  const B = backups.filter((b) => usable(b.cv) && b.date <= until).map((b) => ({ date: b.date, cv: clone(b.cv) }));
  const S = snaps.filter((s) => s.cv && Array.isArray(s.cv.sections)).sort((a, b) => (a.date < b.date ? -1 : 1)).map((s) => ({ date: s.date, has: index(s.cv) }));
  const by = (c, date) => {
    for (const [k, t] of index(c)) {
      if (t.x.added || t.of === 'person' || t.of === 'section') continue;
      const s = S.find((x) => x.date <= date && x.has.has(k));
      t.x.added = s ? s.date : date; t.x.about = true;
    }
  };
  let log = [], from = until;
  if (B.length) {
    from = B[0].date; delete B[0].cv.history; by(B[0].cv, from);
    for (let i = 1; i < B.length; i++) record(B[i - 1].cv, B[i].cv, B[i - 1].date);
    const last = B[B.length - 1];
    if (!kept) { record(last.cv, cv, last.date); log = cv.history.log; }
    else {
      const L = index(last.cv);
      for (const [k, t] of index(cv)) { const p = L.get(k); if (!t.x.added && p && p.x.added) dates(t.x, p.x); }
      log = (last.cv.history || { log: [] }).log.filter((r) => r.d < until);
    }
  }
  by(cv, day);
  cv.history = { from, filled: true, log: [...log, ...((kept && kept.log) || [])] };
  return cv;
}

// Dates and older records found by backfill (in `found`) into cv, which may have changed since.
export function takeBackfill(cv, found) {
  const F = index(found);
  for (const [k, t] of index(cv)) { const p = F.get(k); if (!t.x.added && p && p.x.added) dates(t.x, p.x); }
  const now = cv.history ? cv.history.log : [], have = new Set(now.map((r) => r.d + keyOf(r)));
  cv.history = { ...found.history, log: [...found.history.log.filter((r) => !have.has(r.d + keyOf(r))), ...now] };
  return cv;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? +m[3] + ' ' + MONTHS[m[2] - 1] + ' ' + m[1] : ''; };
export function addedText(x) {
  const d = dayText(x.added); if (!d) return '';
  return (x.about ? 'On your CV by ' : x.via === 'import' ? 'Imported ' : 'Added ') + d;
}
// Set by hand: known from then on. -> false when it isn't a day that can be meant.
export function setAdded(x, d, day) {
  if (!dayText(d) || d < '1950' || d > day) return false;
  x.added = d; delete x.about; delete x.via;
  return true;
}
