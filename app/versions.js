// Versions: ways of printing one CV. All versions share the CV's sections and entries; each has
// its own selection (what's left out), section order and highlighting. They share one style too,
// except a version given its own.
//
// In the file:  cv.versions = [{ id, name, mode, hide | show, order, highlight, titles }],
//               cv.current = the open version's id.
//   since: { from: 2020, secs: [section ids] }, entries ending before the year left out there
//   (while open: cv.since; see model.js sinceOut). pageLimit: pages it should fit on (a warning only).
//   titles: { sectionId: 'Selected publications' }, a section's own title in this version
//   (never in the first, whose titles are the sections' own). While open: s.vtitle.
//   look: the version's own style, if it has one. The open version's style is always cv.style, so
//   nothing else need know; while one with its own is open, the shared style waits in cv.baseStyle.
//   web: true, the Website: a version for the web page (webpane.js), kept after the others.
//   mode 'all':    everything is in it except the ids in hide (new entries come in);
//   mode 'picked': only the ids in show are in it (new entries stay out until ticked).
//
// While a version is open its selection, order and highlighting live where they always
// have (the hidden flags, the order of cv.sections, cv.highlight; s.vtitle), so the editor and
// the renderers need not know about versions. syncOut() writes them back into the version;
// syncIn() brings another version's in. The open version's own record may lag behind until
// then: always read it through these functions.

import { newId, sinceOut } from './model.js?v=2026-12-22.13';

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

// Everything that can be left out: sections, entries, talks and their presentations.
function* things(cv) {
  for (const s of cv.sections) {
    yield s;
    for (const it of s.items) {
      yield it;
      for (const ev of it.events || []) yield ev;
    }
  }
}

// A CV from before versions gets one, "Full", holding what it had.
export function ensureVersions(cv) {
  if (!cv) return cv;
  if (!(Array.isArray(cv.versions) && cv.versions.length)) delete cv.baseStyle;
  if (!(Array.isArray(cv.versions) && cv.versions.length && cv.versions.some((v) => v.id === cv.current))) {
    if (Array.isArray(cv.versions) && cv.versions.length) { cv.current = cv.versions[0].id; syncIn(cv, cv.current, true); }
    else { cv.versions = [{ id: 'full', name: 'Full', mode: 'all', hide: [], order: [], highlight: null }]; cv.current = 'full'; syncOut(cv); }
  }
  return shareStyle(cv);
}
// Files from before versions shared one style kept a style in each version: every version now
// takes Full's (the CV's own when Full is open, as its record may lag behind).
function shareStyle(cv) {
  const full = cv.versions[0];
  if (cv.current !== full.id && full.style) cv.style = clone(full.style);
  for (const v of cv.versions) delete v.style;
  // (A copy of Vita from before versions could have their own style may have saved it without
  // moving them: put the open version's style and the shared one back in their places.)
  const own = currentVersion(cv).look;
  if (own && !('baseStyle' in cv)) { cv.baseStyle = clone(cv.style); cv.style = clone(own); }
  else if (!own && 'baseStyle' in cv) { cv.style = cv.baseStyle; delete cv.baseStyle; }
  return cv;
}

// Does version v have its own style; the versions that use the shared one; all the styles.
export const ownStyle = (v) => !!(v && v.look);
export const sharing = (cv) => cv.versions.filter((v) => !v.look);
export function stylesOf(cv) {
  const own = {};
  for (const v of cv.versions || []) if (v.look) own[v.id] = v.id === cv.current ? cv.style : v.look;
  return { shared: 'baseStyle' in cv ? cv.baseStyle : cv.style, own };
}
// Give the open version its own style (starting as it looks now), or put it back on the shared one.
export function setOwnStyle(cv, on) {
  const v = currentVersion(cv); if (!v || !!v.look === !!on) return;
  if (on) { cv.baseStyle = clone(cv.style); v.look = clone(cv.style); }
  else { cv.style = cv.baseStyle; delete cv.baseStyle; delete v.look; }
}

export const currentVersion = (cv) => cv.versions.find((v) => v.id === cv.current);
// The versions for paper (and PDF), and the ones for the web.
export const printVersions = (cv) => cv.versions.filter((v) => !v.web);
export const webVersions = (cv) => cv.versions.filter((v) => v.web);
// (What a copy of a version doesn't take: being the Website, and what's published from it.)
const plainCopy = (v) => { const { web, publish, ...rest } = clone(v); return rest; };
export const isFirst = (cv) => cv.versions[0].id === cv.current;

// The open version's state (hidden flags etc.) into its record.
export function syncOut(cv) {
  const v = currentVersion(cv); if (!v) return cv;
  if (v.mode === 'picked') { v.show = [...things(cv)].filter((x) => !x.hidden && x.id).map((x) => x.id); delete v.hide; }
  else { v.hide = [...things(cv)].filter((x) => x.hidden && x.id).map((x) => x.id); delete v.show; }
  v.order = cv.sections.map((s) => s.id);
  const titles = Object.fromEntries(cv.sections.filter((s) => s.vtitle).map((s) => [s.id, s.vtitle]));
  if (Object.keys(titles).length) v.titles = titles; else delete v.titles;
  const { saved, ...hl } = cv.highlight || {};
  v.highlight = cv.highlight ? hl : null;
  if (cv.since && cv.since.from) v.since = clone(cv.since); else delete v.since;
  if (v.look && 'baseStyle' in cv) v.look = clone(cv.style);
  return cv;
}

// Open version id: its selection, order and highlighting become the CV's.
// (Saved highlight ranges are shared by all versions.)
export function syncIn(cv, id, keepCurrent) {
  const v = cv.versions.find((x) => x.id === id); if (!v) return cv;
  if (!keepCurrent) syncOut(cv);
  cv.current = id;
  const set = new Set(v.mode === 'picked' ? v.show || [] : v.hide || []);
  for (const x of things(cv)) {
    if (!x.id) continue;
    const out = v.mode === 'picked' ? !set.has(x.id) : set.has(x.id);
    if (out) x.hidden = true; else delete x.hidden;
  }
  for (const s of cv.sections) { const t = (v.titles || {})[s.id]; if (t) s.vtitle = t; else delete s.vtitle; }
  if (v.order && v.order.length) {
    const pos = new Map(v.order.map((sid, i) => [sid, i]));
    // Sections the version hasn't seen stay after the one they followed.
    let last = -1; const key = new Map();
    cv.sections.forEach((s, i) => { if (pos.has(s.id)) last = pos.get(s.id); key.set(s, pos.has(s.id) ? pos.get(s.id) : last + 0.001 * (i + 1)); });
    cv.sections = [...cv.sections].sort((a, b) => key.get(a) - key.get(b));
  }
  if (v.since) cv.since = clone(v.since); else delete cv.since;
  const shared = 'baseStyle' in cv ? cv.baseStyle : cv.style;
  if (v.look) { cv.baseStyle = shared; cv.style = clone(v.look); } else { cv.style = shared; delete cv.baseStyle; }
  const saved = cv.highlight && cv.highlight.saved;
  cv.highlight = v.highlight ? clone(v.highlight) : (saved && saved.length ? { on: false, from: cv.highlight.from, to: cv.highlight.to, mode: cv.highlight.mode } : null);
  if (cv.highlight && saved) cv.highlight.saved = saved;
  return cv;
}

// Is thing id in version v?
export function inVersion(cv, v, id) {
  if (v.id === cv.current) { const x = [...things(cv)].find((t) => t.id === id); return !!x && !x.hidden; }
  return v.mode === 'picked' ? (v.show || []).includes(id) : !(v.hide || []).includes(id);
}

// Put thing id in or out of version v (the open one through its hidden flag).
export function setIn(cv, v, id, on) {
  if (v.id === cv.current) {
    const x = [...things(cv)].find((t) => t.id === id); if (!x) return;
    if (on) delete x.hidden; else x.hidden = true;
    return;
  }
  const key = v.mode === 'picked' ? 'show' : 'hide';
  const want = v.mode === 'picked' ? on : !on;
  const list = (v[key] || []).filter((x) => x !== id);
  if (want) list.push(id);
  v[key] = list;
}

// A presentation counts for a talk: a talk is in a version when any presentation is.
export function talkIn(cv, v, talk) { return (talk.events || []).some((e) => inVersion(cv, v, e.id)); }

// A new version after the open one: a copy of it ('this') or everything ('all').
export function addVersion(cv, name, from = 'this') {
  syncOut(cv);
  const src = currentVersion(cv);
  const v = from === 'this'
    ? { ...plainCopy(src), id: newId('v'), name }
    : { id: newId('v'), name, mode: 'all', hide: [], order: clone(src.order), highlight: null };
  cv.versions.splice(Math.min(cv.versions.indexOf(src) + 1, printVersions(cv).length), 0, v);
  syncIn(cv, v.id, true);
  return v;
}

// The Website, after the other versions: it starts with what version fromId shows ('' for everything).
export function addWebsite(cv, name, fromId, id = newId('v')) {
  syncOut(cv);
  const src = cv.versions.find((v) => v.id === fromId), v = { ...(src ? plainCopy(src) : { mode: 'all', hide: [], order: clone(currentVersion(cv).order), highlight: null }), id, name, web: true };
  delete v.pageLimit;
  cv.versions.push(v);
  return v;
}

// Remove version id (never the last one that isn't the Website); if it was open, open its neighbour.
export function removeVersion(cv, id) {
  const i = cv.versions.findIndex((v) => v.id === id); if (i < 0) return null;
  if (!cv.versions[i].web && printVersions(cv).length < 2) return null;
  if (cv.current === id) syncIn(cv, cv.versions[i ? i - 1 : 1].id, true);
  const gone = cv.versions.splice(i, 1)[0];
  // One left: its style is simply the CV's.
  if (cv.versions.length === 1 && cv.versions[0].look) { delete cv.versions[0].look; delete cv.baseStyle; }
  return gone;
}

// Switch the open version's mode, keeping what's in it.
export function setMode(cv, mode) {
  const v = currentVersion(cv); if (v.mode === mode) return;
  v.mode = mode; syncOut(cv);
}

// A copy of the CV with every version's record up to date (to save or download).
export function forSave(cv) { return syncOut(clone(cv)); }

// The name for exported files: "Curriculum Vitae", or "Curriculum Vitae (Job market)".
export function exportName(cv, base = 'Curriculum Vitae') {
  const v = cv.versions && currentVersion(cv);
  return !v || isFirst(cv) ? base : base + ' (' + v.name.replace(/[\\/:*?"<>|]/g, '-') + ')';
}

// How much of the CV the open version prints: { secs, allSecs, entries, allEntries }.
export function counts(cv) {
  let secs = 0, entries = 0, allEntries = 0;
  for (const s of cv.sections) {
    if (!s.hidden) secs++;
    for (const it of s.items) {
      const evs = it.events;
      if (evs) for (const e of evs) { allEntries++; if (!s.hidden && !it.hidden && !e.hidden && !sinceOut(cv, s, e)) entries++; }
      else { allEntries++; if (!s.hidden && !it.hidden && !sinceOut(cv, s, it)) entries++; }
    }
  }
  return { secs, allSecs: cv.sections.length, entries, allEntries };
}

// A new version holding a snapshot's choices (what was in, the order, highlighting),
// applied to today's entries. snap: the snapshot's CV; it was saved with its version open.
export function versionFromSnapshot(cv, snap, name) {
  const rec = clone(syncOut(clone(snap)).versions.find((v) => v.id === snap.current));
  syncOut(cv);
  const v = { ...plainCopy(rec), id: newId('v'), name }; delete v.style;
  const at = Math.min(cv.versions.indexOf(currentVersion(cv)) + 1, printVersions(cv).length);
  cv.versions.splice(at, 0, v);
  syncIn(cv, v.id, true);
  return v;
}

// What a snapshot holds: the whole CV as it is now, with the open version's name.
export function snapshotOf(cv, name, date) {
  const { history, ...body } = forSave(cv);   // (the log of changes stays with the CV)
  return { snapshot: { name, date, version: currentVersion(cv).name, versionId: cv.current }, cv: body };
}
