// The CV data model. One JSON document:
//
// { version: 1,
//   person: { name, citeName, address: [lines], email, website, phone, pronouns, address2: [lines], links: [{ label, url }], orcid, updated },
//   sections: [ { id, title, note?, kind, columns?, items: [Item] } ] }
//
// kind:  'text'          one paragraph per item            {text}
//        'entries'       a date column and text            {date, text}
//        'list'          plain lines                       {text}
//        'publications'  structured references             {authors, year, title, venue, doi, note, status}
//        'talks'         talks, each with its presentations {title, events: [Event]}
//                        Event: {date, venue, refereed, format?, with?, title? (if given under another title)}
//                        section.order: 'date' (one line per presentation) or 'talk' (grouped)
// Every item may have group (bold heading, markdown) and subgroup (italic heading),
// plus hidden (left out of the printed CV), hl (true/false: highlight always/never),
// added (YYYY-MM-DD, when it went on the CV; with about or via, see history.js) and statusAt (YYYY-MM, when a reference's status changed).
// cv.highlight = { on, from: 'YYYY-MM', to: 'YYYY-MM', mode: 'started'|'active'|'added'|'picked', saved: [{name, from, to, mode}] }
// ('picked': no date range, only entries highlighted by hand.)
import { upgradeStyle } from './cvstyle.js?v=2026-12-23.06';

export const KINDS = {
  text: { label: 'Paragraph', fields: ['text'] },
  entries: { label: 'Dated entries', fields: ['date', 'text'] },
  list: { label: 'List', fields: ['text'] },
  publications: { label: 'Publications', fields: ['authors', 'year', 'title', 'journal', 'venue', 'doi', 'note', 'status'] },
  talks: { label: 'Talks', fields: ['title'] },
};

let counter = 0;
export function newId(prefix = 'i') {
  counter = (counter + 1) % 1e6;
  return prefix + Date.now().toString(36).slice(-5) + counter.toString(36) + Math.random().toString(36).slice(2, 5);
}

export function slug(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
}

// "**Lande, K.J.**" is bolded automatically: the person's name in authors, however it's
// written ("Lande, K.J.", "Lande, Kevin J.", "Kevin J. Lande", "K. J. Lande"), found by the
// family name and first initial in citeName ("Lande, K.J.").
// (Given as "Kevin J. Lande" instead, it's turned round first.)
export function citeForm(name) {
  const w = String(name || '').replace(/\*+/g, '').replace(/(?:,\s*[\p{Lu}][\p{L}.]{1,6}|,?\s+(?:Ph\.?\s?D|M\.?D|Ed\.?D|Jr|Sr|II|III|IV)\.?)+\s*$/u, '').replace(/^\s*(?:Dr|Prof|Professor|Mr|Ms|Mrs|Mx)\b\.?\s*/i, '').replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (w.length < 2 || !/^\p{L}/u.test(w[0]) || /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(name)) return '';   // (no telling which is the family name)
  let i = w.length - 1; while (i > 1 && /^\p{Ll}/u.test(w[i - 1])) i--;   // ("Ludwig van Beethoven": van Beethoven)
  const ini = w.slice(0, i).map((x) => x.split('-').filter(Boolean).map((y) => (/^(?:\p{Lu}\.){2,}$/u.test(y) ? y : [...y][0].toUpperCase() + '.')).join('-')).join('');
  return w.slice(i).join(' ') + ', ' + ini;
}
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function meFinder(citeName) {
  const m = /^\s*([^,]+?)\s*,\s*(\p{L})/u.exec(/,/.test(citeName || '') ? citeName : citeForm(citeName));
  if (!m) return null;
  const fam = reEsc(m[1]), ini = m[2];
  const apa = new RegExp('(?<![\\p{L}])' + fam + ',\\s*' + ini + '\\p{L}*\\.?(?:[\\s-]*\\p{Lu}\\p{L}*\\.?)*', 'u');
  const given = new RegExp('(?<![\\p{L}])' + ini + '[\\p{L}]*\\.?(?:\\s+\\p{Lu}[\\p{L}]*\\.?)*\\s+' + fam + '(?![\\p{L}])', 'u');
  return (text) => apa.exec(text) || given.exec(text);
}
export function boldSelf(authors, citeName) {
  if (!citeName || !authors) return authors || '';
  const plain = authors.replace(/\*\*/g, '');
  const hit = meFinder(citeName) && meFinder(citeName)(plain);
  if (!hit) return plain;
  const name = hit[0].replace(/\s+$/, '');
  return plain.slice(0, hit.index) + '**' + name + '**' + plain.slice(hit.index + name.length);
}
// Where a publication appeared, as Markdown: the journal (or book) in italics, then volume and pages.
// "Mind" + "133(4), 1–20" -> "*Mind, 133*(4), 1–20", as APA sets it; entries without a journal keep their venue.
export function pubVenue(p) {
  const j = String(p.journal || '').trim().replace(/^\*+|\*+$/g, ''), v = String(p.venue || '').trim();
  if (!j) return v;
  const m = /^(\d+)(.*)$/.exec(v);
  if (m) return '*' + j + ', ' + m[1] + '*' + m[2];
  return '*' + j + '*' + (v ? ', ' + v : '');
}
// The other way: a venue written whole ("*Mind, 133*(4), 1–20") -> its journal and the rest, on a
// reference (ORCID, import). Only when it prints back exactly the same; otherwise left as it is.
export function splitVenue(ref) {
  const v = String(ref.venue || '').trim();
  if (ref.journal || !v.startsWith('*')) return ref;
  const m = /^\*([^*]+?)(?:, (\d+))?\*(.*)$/.exec(v);
  if (!m) return ref;
  const out = { ...ref, journal: m[1].trim(), venue: ((m[2] || '') + m[3]).replace(/^, /, '').trim() };
  return pubVenue(out) === v ? out : ref;
}
export function formatPub(p, citeName) {
  let s = boldSelf(p.authors, citeName);
  const end = (x) => /[.?!]$/.test(x.replace(/\*+$/, '')) ? x : x + '.';
  if (p.year) s += ' (' + p.year + ').';
  else if (s) s = end(s);
  if (p.title) s += ' ' + end(p.title);
  if (pubVenue(p)) s += ' ' + end(pubVenue(p));
  if (p.doi) s += ' [DOI:\u00a0' + p.doi + '](https://doi.org/' + p.doi + ')';
  if (p.note) s += ' [' + p.note + ']';
  if (p.status) s += ' (' + p.status + ')';
  return s.trim();
}

// The first four-digit year in a date string ("Jul 2022–5" -> 2022, "2019–24" -> 2019).
export function startYear(d) {
  const m = /(19|20)\d\d/.exec(d || '');
  return m ? +m[0] : null;
}

// The last year a date string covers: "2022–5" -> 2025, "2025–" -> ongoing (Infinity).
export function endYear(d) {
  const s = String(d || '');
  if (/[–-]\s*(present|current|now|ongoing|today)?\s*$/i.test(s)) return Infinity;
  const all = [...s.matchAll(/(\d{4})(?:\s*[–-]\s*(\d{1,4}))?/g)];
  if (!all.length) return null;
  const last = all[all.length - 1];
  if (!last[2]) return +last[1];
  const a = last[1], b = last[2];
  return +(a.slice(0, 4 - b.length) + b);
}

export function itemYear(item) {
  return startYear(item.date) ?? (/^\d{4}$/.test(item.year || '') ? +item.year : null);
}

// Group consecutive items by group, then subgroup, for rendering.
export function grouped(items) {
  const out = [];
  let g = null, sg = null;
  for (const it of items) {
    if (!g || (it.group || '') !== g.group) { g = { group: it.group || '', subs: [] }; out.push(g); sg = null; }
    if (!sg || (it.subgroup || '') !== sg.subgroup) { sg = { subgroup: it.subgroup || '', items: [] }; g.subs.push(sg); }
    sg.items.push(it);
  }
  return out;
}

// A section's title as printed: the open version's own, if it has one (see versions.js).
export const secTitle = (s) => s.vtitle || s.title;

// A version's date filter (cv.since while it's open: { from: 2020, secs: [section ids] }): in those
// sections, entries whose dates end before the year are left out. Undated ones, ongoing ones
// ("2015–present") and forthcoming ones stay.
export function sinceOut(cv, s, x) {
  const f = cv.since;
  if (!f || !f.from || !(f.secs || []).includes(s.id)) return false;
  const e = endYear(x.date || x.year || '');
  return e != null && e < f.from;
}
// Sections that can be filtered by date, and the ones a new filter starts with: dated kinds,
// but not posts and degrees (kept whole on most forms).
export const datable = (s) => s.kind === 'entries' || s.kind === 'publications' || s.kind === 'talks';
export const filterByDefault = (s) => datable(s) && !/employ|position|appointment|education|degree|career/i.test(s.title);

export function visibleSections(cv) {
  return cv.sections.filter((s) => !s.hidden).map((s) => {
    let items = s.items.filter((i) => !i.hidden && !sinceOut(cv, s, i));
    if (s.kind === 'talks') items = items.map((t) => ({ ...t, events: (t.events || []).filter((e) => !e.hidden && !sinceOut(cv, s, e)) })).filter((t) => t.events.length);
    return { ...s, items };
  });
}

export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
// A number for sorting newest first: ongoing ("2025–") above finished, then by start.
export function dateKey(item) {
  const d = String(item.date || item.year || '');
  const y = startYear(d);
  if (y == null) return /forthcoming|press/i.test(d) ? 1e7 : -1;
  const m = /([A-Za-z]{3})[a-z]*\.?\s+(19|20)\d\d/.exec(d);
  const month = m ? MONTHS[m[1].toLowerCase()] || 0 : 0;
  const ongoing = endYear(d) === Infinity ? 1e6 : 0;
  return ongoing + y * 100 + month;
}

export function sortNewestFirst(items) {
  return items.map((it, i) => [it, i]).sort((a, b) => dateKey(b[0]) - dateKey(a[0]) || a[1] - b[1]).map((x) => x[0]);
}

// The same within each group and subgroup, whose own order stays (a sort across them would break
// their runs up, and print a heading several times).
export function sortInGroups(items) {
  const at = new Map(), key = (it, sub) => (it.group || '') + (sub ? '\u0001' + (it.subgroup || '') : '');
  for (const it of items) for (const k of ['g' + key(it), 's' + key(it, true)]) if (!at.has(k)) at.set(k, at.size);
  return sortNewestFirst(items).map((it, i) => [it, i]).sort(([a, i], [b, j]) => at.get('g' + key(a)) - at.get('g' + key(b)) || at.get('s' + key(a, true)) - at.get('s' + key(b, true)) || i - j).map((x) => x[0]);
}

export function blankItem(kind, like) {
  const it = { id: newId(), added: today() };
  if (like && like.group) it.group = like.group;
  if (like && like.subgroup) it.subgroup = like.subgroup;
  for (const f of KINDS[kind].fields) it[f] = '';
  if (kind === 'talks') it.events = [];
  return it;
}


// ---- talks: a talk (the type) and its presentations (the tokens) ---------

export function talkTitle(talk, ev) {
  let t = (ev && ev.title) || talk.title || '';
  if (ev && ev.with) t += ' (w/ ' + ev.with + ')';
  if (ev && ev.format) t += ' (' + ev.format + ')';
  return t;
}

// Split an old one-line talk title into title, format and co-presenters.
export function splitTalkTitle(raw) {
  let t = String(raw || '').trim(), format = '', withWho = '';
  t = t.replace(/\s*\((Poster|Keynote|Plenary|Invited|Workshop|Panel)\)\s*/i, (m, f) => { format = f[0].toUpperCase() + f.slice(1).toLowerCase(); return ' '; }).trim();
  t = t.replace(/\s*\((?:w\/|with)\s+([^)]*)\)\s*/i, (m, w) => { withWho = w.trim(); return ' '; }).trim();
  return { title: t.replace(/\s+/g, ' '), format, with: withWho };
}

export function talkKey(title) {
  return String(title || '').replace(/:.*$/, '').normalize('NFD').replace(/[^a-z0-9 ]/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

// Old flat talks ({date, title, venue, refereed}) -> talks with presentations.
export function groupTalks(flat) {
  const groups = new Map();
  flat.forEach((it, n) => {
    const sp = splitTalkTitle(it.title);
    const ev = { id: it.id || newId('e'), n, date: it.date || '', venue: it.venue || '', refereed: !!it.refereed };
    if (sp.format) ev.format = sp.format;
    if (sp.with) ev.with = sp.with;
    if (it.hidden) ev.hidden = true;
    if (it.hl != null) ev.hl = it.hl;
    if (it.added) ev.added = it.added;
    ev._t = sp.title;
    const k = talkKey(sp.title) || sp.title;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(ev);
  });
  const talks = [];
  for (const evs of groups.values()) {
    const counts = {};
    for (const e of evs) counts[e._t] = (counts[e._t] || 0) + 1;
    const title = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
    for (const e of evs) { if (e._t !== title) e.title = e._t; delete e._t; }
    talks.push({ id: newId('t'), title, events: evs });
  }
  return talks.sort((a, b) => lastKey(b) - lastKey(a));
}

export const lastKey = (talk) => Math.max(-1, ...(talk.events || []).map((e) => dateKey(e)));

// Every presentation, newest first (ties keep the order they were entered in).
export function eventsByDate(talks) {
  const all = [];
  for (const t of talks) for (const e of t.events || []) all.push({ talk: t, ev: e });
  return all.sort((a, b) => dateKey(b.ev) - dateKey(a.ev) || (a.ev.n ?? 1e9) - (b.ev.n ?? 1e9));
}

// Bring older files up to date (version 1 kept talks flat).
// A list shown on one line (s.inline), its entries joined by s.sep: AOS, AOC, citizenship.
export const inlineSep = (s) => s.sep || '; ';
// "A; B; C" (or "A, B" when there's no semicolon) -> entries; commas in brackets stay.
export function splitInline(text) {
  const t = String(text || '').trim().replace(/\.$/, '');
  const sep = t.includes(';') ? ';' : ',';
  const out = []; let depth = 0, cur = '';
  for (const ch of t) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === sep && !depth) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return { parts: out.map((x) => x.trim()).filter(Boolean), sep: sep + ' ' };
}
const INLINE_TITLE = /speciali[sz]|competen|citizenship|nationalit|^aos\b|^aoc\b|^areas? of/i;
// A one-paragraph AOS / AOC / citizenship section -> a one-line list of separate entries.
export function splitInlineSection(s) {
  if (s.kind !== 'text' || s.items.length !== 1 || !INLINE_TITLE.test(s.title || '')) return false;
  const it = s.items[0], text = String(it.text || '');
  if (/\n/.test(text) || text.length > 500) return false;
  const { parts, sep } = splitInline(text);
  if (!parts.length) return false;
  s.kind = 'list'; s.inline = true; s.sep = sep;
  s.items = parts.map((p, k) => {
    const n = { id: k ? newId() : it.id, text: p };
    if (it.added) n.added = it.added;
    if (it.hidden) n.hidden = true;
    return n;
  });
  return true;
}

export function upgrade(cv) {
  if (!cv) return cv;
  for (const s of cv.sections || []) {
    splitInlineSection(s);
    if (s.kind === 'talks' && s.items.some((it) => !Array.isArray(it.events))) {
      s.items = groupTalks(s.items);
      if (!s.order) s.order = 'date';
    }
    // Dates typed or imported before dashes were tidied ("2021-present"): an en dash, as the editor writes them.
    for (const it of s.items) {
      if (typeof it.date === 'string') it.date = dashDate(it.date);
      for (const e of Array.isArray(it.events) ? it.events : []) if (typeof e.date === 'string') e.date = dashDate(e.date);
    }
  }
  cv.style = upgradeStyle(cv.style);
  if (cv.baseStyle) cv.baseStyle = upgradeStyle(cv.baseStyle);
  for (const v of cv.versions || []) { if (v.style) v.style = upgradeStyle(v.style); if (v.look) v.look = upgradeStyle(v.look); }
  cv.version = 2;
  return cv;
}

// ---- highlighting by date range -------------------------------------------

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, winter: 1, spring: 3, summer: 6, fall: 9, autumn: 9 };
const MONRE = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Winter|Spring|Summer|Fall|Autumn)[a-z]*\\.?';
const SPAN = new RegExp('(?:' + MONRE + '\\s+)?((?:19|20)\\d\\d)(?:\\s*[–-]\\s*(?:(?:' + MONRE + '\\s+)?(\\d{1,4})|(?=$|[\\s,;)])))?', 'gi');

export const ym = (s) => { const m = /^(\d{4})-(\d{2})/.exec(s || ''); return m ? +m[1] * 12 + (+m[2] - 1) : null; };
export const ymStr = (n) => Math.floor(n / 12) + '-' + String(n % 12 + 1).padStart(2, '0');
export const thisMonth = (d = new Date()) => d.getFullYear() * 12 + d.getMonth();

// Date spans in a string, in months: {lo, hi} = when it started (a range of months when
// only the year is known), end = when it ended (Infinity when ongoing).
export function spans(str) {
  const out = [];
  const s = String(str || '');
  SPAN.lastIndex = 0;
  let m;
  while ((m = SPAN.exec(s))) {
    const y = +m[2];
    const mo = m[1] ? MON[m[1].slice(0, m[1].toLowerCase().startsWith('aut') ? 6 : 3).toLowerCase()] || MON[m[1].toLowerCase()] : null;
    const lo = y * 12 + ((mo || 1) - 1), hi = y * 12 + ((mo || 12) - 1);
    let end = hi;
    const dash = /[–-]/.test(m[0].slice(m[0].indexOf(m[2]) + 4));
    if (dash) {
      if (m[4]) {
        const b = m[4]; const ey = +(String(y).slice(0, 4 - b.length) + b);
        const em = m[3] ? MON[m[3].slice(0, 3).toLowerCase()] : 12;
        end = ey * 12 + (em - 1);
      } else end = Infinity;
    }
    out.push({ lo, hi, end });
  }
  return out;
}

// A typed range gets an en dash: "2021-present" -> "2021–present", "Jan 2020 - Mar 2021" -> "Jan 2020–Mar 2021".
export function dashDate(d) {
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(d)) return String(d);   // a full date (2019-01-05) keeps its hyphens
  return String(d).replace(/([0-9]|\b[A-Z][a-z]{2}\.?)\s*(?:-{1,2}|—|–)\s*(?=[0-9]|[A-Z][a-z]{2}\b|present\b|current\b|now\b|$)/gi, '$1–');
}

// Highlight colours: light enough that black text stays easy to read, on screen and in print.
export const HL_COLORS = [['cyan', 'Cyan', '9FF0F0'], ['yellow', 'Yellow', 'FFF09E'], ['green', 'Green', 'C4F0BE'],
  ['pink', 'Pink', 'FFD0DE'], ['lilac', 'Lilac', 'DDD3F4'], ['grey', 'Grey', 'E2E2E2']];
export function hlHex(hl) { const c = HL_COLORS.find(([k]) => k === (hl && hl.color)); return (c || HL_COLORS[0])[2]; }

// Is this entry lit for the range? (Manual hl wins.)
export function isLit(item, kind, hl, now = thisMonth()) {
  if (!hl || !hl.on) return false;
  if (item.hl === true) return true;
  if (item.hl === false) return false;
  if (hl.mode === 'picked') return false;
  const from = ym(hl.from), to = ym(hl.to);
  if (from == null || to == null) return false;
  const inR = (n) => n != null && n >= from && n <= to;
  // (What came in from a file, or was there before dates were kept, isn't new work.)
  if (hl.mode === 'added') return !item.about && !item.via && inR(ym(item.added));
  if (kind === 'publications') {
    if (item.statusAt && (!/^\d{4}/.test(item.year || '') || hl.mode !== 'started')) { if (inR(ym(item.statusAt))) return true; }
    if (!/^\d{4}/.test(item.year || '')) return /forthcoming|press/i.test(item.year || '') ? inR(now) : false;
  }
  const str = kind === 'publications' ? item.year : item.date != null && item.date !== '' ? item.date : item.text;
  const sp = spans(str);
  if (hl.mode === 'active') return sp.some((x) => x.lo <= to && x.end >= from);
  return sp.some((x) => x.lo <= to && x.hi >= from);
}

export function rangePresets(d = new Date()) {
  const now = thisMonth(d), y = d.getFullYear();
  const acadStart = (d.getMonth() >= 6 ? y : y - 1) * 12 + 6;
  return [
    { name: 'Last 12 months', from: ymStr(now - 11), to: ymStr(now) },
    { name: 'This academic year', from: ymStr(acadStart), to: ymStr(acadStart + 11) },
    { name: 'Last academic year', from: ymStr(acadStart - 12), to: ymStr(acadStart - 1) },
    { name: 'This calendar year', from: y + '-01', to: y + '-12' },
  ];
}
