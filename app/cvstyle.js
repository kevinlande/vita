import { boldSelf, meFinder, pubVenue, splitVenue, visibleSections } from './model.js?v=2026-12-23.02';
import { readAuthors } from './readref.js?v=2026-12-23.02';
// CV styles: the presets, the options a style is made of, and the pieces of text that
// change with them (references, refereed marks). Used by render.js (page and PDF),
// docx.js (Word) and tex.js (.tex), and by the Style panel.
//
// cv.style = { base: 'margin@1', set: { 'text.size': 11, ... } }: a built-in style at the
// version the CV chose it, plus only what the user changed (dotted paths into the style tree).
// A Vita update never changes how a CV looks: a newer version of its style is offered, not
// applied (styleUpdate / updateStyle). Older files hold a flat object ({ preset, header, heads,
// ..., paper }, or just preset/paper/fontSize/footer); upgradeStyle turns them into this shape.

export const OPTIONS = [
  { group: 'Layout', items: [
    { k: 'header', l: 'Header', v: [['split', 'Name and “CV” on a rule'], ['center', 'Centred'], ['left', 'Large name, left']] },
    { k: 'heads', l: 'Section headings', v: [['margin', 'In the margin'], ['ruled', 'Above, ruled'], ['caps', 'Centred capitals'], ['bar', 'Colour bar'], ['run', 'Small, bold']] },
    { k: 'dates', l: 'Dates', v: [['left', 'Left column'], ['right', 'Flush right'], ['after', 'After the entry']] },
    { k: 'aos', l: 'AOS / AOC', v: [['top', 'Under the header'], ['section', 'As sections']],
      hint: 'Job-market CVs often put them first, under the contact details. Uses your sections named Specialization and Competence (or AOS, AOC), joined on one line.' },
    { k: 'density', l: 'Spacing', v: [['airy', 'Roomy'], ['normal', 'Normal'], ['compact', 'Compact']] },
  ] },
  { group: 'Type', items: [
    { k: 'font', l: 'Typeface', v: [['lm', 'Latin Modern'], ['times', 'Times'], ['palatino', 'Palatino'], ['garamond', 'Garamond'], ['baskerville', 'Baskerville'], ['sans', 'Sans']] },
    { k: 'fontSize', l: 'Size', v: [[10, '10 pt'], [11, '11 pt'], [12, '12 pt']] },
    { k: 'accent', l: 'Colour', v: [['none', 'Black'], ['navy', 'Navy'], ['burgundy', 'Burgundy'], ['green', 'Green'], ['teal', 'Teal']] },
  ] },
  { group: 'Entries', items: [
    { k: 'cite', l: 'Publications', v: [['apa', 'APA'], ['chicago', 'Chicago author-date'], ['title', 'Title first'], ['vancouver', 'Vancouver']],
      hint: 'Vancouver (“Lande KJ, Lee B. Title. Journal. 2024;12(3):1–20”) is usual in medicine and the life sciences. Title first leaves your own name out and names co-authors after it, as many humanities CVs do.' },
    { k: 'me', l: 'Your name in author lists', v: [['bold', 'Bold'], ['plain', 'Plain']] },
    { k: 'ref', l: 'Refereed talks', v: [['star', '* before'], ['word', '“(refereed)” after'], ['none', 'Not marked']] },
    { k: 'footer', l: 'Header and footer', v: [['full', 'Footer: Name CV (date), 1 of N'], ['num', 'Footer: page number'], ['custom', 'Your own'], ['none', 'None']] },
    { k: 'paper', l: 'Paper', v: [['letter', 'Letter'], ['a4', 'A4']] },
  ] },
];

export const PRESETS = [
  // (v2: publications and plain lists start at the main column, not indented as a LaTeX list.)
  { id: 'margin', v: 2, what: 'Publications and plain lists start at the main column, in line with your other entries, instead of indented.', name: 'Margin', sub: 'Headings in the margin, in small caps, like a classic LaTeX CV.',
    credit: 'Based on the LaTeX CV by Theodore P. Pavlic (© 2007–2011).',
    o: { header: 'split', heads: 'margin', dates: 'left', aos: 'section', density: 'normal', font: 'lm', fontSize: 10, accent: 'none', cite: 'apa', me: 'bold', ref: 'star', footer: 'full', indent: 'flush' } },
  { id: 'market', v: 1, name: 'Centred, areas first', sub: 'Centred name, then areas of specialization and competence (AOS/AOC), ruled headings, dates right.',
    o: { header: 'center', heads: 'ruled', dates: 'right', aos: 'top', density: 'normal', font: 'times', fontSize: 11, accent: 'none', cite: 'title', me: 'plain', ref: 'word', footer: 'num', indent: 'list' } },
  { id: 'humanities', v: 1, name: 'Humanities', sub: 'Centred capitals, Garamond, Chicago references.',
    o: { header: 'center', heads: 'caps', dates: 'left', aos: 'top', density: 'airy', font: 'garamond', fontSize: 12, accent: 'none', cite: 'chicago', me: 'plain', ref: 'word', footer: 'num', indent: 'list' } },
  { id: 'modern', v: 1, name: 'Modern', sub: 'Colour bars and dates in a left column (like moderncv).',
    o: { header: 'left', heads: 'bar', dates: 'left', aos: 'section', density: 'normal', font: 'sans', fontSize: 10, accent: 'navy', cite: 'apa', me: 'bold', ref: 'star', footer: 'full', indent: 'list' } },
  { id: 'ruled', v: 1, name: 'Ruled', sub: 'Large name, ruled headings, dates flush right.',
    o: { header: 'left', heads: 'ruled', dates: 'right', aos: 'top', density: 'normal', font: 'palatino', fontSize: 11, accent: 'burgundy', cite: 'chicago', me: 'bold', ref: 'star', footer: 'full', indent: 'list' } },
  { id: 'compact', v: 1, name: 'Compact', sub: 'Dense, small headings, dates after: a short CV.',
    o: { header: 'left', heads: 'run', dates: 'after', aos: 'top', density: 'compact', font: 'times', fontSize: 10, accent: 'none', cite: 'title', me: 'plain', ref: 'none', footer: 'none', indent: 'list' } },
];
const STYLE_KEYS = Object.keys(PRESETS[0].o);
// Earlier versions of the presets, kept so a CV that chose one keeps looking the same.
// When a preset changes, copy its old { id, v, o } here and raise its v above.
export const OLD_PRESETS = [
  { id: 'margin', v: 1, o: { header: 'split', heads: 'margin', dates: 'left', aos: 'section', density: 'normal', font: 'lm', fontSize: 10, accent: 'none', cite: 'apa', me: 'bold', ref: 'star', footer: 'full', indent: 'list' } },
];
// A preset as it first was: what older files (flat, unversioned) were made with.
const firstOpts = (p) => (OLD_PRESETS.find((x) => x.id === p.id && x.v === 1) || p).o;

/* ---------------------------------------------------------------- the style tree */
// Where each choice lives in the tree. Numbers are in mm (lengths) and pt (type).
const PATHS = { paper: 'page.size', font: 'text.font', fontSize: 'text.size', accent: 'text.accent', density: 'text.density',
  header: 'header.layout', aos: 'header.aos', heads: 'heads.place', dates: 'dates.place', cite: 'entries.cite', me: 'entries.me', ref: 'entries.ref', footer: 'running.footer',
  // indent: with headings in the margin, publications and plain lists indented like a LaTeX list ('list') or at the main column ('flush').
  indent: 'entries.indent' };
// What the tree holds beyond the choices above. Lengths in mm.
// page.header / page.footer: from the paper's edge to the running header / footer.
// heads.width / heads.gap: the margin column for headings, and the space after it.
export const DEFAULTS = {
  page: { size: 'letter', margins: { top: 25.4, right: 25.4, bottom: 25.4, left: 25.4 }, header: 12.7, footer: 10.16 },
  heads: { width: 30.48, gap: 1.27 },
  // Your own running header and footer (when running.footer is 'custom'): left, centre and right
  // slots of text and fields ({page}, {pages}, {name}, {surname}, {updated}, {version}), a rule
  // under the header or over the footer, and whether the first page has the header.
  running: { head: { l: '', c: '', r: '' }, foot: { l: '', c: '', r: '' }, headRule: false, footRule: false, firstHead: false },
};
const TEXTS = new Set(['running.head.l', 'running.head.c', 'running.head.r', 'running.foot.l', 'running.foot.c', 'running.foot.r']);
const BOOLS = new Set(['running.headRule', 'running.footRule', 'running.firstHead', 'heads.rule', 'header.address', 'header.labels', 'header.pronouns']);
export const TOKENS = [['{page}', 'Page number'], ['{pages}', 'Page count'], ['{name}', 'Name'], ['{surname}', 'Surname'], ['{updated}', 'Date updated'], ['{version}', 'Version']];
// Set only when the user changes them; otherwise they follow the Spacing choice (text.*, in pt
// and as a multiple of the type size) or the layout (dates.width, in mm).
const OPTIONAL = ['text.line', 'text.sectionGap', 'text.entryGap', 'text.groupGap', 'dates.width',
  'heads.size', 'heads.weight', 'heads.caps', 'heads.spacing', 'heads.rule', 'heads.align', 'heads.after',
  'header.nameSize', 'header.contact', 'header.address', 'header.labels', 'header.pronouns', 'header.title', 'running.size', 'entries.hang', 'entries.bullet', 'entries.number', 'entries.authors'];
// Section headings: how each layout draws them (size as a multiple of the type size, letter
// spacing in em, space after in pt), and what of that the user can change in each layout.
export const HEAD_LOOK = {
  margin: { size: 1, weight: 'normal', caps: 'small', spacing: 0, rule: false, align: 'left', after: 0 },
  ruled: { size: 1.08, weight: 'bold', caps: 'none', spacing: 0, rule: true, align: 'left', after: 4 },
  caps: { size: 0.92, weight: 'normal', caps: 'all', spacing: 0.14, rule: false, align: 'center', after: 6 },
  bar: { size: 1.15, weight: 'normal', caps: 'none', spacing: 0, rule: false, align: 'left', after: 4 },
  run: { size: 0.92, weight: 'bold', caps: 'all', spacing: 0.05, rule: false, align: 'left', after: 2 },
};
const HEAD_ALL = ['size', 'weight', 'caps', 'spacing', 'rule', 'align', 'after'];
export const HEAD_KEYS = { margin: ['size', 'weight', 'caps', 'spacing'], bar: ['size', 'weight', 'caps', 'spacing', 'after'], ruled: HEAD_ALL, caps: HEAD_ALL, run: HEAD_ALL };
// The name's size (a multiple of the type size) in each header; the contact details, in order.
export const NAME_SIZE = { split: 1.2, center: 1.9, left: 2.1 };
export const CONTACT = [['email', 'E-mail'], ['phone', 'Phone'], ['website', 'Website'], ['orcid', 'ORCID iD'], ['links', 'Links']];
// What the document calls itself, by the name; '' prints nothing (as the centred header does unless set).
export const DOC_TITLES = ['Curriculum Vitae', 'Résumé', 'CV'];
const cleanTitle = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60);
const cleanContact = (v) => [...new Set(String(v ?? '').split(',').map((x) => x.trim()).filter((x) => CONTACT.some(([k]) => k === x)))].join(',');
// Allowed ranges for numbers; choices must be one of the panel's options.
export const LIMITS = {
  'page.margins.top': [5, 50], 'page.margins.right': [5, 50], 'page.margins.bottom': [5, 50], 'page.margins.left': [5, 50],
  'page.header': [3, 30], 'page.footer': [3, 30], 'heads.width': [15, 60], 'heads.gap': [0, 15],
  'text.line': [1, 2], 'text.sectionGap': [0, 36], 'text.entryGap': [0, 12], 'text.groupGap': [0, 18], 'dates.width': [8, 50],
  'heads.size': [0.7, 2], 'heads.spacing': [0, 0.3], 'heads.after': [0, 18], 'header.nameSize': [0.8, 3], 'running.size': [6, 12], 'entries.hang': [0, 20],
};
// Choices beyond the panel's options above.
const MORE_CHOICES = { 'heads.weight': ['normal', 'bold'], 'heads.caps': ['none', 'small', 'all'], 'heads.align': ['left', 'center'], 'entries.bullet': ['none', 'bullet', 'dash'], 'entries.number': ['none', 'up', 'down'], 'entries.authors': ['all', '3', '6', '10'], 'entries.indent': ['list', 'flush'] };
const ALLOWED = new Set([...Object.values(PATHS), ...OPTIONAL]);
const CHOICES = { ...Object.fromEntries(OPTIONS.flatMap((g) => g.items).map((x) => [PATHS[x.k], x.v.map(([v]) => String(v))])), ...MORE_CHOICES };
const clone = (x) => JSON.parse(JSON.stringify(x));
const getPath = (o, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, path, v) { const ks = path.split('.'); let a = o; for (const k of ks.slice(0, -1)) a = a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; a[ks[ks.length - 1]] = v; }
// Every path to a value: { 'page.margins.top': 25.4, ... }
function flatten(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o)) { const p = pre ? pre + '.' + k : k; if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, p, out); else out[p] = v; }
  return out;
}
// Flat options (as the outputs and the panel use them) <-> the tree.
export function toTree(o) { const t = clone(DEFAULTS); for (const [k, p] of Object.entries(PATHS)) if (o[k] != null) setPath(t, p, o[k]); return t; }
function fromTree(t) { const o = {}; for (const [k, p] of Object.entries(PATHS)) o[k] = getPath(t, p); return o; }

// 'margin@2' -> { id: 'margin', v: 2 }; a missing or unknown preset is Margin.
function parseBase(base) {
  const [id, v] = String(base || '').split('@');
  const p = PRESETS.find((x) => x.id === id) || PRESETS[0];
  return { p, v: +v || p.v };
}
function presetOpts(base) {
  const { p, v } = parseBase(base);
  const old = v !== p.v && OLD_PRESETS.find((x) => x.id === p.id && x.v === v);
  return { ...(old ? old.o : p.o), paper: 'letter' };
}
// A value is kept only if it's a known option or a number in range; otherwise the preset's stands.
function clampTo(t, fallback) {
  for (const [path, v] of Object.entries(flatten(t))) {
    if (TEXTS.has(path)) setPath(t, path, cleanText(v));
    else if (path === 'header.contact') setPath(t, path, cleanContact(v));
    else if (path === 'header.title') setPath(t, path, cleanTitle(v));
    else if (BOOLS.has(path)) setPath(t, path, v === true || v === 'true');
    else if (CHOICES[path]) { if (!CHOICES[path].includes(String(v))) setPath(t, path, getPath(fallback, path)); }
    else if (LIMITS[path]) { const [lo, hi] = LIMITS[path]; const n = +v; setPath(t, path, Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : getPath(fallback, path)); }
  }
  return t;
}
// Slot text: plain, one line, at most 120 characters.
const cleanText = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 120);
// The paths where a differs from b.
function diffSet(a, b) {
  const fa = flatten(a), fb = flatten(b), out = {};
  for (const [p, v] of Object.entries(fa)) if (String(v) !== String(fb[p])) out[p] = v;
  return out;
}

// Older files' flat style, every option filled in (preset 'classic' and footer true are the margin style).
function legacyOpts(st) {
  const base = PRESETS.find((p) => p.id === st.preset) || PRESETS[0];
  const o = { ...firstOpts(base), paper: 'letter' };
  for (const [k, v] of Object.entries(st)) if (v != null && k !== 'preset') o[k] = v;
  if (o.footer === true) o.footer = 'full';
  if (o.footer === false) o.footer = 'none';
  o.fontSize = +o.fontSize || 10;
  return o;
}
// Any stored style -> { base, set }.
export function upgradeStyle(st) {
  if (st && typeof st === 'object' && st.base) return secs(st, { base: st.base, set: st.set && typeof st.set === 'object' ? st.set : {} });
  const o = legacyOpts(st && typeof st === 'object' ? st : {});
  const id = PRESETS.some((p) => p.id === (st && st.preset)) ? st.preset : matchPreset(o) || 'margin';
  // (Made before styles had versions: the preset's first version, with any update offered.)
  const set = diffSet(toTree(o), toTree(presetOpts(id + '@1')));
  if (set['text.size'] != null) set['text.size'] = +set['text.size'];
  return { base: id + '@1', set };
}

// Every option filled in, flat, for the outputs and the panel. Its tree is o.tree.
export function resolveStyle(st = {}) {
  const s = upgradeStyle(st);
  const fallback = toTree(presetOpts(s.base)), t = clone(fallback);
  for (const [path, v] of Object.entries(s.set)) if (getPath(DEFAULTS, path) !== undefined || ALLOWED.has(path)) setPath(t, path, v);
  clampTo(t, fallback);
  const o = fromTree(t);
  o.fontSize = +o.fontSize || 10;
  Object.defineProperty(o, 'tree', { value: t, enumerable: false });
  Object.defineProperty(o, 'sections', { value: cleanSections(s.sections), enumerable: false });
  return o;
}
// The preset these options match (at any of its versions), or null (custom).
export function matchPreset(o) {
  const p = [...PRESETS, ...OLD_PRESETS].find((x) => STYLE_KEYS.every((k) => String(x.o[k]) === String(o[k])));
  return p ? p.id : null;
}
// A built-in style, at its current version, on the given paper.
export function styleFor(id, paper = 'letter') {
  const p = PRESETS.find((x) => x.id === id) || PRESETS[0];
  return { base: p.id + '@' + p.v, set: paper === 'a4' ? { 'page.size': 'a4' } : {} };
}
// The stored style for these options: the CV's own preset (at its version) plus what differs,
// or another preset when the options now match it exactly.
// Sizes the user set (margins, spacing, columns) stay as they are.
export function styleFrom(o, prev) {
  const cur = upgradeStyle(prev), m = matchPreset(o);
  const base = m && m !== parseBase(cur.base).p.id ? styleFor(m).base : cur.base;
  const set = diffSet(toTree(o), toTree(presetOpts(base)));
  if (set['text.size'] != null) set['text.size'] = +set['text.size'];
  const choice = new Set(Object.values(PATHS));
  for (const [k, v] of Object.entries(cur.set)) if (!choice.has(k)) set[k] = v;
  return secs(cur, { base, set });
}

/* ---------------------------------------------------------------- sizes the user sets */
// Each size the Style panel offers: its path, label, what it's measured in ('len' in mm, shown in
// the chosen unit; 'pt'; or 'x', a multiple of the type size), and its step.
export const SIZES = [
  { path: 'page.margins.top', l: 'Top', kind: 'len' }, { path: 'page.margins.bottom', l: 'Bottom', kind: 'len' },
  { path: 'page.margins.left', l: 'Left', kind: 'len' }, { path: 'page.margins.right', l: 'Right', kind: 'len' },
  { path: 'text.line', l: 'Line height', kind: 'x', step: 0.02 },
  { path: 'text.sectionGap', l: 'Before each section', kind: 'pt', step: 1 },
  { path: 'text.groupGap', l: 'Between groups and references', kind: 'pt', step: 1 },
  { path: 'text.entryGap', l: 'Between entries', kind: 'pt', step: 0.5 },
  { path: 'heads.width', l: 'Heading column', kind: 'len', when: (o) => o.heads === 'margin' },
  { path: 'heads.gap', l: 'Space after it', kind: 'len', when: (o) => o.heads === 'margin' },
  { path: 'dates.width', l: 'Date column', kind: 'len', when: (o) => o.dates === 'left' },
  { path: 'heads.size', l: 'Size', kind: 'x', step: 0.02 },
  { path: 'heads.spacing', l: 'Letter spacing', kind: 'em', step: 0.01 },
  { path: 'heads.after', l: 'Space after', kind: 'pt', step: 1, when: (o) => HEAD_KEYS[o.heads].includes('after') },
  { path: 'header.nameSize', l: 'Name size', kind: 'x', step: 0.05 },
  { path: 'running.size', l: 'Type size', kind: 'pt', step: 0.5, when: (o) => o.footer !== 'none' },
  { path: 'entries.hang', l: 'Hanging indent', kind: 'len' },
];
// The value a size has now (set, or from the preset and Spacing), in its stored unit (mm or pt).
export function sizeNow(o, path) {
  const m = metrics(o), mm = (ptv) => r2(ptv / PT);
  return {
    'page.margins.top': mm(m.margins.top), 'page.margins.bottom': mm(m.margins.bottom), 'page.margins.left': mm(m.margins.left), 'page.margins.right': mm(m.margins.right),
    'text.line': m.line, 'text.sectionGap': m.sectionGap, 'text.groupGap': m.groupGap, 'text.entryGap': m.entryGap,
    'heads.width': mm(m.head.width), 'heads.gap': mm(m.head.gap), 'dates.width': mm(m.date.width),
    'heads.size': m.hd.size, 'heads.spacing': m.hd.spacing, 'heads.after': m.hd.after, 'header.nameSize': m.name.size,
    'running.size': m.run, 'entries.hang': mm(m.hang),
  }[path];
}
// A heading, name-block or list choice as it is now (set, or the layout's).
export function styleValueNow(o, path) {
  const m = metrics(o), k = path.split('.')[1];
  if (path.startsWith('heads.')) return m.hd[k];
  if (path === 'header.contact') return m.name.contact.join(',');
  if (path === 'header.address' || path === 'header.labels' || path === 'header.pronouns' || path === 'header.title') return m.name[k];
  if (path === 'entries.bullet') return m.bullet;
  if (path === 'entries.number') return m.number;
  if (path === 'entries.authors') return String(maxAuthors(o) || 'all');
  return undefined;
}
// Set one of those choices (a switch, a choice, or the contact list as 'email,orcid'). The same
// as the layout's own isn't kept as a change.
export function setStyleValue(st, path, v) {
  const s = upgradeStyle(st), set = { ...s.set };
  let val;
  if (path === 'header.contact') val = cleanContact(Array.isArray(v) ? v.join(',') : v);
  else if (path === 'header.title') val = cleanTitle(v);
  else if (BOOLS.has(path) && !path.startsWith('running.')) val = !!v;
  else if (MORE_CHOICES[path]) { if (!MORE_CHOICES[path].includes(String(v))) return s; val = String(v); }
  else return s;
  delete set[path];
  const without = secs(s, { base: s.base, set });
  return val === styleValueNow(resolveStyle(without), path) ? without : secs(s, { base: s.base, set: { ...set, [path]: val } });
}
// Set one size (in its stored unit). Returns the new style and the value kept, which is held
// within LIMITS: { style, value, held } (held: true when it was out of range).
export function setSize(st, path, v) {
  const s = upgradeStyle(st), [lo, hi] = LIMITS[path], n = Math.round(+v * 100) / 100;
  if (!Number.isFinite(n)) return { style: s, value: null, held: false };
  const value = Math.min(hi, Math.max(lo, n));
  return { style: secs(s, { base: s.base, set: { ...s.set, [path]: value } }), value, held: value !== n };
}
// Back to the preset's value for one path (or every path, keeping the paper size).
export function resetSize(st, path) { const s = upgradeStyle(st), set = { ...s.set }; delete set[path]; return secs(s, { base: s.base, set }); }
export function resetStyle(st) { const s = upgradeStyle(st); return { base: s.base, set: s.set['page.size'] ? { 'page.size': s.set['page.size'] } : {} }; }
// What the user changed from the preset (the paper size isn't counted: it's a fact, not a look),
// with each section's own changes as '<section id>:<path>'.
export function changes(st) {
  const s = upgradeStyle(st);
  return [...Object.keys(s.set).filter((k) => k !== 'page.size'),
    ...Object.entries(s.sections || {}).flatMap(([id, x]) => Object.keys(x).map((k) => id + ':' + k))];
}
export const limitsOf = (path) => LIMITS[path];
export const MM_PER = { mm: 1, in: 25.4, pt: 25.4 / 72 };
/* ---------------------------------------------------------------- one section's own changes */
// cv.style.sections = { '<section id>': { 'dates.width': 20, 'section.newPage': true, ... } }:
// a section's date column (mm), the space before it and between its entries (pt), and whether it
// starts a new page. They survive choosing another style; Reset clears them.
export const SECTION_SIZES = [
  { path: 'dates.width', l: 'Date column', kind: 'len', when: (o) => o.dates === 'left' },
  { path: 'text.sectionGap', l: 'Space before it', kind: 'pt', step: 1 },
  { path: 'text.entryGap', l: 'Between its entries', kind: 'pt', step: 0.5 },
];
// A section's own placement: its dates (left, right, after), and its headings' style when the CV's
// are above the entries (the margin layout's column can't change for one section).
export const SECTION_PLACES = { 'dates.place': ['left', 'right', 'after'], 'heads.place': ['ruled', 'caps', 'bar', 'run'] };
const SECTION_KEYS = new Set([...SECTION_SIZES.map((x) => x.path), 'section.newPage', ...Object.keys(SECTION_PLACES)]);
// Keep the sections (if any) of style a on style b.
function secs(a, b) { const x = a && a.sections; if (x && typeof x === 'object' && Object.keys(x).length) b.sections = x; return b; }
// Only known keys, numbers held in range.
function cleanSections(x) {
  const out = {};
  for (const [id, v] of Object.entries(x && typeof x === 'object' ? x : {})) {
    const one = {};
    for (const [k, val] of Object.entries(v && typeof v === 'object' ? v : {})) {
      if (!SECTION_KEYS.has(k)) continue;
      if (k === 'section.newPage') { if (val === true) one[k] = true; continue; }
      if (SECTION_PLACES[k]) { if (SECTION_PLACES[k].includes(val)) one[k] = val; continue; }
      const n = +val, [lo, hi] = LIMITS[k];
      if (Number.isFinite(n)) one[k] = Math.min(hi, Math.max(lo, n));
    }
    if (Object.keys(one).length) out[String(id).slice(0, 64)] = one;
  }
  return out;
}
// A section's own values, in pt (null where it follows the CV's style).
export function sectionOf(o, id) {
  const x = (o.sections || {})[id] || {};
  return { dateW: x['dates.width'] != null ? r2(x['dates.width'] * PT) : null, sectionGap: x['text.sectionGap'] ?? null,
    entryGap: x['text.entryGap'] ?? null, newPage: !!x['section.newPage'], dates: x['dates.place'] || null, heads: x['heads.place'] || null };
}
// The CV's options as one section has them: its own dates and headings, if set (else o itself).
export function withSection(o, id) {
  const x = sectionOf(o, id), dates = x.dates || o.dates, heads = o.heads !== 'margin' && x.heads ? x.heads : o.heads;
  if (dates === o.dates && heads === o.heads) return o;
  const so = { ...o, dates, heads };
  Object.defineProperty(so, 'tree', { value: o.tree, enumerable: false });
  Object.defineProperty(so, 'sections', { value: o.sections, enumerable: false });
  return so;
}
// Set (or with v null, clear) one of a section's own values. Returns { style, value, held }.
export function setSectionValue(st, id, path, v) {
  const s = upgradeStyle(st), all = { ...(s.sections || {}) }, one = { ...(all[id] || {}) };
  let value = null, held = false;
  if (v == null || v === false) delete one[path];
  else if (path === 'section.newPage') one[path] = value = true;
  else if (SECTION_PLACES[path]) {
    // The same as the CV's isn't kept.
    if (!SECTION_PLACES[path].includes(v)) return { style: s, value: null, held: false };
    const o = resolveStyle(s);
    if (v === (path === 'dates.place' ? o.dates : o.heads)) delete one[path]; else one[path] = value = v;
  }
  else {
    const n = Math.round(+v * 100) / 100, [lo, hi] = LIMITS[path];
    if (!Number.isFinite(n)) return { style: s, value: null, held: false };
    value = Math.min(hi, Math.max(lo, n)); held = value !== n; one[path] = value;
  }
  if (Object.keys(one).length) all[id] = one; else delete all[id];
  const out = { base: s.base, set: s.set };
  if (Object.keys(all).length) out.sections = all;
  return { style: out, value, held };
}
// A section's value now (its own, or the CV's), in its stored unit.
export function sectionSizeNow(o, id, path) {
  const x = (o.sections || {})[id] || {};
  return x[path] ?? sizeNow(o, path);
}

/* ---------------------------------------------------------------- your own styles */
// A style to keep in this browser or share as a .vitastyle.json file: the built-in style it
// starts from and its changes. The paper size and one section's changes belong to a CV, so they
// aren't part of it. Applying one copies it into the CV, so a CV never depends on a browser.
export function styleFile(st, name) {
  const s = upgradeStyle(st), set = { ...s.set };
  delete set['page.size'];
  return { vita: 'style', v: 1, name: cleanName(name), base: s.base, set };
}
const cleanName = (n) => String(n ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60) || 'My style';
// A style from a file (or this browser): anything unknown is dropped, choices must be options,
// numbers are held in range, slots are plain text; never raw CSS or TeX. Throws if it isn't one.
export function readStyleFile(x) {
  if (!x || typeof x !== 'object' || x.vita !== 'style' || typeof x.base !== 'string') throw new Error('This isn’t a Vita style file.');
  const [id, v] = x.base.split('@'), p = PRESETS.find((q) => q.id === id) || PRESETS[0];
  const known = +v === p.v || OLD_PRESETS.some((q) => q.id === p.id && q.v === +v);
  const base = p.id + '@' + (known ? +v : p.v), set = {};
  for (const [path, val] of Object.entries(x.set && typeof x.set === 'object' ? x.set : {})) {
    if (path === 'page.size') continue;
    if (TEXTS.has(path)) { if (typeof val === 'string') set[path] = cleanText(val); }
    else if (path === 'header.contact') { if (typeof val === 'string') set[path] = cleanContact(val); }
    else if (BOOLS.has(path)) { if (typeof val === 'boolean') set[path] = val; }
    else if (CHOICES[path]) { if (CHOICES[path].includes(String(val))) set[path] = path === 'text.size' ? +val : val; }
    else if (LIMITS[path]) { const n = +val, [lo, hi] = LIMITS[path]; if (typeof val === 'number' && Number.isFinite(n)) set[path] = Math.min(hi, Math.max(lo, n)); }
  }
  return { name: cleanName(x.name), base, set };
}
// The CV's style with a saved one applied: the CV keeps its paper size and its sections' changes.
export function applyStyle(st, saved) {
  const s = upgradeStyle(st), set = { ...saved.set };
  if (s.set['page.size']) set['page.size'] = s.set['page.size'];
  return secs(s, { base: saved.base, set });
}
// Is the CV's style this saved one (paper size aside)?
export function sameStyle(st, saved) {
  const a = styleFile(st, ''), keys = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  return a.base === saved.base && keys(a.set) === keys(saved.set);
}

// Set a slot of the running header or footer, or one of its switches. A value the same as the
// preset's isn't kept as a change.
export function setRunning(st, path, v) {
  const s = upgradeStyle(st), set = { ...s.set };
  const val = TEXTS.has(path) ? cleanText(v) : BOOLS.has(path) ? !!v : null;
  if (val === null) return s;
  if (val === getPath(toTree(presetOpts(s.base)), path)) delete set[path]; else set[path] = val;
  return secs(s, { base: s.base, set });
}
// The running header and footer, when the CV has its own (else null; the Footer choice applies).
export function runningOf(o) { return o.footer === 'custom' ? (o.tree || toTree(o)).running : null; }
// A slot's text as parts: plain strings and fields ({ f: 'page' } etc.), for each output to write.
export function slotParts(text) {
  return String(text || '').split(/(\{(?:page|pages|name|surname|updated|version)\})/).filter(Boolean)
    .map((b) => /^\{(page|pages|name|surname|updated|version)\}$/.test(b) ? { f: b.slice(1, -1) } : b);
}
// The surname, for "Lande CV"; the name of the version shown.
export const surnameOf = (p) => (p.citeName || p.name || '').split(',')[0].trim().split(' ').pop();
export function versionName(cv) { const v = (cv.versions || []).find((x) => x.id === cv.current); return v ? v.name : ''; }
// A field's value, as text, for this CV (page and pages are left to each output).
export function fieldText(f, cv, date) {
  return { name: cv.person.name, surname: surnameOf(cv.person), updated: date, version: versionName(cv) }[f] ?? '';
}
// A newer version of the CV's built-in style, if Vita has one: { id, name, v }.
export function styleUpdate(st) {
  const { p, v } = parseBase(upgradeStyle(st).base);
  return v < p.v ? { id: p.id, name: p.name, v: p.v, ...(p.what ? { what: p.what } : {}) } : null;
}
// The CV's style moved to the newest version of its preset, keeping the user's own changes.
export function updateStyle(st) {
  const s = upgradeStyle(st), { p } = parseBase(s.base);
  return secs(s, { base: p.id + '@' + p.v, set: { ...s.set } });
}

/* ---------------------------------------------------------------- metrics */
// The numbers every output lays the CV out with, in points, from the resolved style: the page,
// print CSS, Word and LaTeX all read them here, so a margin or a column set once is the same in each.
const PT = 72 / 25.4;   // points per mm
const r2 = (x) => Math.round(x * 100) / 100;
// Spacing choices: line height (a multiple of the type size), and gaps in pt.
const DENSITY = { airy: { line: 1.3, sectionGap: 16, entryGap: 2, groupGap: 7 }, normal: { line: 1.22, sectionGap: 12, entryGap: 0, groupGap: 6 }, compact: { line: 1.12, sectionGap: 7, entryGap: 0, groupGap: 3 } };
export function metrics(o, layout = o.heads) {
  const t = o.tree || toTree(o), size = +o.fontSize || 10, d = DENSITY[o.density] || DENSITY.normal;
  const mm = (v) => r2(v * PT), m = t.page.margins;
  const page = o.paper === 'a4' ? { w: 595.28, h: 841.89 } : { w: 612, h: 792 };
  const margins = { top: mm(m.top), right: mm(m.right), bottom: mm(m.bottom), left: mm(m.left) };
  const tx = t.text || {}, dw = t.dates && t.dates.width, hs = t.heads || {}, hr = t.header || {}, en = t.entries || {};
  // The headings: the layout's look, with what the user changed (that this layout has).
  const hd = { ...(HEAD_LOOK[layout] || HEAD_LOOK.margin), own: false };
  for (const k of HEAD_KEYS[layout] || []) if (hs[k] != null) { hd[k] = hs[k]; hd.own = true; }
  return {
    size, page, margins,
    textW: r2(page.w - margins.left - margins.right), textH: r2(page.h - margins.top - margins.bottom),
    header: mm(t.page.header), footer: mm(t.page.footer),
    head: { width: mm(t.heads.width), gap: mm(t.heads.gap) },
    // Dates: the column, the space after it, and the wider column for grouped entries.
    date: { width: dw ? mm(dw) : r2((layout === 'margin' ? 4.2 : 5.2) * size), gap: r2(1.2 * size), wide: r2(6 * size) },
    line: tx.line ?? d.line, sectionGap: tx.sectionGap ?? d.sectionGap, entryGap: tx.entryGap ?? d.entryGap, groupGap: tx.groupGap ?? d.groupGap,
    hd,
    // The name block: the name's size (× type size), the contact details shown in order, the
    // address, and "E-mail:" / "Website:" labels.
    name: { size: hr.nameSize ?? NAME_SIZE[o.header] ?? 1.2, own: hr.nameSize != null,
      contact: (hr.contact ?? 'email,phone,website,orcid,links').split(',').filter(Boolean), address: hr.address ?? true, labels: hr.labels ?? o.header === 'split', pronouns: hr.pronouns ?? true,
      title: hr.title ?? (o.header === 'center' ? '' : 'Curriculum Vitae'), titleSet: hr.title != null },
    // The running header and footer's type size (pt).
    run: (t.running && t.running.size) ?? Math.min(size, 10),
    // References and plain lists: the hanging indent (pt; hangSet when the user set it), and a bullet.
    hang: en.hang != null ? mm(en.hang) : layout === 'margin' ? size : 21.6, hangSet: en.hang != null,
    bullet: en.bullet || 'none',
    // Publications numbered: 'up' from 1, or 'down', the first (newest) having the highest.
    number: en.number || 'none',
  };
}

// Your own headings in the margin: a title's longest word must fit the column, or Word breaks it
// mid-word (and the page runs past it). Too wide, the headings are set smaller, to no less than 0.8 ×
// the type size; still too wide, the column widens to fit. A word's width is estimated, as each output
// sets it a little differently: ems per letter in each typeface (measured; the wider of the page's and
// Word's), regular and bold, for capitals, small capitals and lower case, plus 4%.
const LETTER = {
  lm: { up: [0.68, 0.78], sc: [0.56, 0.56], low: [0.46, 0.53] }, times: { up: [0.63, 0.67], sc: [0.44, 0.47], low: [0.43, 0.46] },
  palatino: { up: [0.66, 0.69], sc: [0.47, 0.49], low: [0.48, 0.5] }, garamond: { up: [0.66, 0.69], sc: [0.47, 0.49], low: [0.48, 0.5] },
  baskerville: { up: [0.66, 0.69], sc: [0.44, 0.44], low: [0.43, 0.52] }, sans: { up: [0.66, 0.72], sc: [0.46, 0.48], low: [0.48, 0.52] },
};
export function fitHeads(m, cv, o) {
  const H = m.hd; if (!H.own || o.heads !== 'margin') return m;
  const L = LETTER[o.font] || LETTER.lm, b = H.weight === 'bold' ? 1 : 0;
  const em = (w) => 1.04 * [...w].reduce((t, c) => t + H.spacing + (H.caps === 'all' || /\p{Lu}/u.test(c) ? L.up[b] : H.caps === 'small' && /\p{Ll}/u.test(c) ? L.sc[b] : L.low[b]), 0);
  const titles = [...visibleSections(cv).filter((x) => x.items.length).map((x) => x.title), ...(o.header === 'split' ? ['Contact Information'] : [])];
  const widest = Math.max(0, ...titles.flatMap((t) => String(t).split(/\s+/)).map(em)) * o.fontSize;   // pt at 1 × type size
  if (!widest || H.size * widest <= m.head.width - 6) return m;
  const size = Math.max(Math.min(H.size, 0.8), Math.floor((m.head.width - 6) / widest * 100) / 100);
  const width = Math.min(LIMITS['heads.width'][1] * PT, Math.max(m.head.width, Math.ceil(size * widest + 6)));
  return { ...m, hd: { ...H, size, fitted: true }, head: { ...m.head, width } };
}

export const FONTS = {
  lm: { css: '"Latin Modern Roman", "CMU Serif", "Computer Modern Serif", "Iowan Old Style", Georgia, serif', word: 'Times New Roman', tex: '' },
  times: { css: '"Times New Roman", Times, Tinos, serif', word: 'Times New Roman', tex: '\\usepackage{newtxtext}' },
  palatino: { css: 'Palatino, "Palatino Linotype", "Book Antiqua", serif', word: 'Palatino Linotype', tex: '\\usepackage{newpxtext}' },
  garamond: { css: '"EB Garamond", Garamond, "Hoefler Text", "Adobe Garamond Pro", serif', word: 'Garamond', tex: '\\usepackage{ebgaramond}' },
  baskerville: { css: 'Baskerville, "Libre Baskerville", "Baskerville Old Face", serif', word: 'Baskerville Old Face', tex: '\\usepackage{librebaskerville}' },
  sans: { css: '"Helvetica Neue", Helvetica, Arial, sans-serif', word: 'Arial', tex: '\\usepackage[scaled]{helvet}\\renewcommand\\familydefault{\\sfdefault}' },
};
export const ACCENTS = { none: '000000', navy: '1F3A68', burgundy: '7A1F2B', green: '2F5D3A', teal: '0D5F63' };
// WCAG 2.0 contrast of two colours ('RRGGBB'): 1 to 21. Accent text needs 4.5 on white and on a highlight.
export function contrast(a, b) {
  const lum = (h) => { const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
// The accent's lowest contrast against the paper and the given highlight colour (hex), and whether it's too low.
export function accentContrast(accent, hl = null) {
  const c = ACCENTS[accent] || '000000', worst = Math.min(contrast(c, 'FFFFFF'), hl ? contrast(c, hl) : 21);
  return { ratio: Math.round(worst * 10) / 10, low: worst < 4.5 };
}

// Sections shown as AOS / AOC lines under the header (when aos is 'top'): their entries as shown
// (hidden ones left out), and `lines` in the sections' own order, so moving Competence above
// Specialization puts AOC first.
export function aosSections(cv, o) {
  if (o.aos !== 'top') return { aos: null, aoc: null, lines: [] };
  const shown = visibleSections(cv);
  const find = (re) => shown.find((s) => (s.kind === 'text' || s.kind === 'list') && s.items.length && re.test(s.title));
  const aos = find(/speciali[sz]|^aos\b/i), aoc = find(/competen|^aoc\b/i);
  const lines = [['AOS', aos], ['AOC', aoc]].filter((x) => x[1]).sort((a, b) => shown.indexOf(a[1]) - shown.indexOf(b[1]));
  return { aos, aoc, lines };
}

// "*Title*" for a talk etc. with its refereed mark.
export function refMark(md, refereed, o) {
  if (!refereed || o.ref === 'none') return md;
  return o.ref === 'star' ? '*' + md : md + ' (refereed)';
}

// A section's note, unless it explains the * and refereed talks aren't starred. When refereed
// entries are starred and the section has no note, one says what the * means.
export function showNote(s, o, citeName = '') {
  // (A mark after an author, † for a student: said under the section unless its note does.)
  const used = s.kind === 'publications' ? s.items.filter((it) => !it.hidden && /[†‡#]/.test(it.authors || '')).map((it) => formatPubStyled({ type: it.type, authors: it.authors }, citeName, { ...o, tree: o.tree, ref: 'none' })).join(' ') : '';
  const said = MARKS.filter(([c]) => used.includes(c));
  const word = ([c, l]) => c + (c === '‡' ? '\u00a0' : ' ') + l, keys = said.map(word).join('; ');   // ("# corresponding" is too wide for the margin's column to keep whole)
  if (!s.note) {
    const starred = o.ref === 'star' && s.items.some((it) => !it.hidden && (it.refereed || (it.events || []).some((e) => e.refereed && !e.hidden)));
    return [starred ? '\\* refereed' : '', keys].filter(Boolean).join('; ');
  }
  const note = o.ref !== 'star' && /\*/.test(s.note.replace(/\*\*|\*[^*"“”]+\*/g, '')) ? '' : s.note;
  return [note, ...said.filter(([c]) => !note.includes(c)).map(word)].filter(Boolean).join('; ');
}

/* ---------------------------------------------------------------- references */
// Authors as stored: "Beck, J., & Lande, K.J." (APA). Split into [{ last, init }].
const AUTH = /([\p{Lu}][\p{L}'’\-]+(?: (?:de |van |von |der |da |le )?[\p{Lu}][\p{L}'’\-]+)*), ((?:[\p{Lu}]\.[\s-]?)+)([†‡#]+)?/gu;
// The marks an author can carry, after the name, and what each means under the section.
export const MARKS = [['‡', 'equal contribution'], ['#', 'corresponding author'], ['†', 'student co-author']];
// Each author as written in the field (for the marks), in order.
export const authorMatches = (s) => [...String(s || '').matchAll(new RegExp(AUTH.source, 'gu'))];
export function splitAuthors(s) {
  const plain = String(s || '').replace(/\*\*/g, '');
  const out = []; let m, rest = plain;
  AUTH.lastIndex = 0;
  while ((m = AUTH.exec(plain))) { out.push({ last: m[1], init: m[2].trim(), mark: m[3] || '' }); rest = rest.replace(m[0], ''); }
  // Anything left but separators ("et al.", editors...) means it isn't a plain list: leave it as written.
  if (!out.length || /[\p{L}]/u.test(rest.replace(/\band\b/g, ''))) return null;
  return out;
}
const endDot = (x) => /[.?!]["”’*]*$/.test(x.replace(/\*+$/, '')) ? x : x + '.';
const isMe = (a, citeName) => { const f = citeName && meFinder(citeName); return !!f && !!f(a.last + ', ' + a.init); };
const bold = (s, on) => on ? '**' + s + '**' : s;
// "*Journal, 77*(2), 537–568" (APA) -> "*Journal* 77 (2): 537–568"
function chicagoVenue(v) {
  let m = /^\*([^*]+?), (\d+)\*(?:\(([^)]+)\))?,\s*(.+)$/.exec(v || '');
  if (m) return '*' + m[1] + '* ' + m[2] + (m[3] ? ' (' + m[3] + ')' : '') + ': ' + m[4];
  m = /^\*([^*]+?), (\d+)\*(?:\(([^)]+)\))?\.?$/.exec(v || '');
  if (m) return '*' + m[1] + '* ' + m[2] + (m[3] ? ' (' + m[3] + ')' : '');
  return v || '';
}
function tail(p) {
  let s = '';
  if (p.doi) s += ' [DOI:\u00a0' + p.doi + '](https://doi.org/' + p.doi + ')';
  if (p.note) s += ' [' + p.note + ']';
  if (p.status) s += ' (' + p.status + ')';
  return s;
}
// A publication as one line of Markdown in the chosen style.
export function formatPubStyled(p, citeName, o) { return refPub(fmtPub(p, citeName, o), p, o); }
// A refereed publication marked as refereed talks are (* before it, or "(refereed)" after).
function refPub(md, p, o) {
  if (!p.refereed || o.ref === 'none') return md;
  return o.ref === 'star' ? '\\*' + md : md + ' (refereed)';
}
// Types (p.type; none is an article): chapters and conference papers are "In" a book, books and
// edited volumes have their title in italics and a publisher instead of a journal.
export const PUB_TYPES = [['', 'Journal article'], ['chapter', 'Book chapter'], ['conference', 'Conference paper'],
  ['book', 'Book'], ['edited', 'Edited volume'], ['preprint', 'Preprint'], ['report', 'Report'], ['dataset', 'Dataset or software'], ['patent', 'Patent'], ['review', 'Review'], ['other', 'Other']];
export const isBook = (p) => p.type === 'book' || p.type === 'edited';
export const inBook = (p) => p.type === 'chapter' || p.type === 'conference';
// Works that stand alone, with a number or version and who put them out.
export const isWork = (p) => p.type === 'patent' || p.type === 'dataset' || p.type === 'report';
const clean = (x) => String(x || '').trim();
const noStars = (x) => clean(x).replace(/^\*+|\*+$/g, '');
// Where an article or a preprint is: a preprint says it's one.
const venueMd = (p) => { const v = pubVenue(p); return p.type === 'preprint' && v && !/preprint/i.test(v) ? v + ' [Preprint]' : v; };

// The authors one by one, for the forms made from the names (Vancouver, and shortened lists): also
// names splitAuthors leaves alone ("van der Berg, J.", a consortium). null when it isn't a list.
const INIT = /^((?:\p{Lu}\p{Ll}?\.[\s‐-]*)+)([†‡#]*)$/u, JR = /^(?:Jr|Sr|II|III|IV)\.?$/;
function people(s) {
  const t = clean(s).replace(/\*\*/g, '').replace(/,?\s*&\s*/g, ', ').replace(/,\s+and\s+/g, ', ').replace(/(\.[†‡#]*)\s+and\s+(?=\p{L})/gu, '$1, ');
  const w = t.split(/,\s*/).map((x) => x.trim()).filter(Boolean), out = [];
  for (let i = 0; i < w.length; i++) {
    const m = INIT.exec(w[i + 1] || '');
    if (/^et al\.?$/i.test(w[i])) { out.etal = true; continue; }
    if (JR.test(w[i]) && out.length) { out[out.length - 1].jr = w[i]; continue; }
    if (m && !JR.test(w[i + 1])) { out.push({ last: w[i], init: m[1].trim(), mark: m[2] }); i++; } else out.push({ last: w[i], init: '', mark: '' });
  }
  return out.some((a) => a.init) ? out : null;
}
// Lists shortened (Style › Entries): how many names are kept; 0 when all are.
export const maxAuthors = (o) => +((o.tree && o.tree.entries && o.tree.entries.authors) || 0) || 0;
// The first few names, then yours if it comes later, then "et al.": "Li, W., Okafor, J., … Lande, K.J., et al."
function shortNames(list, max, citeName, f) {
  const at = list.findIndex((a) => isMe(a, citeName)), keep = list.slice(0, max);
  let s = keep.map(f).join(', ');
  if (at >= max) s += (at > max ? ', … ' : ', ') + f(list[at], at);
  return s + (list.etal || Math.max(at + 1, max) < list.length ? ', et al.' : '');
}
const apaName = (a) => a.last + (a.init ? ', ' + a.init : '') + (a.jr ? ', ' + a.jr : '');
// Vancouver: "Lande KJ, Lee B. Title. Journal. 2024;12(3):1–20."
function vancouver(p, citeName, o) {
  const me = o.me !== 'plain', max = maxAuthors(o), list = people(p.authors);
  const f = (a) => bold(a.last + (a.init ? ' ' + a.init.replace(/[^\p{L}]/gu, '') : '') + (a.jr ? ' ' + a.jr.replace(/\.$/, '') : ''), me && isMe(a, citeName)) + a.mark;
  let s = !list ? (me ? boldSelf(p.authors, citeName) : clean(p.authors).replace(/\*\*/g, '')) : max && list.length > max ? shortNames(list, max, citeName, f) : list.map(f).join(', ') + (list.etal ? ', et al.' : '');
  if (p.type === 'edited' && s) s += list && list.length > 1 ? ', editors' : ', editor';
  if (s) s = endDot(s);
  const add = (x) => { if (clean(x)) s += (s ? ' ' : '') + endDot(clean(x)); };
  const y = clean(p.year), pubYear = [clean(p.publisher), y].filter(Boolean).join('; ');
  add(isBook(p) || isWork(p) ? noStars(p.title) : p.title);
  if (inBook(p)) {
    const e = clean(p.editors), el = e && people(readAuthors(e, true)), eds = el ? el.map((a) => a.last + ' ' + a.init.replace(/[^\p{L}]/gu, '')).join(', ') : e;
    const book = noStars(p.book);
    if (eds || book) add('In: ' + (eds ? eds + (manyEds(e) ? ', editors' : ', editor') + (book ? '. ' : '') : '') + book);
    add(pubYear); if (clean(p.pages)) add('p. ' + clean(p.pages).replace(/^pp?\.\s*/, ''));
  } else if (isBook(p)) add(pubYear);
  else if (isWork(p)) { add(p.venue); add(pubYear); }
  else {
    const q = splitVenue({ journal: p.journal, venue: p.venue }), j = noStars(q.journal), v = clean(q.venue);
    const m = j && /^(\d+)?\s*(\([^)]*\))?(?:(?:^|,)\s*([\p{L}]?\d[^,]*))?$/u.exec(v);
    add(j ? j + (p.type === 'preprint' && !/preprint/i.test(j + v) ? ' [Preprint]' : '') : v);
    if (m) add([y, (m[1] || '') + (m[2] || '') + (m[3] ? ':' + m[3] : '')].filter(Boolean).join(m[1] || m[2] ? ';' : '')); else { if (j) add(v); add(y); }
  }
  return (s + tail(p)).trim();
}
const manyEds = (e) => /&| and |;|,.*,/.test(e);
// What follows the title, in each citation style.
function typedVenue(p, o) {
  const pub = clean(p.publisher);
  if (isBook(p)) return pub;
  if (isWork(p)) return [p.type === 'report' ? '' : clean(p.venue).replace(/\.$/, ''), pub].filter(Boolean).join('. ');
  if (!inBook(p)) return pubVenue(p);
  const eds = clean(p.editors), book = clean(p.book).replace(/^\*+|\*+$/g, ''), pages = clean(p.pages);
  if (o.cite === 'chicago' || o.cite === 'title') {
    let v = 'In ' + (book ? '*' + book + '*' : '');
    if (eds) v += (book ? ', ' : '') + 'edited by ' + eds;
    if (pages) v += ', ' + pages;
    return v === 'In ' ? '' : v + (pub ? '. ' + pub : '');
  }
  let v = 'In ' + (eds ? eds + ' (' + (manyEds(eds) ? 'Eds.' : 'Ed.') + '), ' : '') + (book ? '*' + book + '*' : '') + (pages ? ' (pp. ' + pages + ')' : '');
  return v === 'In ' ? pub : v + (pub ? '. ' + pub : '');
}
function fmtPub(p, citeName, o) {
  if (o.cite === 'vancouver') return vancouver(p, citeName, o);
  const me = o.me !== 'plain', max = maxAuthors(o), all = max ? people(p.authors) : null;
  const cut = all && all.length > max ? all : null, list = splitAuthors(p.authors) || (cut && cut.every((a) => a.init) ? cut : null);
  const typed = !!p.type && !['review', 'other', 'preprint'].includes(p.type), ital = isBook(p) || isWork(p);
  // The names as each style has them: all, or the list shortened.
  const chicagoNames = () => {
    const f = (a, i) => bold(i === 0 ? a.last + ', ' + a.init : a.init + ' ' + a.last, me && isMe(a, citeName)) + a.mark;
    if (cut) return shortNames(cut, max, citeName, f);
    const names = list.map(f);
    return names.length < 3 ? names.join(' and ') : names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
  };
  const withNames = (x) => (max && x.length > max ? x.slice(0, max).join(', ') + ', et al.' : x.length < 3 ? x.join(' and ') : x.slice(0, -1).join(', ') + ', and ' + x[x.length - 1]);
  const allNames = () => (cut ? shortNames(cut, max, citeName, (a) => a.init + ' ' + a.last + a.mark) : list.map((a) => a.init + ' ' + a.last + a.mark).join(', '));
  const apaNames = () => (cut ? shortNames(cut, max, citeName, (a) => bold(apaName(a), me && isMe(a, citeName)) + a.mark) : me ? boldSelf(p.authors, citeName) : String(p.authors || '').replace(/\*\*/g, ''));
  if (typed) {
    // Books: *Title*. Edited volumes: "(Ed.)" after the names.
    const title = (clean(p.title) ? (ital ? '*' + noStars(p.title) + '*' : clean(p.title)) : '') + (p.type === 'report' && clean(p.venue) ? ' (' + clean(p.venue) + ')' : '');
    const venue = typedVenue(p, o), ed = p.type === 'edited' ? (manyEds(p.authors || '') ? 'Eds.' : 'Ed.') : '';
    if (o.cite === 'chicago' && list) {
      let s = endDot(chicagoNames() + (ed ? ', ' + ed.toLowerCase() : ''));
      if (p.year) s += ' ' + p.year + '.';
      if (title) s += ' ' + (ital ? endDot(title) : '“' + endDot(p.title) + '”');
      if (venue) s += ' ' + endDot(venue);
      return (s + tail(p)).trim();
    }
    if (o.cite === 'title' && list) {
      const others = list.filter((a) => !isMe(a, citeName)).map((a) => a.init + ' ' + a.last + a.mark);
      let s = title ? (ital ? title + (ed ? ' (' + ed.toLowerCase() + ')' : '') : '“' + endDot(p.title) + '”') : '';
      if (venue) s += (ital ? ' (' + venue + (p.year ? ', ' + p.year : '') + ')' : ' ' + venue.replace(/\.$/, ''));
      if (p.year && !(ital && venue)) s += ' (' + p.year + ')';
      if (others.length && others.length < list.length) s += ' (with ' + withNames(others) + ')';
      else if (others.length) s = endDot(allNames()) + ' ' + s;
      return (endDot(s) + tail(p)).trim();
    }
    let s = apaNames();
    if (ed) s += ' (' + ed + ').';
    if (p.year) s += ' (' + p.year + ').';
    else if (s && !ed) s = endDot(s);
    if (title) s += ' ' + endDot(title);
    if (venue) s += ' ' + endDot(venue);
    return (s + tail(p)).trim();
  }
  if (o.cite === 'chicago' && list) {
    let s = endDot(chicagoNames());
    if (p.year) s += ' ' + p.year + '.';
    if (p.title) s += ' “' + endDot(p.title) + '”';
    if (pubVenue(p)) s += ' ' + endDot(chicagoVenue(venueMd(p)));
    return (s + tail(p)).trim();
  }
  if (o.cite === 'title' && list) {
    const others = list.filter((a) => !isMe(a, citeName)).map((a) => a.init + ' ' + a.last + a.mark);
    let s = p.title ? '“' + endDot(p.title) + '”' : '';
    const venue = chicagoVenue(venueMd(p)).replace(/ \(([^)]+)\):/, '($1):');
    if (venue) s += ' ' + venue.replace(/\.$/, '');
    if (p.year) s += ' (' + p.year + ')';
    if (others.length && others.length < list.length) s += ' (with ' + withNames(others) + ')';
    else if (others.length) s = endDot(allNames()) + ' ' + s;
    return (endDot(s) + tail(p)).trim();
  }
  // APA (as stored)
  let s = apaNames();
  if (p.year) s += ' (' + p.year + ').';
  else if (s) s = endDot(s);
  if (p.title) s += ' ' + endDot(p.title);
  if (pubVenue(p)) s += ' ' + endDot(venueMd(p));
  return (s + tail(p)).trim();
}
// Numbered publications (Style › Entries): the number of the i-th of n, and the room it takes (pt).
export const pubNumber = (m, i, n) => (m.number === 'up' ? i + 1 + '.' : m.number === 'down' ? n - i + '.' : '');
export const numberWidth = (m, n) => r2(m.size * (n > 99 ? 2.5 : n > 9 ? 2 : 1.5));
