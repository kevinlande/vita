// Groups and subgroups in a section: not stored on their own, but as the group and subgroup of the
// entries under them. A heading is a run of neighbouring entries with the same group (and, for a
// subgroup, the same subgroup); these helpers find, move and retag those runs.

const gOf = (it) => it.group || '', sOf = (it) => it.subgroup || '';
// lvl: 'g' (the same group) or 's' (the same group and subgroup).
export const same = (a, b, lvl) => gOf(a) === gOf(b) && (lvl === 'g' || sOf(a) === sOf(b));

// The run [from, to) of entries around index i.
export function runAt(items, i, lvl) {
  let a = i, b = i + 1;
  while (a > 0 && same(items[a - 1], items[i], lvl)) a--;
  while (b < items.length && same(items[b], items[i], lvl)) b++;
  return [a, b];
}

export function setPlace(it, group, subgroup) {
  if (group) it.group = group; else delete it.group;
  if (subgroup) it.subgroup = subgroup; else delete it.subgroup;
}

// Every group, and group › subgroup, in the order they come (once each): the choices for "In".
export function places(items) {
  const out = [], seen = new Set();
  const add = (group, subgroup) => { const k = group + '\u0001' + subgroup; if (!seen.has(k)) { seen.add(k); out.push({ group, subgroup }); } };
  for (const it of items) {
    if (gOf(it)) add(gOf(it), '');
    if (sOf(it)) add(gOf(it), sOf(it));
  }
  return out;
}

// Move one entry into a group (and subgroup): it goes to the end of that place, or, for a place
// with no entries yet, to the end of its group, or to the end of the section ("No group": the top).
export function moveTo(items, id, group, subgroup) {
  const i = items.findIndex((x) => x.id === id); if (i < 0) return -1;
  const [it] = items.splice(i, 1);
  setPlace(it, group, subgroup);
  let at = -1;
  for (let j = items.length - 1; j >= 0; j--) if (same(items[j], it, 's')) { at = j + 1; break; }
  if (at < 0 && group) for (let j = items.length - 1; j >= 0; j--) if (gOf(items[j]) === group) { at = j + 1; break; }
  if (at < 0) at = group || subgroup ? items.length : 0;
  items.splice(at, 0, it);
  return at;
}

// One step up (dir -1) or down (+1) for an entry. At the edge of its group or subgroup it first
// joins the neighbouring one, staying where it is; otherwise it swaps with its neighbour.
// Returns { into: { group, subgroup } } or { to: index }, or null at the end of the section.
export function stepItem(items, i, dir) {
  const j = i + dir; if (j < 0 || j >= items.length) return null;
  if (!same(items[j], items[i], 's')) {
    setPlace(items[i], gOf(items[j]), sOf(items[j]));
    return { into: { group: gOf(items[j]), subgroup: sOf(items[j]) } };
  }
  items.splice(j, 0, items.splice(i, 1)[0]);
  return { to: j };
}

// A heading's step: a group past the group beside it; a subgroup past the subgroup beside it in
// the same group. Returns true if it moved.
export function stepRun(items, first, lvl, dir) {
  const i = items.findIndex((x) => x.id === first); if (i < 0) return false;
  const [a, b] = runAt(items, i, lvl);
  if (dir < 0) {
    if (a === 0 || (lvl === 's' && gOf(items[a - 1]) !== gOf(items[a]))) return false;
    const [pa] = runAt(items, a - 1, lvl);
    items.splice(pa, 0, ...items.splice(a, b - a));
  } else {
    if (b >= items.length || (lvl === 's' && gOf(items[b]) !== gOf(items[a]))) return false;
    const [, nb] = runAt(items, b, lvl);
    const block = items.splice(a, b - a);
    items.splice(nb - block.length, 0, ...block);
  }
  return true;
}

// Dropped by dragging: ids are the entries that move (one entry, or a heading's run); prev is what
// is just above the drop point ({ item: id } or { head: 'g' | 's', first: id }) and next what is
// just below, either of them null at the ends. what: 'item', 'g' or 's'.
export function drop(items, ids, what, prev, next) {
  const byId = (id) => items.find((x) => x.id === id);
  const moving = ids.map(byId).filter(Boolean); if (!moving.length) return false;
  const rest = items.filter((x) => !ids.includes(x.id));
  const idx = (id) => rest.findIndex((x) => x.id === id);
  // Where it lands: after the entry above, or at a heading's first entry, or at the top.
  let at;
  if (!prev) at = 0;
  else if (prev.item) at = idx(prev.item) + 1;
  else at = idx(prev.first);
  // What it joins: the place just above (a group heading: the group, no subgroup), else below.
  const ref = prev || next;
  let place = null;
  if (ref) {
    const r = byId(ref.item || ref.first);
    if (r) place = ref.head === 'g' ? { group: gOf(r), subgroup: '' } : { group: gOf(r), subgroup: sOf(r) };
  }
  if (what === 'g') {
    // A group goes between groups: after the whole group above.
    if (at > 0) { const [, b] = runAt(rest, at - 1, 'g'); at = b; }
    place = null;
  } else if (what === 's') {
    // A subgroup goes between subgroups of the group it joins.
    if (prev && prev.item && at > 0) { const [, b] = runAt(rest, at - 1, 's'); at = b; }
    if (place) place = { group: place.group, subgroup: null };
  }
  rest.splice(at, 0, ...moving);
  if (place) for (const it of moving) setPlace(it, place.group, place.subgroup === null ? sOf(it) : place.subgroup);
  const changed = rest.some((x, k) => x !== items[k]) || !!place;
  items.splice(0, items.length, ...rest);
  return changed;
}
