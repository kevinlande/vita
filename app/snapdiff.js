// What a snapshot holds, and what has changed since: the snapshot as it printed against the same
// version of the CV as it prints now (the open version, if that one is gone). Drawn by snapside.js.

import { visibleSections as visible, secTitle, dashDate, sinceOut } from './model.js?v=2026-12-23.02';
import { syncIn, currentVersion } from './versions.js?v=2026-12-23.02';
import { lineOf } from './year.js?v=2026-12-23.02';
import { toPlain } from './text.js?v=2026-12-23.02';
import { resolveStyle, PRESETS } from './cvstyle.js?v=2026-12-23.02';

const clone = (x) => JSON.parse(JSON.stringify(x));
const SKIP = new Set(['id', 'hidden', 'hl', 'parts', 'n', 'events', 'added', 'about', 'via', 'statusAt']);
const empty = (v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
const tidy = (k, v) => (empty(v) ? '' : k === 'date' ? dashDate(String(v)).trim() : typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : JSON.stringify(v));
// What isn't in an entry's line, said by name.
const NAMES = { type: 'Type', refereed: 'Refereed', format: 'Format', doi: 'DOI', url: 'Link', link: 'Link' };
const DETAILS = [['name', 'name'], ['pronouns', 'pronouns'], ['address', 'address'], ['address2', 'second address'], ['email', 'e-mail'], ['phone', 'phone'], ['website', 'website'], ['orcid', 'ORCID iD'], ['links', 'links']];

// Entries (each presentation of a talk is one), by id: { id, s, it, ev }.
function units(sections) {
  const m = new Map();
  for (const s of sections) for (const it of s.items || []) {
    if (Array.isArray(it.events)) { for (const ev of it.events) if (ev.id) m.set(ev.id, { id: ev.id, s, it, ev }); }
    else if (it.id) m.set(it.id, { id: it.id, s, it });
  }
  return m;
}
const fields = (u) => {
  const out = {};
  for (const x of [u.it, u.ev]) if (x) for (const k of Object.keys(x)) if (!SKIP.has(k)) { const v = tidy(k, x[k]); if (v) out[x === u.ev ? 'e.' + k : k] = v; }
  return out;
};

// The CV now, with the snapshot's version open. -> { cv, name, same }
export function nowFor(cv, snapshot) {
  const at = clone(cv), v = snapshot.versionId && at.versions.find((x) => x.id === snapshot.versionId);
  if (v && v.id !== at.current) syncIn(at, v.id);
  return { cv: at, name: currentVersion(at).name, same: !!v || !snapshot.versionId };
}

// snap: the snapshot's CV. ->
//   { holds: { sections, entries, style, since }, version, same,
//     added, back, changed, out, gone: [{ id, now, sec, line, was?, notes?, stuck? }], other: [{ k, id?, t }], elsewhere, n }
//   id: its id in the snapshot; now: on the CV; stuck: it can't be put back by itself (putback.js).
export function compareSnap(snap, cv, snapshot) {
  const now = nowFor(cv, snapshot), style = now.cv.style;
  const then = { ...snap, style }, secsThen = visible(snap), secsNow = visible(now.cv);
  const line = (u, c) => toPlain(lineOf(c, u.s, u)).replace(/\s+/g, ' ').trim();
  const A = units(secsThen), allA = units(snap.sections); let B = units(secsNow), allB = units(now.cv.sections);
  // The same words in the same section are the same entry, though its id is new (an older snapshot's
  // one-line list is made into entries when it's opened; an entry taken off and typed again).
  const lost = new Map(), as = new Map(), key = (u, c) => u.s.id + '\u0001' + line(u, c);
  for (const [id, u] of allA) if (!allB.has(id)) { const k = key(u, then); lost.set(k, [...(lost.get(k) || []), id]); }
  if (lost.size) for (const [id, u] of allB) if (!allA.has(id)) { const l = lost.get(key(u, now.cv)); if (l && l.length) as.set(id, l.shift()); }
  if (as.size) { const re = (m) => new Map([...m].map(([id, u]) => [as.get(id) || id, u])); B = re(B); allB = re(allB); }
  const row = (u, c, x) => ({ id: as.get(u.id) || u.id, now: u.id, sec: secTitle(u.s), line: line(u, c), name: toPlain(u.it.title || '').trim(), ...x });
  const out = { added: [], back: [], changed: [], out: [], gone: [], other: [], elsewhere: 0 };
  for (const [id, u] of B) {
    const p = A.get(id);
    if (!p) { (allA.has(id) ? out.back : out.added).push(row(u, now.cv)); continue; }
    const a = fields(p), b = fields(u), diff = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
    const notes = [];
    if (p.s.id !== u.s.id) notes.push('Moved from ' + secTitle(p.s) + ' to ' + secTitle(u.s));
    if (!diff.length && !notes.length) continue;
    const was = line(p, then), is = line(u, now.cv);
    if (diff.includes('group') || diff.includes('subgroup')) notes.push(b.group || b.subgroup ? 'Now under ' + [b.group, b.subgroup].filter(Boolean).map((x) => toPlain(x)).join(' › ') : 'No longer under ' + toPlain(a.subgroup || a.group));
    if (was === is) for (const k of diff) { const nm = NAMES[k.replace(/^e\./, '')]; if (nm) notes.push(nm + (!b[k] ? ' taken off' : !a[k] ? ' added' : ' changed')); }
    if (was === is && !notes.length) notes.push('A detail that isn’t in its line');
    // (Under headings by type, an entry's place follows its type.)
    const stuck = !!u.s.byType && p.s.id === u.s.id && diff.every((k) => k === 'group' || k === 'subgroup');
    out.changed.push(row(u, now.cv, { ...(was !== is ? { was } : {}), notes, ...(stuck ? { stuck } : {}) }));
  }
  for (const [id, u] of A) if (!B.has(id)) {
    const b = allB.get(id);
    if (!b) out.gone.push(row(u, then));
    else out.out.push(row(u, then, { now: b.id, ...(sinceOut(now.cv, b.s, b.ev || b.it) ? { stuck: true, notes: ['Ended before ' + now.cv.since.from + ', where this version starts'] } : {}) }));
  }
  for (const id of allB.keys()) if (!B.has(id) && !allA.has(id)) out.elsewhere++;

  // (An entry still empty says nothing.)
  for (const k of ['added', 'back', 'out', 'gone']) out[k] = out[k].filter((r) => r.line.replace(/[.\s]/g, ''));

  // Words that aren't an entry's: your details, the sections, the style, what's filtered.
  const pa = snap.person || {}, pb = now.cv.person || {}, det = DETAILS.filter(([k]) => tidy(k, pa[k]) !== tidy(k, pb[k])).map(([, l]) => l);
  if (det.length) out.other.push({ k: 'person', t: 'Your details: ' + det.join(', ') });
  const sa = new Map(secsThen.map((s) => [s.id, s])), sb = new Map(secsNow.map((s) => [s.id, s]));
  for (const [id, s] of sb) {
    const p = sa.get(id); if (!p) continue;
    if (secTitle(p) !== secTitle(s)) out.other.push({ k: 'title', id, t: '“' + secTitle(p) + '” is now called “' + secTitle(s) + '”' });
    if (tidy('note', p.note) !== tidy('note', s.note)) out.other.push({ k: 'note', id, t: 'The note beside “' + secTitle(s) + '”' });
  }
  const order = (l, m) => l.filter((s) => m.has(s.id)).map((s) => s.id).join();
  if (order(secsThen, sb) !== order(secsNow, sa)) out.other.push({ k: 'order', t: 'The order of the sections' });
  if (JSON.stringify(resolveStyle(snap.style)) !== JSON.stringify(resolveStyle(style))) out.other.push({ k: 'style', t: 'The style' });
  const from = (c) => (c.since && c.since.from) || '';
  if (from(snap) !== from(now.cv)) out.other.push({ k: 'since', t: from(now.cv) ? 'Now shows only work from ' + from(now.cv) + ' on' : 'No longer limited to work from ' + from(snap) + ' on' });

  const base = PRESETS.find((p) => p.id === String((snap.style || {}).base || (snap.style || {}).preset || '').split('@')[0]);
  out.holds = { sections: secsThen.map((s) => ({ id: s.id, title: secTitle(s), n: s.kind === 'talks' ? s.items.reduce((k, t) => k + t.events.length, 0) : s.items.length })), entries: A.size, left: allA.size - A.size, style: base ? base.name || base.label || '' : '', since: from(snap) };
  out.version = now.name; out.same = now.same;
  out.n = out.added.length + out.back.length + out.changed.length + out.out.length + out.gone.length + out.other.length;
  return out;
}

// Two lines word by word: [{ t: text, op: '' | '-' | '+' }].
export function wordDiff(a, b) {
  const bits = (t) => t.split(/(\s+|[,;:.()“”](?=\s|$|[)”,.;:])|[(“])/).filter(Boolean), A = bits(a), B = bits(b);
  if (A.length * B.length > 250000) return [{ t: a, op: '-' }, { t: b, op: '+' }];
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [], put = (t, op) => { const l = out[out.length - 1]; if (l && l.op === op) l.t += t; else out.push({ t, op }); };
  let i = 0, j = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { put(A[i], ''); i++; j++; }
    else if (i < A.length && (j >= B.length || L[i + 1][j] >= L[i][j + 1])) put(A[i++], '-');
    else put(B[j++], '+');
  }
  // A lone space between two changes belongs to them: "old words" reads better than "old" "words".
  const seq = [];
  for (let k = 0; k < out.length;) {
    let del = '', ins = '';
    if (!out[k].op) { seq.push(out[k++]); continue; }
    while (k < out.length && (out[k].op || (!out[k].t.trim() && out[k + 1] && out[k + 1].op))) { const x = out[k++]; if (x.op !== '+') del += x.t; if (x.op !== '-') ins += x.t; }
    if (del.trim()) seq.push({ t: del, op: '-' }); if (ins.trim()) seq.push({ t: ins, op: '+' });
    if (!del.trim() && !ins.trim()) seq.push({ t: ins || del, op: '' });
  }
  return seq;
}
