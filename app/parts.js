// Entry fields: a dated entry in a section of posts, degrees, grants, courses, supervision, service or media can be written in parts
// (position, institution, place…) with a start and an end date, instead of one line. The parts
// live in it.parts; the line (it.text) and the date (it.date) are put together from them on each
// edit, so everything that prints a CV reads text and date as it always has, and a CV looks the
// same until a part is edited. An entry without parts keeps its one line (and can be split).
//
// The section's set: s.fields (a key of FIELDSETS | 'none'), or guessed from its title.

import { splitLead } from './text.js?v=2026-12-23.05';

export const FIELDSETS = {
  position: { label: 'Position, institution, place', parts: [['role', 'Position'], ['org', 'Institution'], ['place', 'Place']] },
  degree: { label: 'Degree, field, institution', parts: [['degree', 'Degree'], ['field', 'Field'], ['org', 'Institution'], ['place', 'Place']] },
  grant: { label: 'Grant, funder, amount, role', parts: [['title', 'Grant or award'], ['funder', 'Funder'], ['amount', 'Amount'], ['role', 'Your role']] },
  course: { label: 'Course, code, institution', parts: [['title', 'Course'], ['code', 'Course code', 'PHIL 3200'], ['org', 'Institution']], list: [['title', 'Course'], ['code', 'Course code', 'PHIL 3200'], ['terms', 'Terms taught', 'Fall 2024, Winter 2026']] },
  supervision: { label: 'Student, role, program, thesis', parts: [['student', 'Student'], ['role', 'Degree and your role', 'PhD committee'], ['program', 'Program or department'], ['title', 'Thesis or project title']] },
  service: { label: 'Role, committee, institution', parts: [['role', 'Your role', 'Chair'], ['body', 'Committee, journal or organization'], ['org', 'Institution']] },
  media: { label: 'Title, outlet, link', parts: [['title', 'Title'], ['outlet', 'Outlet', 'Aeon'], ['format', 'Format, if not an article', 'podcast interview'], ['link', 'Link']] },
};
// The parts an entry has: a list of courses has no date column, so its terms are a part.
export const partsOf = (set, s) => (s && s.kind === 'list' && FIELDSETS[set].list) || FIELDSETS[set].parts;
// (more: anything after, such as "with a reduced teaching load", in every set.)
export const MORE = ['more', 'More'];

export function guessFields(title) {
  const t = String(title || '').toLowerCase();
  if (/grant|award|fellowship|funding|honou?r|prize|scholarship/.test(t)) return 'grant';
  if (/interests|statement|philosophy of teaching/.test(t)) return null;
  if (/teaching|courses|instructor/.test(t)) return 'course';
  if (/supervis|advising|advisees|mentor|(thesis|theses|dissertation) committee/.test(t)) return 'supervision';
  if (/service|committees|advisory/.test(t)) return 'service';
  if (/\bmedia\b|public (writing|philosophy|engagement|scholarship)|interviews|podcast|\bpress\b/.test(t)) return 'media';
  if (/education|degree/.test(t)) return 'degree';
  if (/employ|position|appointment|career|experience/.test(t)) return 'position';
  return null;
}
// The section's set, or null (one line). Dated entries have them, and plain lists of courses.
export function fieldsetOf(s) {
  if (!s || !(s.kind === 'entries' || (s.kind === 'list' && !s.inline && !s.columns))) return null;
  const k = s.fields === 'none' ? null : s.fields || guessFields(s.title);
  return k && FIELDSETS[k] && (s.kind === 'entries' || FIELDSETS[k].list) ? k : null;
}

const clean = (x) => String(x || '').trim();

// (points: bullets under the entry, a line each, in every set. The line, then these.)
const pointLines = (p) => String(p.points || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (/^[-•]\s/.test(l) ? l : '- ' + l)).join('\n');
export const composeText = (set, p) => [composeLine(set, p), pointLines(p)].filter(Boolean).join('\n');
// The line: the parts with commas, "more" after; a grant's role in brackets.
function composeLine(set, p) {
  if (set === 'grant') {
    const head = [p.title, p.funder, p.amount].map(clean).filter(Boolean).join(', ');
    return [head + (clean(p.role) ? (head ? ' ' : '') + '(' + clean(p.role) + ')' : ''), clean(p.more)].filter(Boolean).join(', ');
  }
  if (set === 'degree' && p.join === 'in' && clean(p.degree) && clean(p.field)) {   // "Ph.D. in Philosophy" kept so
    return [clean(p.degree) + ' in ' + clean(p.field), p.org, p.place, p.more].map(clean).filter(Boolean).join(', ');
  }
  if (set === 'course') {
    const c = clean(p.code), t = clean(p.title);
    return [c && t ? c + (p.sep || ': ') + t : c || t, p.org, p.terms, p.more].map(clean).filter(Boolean).join(', ');
  }
  if (set === 'supervision') {
    const who = clean(p.student) + (clean(p.program) ? (clean(p.student) ? ' ' : '') + '(' + clean(p.program) + ')' : '');
    const head = (p.order === 'name' ? [who, p.role] : [p.role, who]).map(clean).filter(Boolean).join(', '), t = clean(p.title);
    return [head + (t ? (head ? ': ' : '') + (/^[“"*]/.test(t) ? t : '“' + t + '”') : ''), clean(p.more)].filter(Boolean).join(', ');
  }
  if (set === 'media') {
    let t = clean(p.title); const after = clean(p.outlet) || clean(p.more), link = clean(p.link);
    if (t) t = '“' + t.replace(/^[“"]|[”"]$/g, '') + (after && !/[.,?!]$/.test(t) ? ',' : '') + '”';
    if (link) t = '[' + (t || link) + '](' + link + ')';
    const outlet = clean(p.outlet), o = outlet && (/[*[]/.test(outlet) ? outlet : '*' + outlet + '*');
    return [[t, o && (p.prep || '') + o, clean(p.format) && '(' + clean(p.format) + ')'].filter(Boolean).join(' '), clean(p.more)].filter(Boolean).join(o ? ', ' : ' ');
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
export function splitText(set, text, list) {
  const [lead, under] = splitLead(text); if (!under) return splitLine(set, text, list);
  const ls = under.split('\n'), plain = ls.every((l) => /^- \S/.test(l));
  return { ...splitLine(set, lead, list), points: plain ? ls.map((l) => l.slice(2)).join('\n') : under };
}
function splitLine(set, text, list) {
  if (set === 'course') return splitCourse(clean(text), list);
  if (set === 'supervision') return splitSupervision(clean(text));
  if (set === 'service') return splitService(clean(text));
  if (set === 'media') return splitMedia(clean(text));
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
// "PHIL 3200: Epistemology, York University"; in a list, "Epistemology, Fall 2024, Winter 2026".
const TERM = /^(?:(?:fall|autumn|winter|spring|summer|full[ -]year|year|michaelmas|hilary|trinity|lent|easter|semester)\b.*(?:\d{4}|[’']\d{2})(?:\s*[–/-]\s*\d{1,4})?|(?:19|20)\d{2}(?:\s*[–/-]\s*\d{1,4})?)$/i;
function splitCourse(t, list) {
  const p = {}, bits = splitCommas(t), terms = [];
  if (list) while (bits.length > 1 && TERM.test(bits[bits.length - 1])) terms.unshift(bits.pop());
  const m = /^((?:[A-Z][A-Za-z&/]{1,7}[ -]?)+\d{2,5}[A-Z]{0,2}(?:\.\d+)?)(\s*[:.–—-]\s+|\s+)(\S.*)$/.exec(bits[0] || '');
  if (m) { p.code = m[1]; if (m[2] !== ': ') p.sep = m[2]; bits[0] = m[3]; }
  // (In a list the institution is usually a heading, so a comma is the title's own.)
  if (list) p.title = bits.join(', ');
  else { if (bits[0]) p.title = bits[0]; if (bits[1]) p.org = bits[1]; if (bits.length > 2) p.more = bits.slice(2).join(', '); }
  if (terms.length) p.terms = terms.join(', ');
  return p;
}
// "PhD committee, Ana Moreno (Philosophy): “The thesis”", or "Ana Moreno (Philosophy), PhD committee".
const ROLE = /\b(ph\.?\s?d|m\.?\s?a|m\.?\s?sc|m\.?\s?phil|b\.?\s?a|committee|(co-?)?supervis\w*|thesis|dissertation|post-?doc\w*|advis[eo]\w*|examiner|reader|undergraduate|honou?rs|chair|mentor|director)\b/i;
function splitSupervision(t) {
  const p = {}; let head = t;
  const q = /^(.*?):\s*(“[^”]*”|"[^"]*"|\*[^*]+\*)\s*(?:,\s*)?(.*)$/.exec(t);
  if (q) { head = q[1]; p.title = q[2].replace(/^[“"]|[”"]$/g, ''); if (q[3]) p.more = q[3]; }
  const bits = splitCommas(head);
  let who = bits[0] || '', rest = bits.slice(1);
  if (rest.length && ROLE.test(bits[0].replace(/\([^)]*\)/g, ''))) { p.role = bits[0]; who = rest.shift(); }
  else if (rest.length && ROLE.test(rest[0])) { p.role = rest.shift(); p.order = 'name'; }
  const m = /^(.*\S)\s+\(([^()]+)\)$/.exec(who);
  if (m) { p.student = m[1]; p.program = m[2]; } else if (who) p.student = who;
  if (rest.length) p.more = [...rest, p.more].filter(Boolean).join(', ');
  return p;
}
// "Chair, Admissions Committee, York University"; a committee alone, or with its institution.
function splitService(t) {
  const bits = splitCommas(t), p = {};
  const body = (x) => /\b(committee|board|council|senate|panel|society|association|group|network)\b/i.test(x) && !/^(chair|co-?chair|member|editor|organi[sz]er|co-?organi[sz]er|director|representative|secretary|treasurer|president|referee|reviewer)\b/i.test(x);
  const names = bits.length < 2 || body(bits[0]) ? ['body', 'org'] : ['role', 'body', 'org'];
  names.forEach((k, i) => { if (bits[i]) p[k] = bits[i]; });
  if (bits.length > names.length) p.more = bits.slice(names.length).join(', ');
  return p;
}
// "[“A title,”](link) *Outlet* (podcast)", or with "for *Outlet*".
function splitMedia(t) {
  const m = /^(?:\[)?[“"](.+?),?[”"](?:\]\((\S+?)\))?,?\s*(?:((?:for|in|on) )?(\*[^*]+\*|\[[^\]]+\]\([^)]+\)))?\s*(?:\(([^()]*[a-z][^()]*)\))?\s*[.,]?\s*(.*)$/.exec(t);
  if (!m) return t ? { title: t.replace(/^[“"]|[”"]$/g, '') } : {};
  const p = { title: m[1] };
  if (m[2]) p.link = m[2];
  if (m[3] && m[4]) p.prep = m[3];
  if (m[4]) p.outlet = m[4].replace(/^\*([^*]+)\*$/, '$1');
  let more = m[6] || '';
  if (m[5]) { if (/\d{4}/.test(m[5])) more = '(' + m[5] + ')' + (more ? ' ' + more : ''); else p.format = m[5]; }
  if (more) p.more = more;
  return p;
}
// Commas outside brackets, “quotation marks” and *emphasis*.
function splitCommas(t) {
  const out = []; let depth = 0, em = false, cur = '';
  const chars = [...t];
  chars.forEach((ch, i) => {
    if (ch === '(' || ch === '[' || ch === '“') depth++;
    else if ((ch === ')' || ch === ']' || ch === '”') && depth) depth--;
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
  if (s.kind !== 'list') it.date = composeDate(it.parts, s);
}
// Split an entry into parts (keeping its line and date as they are until a part is edited).
export function splitEntry(it, s) {
  const set = fieldsetOf(s); if (!set) return false;
  it.parts = { ...splitText(set, it.text, s.kind === 'list'), ...(s.kind === 'list' ? {} : splitDate(it.date)) };
  return true;
}

// Split a section's one-line entries, only those whose line and date come back exactly as they
// were and whose parts look right (an imported CV's lines can be anything: several lines, prose,
// more commas than there are fields). Returns how many; dry: only count them.
const looksRight = (set, t) => !/\n/.test(splitLead(t.text)[0]) && splitLead(t.text)[0].length <= 220 && !(t.parts.amount && !/\d/.test(t.parts.amount)) && !(t.parts.more && ['position', 'degree', 'grant'].includes(set));
export function splitSection(s, dry) {
  const set = fieldsetOf(s); if (!set) return 0;
  let n = 0;
  for (const it of s.items) {
    if (it.parts || !String(it.text || '').trim()) continue;
    const t = { text: it.text, date: it.date }; splitEntry(t, s);
    if (!looksRight(set, t) || composeText(set, t.parts) !== it.text || (s.kind !== 'list' && composeDate(t.parts, s) !== (it.date || ''))) continue;
    n++; if (!dry) it.parts = t.parts;
  }
  return n;
}

// The kinds of section to choose from when adding one: a kind of the model's, and its fields.
export const SECTION_TYPES = [
  ['position', 'Employment or positions', 'Employment', 'entries', 'position'],
  ['degree', 'Education', 'Education', 'entries', 'degree'],
  ['publications', 'Publications', 'Publications', 'publications'],
  ['talks', 'Talks', 'Talks', 'talks'],
  ['grant', 'Grants and awards', 'Grants & Awards', 'entries', 'grant'],
  ['course', 'Teaching', 'Teaching', 'entries', 'course'],
  ['supervision', 'Student supervision', 'Student Supervision', 'entries', 'supervision'],
  ['service', 'Service and committees', 'Service', 'entries', 'service'],
  ['media', 'Public writing and media', 'Public Writing & Media', 'entries', 'media'],
  ['entries', 'Something else, with dates', '', 'entries', 'none'],
  ['list', 'Something else, a plain list', '', 'list', 'none'],
  ['text', 'A paragraph', '', 'text'],
];
// The type a section's name suggests. known: the kind importing would read it as.
export function typeOfName(name, known) {
  if (known === 'publications' || known === 'talks' || known === 'text') return known;
  const f = guessFields(name);
  return f || (known === 'list' ? 'list' : 'entries');
}
