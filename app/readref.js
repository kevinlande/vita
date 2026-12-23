// Reads a reference written in the usual journal styles, with or without italics: Vancouver (AMA,
// NLM), Harvard, IEEE, MLA, Nature, and APA as plain text. -> { authors (as APA writes them, which
// the citation styles work from), year, title, journal, venue, doi, note, and for books and chapters
// type, editors, book, pages, publisher }, or null when it isn't sure. Used by importing (parseRef,
// importfind.js) and by pasting a citation (editor.js).

const Y = String.raw`(?:19|20)\d\d[a-z]?`;
const SOON = String.raw`forthcoming|in press|n\.d\.?`;
const MONTH = String.raw`(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec|Spring|Summer|Fall|Autumn|Winter)[a-z]*\.?`;
const PART = String.raw`(?:de|del|della|der|den|di|da|dos|du|la|le|van|von|ten|ter|al|el|bin|ibn)`;
// A family name: "Raman-Holt", "van der Berg", "García Márquez". (At least one small letter.)
const FAM = String.raw`(?:${PART} |[DdOL]['’])*\p{Lu}[\p{L}'’‐-]*\p{Ll}[\p{L}'’‐-]*(?: (?:${PART} )*\p{Lu}[\p{L}'’‐-]*\p{Ll}[\p{L}'’‐-]*){0,2}`;
const INI = String.raw`\p{Lu}(?:\.[\s‐-]*|[\s‐-]?)(?:\p{Lu}(?:\.[\s‐-]*|[\s‐-]?)){0,3}`;
const JR = String.raw`(?:Jr|Sr|II|III|IV|2nd|3rd)\.?`;
const re = (s, f = 'u') => new RegExp(s, f);
const LAST_FM = re(`^(${FAM}) (${INI})(?: (${JR}))?$`), FM_LAST = re(`^((?:\\p{Lu}\\.[\\s‐-]*){1,4})(${FAM})(?: (${JR}))?$`);
const ONLY_INI = re(`^${INI}$`), ONLY_FAM = re(`^${FAM}$`), GIVEN = re(`^\\p{Lu}[\\p{Ll}'’-]+(?:[ -]\\p{Lu}[\\p{L}'’-]*\\.?)*$`);

// A study's group among the authors, kept as written.
const GROUP = /^(?:(?:for|on behalf of) )?(?:the )?\p{Lu}.*\b(?:Group|Consortium|Investigators|Collaborat\w+|Network|Team|Committee|Initiative)$/u;

const inits = (s) => (/[‐-]/.test(s) ? s.split(/\s*[‐-]\s*/).map(inits).join('-') : (s.match(/\p{Lu}(?=[\p{Lu}.\s]|$)|\p{Lu}(?=\p{Ll})/gu) || []).map((x) => x + '.').join(''));
const person = (last, given, jr) => last + ', ' + inits(given) + (jr ? ', ' + jr : '');

// A list of authors in any of these forms -> "Last, F.M., & Last, F.", or null. full: given names
// may be written out ("Okafor, James, and Mia Lindqvist"), which needs surer signs around it.
export function readAuthors(text, full) {
  let s = String(text).replace(/\\?\*+|[†‡§¶#¹²³⁴⁵]/g, '').replace(/\s+/g, ' ').trim();
  const al = /[,;]?\s*(?:(?:and|&)\s+)?(?:et al\.?|others|colleagues)[,.]?$/i.exec(s);
  if (al) s = s.slice(0, al.index);
  s = s.replace(/[,;]?\s*(?:&|\band\b)\s*/g, ', ').replace(/\s*;\s*/g, ', ').replace(/(?:\s*,)+\s*/g, ', ').replace(/^,\s*|,\s*$/g, '').trim();
  if (!s) return null;
  const w = s.split(', '), out = [];
  for (let i = 0; i < w.length; i++) {
    const x = w[i].trim(), next = (w[i + 1] || '').trim(); let m;
    if (re(`^${JR}$`).test(x) && out.length) { out[out.length - 1] += ', ' + x; continue; }
    if (GROUP.test(x)) { out.push(x); continue; }
    if (ONLY_FAM.test(x) && ONLY_INI.test(next)) { out.push(person(x, next)); i++; continue; }
    if ((m = FM_LAST.exec(x))) { out.push(person(m[2], m[1], m[3])); continue; }
    if ((m = LAST_FM.exec(x))) { out.push(person(m[1], m[2], m[3])); continue; }
    if (!full) return null;
    // "Okafor, James" (first, or all the way through), then "Mia Lindqvist".
    if (ONLY_FAM.test(x) && GIVEN.test(next) && (!/ /.test(x) || (!i && !/ /.test(next)))) { out.push(person(x, next)); i++; continue; }
    const f = x.split(' ');
    if (i && f.length < 2 || !GIVEN.test(x)) return null;
    if (f.length < 2) return null;
    let k = f.length - 1; while (k > 1 && re(`^${PART}$`).test(f[k - 1])) k--;
    out.push(person(f.slice(k).join(' '), f.slice(0, k).join(' ')));
  }
  if (!out.length) return null;
  if (al) return out.join(', ') + ', et al.';
  return out.length === 1 ? out[0] : out.slice(0, -1).join(', ') + ', & ' + out[out.length - 1];
}

// "101-9" -> "101–109"
export function wholePages(p) {
  const m = /^([A-Za-z]*)(\d+)\s*[-–—]+\s*([A-Za-z]*)(\d+)$/.exec(String(p || '').trim());
  if (!m) return String(p || '').trim().replace(/\s*[-–—]+\s*/g, '–');
  const [, a, x, b, y] = m;
  return a + x + '–' + b + (y.length < x.length && !b ? x.slice(0, x.length - y.length) + y : y);
}
// A journal's name: one phrase, or abbreviated words ("J. Cell Biol", "Proc. Natl. Acad. Sci").
const journalish = (j) => {
  if (!j || j.length > 110 || !/\p{Lu}/u.test(j) || /["“”?!]|^In[ :]/i.test(j)) return false;
  const p = j.split(/\.\s+/);
  return p.slice(0, -1).every((x) => /^\p{Lu}[\p{L}&\s-]*$/u.test(x) && /^\p{Lu}.{0,5}$/u.test(x.split(/\s+/).pop()) && x.length <= 22);
};
const PG = String.raw`(?:(?:pp?\.?|pages?)\s*)?([A-Za-z]{0,3}\d+(?:\.\d+)?(?:\s*[-–—]+\s*[A-Za-z]?\d+)?)`;
const NO = String.raw`[\w.–-]+(?:\s*(?:Suppl|Pt|Part)\.?\s*\w*)?`;
const TAILS = [
  // J Cell Biol. 2023 Apr 3;222(4):101-9
  [re(String.raw`^(.+?)\.?\s+(${Y})(?:\s+${MONTH}(?:[-–]${MONTH})?(?:\s+\d{1,2}(?:[-–]\d{1,2})?)?)?\s*;\s*(${NO})?\s*(?:\((${NO}|[^()]{1,20})\))?\s*(?::\s*${PG})?`, 'iu'), ['j', 'y', 'v', 'n', 'p']],
  // Journal, vol. 222, no. 4, 2023, pp. 101–109
  [re(String.raw`^(.+?),?\s+vol(?:ume|\.)?\s*(${NO}?)(?:,?\s*(?:no|iss|issue|number)\.?\s*(${NO}?))?(?:,\s*(?:${MONTH}\s*)?(${Y}))?(?:,\s*(?:pp?\.?|art\.?(?: no\.?)?)\s*${PG})?(?=[,.;\s]|$)`, 'iu'), ['j', 'v', 'n', 'y', 'p']],
  // Journal, 222(4), 101–109 · Journal 222 (4): 101–109 · J. Cell Biol. 222, 101–109 (2023)
  [re(String.raw`^(.+?),?\s+(\d{1,4})\s*(?:\((${NO}|[^()]{1,20})\))?(?:\s*[,:]\s*${PG})?(?:\s*\((${Y})\))?(?=[,.;\s]|$)`, 'iu'), ['j', 'v', 'n', 'p', 'y']],
];
// What follows the title -> { journal, venue, year, rest } or null.
export function readTail(s) {
  for (const [r, k] of TAILS) {
    const m = r.exec(s); if (!m) continue;
    const g = {}; k.forEach((x, i) => { g[x] = m[i + 1] || ''; });
    let j = g.j.replace(/,$/, '').trim();
    if (!journalish(j.replace(/\.$/, ''))) continue;
    if (k[1] === 'v' && k[2] === 'n' && k[4] === 'y' && !g.p && !g.n && !g.y) continue;   // (a name and a number alone isn't enough)
    if (!/\.\s/.test(j)) j = j.replace(/\.$/, ''); else if (!/\.$/.test(j) && s[j.length] === '.') j += '.';
    return { journal: j, venue: (g.v ? g.v.replace(/\.$/, '') : '') + (g.n ? '(' + g.n.trim() + ')' : '') + (g.p ? (g.v || g.n ? ', ' : '') + wholePages(g.p) : ''), year: g.y, rest: s.slice(m[0].length) };
  }
  return null;
}
const unquote = (s) => {
  const m = /^[“"](.+?)(?:([?!])[”"][.,]?|[.,][”"]|[”"][.,]?)(?=\s|$)\s*(.*)$/.exec(s) || /^[‘'](.+?)(?:([?!])[’'][.,]?|[.,][’']|[’'][.,])(?=\s|$)\s*(.*)$/.exec(s);
  return m && { title: (m[1] + (m[2] || '')).trim(), rest: m[3] };
};
const eds = (s) => { const a = readAuthors(s, true); if (!a) return s.trim(); const l = [...a.matchAll(re(`(${FAM}), ((?:\\p{Lu}\\.-?)+)`, 'gu'))].map((m) => m[2].replace(/\.(?=\p{Lu})/gu, '. ') + ' ' + m[1]); return l.length > 2 ? l.slice(0, -1).join(', ') + ', & ' + l[l.length - 1] : l.join(' & '); };
// Books and chapters as Vancouver has them: "In: Smith A, editor. Book. Boston: Press; 2020. p. 10-20."
function readBook(s) {
  const m = re(String.raw`^In:?\s+(.+?),?\s*\(?(?:editors?|eds?)\.?\)?[.,]\s+(.+?)\.\s+(?:[^:.;]{2,40}:\s*)?([^:;]+);\s*(${Y})\.?(?:\s*pp?\.?\s*([\d–-]+))?`, 'iu').exec(s);
  return m && { type: 'chapter', editors: eds(m[1]), book: m[2].trim(), publisher: m[3].trim(), year: m[4], pages: wholePages(m[5]), rest: s.slice(m[0].length) };
}
// Title and what follows, when nothing sets the title apart: the first full stop with a journal after it.
function splitTitle(s) {
  for (const m of s.matchAll(/(?:\.|([?!]))\s+/g)) {
    const title = s.slice(0, m.index) + (m[1] || ''), after = s.slice(m.index + m[0].length);
    if (title.length < 4) continue;
    const t = /^In:?\s/.test(after) ? readBook(after) : readTail(after);
    if (t) return { title, ...t };
  }
  return null;
}

export function readRef(md) {
  let t = String(md || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:\[\d{1,3}\]|\(?\d{1,3}[.)]|[•◦▪–-])\s+/, '');
  if (t.length < 20) return null;
  let doi = '', extra = [];
  t = t.replace(/\[([^\]]*)\]\((?:https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,}\/[^)\s]+)\)/i, (x, l, d) => { doi = d; return /10\.\d{4}|^doi$/i.test(l) ? '' : l; });
  t = t.replace(/[\s,]*(?:available (?:at|from):?\s*)?(?:doi:?\s*)?(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:?\s*)(10\.\d{4,}\/[^\s\])>]+)/i, (x, d) => { doi = doi || d.replace(/[.,;]+$/, ''); return ''; });
  // PubMed's numbers are kept, as a note (grant reports ask for the PMCID).
  t = t.replace(/[\s.;,[(]*\b(PMC?ID):?\s*((?:PMC)?\d{4,9})[\]).;]*/gi, (x, k, n) => { extra.push(k.toUpperCase() + ': ' + n); return '. '; }).replace(/[\s.]*(?:doi:?)?[\s.]*$/i, '.');
  const p = t.replace(/\\\*/g, '').replace(/\*+/g, '').replace(/(?<=\p{Lu}[†‡]*)#(?=[†‡#]*[,.;])/gu, '').replace(/\s+([.,;])/g, '$1');
  const done = (authors, year, r) => {
    if (!r || !r.title || !(r.year || year)) return null;
    const o = { authors, year: (year || r.year).replace(/^\p{Ll}/u, (c) => c.toUpperCase()), title: r.title.replace(/[.,]$/, '').trim(), ...(r.journal ? { journal: r.journal } : {}), venue: r.venue || '' };
    for (const k of ['type', 'editors', 'book', 'pages', 'publisher']) if (r[k]) o[k] = r[k];
    const left = String(r.rest || '').replace(re(`^[\\s,.;]*(?:${MONTH}\\s*(?:\\d{1,2}(?!\\d),?\\s*)?)?(?:${Y})?[\\s,.;)]*`, 'iu'), '').replace(/[\s.;,]+$/, '');
    if (left) extra.unshift(left);
    if (doi) o.doi = doi;
    if (extra.length) o.note = extra.join('; ');
    return o;
  };
  let m;
  // Authors (Year) … : Harvard, and APA with no italics.
  if ((m = re(String.raw`^([^“"(]{3,}?)[.,]?\s*\((${Y}|${SOON})(?:,[^)]*)?\)[.,:]?\s+(.+)$`, 'iu').exec(p))) {
    const a = readAuthors(m[1], / /.test(m[1]) && /^\p{Lu}[^,]+, /u.test(m[1])); if (!a) return null;
    const q = unquote(m[3]), rest = m[3];
    if (q) {
      const v = readTail(q.rest) || (/^in:?\s/i.test(q.rest) && readBook(q.rest));
      return done(a, m[2], v ? { title: q.title, ...v, year: '' } : { title: q.title, venue: plainVenue(q.rest) });
    }
    const v = splitTitle(rest); if (v) return done(a, m[2], { ...v, year: '' });
    const c = /^(.+?[.?!])\s+(In:?\s+.+)$/.exec(rest); if (c) return done(a, m[2], { title: c[1], venue: plainVenue(c[2]) });
    const k = /^(.+?)\.\s+(?:[^:.]{2,40}:\s*)?([^:.]*\b(?:Press|Publish\w+|Books|Springer|Routledge|Wiley|Elsevier|Macmillan)\b[^:.]*)\.?$/.exec(rest);   // "Title. Oxford: Oxford University Press."
    return done(a, m[2], k ? { type: 'book', title: k[1], publisher: k[2] } : { title: rest });
  }
  // Authors, “Title,” … : IEEE and MLA.
  if ((m = /^([^“"]{3,}?)[,.]?\s+([“"].+)$/.exec(p)) && !/\d/.test(m[1])) {
    const a = readAuthors(m[1], true), q = unquote(m[2]); if (!a || !q) return null;
    const v = readTail(q.rest) || (/^in:?\s/i.test(q.rest) && readBook(q.rest)), y = [...q.rest.matchAll(re(String.raw`\b(${Y})\b(?!\s*[-–]\s*\d)`, 'gu'))].pop();
    if (v) return done(a, v.year || (y ? y[1] : ''), { title: q.title, ...v });
    return y ? done(a, y[1], { title: q.title, venue: plainVenue(q.rest.replace(re(String.raw`[,.\s]*\(?(?:${MONTH}\s*)?${y[1]}\)?(?=[,.\s]|$)`, 'iu'), '')) }) : null;
  }
  // Authors with no full stops after their initials, then one: Vancouver.
  if ((m = /^(.+?(?:,? et al)?)\.\s+(.+)$/.exec(p)) && !/\d/.test(m[1])) {
    const names = m[1].replace(/\\?[*†‡]/g, '');
    if (names.replace(/,? et al$/, '').split(/[,;]\s*(?:and\s+|&\s*)?|\s+and\s+|\s*&\s*/).every((x) => GROUP.test(x) || LAST_FM.test(x) && !/\.$/.test(x))) {
      const a = readAuthors(names); if (!a) return null;
      const v = splitTitle(m[2]); if (v) return done(a, v.year, v);
      // A book: "Title. 2nd ed. Boston: Press; 2020."
      const b = re(String.raw`^(.+?)\.\s+(?:(\w+ ed)\.\s+)?(?:[^:.;]{2,40}:\s*)([^:;]+);\s*(${Y})\.?$`, 'iu').exec(m[2]);
      if (b) return done(a, b[4], { type: 'book', title: b[1] + (b[2] ? ' (' + b[2] + '.)' : ''), publisher: b[3].trim() });
      // "J Cell Biol. In press.", "bioRxiv. 2022."
      const f = re(String.raw`^(.+[.?!])\s+([^.?!]+)\.\s+(forthcoming|in press|${Y})(?:\s+${MONTH}(?:\s+\d{1,2})?)?\.?(?:\s*((?:19|20)\d\d)\.?)?$`, 'iu').exec(m[2]);
      if (f && journalish(f[2])) return done(a, f[4] || f[3], { title: f[1], journal: f[2] });
      return null;
    }
  }
  // Last, F. & Last, F. Title. J. Cell Biol. 222, 101–109 (2023): Nature and its kin.
  const one = `${FAM}, (?:\\p{Lu}\\.[\\s‐-]?)+`;
  if ((m = re(`^(${one}(?:,?\\s*(?:&|and)?\\s*${one})*(?:,?\\s*(?:&\\s*)?et al\\.)?)\\s*(.+?\\((${Y})\\)\\.?)$`).exec(p))) {
    const a = readAuthors(m[1]), v = a && splitTitle(m[2]);
    if (v && v.year) return done(a, v.year, v);
  }
  return null;
}
// What's left as a venue, tidied ("In Proc. of X, pp. 1–9").
const plainVenue = (s) => String(s || '').replace(/^[\s,.;]+|[\s,.;]+$/g, '').replace(/^in:?\s+/i, 'In ').replace(/(\d)\s*-+\s*(?=\d+$)/, '$1–').replace(/([*\\])/g, '\\$1');
