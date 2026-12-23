// Put things back as they were in a snapshot: an entry deleted, left out, reworded or moved since,
// or the details, a title, the order, the style. Everything else on the CV stays as it is now.
//
// What a version decides (what's in it, order, titles, style, date filter) is put back in the
// version the snapshot was taken of (the open one, if that's gone); an entry's words are shared by
// all versions. rows are compareSnap's (snapdiff.js), each with its group: { key, id, now? } for an
// entry, { key: 'other', k, id? } for the rest.

import { syncIn, setIn, inVersion } from './versions.js?v=2026-12-23.06';
import { same, runAt } from './groups.js?v=2026-12-23.06';
import { placeByType } from './bytype.js?v=2026-12-23.06';

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
// Not an entry's words: these stay as they are now.
const KEEP = new Set(['id', 'hidden', 'hl', 'added', 'about', 'via', 'events', 'n', 'group', 'subgroup']);
export const PERSON = ['name', 'pronouns', 'address', 'address2', 'email', 'phone', 'website', 'orcid', 'links'];

function find(cv, id) {
  for (const s of cv.sections) for (const it of s.items) {
    if (it.id === id && !it.events) return { s, it };
    for (const ev of it.events || []) if (ev.id === id) return { s, it, ev };
  }
  return null;
}
const words = (to, from) => {
  for (const k of new Set([...Object.keys(to), ...Object.keys(from)])) if (!KEEP.has(k)) { if (from[k] === undefined) delete to[k]; else to[k] = clone(from[k]); }
};
// -> index in list for x, by its neighbours in the snapshot's list: after the nearest one before it
// that's still there, else before the nearest one after it; -1 if none is. ok: which neighbours count.
function beside(list, x, was, ok = () => true) {
  const i = was.findIndex((y) => y.id === x.id), at = (y) => list.findIndex((z) => z.id === y.id && ok(z));
  for (let j = i - 1; j >= 0; j--) { const k = at(was[j]); if (k >= 0) return k + 1; }
  for (let j = i + 1; j < was.length; j++) { const k = at(was[j]); if (k >= 0) return k; }
  return -1;
}
// An entry (or talk) into section s, under the heading it had, near the entries it was near.
function settle(s, it, old, wasItems) {
  s.items = s.items.filter((x) => x !== it);
  if (s.byType) { delete it.group; delete it.subgroup; s.items.push(it); placeByType(s, it); return; }
  for (const k of ['group', 'subgroup']) if (old[k]) it[k] = old[k]; else delete it[k];
  const items = s.items, me = { ...it, id: old.id };
  let at = beside(items, me, wasItems, (z) => same(z, it, 's'));
  if (at < 0) for (let j = items.length - 1; j >= 0; j--) if (same(items[j], it, 's')) { at = j + 1; break; }
  // Its heading is gone: after the whole of the one before it (within its group, if that's there).
  if (at < 0) {
    const inG = it.group && items.some((z) => same(z, it, 'g'));
    at = beside(items, me, wasItems, (z) => !inG || same(z, it, 'g'));
    if (!it.group && !it.subgroup) at = 0;
    else if (at < 0) at = items.length;
    else if (at > 0) at = runAt(items, at - 1, inG ? 's' : 'g')[1];
  }
  items.splice(at, 0, it);
}

// Let an entry print in the open version, and nothing with it: the others of a section (or a talk)
// that was left out stay out.
function reveal(s, it, ev) {
  const hide = (x) => { for (const y of x.events || [x]) if (y !== it && y !== ev) y.hidden = true; };
  if (s.hidden) { delete s.hidden; for (const x of s.items) if (x !== it) hide(x); else if (ev) hide(x); }
  if (ev && it.hidden) { delete it.hidden; hide(it); }
  delete (ev || it).hidden;
}

// Put rows back, in place. target: the version's id. -> how many were
export function putBack(cv, snap, snapshot, rows) {
  const home = cv.current, target = cv.versions.some((v) => v.id === snapshot.versionId) ? snapshot.versionId : home;
  if (target !== home) syncIn(cv, target);
  // What's made again is in the other versions if it was in them then (one made since: as a new entry is).
  const others = (x) => { for (const v of cv.versions) if (v.id !== target) { const p = snap.versions.find((y) => y.id === v.id); setIn(cv, v, x.id, p ? inVersion(snap, p, x.id) : v.mode !== 'picked'); } };
  const again = (x, more) => { const y = { ...clone(x), ...more }; delete y.hidden; others(y); return y; };
  const section = (old) => {
    let s = cv.sections.find((x) => x.id === old.id); if (s) return s;
    s = again(old, { items: [] }); delete s.vtitle; if (old.vtitle) s.vtitle = old.vtitle;
    const at = beside(cv.sections, s, snap.sections); cv.sections.splice(at < 0 ? cv.sections.length : at, 0, s);
    return s;
  };
  // The talk a presentation was of: by its id, or its title in that section; or made again, without the others.
  const talk = (old, s) => {
    const has = cv.sections.flatMap((x) => (x.kind === 'talks' ? x.items : [])).find((x) => x.id === old.id) || s.items.find((x) => x.events && x.title === old.title);
    if (has) return has;
    const it = again(old, { events: [] }); settle(s, it, old, snap.sections.find((x) => x.id === s.id).items); return it;
  };
  const intoTalk = (it, ev, old) => { const at = beside(it.events, { id: old.ev.id }, old.it.events); it.events.splice(at < 0 ? it.events.length : at, 0, ev); };

  let n = 0;
  for (const r of rows) {
    if (r.key === 'other') { if (rest(cv, snap, r)) n++; continue; }
    const old = find(snap, r.id); if (!old) continue;
    let u = find(cv, r.now || r.id);
    if (r.key === 'out') { if (!u) continue; reveal(u.s, u.it, u.ev); n++; continue; }
    if (r.key === 'gone') {
      if (u) continue;
      const s = section(old.s);
      if (old.ev) { const it = talk(old.it, s), ev = again(old.ev); intoTalk(it, ev, old); reveal(cv.sections.find((x) => x.items.includes(it)), it, ev); }
      else { const it = again(old.it); settle(s, it, old.it, old.s.items); reveal(s, it); }
      n++; continue;
    }
    if (r.key !== 'changed' || !u) continue;
    if (u.ev) {
      words(u.ev, old.ev);
      // Moved to another talk since: back to its own (whose title may be what changed).
      if (u.it.id !== old.it.id && u.it.title !== old.it.title) {
        u.it.events = u.it.events.filter((x) => x !== u.ev);
        const it = talk(old.it, section(old.s)); intoTalk(it, u.ev, old);
        u = { s: cv.sections.find((x) => x.items.includes(it)), it, ev: u.ev };
      }
      words(u.it, old.it);
    } else words(u.it, old.it);
    const s = section(old.s), moved = u.s !== s;
    if (moved) u.s.items = u.s.items.filter((x) => x !== u.it);
    if (moved || (s.byType ? true : (u.it.group || '') !== (old.it.group || '') || (u.it.subgroup || '') !== (old.it.subgroup || ''))) {
      if (!moved && s.byType) placeByType(s, u.it); else settle(s, u.it, old.it, old.s.items);
    }
    if (moved) reveal(s, u.it, u.ev);
    n++;
  }
  if (target !== home) syncIn(cv, home);
  return n;
}

// What isn't an entry's.
function rest(cv, snap, { k, id }) {
  const s = id && cv.sections.find((x) => x.id === id), p = id && snap.sections.find((x) => x.id === id);
  if (k === 'person') {
    const a = snap.person || {}, b = cv.person || (cv.person = {});
    for (const f of PERSON) if (a[f] === undefined) delete b[f]; else b[f] = clone(a[f]);
  } else if (k === 'title' && s && p) {
    if (p.vtitle) s.vtitle = p.vtitle; else { delete s.vtitle; s.title = p.title; }
  } else if (k === 'note' && s && p) { if (p.note) s.note = p.note; else delete s.note; }
  else if (k === 'order') {
    // The sections the snapshot has, in its order, in the places they take now; the others stay put.
    const then = snap.sections.map((x) => x.id), l = cv.sections.filter((x) => then.includes(x.id)).sort((a, b) => then.indexOf(a.id) - then.indexOf(b.id));
    cv.sections = cv.sections.map((x) => (then.includes(x.id) ? l.shift() : x));
  } else if (k === 'style') cv.style = clone(snap.style);
  else if (k === 'since') { if (snap.since) cv.since = clone(snap.since); else delete cv.since; }
  else return false;
  return true;
}
