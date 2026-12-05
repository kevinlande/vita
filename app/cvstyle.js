import { boldSelf, meFinder, pubVenue } from './model.js?v=2026-12-05.07';
// CV styles: the presets, the options a style is made of, and the pieces of text that
// change with them (references, refereed marks). Used by render.js (page and PDF),
// docx.js (Word) and tex.js (.tex), and by the Style panel.
//
// cv.style = { preset, header, heads, dates, aos, density, font, fontSize, accent, cite, me,
//              ref, footer, paper }   (older files have only preset/paper/fontSize/footer)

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
    { k: 'cite', l: 'Publications', v: [['apa', 'APA'], ['chicago', 'Chicago author-date'], ['title', 'Title first']],
      hint: 'Title first leaves your own name out and names co-authors after it, as many humanities CVs do.' },
    { k: 'me', l: 'Your name in author lists', v: [['bold', 'Bold'], ['plain', 'Plain']] },
    { k: 'ref', l: 'Refereed talks', v: [['star', '* before'], ['word', '“(refereed)” after'], ['none', 'Not marked']] },
    { k: 'footer', l: 'Footer', v: [['full', 'Name CV (date), 1 of N'], ['num', 'Page number'], ['none', 'None']] },
    { k: 'paper', l: 'Paper', v: [['letter', 'Letter'], ['a4', 'A4']] },
  ] },
];

export const PRESETS = [
  { id: 'margin', name: 'Margin', sub: 'Headings in the margin, in small caps: your LaTeX CV.',
    o: { header: 'split', heads: 'margin', dates: 'left', aos: 'section', density: 'normal', font: 'lm', fontSize: 10, accent: 'none', cite: 'apa', me: 'bold', ref: 'star', footer: 'full' } },
  { id: 'market', name: 'Centred, AOS first', sub: 'Centred name, AOS/AOC first, ruled headings, dates right.',
    o: { header: 'center', heads: 'ruled', dates: 'right', aos: 'top', density: 'normal', font: 'times', fontSize: 11, accent: 'none', cite: 'title', me: 'plain', ref: 'word', footer: 'num' } },
  { id: 'humanities', name: 'Humanities', sub: 'Centred capitals, Garamond, Chicago references.',
    o: { header: 'center', heads: 'caps', dates: 'left', aos: 'top', density: 'airy', font: 'garamond', fontSize: 12, accent: 'none', cite: 'chicago', me: 'plain', ref: 'word', footer: 'num' } },
  { id: 'modern', name: 'Modern', sub: 'Colour bars and dates in a left column (like moderncv).',
    o: { header: 'left', heads: 'bar', dates: 'left', aos: 'section', density: 'normal', font: 'sans', fontSize: 10, accent: 'navy', cite: 'apa', me: 'bold', ref: 'star', footer: 'full' } },
  { id: 'ruled', name: 'Ruled', sub: 'Large name, ruled headings, dates flush right.',
    o: { header: 'left', heads: 'ruled', dates: 'right', aos: 'top', density: 'normal', font: 'palatino', fontSize: 11, accent: 'burgundy', cite: 'chicago', me: 'bold', ref: 'star', footer: 'full' } },
  { id: 'compact', name: 'Compact', sub: 'Dense, small headings, dates after: a short CV.',
    o: { header: 'left', heads: 'run', dates: 'after', aos: 'top', density: 'compact', font: 'times', fontSize: 10, accent: 'none', cite: 'title', me: 'plain', ref: 'none', footer: 'none' } },
];
const STYLE_KEYS = Object.keys(PRESETS[0].o);

// Every option filled in (older files: preset 'classic' and footer true are the margin style).
export function resolveStyle(st = {}) {
  const base = PRESETS.find((p) => p.id === st.preset) || PRESETS[0];
  const o = { ...base.o, paper: 'letter' };
  for (const [k, v] of Object.entries(st)) if (v != null && k !== 'preset') o[k] = v;
  if (o.footer === true) o.footer = 'full';
  if (o.footer === false) o.footer = 'none';
  o.fontSize = +o.fontSize || 10;
  return o;
}
// The preset these options match, or null (custom).
export function matchPreset(o) {
  const p = PRESETS.find((x) => STYLE_KEYS.every((k) => String(x.o[k]) === String(o[k])));
  return p ? p.id : null;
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

// Sections shown as AOS / AOC lines under the header (when aos is 'top').
export function aosSections(cv, o) {
  if (o.aos !== 'top') return { aos: null, aoc: null };
  const find = (re) => cv.sections.find((s) => !s.hidden && (s.kind === 'text' || s.kind === 'list') && s.items.length && re.test(s.title));
  return { aos: find(/speciali[sz]|^aos\b/i), aoc: find(/competen|^aoc\b/i) };
}

// "*Title*" for a talk etc. with its refereed mark.
export function refMark(md, refereed, o) {
  if (!refereed || o.ref === 'none') return md;
  return o.ref === 'star' ? '*' + md : md + ' (refereed)';
}

// A section's note, unless it explains the * and refereed talks aren't starred. When refereed
// entries are starred and the section has no note, one says what the * means.
export function showNote(s, o) {
  if (!s.note) {
    const starred = o.ref === 'star' && s.items.some((it) => !it.hidden && (it.refereed || (it.events || []).some((e) => e.refereed && !e.hidden)));
    return starred ? '\\* refereed' : '';
  }
  return o.ref !== 'star' && /\*/.test(s.note.replace(/\*\*|\*[^*"“”]+\*/g, '')) ? '' : s.note;
}

/* ---------------------------------------------------------------- references */
// Authors as stored: "Beck, J., & Lande, K.J." (APA). Split into [{ last, init }].
const AUTH = /([\p{Lu}][\p{L}'’\-]+(?: (?:de |van |von |der |da |le )?[\p{Lu}][\p{L}'’\-]+)*), ((?:[\p{Lu}]\.[\s-]?)+)/gu;
export function splitAuthors(s) {
  const plain = String(s || '').replace(/\*\*/g, '');
  const out = []; let m, rest = plain;
  AUTH.lastIndex = 0;
  while ((m = AUTH.exec(plain))) { out.push({ last: m[1], init: m[2].trim() }); rest = rest.replace(m[0], ''); }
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
  if (p.doi) s += ' [DOI: ' + p.doi + '](https://doi.org/' + p.doi + ')';
  if (p.note) s += ' [' + p.note + ']';
  if (p.status) s += ' (' + p.status + ')';
  return s;
}
// A publication as one line of Markdown in the chosen style.
export function formatPubStyled(p, citeName, o) {
  const list = splitAuthors(p.authors);
  const me = o.me !== 'plain';
  if (o.cite === 'chicago' && list) {
    const names = list.map((a, i) => bold(i === 0 ? a.last + ', ' + a.init : a.init + ' ' + a.last, me && isMe(a, citeName)));
    const au = names.length < 3 ? names.join(' and ') : names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
    let s = endDot(au);
    if (p.year) s += ' ' + p.year + '.';
    if (p.title) s += ' “' + endDot(p.title) + '”';
    if (pubVenue(p)) s += ' ' + endDot(chicagoVenue(pubVenue(p)));
    return (s + tail(p)).trim();
  }
  if (o.cite === 'title' && list) {
    const others = list.filter((a) => !isMe(a, citeName)).map((a) => a.init + ' ' + a.last);
    let s = p.title ? '“' + endDot(p.title) + '”' : '';
    const venue = chicagoVenue(pubVenue(p)).replace(/ \(([^)]+)\):/, '($1):');
    if (venue) s += ' ' + venue.replace(/\.$/, '');
    if (p.year) s += ' (' + p.year + ')';
    if (others.length && others.length < list.length) s += ' (with ' + (others.length < 3 ? others.join(' and ') : others.slice(0, -1).join(', ') + ', and ' + others[others.length - 1]) + ')';
    else if (others.length) s = endDot(list.map((a) => a.init + ' ' + a.last).join(', ')) + ' ' + s;
    return (endDot(s) + tail(p)).trim();
  }
  // APA (as stored)
  let s = me ? boldSelf(p.authors, citeName) : String(p.authors || '').replace(/\*\*/g, '');
  if (p.year) s += ' (' + p.year + ').';
  else if (s) s = endDot(s);
  if (p.title) s += ' ' + endDot(p.title);
  if (pubVenue(p)) s += ' ' + endDot(pubVenue(p));
  return (s + tail(p)).trim();
}
