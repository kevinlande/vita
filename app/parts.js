// Entry fields: a dated entry in a section of posts, degrees or grants can be written in parts
// (position, institution, place…) with a start and an end date, instead of one line. The parts
// live in it.parts; the line (it.text) and the date (it.date) are put together from them on each
// edit, so everything that prints a CV reads text and date as it always has, and a CV looks the
// same until a part is edited. An entry without parts keeps its one line (and can be split).
//
// The section's set: s.fields ('position' | 'degree' | 'grant' | 'none'), or guessed from its title.

export const FIELDSETS = {
  position: { label: 'Position, institution, place', parts: [['role', 'Position'], ['org', 'Institution'], ['place', 'Place']] },
  degree: { label: 'Degree, field, institution', parts: [['degree', 'Degree'], ['field', 'Field'], ['org', 'Institution'], ['place', 'Place']] },
  grant: { label: 'Grant, funder, amount, role', parts: [['title', 'Grant or award'], ['funder', 'Funder'], ['amount', 'Amount'], ['role', 'Your role']] },
};
// (more: anything after, such as "with a reduced teaching load", in every set.)
export const MORE = ['more', 'More'];

export function guessFields(title) {
  const t = String(title || '').toLowerCase();
  if (/grant|award|fellowship|funding|honou?r|prize|scholarship/.test(t)) return 'grant';
  if (/education|degree/.test(t)) return 'degree';
  if (/employ|position|appointment|career|experience/.test(t)) return 'position';
  return null;
}
// The section's set, or null (one line). Only dated entries have them.
export function fieldsetOf(s) {
  if (!s || s.kind !== 'entries') return null;
  const k = s.fields === 'none' ? null : s.fields || guessFields(s.title);
  return k && FIELDSETS[k] ? k : null;
}

const clean = (x) => String(x || '').trim();

// The line: the parts with commas, "more" after; a grant's role in brackets.
export function composeText(set, p) {
  if (set === 'grant') {
    const head = [p.title, p.funder, p.amount].map(clean).filter(Boolean).join(', ');
    return [head + (clean(p.role) ? (head ? ' ' : '') + '(' + clean(p.role) + ')' : ''), clean(p.more)].filter(Boolean).join(', ');
  }
  if (set === 'degree' && p.join === 'in' && clean(p.degree) && clean(p.field)) {   // "Ph.D. in Philosophy" kept so
    return [clean(p.degree) + ' in ' + clean(p.field), p.org, p.place, p.more].map(clean).filter(Boolean).join(', ');
  }
  return [...FIELDSETS[set].parts.map(([k]) => p[k]), p.more].map(clean).filter(Boolean).join(', ');
}

// The date: "2019–2021", or "2019–21" when the section writes its ranges that way; "2021–present".
export function composeDate(p, s) {
  const from = clean(p.from), to = p.now ? 'present' : clean(p.to);
  if (!to || to === from) return from;
  if (!from) return to === 'present' ? '' : to;
  let end = to;
  const short = s && s.items.some((it) => /\b(\d{4})\s*–\s*\d{2}\b(?!\d)/.test(it.date || ''));
  if (short && /^\d{4}$/.test(from) && /^\d{4}$/.test(to) && from.slice(0, 2) === to.slice(0, 2)) end = to.slice(2);
  return from + '–' + end;
}

// One line into parts: comma-separated pieces in the set's order (the rest go to "more"); a
// grant's role from brackets at the end. A first guess, shown for checking.
export function splitText(set, text) {
  let t = clean(text), role = '';
  const p = {};
  if (set === 'grant') { const m = /\s*\(([^()]+)\)\s*$/.exec(t); if (m) { role = m[1].trim(); t = t.slice(0, m.index); } }
  const bits = splitCommas(t), names = FIELDSETS[set].parts.map(([k]) => k).filter((k) => !(set === 'grant' && k === 'role'));
  // A degree's "Ph.D. in Philosophy": the field after "in".
  if (set === 'degree' && bits.length) { const m = /^(.+?)\s+in\s+(.+)$/.exec(bits[0]); if (m) { bits.splice(0, 1, m[1], m[2]); p.join = 'in'; } }
  names.forEach((k, i) => { if (bits[i]) p[k] = bits[i]; });
  if (bits.length > names.length) p.more = bits.slice(names.length).join(', ');
  if (role) p.role = role;
  return p;
}
// Commas outside brackets and *emphasis*.
function splitCommas(t) {
  const out = []; let depth = 0, em = false, cur = '';
  const chars = [...t];
  chars.forEach((ch, i) => {
    if (ch === '(' || ch === '[') depth++;
    else if ((ch === ')' || ch === ']') && depth) depth--;
    else if (ch === '*') em = !em;
    const inNumber = /\d/.test(chars[i - 1] || '') && /\d/.test(chars[i + 1] || '');   // ($65,000)
    if (ch === ',' && !depth && !em && !inNumber) { out.push(cur.trim()); cur = ''; } else cur += ch;
  });
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}
// "2019–21" -> from 2019, to 2021; "Sep 2021–present" -> from Sep 2021, now.
export function splitDate(date) {
  const d = clean(date), m = /^(.*?)\s*[–-]\s*(.*)$/.exec(d);
  if (!m) return d ? { from: d } : {};
  const from = m[1].trim(), to = m[2].trim();
  if (!to || /^(present|current|now|ongoing|today)$/i.test(to)) return { from, now: true };
  const y = /(\d{4})\s*$/.exec(from);
  return { from, to: /^\d{1,2}$/.test(to) && y ? y[1].slice(0, 4 - to.length) + to : to };
}

// Put the line and the date together again after a part changed.
export function applyParts(it, s) {
  const set = fieldsetOf(s); if (!set || !it.parts) return;
  it.text = composeText(set, it.parts);
  it.date = composeDate(it.parts, s);
}
// Split an entry into parts (keeping its line and date as they are until a part is edited).
export function splitEntry(it, s) {
  const set = fieldsetOf(s); if (!set) return false;
  it.parts = { ...splitText(set, it.text), ...splitDate(it.date) };
  return true;
}
