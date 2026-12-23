// From lines (importdocx.js, importtex.js's texLines, later PDF) to a CV: headings, sections,
// dates, entries, references, talks. The review sheet changes the result by giving `fix`:
//
//   fix.head[i]  = true | false   line i is (not) a heading
//   fix.drop[i]  = true | false   leave line i out (or keep a line dropped as a page header)
//   fix.join[i]  = true | false   join line i to the line above (or keep it its own entry)
//   fix.put[i]   = key            put a line that wasn't placed into section key
//   fix.kind[key] = kind, fix.out[key] = true, fix.title[key] = text   per section
//
// A section's key is the index of its heading line. findCv(lines, fix) ->
//   { cv, lines: [{ as, sec, date }], sections: [{ key, title, kind, auto, n, out, sample }],
//     unplaced: [i], counts }
// as: name | contact | title | heading | dated | entry | ref | talk | group | joined |
//     unplaced | dropped

import { EMAIL, URL, bareUrl, contactParts, contactPart, takePronouns } from './importcontact.js?v=2026-12-23.01';
import { fieldsetOf } from './parts.js?v=2026-12-23.01';
import { newId, slug, upgrade, splitVenue, citeForm } from './model.js?v=2026-12-23.01';
import { parsePub } from './importtex.js?v=2026-12-23.01';
import { readRef, readTail } from './readref.js?v=2026-12-23.01';
import { authorMatches } from './cvstyle.js?v=2026-12-23.01';

export const plain = (md) => String(md || '').replace(/\\([*\[\]\\])/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
const unbold = (md) => String(md || '').replace(/^\*\*([\s\S]*)\*\*$/, '$1').replace(/\*\*/g, '').trim();

// ---- section names -------------------------------------------------------------------
const KNOWN = [
  [/^(contact( information| details)?|personal( information| details)?)$/, 'header'],
  [/^(areas? of (specialization|specialisation|research|interest)|aos|specialization|specialisation|research (interests|areas)|interests)$/, 'text'],
  [/^(areas? of competence|aoc|competence|competences|teaching competence|areas of teaching competence)$/, 'text'],
  [/^(education|degrees|academic (background|training|qualifications)|training)$/, 'entries'],
  [/^((academic |professional |work )?(employment|appointments?|positions?|experience)|employment history|professional experience)$/, 'entries'],
  [/^((peer[- ]reviewed |refereed |selected |recent |other )?(publications?|articles(?: and (?:book )?chapters)?|journal articles|papers|books?|monographs|(book )?chapters|(book )?reviews|edited volumes|encyclopedia entries)|works? in progress|in progress|work in progress|papers in (progress|preparation)|public writing|popular writing|under review|manuscripts|forthcoming|research|publications and works in progress|non-refereed publications)$/, 'publications'],
  [/^((invited |selected |conference |refereed |recent |other )?(talks|presentations|lectures|papers presented)|colloquia|conference presentations|talks and presentations|presentations and talks|invited talks and presentations|commentaries)$/, 'talks'],
  [/^((research )?(grants?|awards?|fellowships?|honou?rs|scholarships|prizes|funding|distinctions)([ ,]+(and )?(grants?|awards?|fellowships?|honou?rs|scholarships|prizes|funding|distinctions))*)$/, 'entries'],
  [/^(teaching( experience)?|courses( taught)?|courses|graduate supervision|supervision|student supervision|mentoring|students supervised|teaching and supervision)$/, 'list'],
  [/^((professional |departmental |university |academic |community |editorial )?(service|activities)|refereeing|reviewing|referee(ing)? (work|service)|editorial (work|boards?)|memberships|professional memberships|outreach|media|public (engagement|philosophy)|conferences organi[sz]ed|organi[sz]ing)$/, 'list'],
  [/^(references|referees|letters of reference|recommenders)$/, 'text'],
  [/^(dissertation|thesis|dissertation abstract)$/, 'text'],
  [/^(languages|citizenship|skills|other)$/, 'list'],
];
// Letter-spaced headings lose their word breaks in PDFs ("INVITEDTALKS"): put them back for
// the usual names.
const COMMON = ['areas of specialization', 'areas of competence', 'research interests', 'academic appointments', 'academic positions',
  'academic employment', 'professional experience', 'work experience', 'selected publications', 'refereed publications', 'peer reviewed publications',
  'journal articles', 'book chapters', 'book reviews', 'works in progress', 'work in progress', 'papers in progress', 'under review', 'public writing',
  'invited talks', 'selected talks', 'conference presentations', 'selected presentations', 'talks and presentations', 'grants and awards',
  'honors and awards', 'honours and awards', 'fellowships and awards', 'awards and honors', 'teaching experience', 'courses taught',
  'graduate supervision', 'professional service', 'departmental service', 'university service', 'service to the profession',
  'professional memberships', 'contact information', 'curriculum vitae'];
export function respace(t) {
  if (/\s/.test(t.trim()) || t.length < 9) return t;
  const k = t.toLowerCase().replace(/[^a-z]/g, '');
  const hit = COMMON.find((c) => c.replace(/[^a-z]/g, '') === k);
  if (!hit) return t;
  return /[a-z]/.test(t) ? hit.replace(/\b\w/g, (c) => c.toUpperCase()) : hit.toUpperCase();
}
const norm = (t) => respace(plain(t)).toLowerCase().replace(/&/g, 'and').replace(/\(.*?\)/g, '').replace(/[:.]\s*$/, '').replace(/\s+/g, ' ').trim();
const knownAt = (title) => { const n = norm(title); return KNOWN.findIndex(([re]) => re.test(n)); };
export function knownKind(title) { const i = knownAt(title); return i < 0 ? null : KNOWN[i][1]; }

// "AREAS OF SPECIALIZATION" -> "Areas of Specialization" (only when it's all capitals).
const SMALL = new Set(['of', 'and', 'the', 'in', 'on', 'for', 'to', 'a', 'an', 'at', 'by', 'with', 'or']);
export function titleCase(t) {
  if (/[a-z]/.test(t) || !/[A-Z]{2}/.test(t)) return t;
  return t.toLowerCase().replace(/[\p{L}'’]+/gu, (w, at) => (at && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .replace(/\b(Aos|Aoc|Phd|Ba|Ma|Usa|Uk|Cuny|Suny|Nyu|Ucla|Ucsd|Ucsb|Mit|Ubc|Ucl|Lse|Anu|Unc|Apa|Neh|Nsf|Nih|Sshrc|Nserc|Erc|Ai|Lgbtq?)\b/g, (w) => w.toUpperCase());   // (initialisms as written)
}

// "KRISTIN ALEXANDRA ANDREWS" -> "Kristin Alexandra Andrews" (mixed case is kept as written).
export const nameCase = (t) => (/[a-z]/.test(t) || !/[A-Z]{2}/.test(t) ? t : t.toLowerCase().replace(/(^|[\s\-'’.])(\p{L})/gu, (m, a, c) => a + c.toUpperCase()));

// A reference that starts with its year (or Forthcoming, In prep…).
const YEAR_FIRST = /^((?:19|20)\d\d[a-z]?|forthcoming|in press|in prep(?:aration)?|under review)\b/i;

// A line that is only an e-mail address or a web address.
const CONTACT_ONLY = /^(?:[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|edu|ca|io|me|info|uk|de)(?:\/\S*)?)$/i;

// A lettered part: "(a) Books", "b) Societies".
const LETTERED = /^\(?[a-z]\)\s+(?=\S)/;

// ---- dates ---------------------------------------------------------------------------
const MON = String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|Spring|Summer|Fall|Autumn|Winter)\.?`;
// (Months to months in one year, "September–December 2021", first: else only its last month is the date.)
const ONE = String.raw`${MON}\s*[–—-]\s*${MON}\s+(?:19|20)\d\d|(?:(?:\d{1,2}\s+)?${MON}\s+(?:\d{1,2},?\s+)?)?(?:19|20)\d\d|\d{1,2}\/(?:19|20)\d\d`;
const END = String.raw`(?:${ONE}|\d{1,2}(?!\d)|present|current|now|ongoing|today|date)`;
const RANGE = String.raw`(?:${ONE})(?:\s*(?:–|—|-|to|until)\s*(?:${END})?)?`;
const WORDY = String.raw`forthcoming|in press|in progress|in preparation|under review|accepted`;
const DATE_ONLY = new RegExp(String.raw`^\(?(?:${RANGE}|${WORDY})\)?[.,:]?$`, 'i');
const AT_START = new RegExp(String.raw`^\(?(${RANGE})\)?(?:[.,:]\s*|\s*[–—]\s*|\s*-\s+|\s+)(?=\S)`, 'i');
const AT_END = new RegExp(String.raw`(?:[.,;:]?\s+|\s*[–—-]\s*|\s*\()\(?(${RANGE})\)?\.?$`, 'i');

// "2019 - 2021" -> "2019–21", "Jul. 2021 to present" -> "Jul 2021–present" (the word is kept, as written)
export function tidyDate(d) {
  let s = plain(d).replace(/^\(|\)$/g, '').replace(/\.$/, '').trim();
  s = s.replace(new RegExp('(' + MON + ')', 'gi'), (m) => { const w = m.replace(/\.$/, ''); return /^(spring|summer|fall|autumn|winter)$/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w[0].toUpperCase() + w.slice(1, 3).toLowerCase(); });
  s = s.replace(/\s*(?:–|—|-|to|until)\s*/i, '–');
  s = s.replace(/–\s*(present|current|now|ongoing|today|date)$/i, '–present');
  const m = /^(.*?)((?:19|20)(\d\d))–(?:([A-Z][a-z]{2}) )?((?:19|20)(\d\d))$/.exec(s);
  if (m) s = m[1] + m[2] + '–' + (m[4] ? m[4] + ' ' + m[5] : m[2].slice(0, 2) === m[5].slice(0, 2) ? m[6] : m[5]);
  return s;
}
export const isDate = (t) => DATE_ONLY.test(plain(t));

// Teaching, supervision or service usually makes a plain list; with most lines' dates set out (in a
// column, or first on the line) they are dated entries.
function datesSetOut(lines) {
  const own = lines.filter(({ l }) => !l.join && !l.grp && !l.point);
  const n = own.filter(({ l }) => { const d = splitDate(l); return d.date && d.text && (l.date || d.at === 'start' || (l.cols && l.cols.length > 1 && !d.at)); }).length;
  return n > 0 && n >= own.length / 2;
}

// Words that need the date after them ("expires 08/2027", "Issued 12 March 2024"): it stays in the line.
const NEEDS_DATE = /(?:^|[\s(,;:–—-])(?:expir(?:es|ed|y|ing|ation)|exp\.?|renew(?:ed|als?|s)?|re-?certified|issued|granted|filed|due|valid|until|through|thru|since)(?:\s+(?:date|on|in|until|through|thru|to|by))?\s*:?\s*$/i;

// A line's date and the rest: from a column, then the start, then the end.
function splitDate(line) {
  const cols = line.cols;
  if (line.date) return { date: tidyDate(line.date), raw: plain(line.date), text: line.text };
  if (cols && cols.length > 1) {
    if (isDate(cols[0])) return { date: tidyDate(cols[0]), raw: plain(cols[0]), text: cols.slice(1).join(' ') };
    if (isDate(cols[cols.length - 1])) return { date: tidyDate(cols[cols.length - 1]), raw: plain(cols[cols.length - 1]), text: cols.slice(0, -1).join(' ') };
    if (/^[–—-]\s*\S/.test(plain(cols[0])) && isDate(plain(cols[0]).replace(/^[–—-]\s*/, ''))) return { more: plain(cols[0]), text: cols.slice(1).join(' ') };
  }
  const t = cols ? cols.join(' ') : line.text;
  const p = plain(t);
  if (isDate(p)) return { date: tidyDate(p), raw: p.replace(/[.,:]$/, ''), at: 'only', text: '' };
  let m = AT_START.exec(p);
  if (m) return { date: tidyDate(m[1]), raw: m[1], at: 'start', text: cutPlain(t, m[0].length, 0) };
  m = AT_END.exec(p);
  if (m && m.index > 3 && NEEDS_DATE.test(p.slice(0, m.index))) return { date: '', text: t, own: p.slice(0, m.index).replace(NEEDS_DATE, '').trim().length > 3 };
  if (m && m.index > 3) return { date: tidyDate(m[1]), raw: m[1], at: 'end', text: cutPlain(t, 0, p.length - m.index).replace(/[,;:\s]+$/, '') };
  return { date: '', text: t };
}
// Cut n plain characters off the start (or end) of Markdown text, skipping markup.
function cutPlain(md, fromStart, fromEnd) {
  const s = String(md);
  const isMark = (i) => s[i] === '*' || s[i] === '\\';
  const walk = (n, dir) => {
    let i = dir > 0 ? 0 : s.length - 1, seen = 0;
    while (seen < n && i >= 0 && i < s.length) {
      if (s[i] === '[' || s[i] === ']') { i += dir; continue; }
      if (s[i] === '(' && s[i - 1] === ']') { const j = s.indexOf(')', i); i = dir > 0 ? j + 1 : i - 1; continue; }
      if (!isMark(i)) seen += /\s/.test(s[i]) && /\s/.test(s[i - dir] || '') ? 0 : 1;
      i += dir;
    }
    return i;
  };
  let a = 0, b = s.length;
  if (fromStart) a = walk(fromStart, 1);
  if (fromEnd) b = walk(fromEnd, -1) + 1;
  let out = s.slice(a, b);
  // Rebalance emphasis cut through
  const stars = (out.match(/(?<!\\)\*\*/g) || []).length;
  if (stars % 2) out = fromStart ? out.replace(/^[^*]*?\*\*/, (x) => x.replace('**', '')) : out.replace(/\*\*(?!.*\*\*)/, '');
  return out.replace(/^[\s,.;:–—-]+(?=\S)/, '').trim();
}

// ---- references ----------------------------------------------------------------------
// Chicago: "Lande, Kevin J. 2024. “Title.” *Journal* 39 (4): 518–39."
// Title first: "“Title.” *Journal* (2024) (with J. Beck)" or "Title. *Journal*, 2024."
// First as this file reads them (APA, Chicago, title or year first, with their italics); what that
// can't read, or reads only in part, goes to readref.js (Vancouver, Harvard, IEEE, MLA, Nature, plain text).
export function parseRef(md) {
  const r = parseAny(md);
  // On a preprint server: a preprint.
  if (r && !r.type && PREPRINT.test(String(r.journal || '').replace(/^\*/, ''))) r.type = 'preprint';
  return r;
}
const PREPRINT = /^(?:\w*rxiv|OSF Preprints|Research Square|SSRN)\b/i;

// "(* equal contribution)" -> "\* equal contribution": the star kept, as a star.
const noteOf = (l) => { const m = /^\(\s*\\?\*(?!\*)\s*([^*]+)\)$/.exec(String(l.text || '').trim()); return m ? '\\* ' + plain(m[1]) : l.p.slice(1, -1); };

// ---- marks after authors' names ------------------------------------------------------
// What the marks mean here, by the text that says so ("* equal contribution", "Corresponding authors are
// marked with #"): { '*': '‡' }, the CV's own mark (‡ equal contribution, # corresponding, † student).
const MEANS = [['‡', /\bequal(?:ly)?\b[^.;]*(?:contribut|author|first)|\b(?:co-?|joint |shared )first\b/i], ['#', /\bcorrespond/i], ['†', /\b(?:students?|trainees?|mentees?|advisees?|supervisees?)\b/i]];
const starry = (md) => plain(String(md || '').replace(/\\\*/g, '∗').replace(/(\p{L}\.?,?)\*(?=[,;\s&]|$)/gu, '$1∗'));
export function marksKey(texts) {
  const out = {};
  for (const t of texts) {
    // (A star before words is a key only when no other star closes it: "*Mind*" is italic.)
    const p = starry(String(t || '').replace(/(^|[(;,]\s*)\*(?=\s*[=:]?\s*\p{L}[^*]*$)/u, '$1∗'));
    if (p.length > 300) continue;
    for (const m of p.matchAll(/([∗†‡§#])\s*(?:[=:–-]|denotes|indicates|marks|means)?\s*(\p{L}[^;,.()∗†‡§#]{2,60})/gu)) { const x = MEANS.find(([, r]) => r.test(m[2])); if (x) out[m[1]] ||= x[0]; }
    const r = /([^;.]{4,80}?)\b(?:marked|indicated|denoted|noted|shown)\s+(?:with|by)\s+(?:an?\s+)?(asterisk|dagger|[∗†‡§#])/iu.exec(p), x = r && MEANS.find(([, q]) => q.test(r[1]));
    if (x) out[{ asterisk: '∗', dagger: '†' }[r[2].toLowerCase()] || r[2]] ||= x[0];
  }
  return out;
}
// A reference's authors with the marks its text had after their names. Returns how many were put on.
export function keepMarks(ref, md, key) {
  if (!Object.keys(key).length || !ref.authors) return 0;
  let text = starry(md), n = 0; const t = plain(ref.title || '').slice(0, 14), cut = t ? text.indexOf(t) : -1;
  if (cut > 0) text = text.slice(0, cut);
  for (const m of authorMatches(ref.authors).reverse()) {
    if (m[3]) continue;
    const f = m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), hit = new RegExp('(?<!\\p{L})' + f + '(?:,?\\s*(?:\\p{Lu}{1,3}(?!\\p{L})[.\\s-]*){1,4})?,?([∗†‡§#]+)', 'u').exec(text);
    const marks = hit ? [...new Set([...hit[1]].map((c) => key[c]).filter(Boolean))].join('') : '';
    if (!marks) continue;
    const at = m.index + m[0].trimEnd().length; ref.authors = ref.authors.slice(0, at) + marks + ref.authors.slice(at); n++;
  }
  return n;
}
function parseAny(md) {
  const a = readOld(md);
  // The list of authors ran on into the title ("and Lindqvist, M. (2023) …", "*, Okafor, J. …").
  const cut = a && a.authors && /^(?:and\s|&|et al|[*†‡,;]|\\\*)/.test(a.title);
  // "Ecology 102(3): 33–40", with no italics: the journal, and the rest.
  if (a && !cut && !a.journal && a.venue && !/[*\[]/.test(a.venue)) { const v = readTail(a.venue); if (v && !/\w/.test(v.rest)) { a.journal = v.journal; a.venue = v.venue; } }
  if (a && !cut && (a.journal || a.type || (a.venue && /\*|^In /.test(a.venue)) || a.status || !a.authors)) return a;
  const b = readRef(md);
  if (cut) return b;
  if (!a) return b;
  return b && (b.journal || b.type) && !a.note ? { ...b, ...(a.doi && !b.doi ? { doi: a.doi } : {}) } : a;
}
function readOld(md) {
  // Marks before a reference (†, ‡, a star for a student co-author) are not part of it.
  const t = String(md).trim().replace(/^(?:[†‡§¶°]|\\\*)+\s*/, '');
  // The year first, the CV's owner as the only author left out: "2025 Between Perception and
  // Thought. *Phil & Phen Research*, 110(1)" or "2023 Perceptual Noise. w/ W. Languedoc. *Analysis*".
  const yf = /^((?:19|20)\d\d[a-z]?|Forthcoming|In press|In prep(?:aration)?|Under review)\.?\s+(?![–—-])(.+)$/i.exec(t);
  if (yf && !/^\(?(?:19|20)\d\d/.test(yf[2])) {
    const r = readOld(yf[2]);
    if (r && r.title && !r.year) return { ...r, year: yf[1] };
    let rest = yf[2], note = '';
    // "Numbers and New Directions, w/ S. Clarke. *BBS*": the co-authors after the title, first.
    const wc = /,\s+(?:w\/|with)\s+(.+?\p{L}{2,})\.\s+/u.exec(rest);
    if (wc && !/[“"]/.test(rest.slice(0, wc.index))) { note = 'with ' + wc[1].trim(); rest = rest.slice(0, wc.index) + '. ' + rest.slice(wc.index + wc[0].length); }
    // (A title that links to the paper: "[Title](https://…)", kept as a link.)
    const q = /^[“"](.+?)[.,]?[”"][.,]?\s*(.*)$/.exec(rest) || /^\*([^*]+)\*[.,]?\s*(.*)$/.exec(rest) || /^(\[[^\]]+\]\([^)\s]+\))[.,]?\s*(.*)$/.exec(rest) || /^(.+?[.?!])\s+(.*)$/.exec(rest) || [null, rest, ''];
    if (q) {
      rest = q[2];
      // "w/ K. Andrews." (the names end at a full stop after a word, not an initial)
      const w = /^(?:w\/|with|co-?authored with)\s+(.+?\p{L}{2,})\.\s*/iu.exec(rest);
      if (w && !note) { note = 'with ' + w[1].trim(); rest = rest.slice(w[0].length); }
      // Bold italics read as "***Analysis***" or "***Phil Compass *": one pair of stars.
      rest = rest.replace(/\*{2,}/g, '*').replace(/\s+\*(?=[,.]|$)/g, '*');
      const p = splitVenue({ authors: '', year: /^\d/.test(yf[1]) ? yf[1] : yf[1][0].toUpperCase() + yf[1].slice(1).toLowerCase(), title: q[1].replace(/[.,]$/, '').trim(), venue: rest.replace(/\.$/, '').trim() });
      if (note) p.note = note;
      return p;
    }
  }
  const chicago = /^[^“"(]{3,200}?\.\s+((?:19|20)\d\d[a-z]?|Forthcoming|In press)\.\s/i.test(t);
  // Marks among the authors ("Li, P. H.\*, Soter, L.K. \***,") go before APA is read.
  const ay = /^([^“"(]{3,300}?)(\((?:19|20)\d\d|\((?:forthcoming|in press))/i.exec(t);
  const apa = chicago ? null : parsePub(ay ? ay[1].replace(/\\\*|\*+|[†‡°]|(?<=[.,*†‡])#/g, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ') + t.slice(ay[1].length) : t);
  if (apa && apa.title) {
    // A quoted title runs on into its venue: "“Title.” *Journal* 59(1)".
    const q = /^[“"](.+?)[.,]?[”"][.,]?\s*(.*)$/.exec(apa.title);
    if (q) { apa.title = q[1].trim(); apa.venue = [q[2].replace(/\.$/, '').trim(), apa.venue].filter(Boolean).join(' '); }
    return splitVenue(apa);
  }
  const pl = t;
  let m = /^(.{3,200}?)\.\s+((?:19|20)\d\d[a-z]?|Forthcoming|In press|n\.d)\.\s+(.+)$/i.exec(pl);
  if (m && !/[“"]/.test(m[1])) {
    const rest = m[3];
    const q = /^[“"](.+?)[.,]?[”"]\s*(.*)$/.exec(rest) || /^\*(.+?)\*[.,]?\s*(.*)$/.exec(rest) || /^(.+?)\.\s+(.*)$/.exec(rest);
    if (q) return splitVenue({ authors: m[1].trim().replace(/(\b\p{Lu})$/u, '$1.'), year: m[2], title: q[1].replace(/[.,]$/, '').trim(), venue: q[2].replace(/\.$/, '').trim() });
  }
  m = /^[“"](.+?)[.,]?[”"][.,]?\s*(.*)$/.exec(pl);
  if (m) {
    let rest = m[2], year = '', note = '';
    const w = /\s*\((?:with|w\/|co-?authored with)\s+([^)]+)\)\.?/i.exec(rest);
    if (w) { note = 'with ' + w[1].trim(); rest = rest.replace(w[0], ''); }
    const y = new RegExp(String.raw`[,(\s]*\(?((?:19|20)\d\d|${WORDY})\)?[.,]?`, 'i').exec(rest);
    if (y) { year = y[1]; rest = rest.slice(0, y.index) + rest.slice(y.index + y[0].length); }
    const p = splitVenue({ authors: '', year: year ? year[0].toUpperCase() + year.slice(1) : '', title: m[1].trim(), venue: rest.replace(/^[\s,.:–-]+|[\s,.]+$/g, '').trim() });
    if (note) p.note = note;
    return p;
  }
  return null;
}

// "Alex R. Moreno" -> how the name appears among authors ("Moreno, A.R.", "Moreno, A."), most often.
function citeNameFor(name, pubs) {
  const surname = plain(name).split(/\s+/).filter((w) => !/^(Dr|Prof|PhD|Ph\.D\.)\.?,?$/i.test(w)).pop();
  if (!surname || surname.length < 2) return '';
  const counts = {};
  const re = new RegExp(String.raw`(${surname},\s*(?:[\p{Lu}][\p{L}]*\.?\s?-?)+|(?:[\p{Lu}][\p{L}]*\.?\s)+${surname})`, 'gu');
  for (const p of pubs) for (const m of plain(p.authors || '').matchAll(re)) { const k = m[1].trim().replace(/,$/, ''); counts[k] = (counts[k] || 0) + 1; }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

// ---- talks ---------------------------------------------------------------------------
function parseTalk(md, date) {
  let t = String(md).trim(), refereed = false;
  if (/^\*\s/.test(t) || /^\\\*/.test(t)) { refereed = true; t = t.replace(/^(\\\*|\*)\s*/, ''); }
  if (/\((refereed|peer[- ]reviewed)\)/i.test(t)) { refereed = true; t = t.replace(/\s*\((refereed|peer[- ]reviewed)\)/i, ''); }
  let title = '', venue = '';
  let m = /^[“"](.+?)[.,]?[”"][.,]?\s*(.*)$/.exec(t);
  if (m) { title = m[1]; venue = m[2]; }
  else if ((m = /^\*([^*]+)\*[.,]?\s*(.*)$/.exec(t))) { title = m[1]; venue = m[2]; }
  else if ((m = /^(.+?[?!.])\s+(.+)$/.exec(t)) && m[1].length > 8) { title = m[1].replace(/\.$/, ''); venue = m[2]; }
  else if ((m = /^(.+?),\s+(.+)$/.exec(t))) { title = m[1]; venue = m[2]; }
  else title = t;
  return { date, title: title.trim(), venue: venue.replace(/^[\s,.:–-]+|[\s,.]+$/g, '').trim(), refereed };
}

// A bullet set apart from its text ("•", then a tab) isn't a column.
function unbullet(l) {
  if (!l.cols || !/^\s*[•◦▪‣●]\s*$/.test(l.cols[0])) return l;
  const cols = l.cols.slice(1);
  return { ...l, bullet: true, cols: cols.length > 1 ? cols : undefined, text: cols.join('\t') };
}
// Bulleted lines under a dated entry (what you did there) are points of that entry, not entries: l.point.
// (Not when the entry is a bullet itself, unless they're further in.)
const GLYPH = /^\s*[•◦▪‣●]\s+/;
function markPoints(lines) {
  let head = null;
  for (const { l } of lines) {
    const bul = !!l.bullet || GLYPH.test(l.text), d = splitDate(l); delete l.point;
    if (l.join && !bul) continue;
    if (bul && head && (!head.bul || (l.indent || 0) > (head.indent || 0) + 2) && (!d.date || d.at === 'end')) { l.point = true; continue; }
    if (d.date) head = { bul, indent: l.indent };
    else if (l.grp || l.bold || bul) head = null;
  }
}

// ---- the finder ----------------------------------------------------------------------
export function findCv(lines, fix = {}) {
  const F = { head: {}, drop: {}, join: {}, put: {}, kind: {}, out: {}, title: {}, ref: {}, ...fix };
  const L = lines.map((l) => ({ ...unbullet(l), p: plain(l.cols ? l.cols.join(' ') : l.text) }));
  const info = L.map(() => ({ as: '' }));

  // Dropped: page numbers and lines repeated on most pages (PDF headers and footers).
  const pages = new Set(L.map((l) => l.page).filter(Boolean));
  const seen = {};
  for (const l of L) if (l.page) { const k = l.p.replace(/\d+/g, '#'); (seen[k] ||= new Set()).add(l.page); }
  const autoDrop = (l) => !l.p || /^(page\s*)?\d{1,3}(\s*(of|\/)\s*\d{1,3})?$/i.test(l.p) || /^[-–—]\s*\d+\s*[-–—]$/.test(l.p) ||
    (pages.size >= 2 && l.page && seen[l.p.replace(/\d+/g, '#')].size >= Math.max(2, pages.size * 0.6) && l.p.length < 120) ||
    // At the very top or bottom of a page: a running head on two or more pages, or one with a page number.
    (l.edge && l.p.length < 120 && (seen[l.p.replace(/\d+/g, '#')].size >= 2 || /\bpage\s*\d|\d+\s*(of|\/)\s*\d+$/i.test(l.p)));
  const dropped = (i) => F.drop[i] ?? autoDrop(L[i]);

  // Body size: what most of the text is set in.
  const w = {};
  for (const l of L) w[l.size || 0] = (w[l.size || 0] || 0) + l.p.length;
  const body = +Object.entries(w).sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
  const big = (l) => body && l.size >= body * 1.12;

  // The name: the biggest of the first lines (or the Title style).
  let nameAt = -1;
  {
    const first = [];
    for (let i = 0; i < L.length && first.length < 5; i++) if (!dropped(i) && !/^(curriculum vitae|cv|résumé|resume)$/i.test(L[i].p)) first.push(i);
    if (first.length) {
      nameAt = first.reduce((a, b) => ((L[b].size || 0) > (L[a].size || 0) ? b : a), first[0]);
      if (!(big(L[nameAt]) || L[nameAt].head || L[nameAt].bold || L[nameAt].center || nameAt === first[0])) nameAt = first[0];
      // No line much bigger than the rest: the first line, when it stands out (bold or capitals)
      // and looks like a name rather than a place ("LAURA K. SOTER" over "York University, …").
      const f = L[first[0]], n = L[nameAt];
      if (nameAt !== first[0] && !big(n) && (f.bold || f.caps) && Math.abs((n.size || 0) - (f.size || 0)) <= 1.5 && /^[\p{L}.'’\- ]{3,40}$/u.test(f.p) && !knownKind(f.p)) nameAt = first[0];
    }
  }

  // Headings. Short, no final period, no date; standing out the way the known headings do.
  const shortish = (s, comma) => s && !/^\(.*\)$/.test(s) && !/^(curriculum vitae|cv|résumé|resume)\b/i.test(s) && (!isDate(s) || !!knownKind(s)) && s.length <= 60 && s.split(/\s+/).length <= 7 && !(comma ? /[.;]$/ : /[.;,]$/).test(s) && !/\d{3,}|doi:|https?:|www\./i.test(s) && !EMAIL.test(s) && !/^\d/.test(s) && (knownKind(s) || (!AT_START.test(s) && !AT_END.test(' ' + s)));
  const look = (l) => ({ head: !!l.head, big: big(l) && !l.cols, margin: false, caps: !!l.caps && !l.cols, bold: !!l.bold && !l.cols });
  // A table row whose first cell is a heading (Word's margin layout): "Employment | entries".
  const leadHead = (l) => l.lead && (l.cols || l.lead.only) && shortish(plain(l.cols ? l.cols[0] : l.text), l.lead.margin) && (l.lead.caps || l.lead.bold || l.lead.margin) && (!isDate(l.cols ? l.cols[0] : l.text) || !!knownKind(l.cols ? l.cols[0] : l.text)) && !/:$/.test(plain(l.cols ? l.cols[0] : l.text));
  const votes = { head: 0, big: 0, margin: 0, caps: 0, bold: 0 };
  L.forEach((l, i) => {
    if (i === nameAt || dropped(i)) return;
    const s = leadHead(l) ? plain(l.cols ? l.cols[0] : l.text) : l.p;
    if (!shortish(s) || !knownKind(s)) return;
    const f = leadHead(l) ? { caps: l.lead.caps, bold: l.lead.bold, margin: l.lead.margin && !!l.cols, big: false, head: false } : look(l);
    for (const k in votes) if (f[k]) votes[k]++;
  });
  const signal = ['head', 'big', 'margin', 'caps', 'bold'].find((k) => votes[k] > 0 && votes[k] >= Math.max(...Object.values(votes)) * 0.6) ||
    ['head', 'big', 'caps'].find((k) => L.some((l, i) => i !== nameAt && look(l)[k] && shortish(l.p))) || 'bold';
  const autoHead = (i) => {
    const l = L[i];
    if (i === nameAt) return false;
    // A heading in the margin (PDF) counts only in a margin layout; Word's first cells are headings.
    if (leadHead(l) && (!l.lead.margin || signal === 'margin')) return true;
    if (l.cols || !shortish(l.p)) return false;
    // "(a) Books", "(b) Societies": lettered parts of a section, its groups.
    if (LETTERED.test(l.p)) return false;
    const f = look(l);
    if (knownKind(l.p) && (f.head || f.big || f.caps || f.bold || l.alone)) return true;
    if (signal === 'bold') return f.bold && (f.caps || f.big || f.head);
    if (signal === 'margin') return f.head || f.big;
    return f[signal];
  };
  const isHead = (i) => !dropped(i) && (F.head[i] ?? autoHead(i));

  // ---- walk ----
  const person = { name: '', citeName: '', address: [], email: '', website: '' };
  const secs = [];
  const header = [];
  let sec = null, headTail = -1, contactSec = null;
  L.forEach((l, i) => {
    if (dropped(i)) { info[i].as = 'dropped'; return; }
    // A margin heading's second line ("Contact" / "Information", "Publications" / "(Philosophy)").
    if (sec && sec.lead && headTail === i - 1 && l.lead && l.lead.margin && F.head[i] == null && !(l.gap > 1.6)) {
      const bit = plain(l.cols ? l.cols[0] : l.text);
      if (bit.length < 40 && !isDate(bit) && !(knownKind(bit) && knownKind(sec.title))) {
        if (/^\(.*\)$/.test(bit)) sec.note = bit.slice(1, -1); else if (F.title[sec.key] == null) sec.title = (sec.title + ' ' + bit).replace(/:$/, '');
        info[i].as = 'heading'; info[i].sec = sec.key; headTail = i;
        if (l.cols) sec.lines.push({ i, l: { ...l, lead: null, join: sec.lines.length > 0 && !isDate(l.cols[1]) && !AT_START.test(plain(l.cols[1])), cols: l.cols.length > 2 ? l.cols.slice(1) : undefined, text: l.cols.slice(1).join('\t'), p: plain(l.cols.slice(1).join(' ')) } });
        return;
      }
    }
    if (i === nameAt) {
      // Pronouns after the name; an e-mail, phone or link set across from it.
      if (l.cols) for (const part of contactParts({ ...l, cols: l.cols.slice(1) })) contactPart(part, person, 'sure');
      person.name = nameCase(takePronouns(unbold(plain(l.cols ? l.cols[0] : l.text)), person).replace(/^([A-Z]{2,})([A-Z])\.(?=[A-Z])/, '$1 $2. ').replace(/\.(?=[A-Z]{2})/g, '. ')); info[i].as = 'name'; return;
    }
    // A Word heading a level down ("Active" under "Research Funding") is a group in its section, unless it
    // names a kind of section of its own.
    if (isHead(i) && F.head[i] == null && l.head && sec && sec.level && l.head > sec.level && !l.cols && !leadHead(l) &&
      (F.kind[sec.key] || knownKind(sec.title)) !== 'talks' && (knownAt(l.p) < 0 || knownAt(l.p) === knownAt(sec.title))) {
      const grp = !sec.gl || l.head <= sec.gl ? 1 : 2; if (grp === 1) sec.gl = l.head;
      sec.lines.push({ i, l: { ...l, grp, text: titleCase(unbold(plain(l.text)).replace(/:$/, '')) } }); return;
    }
    if (isHead(i)) {
      const lead = leadHead(l) && F.head[i] !== false;
      const title = F.title[i] ?? titleCase(respace(unbold(plain(lead && l.cols ? l.cols[0] : l.text)).replace(/:$/, '')).replace(/(\S)&(\S)/g, '$1 & $2'));
      sec = { key: i, title, lines: [], lead, level: l.head || 0 };
      secs.push(sec);
      info[i].as = 'heading'; info[i].sec = i; headTail = i;
      if (lead && l.cols) sec.lines.push({ i, l: { ...l, lead: null, cols: l.cols.length > 2 ? l.cols.slice(1) : undefined, text: l.cols.slice(1).join('\t'), p: plain(l.cols.slice(1).join(' ')) } });
      return;
    }
    if (!sec) { header.push(i); return; }
    // Contact details set apart further down the first page (a two-column CV's block under its
    // areas): a line that is just an e-mail or a web address, when the top had none, and the lines
    // after it up to the next heading go with the header.
    if (contactSec !== sec.key && F.head[i] == null && (l.page || 1) <= 2 && CONTACT_ONLY.test(l.p) && !header.some((h) => EMAIL.test(L[h].p))) contactSec = sec.key;
    if (contactSec === sec.key && F.head[i] == null) { header.push(i); return; }
    // "(* = refereed)" right under a heading: the section's note.
    if (!sec.lines.length && !sec.note && /^\(.{2,80}\)$/.test(l.p) && F.head[i] == null) { sec.note = noteOf(l); info[i].as = 'heading'; info[i].sec = sec.key; return; }
    // A key right under it, "† = recipient of an award", "* = refereed": its note too.
    if (!sec.lines.length && !sec.note && /^[†‡*§]+\s*(=|:)\s*\S.{2,90}$/.test(l.p) && F.head[i] == null) { sec.note = l.p.replace(/\s+/g, ' '); info[i].as = 'heading'; info[i].sec = sec.key; return; }
    // The lines of one Word paragraph (broken with ⇧↵) are one entry; its date may be on any of them.
    const prev = sec.lines[sec.lines.length - 1];
    if (prev && l.para && prev.l.para === l.para && F.join[i] !== false && !(prev.i === sec.key && sec.lead)) {
      const a = prev.l.cols || [prev.l.text], b = l.cols || [l.text];
      const cols = [...a.slice(0, -1), a[a.length - 1] + '\n' + b[0], ...b.slice(1)];
      prev.l = { ...prev.l, text: cols.join('\t'), cols: cols.length > 1 ? cols : undefined, p: plain(cols.join(' ')) };
      (prev.also ||= []).push(i);
      return;
    }
    sec.lines.push({ i, l });
  });
  // Lines put into a section by hand.
  for (const [i, key] of Object.entries(F.put)) {
    const s = secs.find((x) => x.key === +key);
    if (s && !dropped(+i) && header.includes(+i)) { s.lines.push({ i: +i, l: L[i] }); header.splice(header.indexOf(+i), 1); }
  }

  // ---- the header ----
  const unplaced = [];
  let fromTop = 0;   // (areas from the header go first, in the order they're written)
  for (const i of header) {
    const l = L[i];
    if (/^(curriculum vitae|cv|résumé|resume)$/i.test(l.p)) { info[i].as = 'title'; continue; }
    const aos = /^(AOS|AOC|Areas? of (?:Specialization|Specialisation|Competence)|Research interests)\s*:\s*(.+)$/i.exec(l.p) || /^(AOS|AOC)\s+(.+)$/.exec(l.p) ||
      (l.cols && l.cols.length === 2 && /^(AOS|AOC|Areas? of (?:Specialization|Specialisation|Competence)|Research interests|Specialization|Competence)$/i.exec(plain(l.cols[0])) ? [null, plain(l.cols[0]), l.cols[1]] : null);
    if (aos) {
      const title = /aoc|competence/i.test(aos[1]) ? 'Areas of Competence' : /interests/i.test(aos[1]) ? 'Research Interests' : 'Areas of Specialization';
      secs.splice(fromTop++, 0, { key: 'h' + i, title, lines: [{ i, l: { ...l, text: aos[2], cols: undefined } }], fromHeader: true });
      info[i].as = 'heading'; info[i].sec = 'h' + i; continue;
    }
    let any = false;
    for (const part of contactParts(l)) if (contactPart(part, person)) any = true;
    info[i].as = any ? 'contact' : 'unplaced';
    if (!any) unplaced.push(i);
  }
  // Header sections ("Contact Information") are read as contact lines too.
  for (const s of secs.filter((x) => knownKind(x.title) === 'header' && !F.kind[x.key])) {
    for (const { i, l } of s.lines) {
      for (const part of contactParts(l)) contactPart(part, person, 'any');
      info[i].as = 'contact';
    }
    s.header = true;
  }

  // ---- sections ----
  // What marks after authors' names mean in this CV, where it says.
  const key = marksKey(L.map((l) => l.text));
  const sections = [];
  const out = [];
  for (const s of secs) {
    if (s.header) { info[s.key] && (info[s.key].as = 'heading'); continue; }
    const auto = knownKind(s.title);
    markPoints(s.lines);
    const kind = F.kind[s.key] || (auto === 'list' && datesSetOut(s.lines) ? 'entries' : auto && auto !== 'header' ? auto : guessKind(s.lines));
    const items = build(s, kind, info, F, key);
    const entry = { key: s.key, title: s.title, note: s.note, kind, auto: auto && auto !== 'header' ? auto : null, n: count(items, kind), out: !!F.out[s.key], items };
    sections.push(entry);
    if (!entry.out) out.push(entry);
  }

  // The CV.
  const ids = new Set();
  const cvSecs = out.map((s) => {
    let id = slug(s.title); while (ids.has(id)) id += '-2'; ids.add(id);
    const sec = { id, title: s.title, ...(s.note ? { note: s.note } : {}), kind: s.kind, items: s.items.map((it) => ({ id: newId(), ...it })), ...(s.kind === 'talks' ? { order: 'date' } : {}) };
    Object.defineProperty(sec, '_key', { value: s.key, enumerable: false });   // for the review; not saved
    return sec;
  });
  const pubs = cvSecs.filter((s) => s.kind === 'publications').flatMap((s) => s.items);
  person.citeName = citeNameFor(person.name, pubs) || citeForm(person.name);
  for (const p of pubs) if (p.authors) p.authors = p.authors.replace(/\*\*/g, '').replace(/\s+,/g, ',');
  person.address = [...new Set(person.address.map((a) => a.replace(/^[\s·|•,]+|[\s·|•,]+$/g, '')))].filter((a) => a && a !== person.name && !/^(curriculum vitae|cv|résumé|resume)$/i.test(a));
  const cv = upgrade({ version: 1, person, sections: cvSecs });
  delete cv.style;   // (a file brings none: it takes the CV's it's opened beside, or the usual one)
  // References that couldn't be read: whole in the title, with no authors or year.
  const inPubs = new Set(out.filter((s) => s.kind === 'publications').map((s) => s.key));
  const unread = L.map((_, i) => i).filter((i) => info[i].whole && info[i].as === 'entry' && inPubs.has(info[i].sec));
  for (const s of sections) delete s.items;
  const placed = L.filter((_, i) => info[i].as && !['dropped', 'unplaced'].includes(info[i].as)).length;
  return {
    cv, lines: info, sections, unplaced, unread,
    counts: { sections: out.length, entries: out.reduce((a, s) => a + s.n, 0), unplaced: unplaced.length, placed },
  };
}

function count(items, kind) { return kind === 'talks' ? items.length : items.length; }

// A wrapped line onto the one above; a word broken at the line's end is mended ("philoso-" + "phy").
// A line under an entry that starts with a label ("Dissertation: …", "Supervisor: …") is a
// line of its own, not the entry's text wrapped (in a PDF, both look the same).
const LABEL = /^(dissertation|thesis|supervisors?|advisors?|advisers?|co-?supervisors?|committee|readers?|examiners?|mentors?|hosts?|sponsors?|topic|courses?|roles?|co-?pi|pi|amount|funding|award|notes?|minor|major|concentration|honou?rs|gpa|title|project)( \([^)]*\))?:\s/i;

function joinText(a, b, sep = ' ') {
  if (!a) return b;                                                                 // under a date on its own line
  if (sep === ' ' && /\p{Ll}-$/u.test(a) && /^\p{Ll}/u.test(b)) return a.slice(0, -1) + b;
  if (sep === ' ' && /\d–$/.test(a) && /^\d/.test(b)) return a + b;                  // 1–\n22
  if (sep === ' ' && /\d-$/.test(a) && /^\p{Ll}/u.test(b)) return a + b;            // 30-\nminute
  if (sep === ' ' && /[^*]\*$/.test(a) && /^\*[^*]/.test(b)) return a.slice(0, -1) + ' ' + b.slice(1);   // *a* *b*
  return a + sep + b;
}

// Unknown headings: by what the lines look like.
function guessKind(lines) {
  const ls = lines.map((x) => x.l).filter((l) => !l.grp && !l.point);
  if (!ls.length) return 'list';
  const dated = ls.filter((l) => splitDate(l).date).length;
  const refs = ls.filter((l) => parseRef(l.text)).length;
  if (refs >= ls.length * 0.6 && refs >= 2) return 'publications';
  // (Lines that carry on the one above aren't entries of their own: they don't count.)
  const own = ls.filter((l) => !l.join).length;
  if (dated >= ls.length * 0.5 || (dated >= 2 && dated >= own * 0.6)) return 'entries';
  if (ls.length <= 2 && ls.every((l) => l.p.length > 60)) return 'text';
  return 'list';
}

// A publications subheading even when not bold ("Journal Articles", "Books"): only these names, as a
// short title ("How To Study Animal Minds") looks the same.
const PUB_GROUP = /^(?:\([a-z]\)\s*|[a-z][.)]\s*)?(?:selected\s+|other\s+|recent\s+)?(?:(?:peer[- ]reviewed|refereed|non[- ]refereed|invited|edited|scholarly|academic)\s+)*(?:books?|monographs?|journal\s+articles?|articles?(?:\s+in\s+(?:journals?|edited\s+(?:volumes?|collections?)))?|(?:book\s+)?chapters?(?:\s+in\s+(?:books?|edited\s+(?:volumes?|collections?)))?|edited\s+(?:volumes?|collections?|books?)|(?:book\s+)?reviews?|encyclopedia\s+(?:entries|articles?)|commentaries|proceedings|conference\s+proceedings|special\s+issues?|translations?|textbooks?|preprints?|works?\s+in\s+progress|papers?\s+under\s+review|under\s+review|in\s+preparation|public\s+writing|other\s+publications|publications)\s*:?$/i;

// A section's lines -> items of its kind.
function build(s, kind, info, F, key = {}) {
  const items = [];
  let group = '', subgroup = '', last = null, lastLine = null, talkTitle = null;
  const listDate = new Map();   // a list entry's date, put at its end
  const first = new Map();  // a reference -> its first line
  const raws = new Map();   // a reference's whole text, to read again when a line is joined to it
  // Dates after the text ("…, 2019–21"): an undated line starts the next entry, whose date
  // comes at the end of its last line.
  const ds = s.lines.filter((x) => !x.l.point).map((x) => splitDate(x.l)).filter((d) => d.date);
  const dateAfter = kind === 'entries' && ds.length >= 1 && ds.filter((d) => d.at === 'end').length > ds.length / 2;
  let pending = [];
  const mark = (i, as, date, raw) => { if (date) { info[i].date = date; info[i].raw = raw || date; } if (info[i].as === 'heading') return; info[i].as = as; info[i].sec = s.key; };
  for (const { i, l, also } of s.lines) {
    for (const j of also || []) { info[j].as = 'joined'; info[j].sec = s.key; }
    if (info[i].as === 'heading' && !s.lead && !s.fromHeader) continue;
    if (l.grp) {
      for (const x of pending) { const it = kind === 'list' ? { text: x.text } : { date: '', text: x.text }; if (group) it.group = group; if (subgroup) it.subgroup = subgroup; items.push(it); mark(x.i, 'entry'); }
      pending = [];
      if (kind === 'text') items.push({ text: '**' + l.text + '**' });
      else if (l.grp === 1) { group = l.text; subgroup = ''; } else subgroup = l.text;
      mark(i, 'group'); last = null; lastLine = l; talkTitle = null; continue;
    }
    const p = l.p ?? plain(l.text);
    const asHeadLine = info[i].as === 'heading';
    // A bullet under a dated entry.
    if (l.point && kind === 'entries' && last && 'text' in last && F.join[i] !== false) {
      last.text = [last.text, '- ' + (l.cols ? l.cols.join(' ') : l.text).replace(GLYPH, '').trim()].filter(Boolean).join('\n'); mark(i, 'joined'); lastLine = l; continue;
    }
    // Joining to the line above: told to, or it starts in lower case, or the same Word paragraph.
    const startsLow = /^[a-z(]/.test(p) && !/^(c\.|ca\.|in |forthcoming|with )/i.test(p) && !isDate(p) && !AT_START.test(p) && !LETTERED.test(p);   // ("august 2014–…" starts an entry)
    const samePara = lastLine && l.para && l.para === lastLine.para && !l.cols;
    const auto = !!last && (startsLow || samePara || !!l.join);
    // (Dates after the text: a wrapped line belongs to the entry still waiting for its date, below.)
    if ((!asHeadLine || l.join) && last && !(dateAfter && pending.length && F.join[i] !== true) && (F.join[i] ?? auto)) {
      const add = l.cols ? l.cols.join(' ') : l.text;
      if (raws.has(last)) {
        // A reference wrapped over lines: read it again, whole.
        const whole = joinText(raws.get(last), add);
        const at = first.get(last), r = F.ref[at] || parseRef(whole);
        info[at].whole = whole; if (r && info[at].as === 'entry') info[at].as = 'ref'; else if (!r && info[at].as === 'ref') info[at].as = 'entry';
        const keep = { group: last.group, subgroup: last.subgroup };
        for (const k of Object.keys(last)) delete last[k];
        Object.assign(last, r || { authors: '', year: splitDate({ text: whole }).date || '', title: whole, venue: '' });
        for (const k in keep) if (keep[k]) last[k] = keep[k];
        raws.set(last, whole);
        mark(i, 'joined'); lastLine = l; continue;
      }
      if (last.events) { const ev = last.events[last.events.length - 1]; if (ev) ev.venue = (ev.venue ? ev.venue + ' ' : '') + plain(add); }
      else if ('text' in last) last.text = joinText(last.text, add, samePara || (l.join && !l.page) || LABEL.test(plain(add)) ? '\n' : ' ');
      else if ('venue' in last && kind === 'talks') last.venue = (last.venue + ' ' + plain(add)).trim();
      else if ('title' in last) { if (last.venue != null && last.venue !== '') last.venue = joinText(last.venue, add); else last.title = joinText(last.title, add); }
      mark(i, 'joined'); lastLine = l; continue;
    }
    if (kind === 'text') {
      items.push(last = { text: l.cols ? l.cols.join(' ') : l.text }); if (!asHeadLine) mark(i, 'entry'); lastLine = l; continue;
    }
    if (kind === 'publications') {
      if (((l.bold && p.length < 60) || PUB_GROUP.test(p)) && !l.cols && !parseRef(l.text)) { group = unbold(l.text).replace(LETTERED, '').replace(/:$/, ''); subgroup = ''; mark(i, 'group'); last = null; lastLine = l; continue; }
      const text = (l.cols ? l.cols.join(' ') : l.text).replace(/^\s*(\d{1,3}[.)]|[•◦▪–-])\s+/, '');
      // The lines under a year-first title ("2026 [Title](…)" then "Coauthored with X. *Noûs* 60"):
      // its venue and notes, until the next year.
      if (last && last.year && !last.authors && raws.get(last) && /^\S+\s/.test(raws.get(last)) && YEAR_FIRST.test(raws.get(last)) && (!YEAR_FIRST.test(plain(text)) || /^forthcoming in\b/i.test(plain(text))) && !/\((?:19|20)\d\d/.test(text) && F.join[i] !== false) {
        last.venue = [last.venue, text.trim()].filter(Boolean).join(' ').replace(/^in\s+/i, 'In ');
        raws.set(last, raws.get(last) + ' ' + text.trim());   // (read again whole if a wrapped line follows)
        mark(i, 'joined'); lastLine = l; continue;
      }
      const r = F.ref[i] ? { ...F.ref[i] } : parseRef(text);
      const it = r || { authors: '', year: splitDate({ text }).date || '', title: text, venue: '' };
      if (group) it.group = group;
      if (subgroup) it.subgroup = subgroup;
      raws.set(it, text); first.set(it, i); info[i].whole = text;
      items.push(last = it); if (!asHeadLine) mark(i, r ? 'ref' : 'entry', it.year); lastLine = l; continue;
    }
    const { date, text, more, raw, own } = splitDate(l);
    if (more && last && last.date != null) { last.date = tidyDate(last.date + more); last.text += '\n' + text; mark(i, 'joined'); lastLine = l; continue; }
    if (kind === 'talks') {
      // The venue on the line under a dated title.
      if (!date && last && !last.venue && last.date && !l.bold && F.join[i] !== false) { last.venue = plain(text).replace(/^[\s,.:–-]+|[\s,.]+$/g, ''); mark(i, 'joined'); lastLine = l; continue; }
      if (!date && !l.cols && p.length < 160 && !/,.*,/.test(p) && !l.bold) {
        // A talk's title over its dated venues ("by talk").
        talkTitle = p.replace(/^[“"]|[”"]$/g, '').replace(/[.,]$/, '');
        mark(i, 'group'); last = null; lastLine = l; continue;
      }
      if (l.bold && !date && p.length < 60) { group = unbold(l.text).replace(LETTERED, ''); mark(i, 'group'); last = null; talkTitle = null; lastLine = l; continue; }
      let t = parseTalk(text, date);
      if (talkTitle && !/^[“"]/.test(plain(text))) t = { date, title: talkTitle, venue: plain(text).replace(/^[\s,.:–-]+|[\s,.]+$/g, ''), refereed: t.refereed };
      items.push(last = t); mark(i, 'talk', date, raw); lastLine = l; continue;
    }
    // entries and list
    if (!date && l.bold && !l.cols && p.length <= 90) { group = unbold(l.text).replace(LETTERED, ''); subgroup = ''; mark(i, 'group'); last = null; lastLine = l; continue; }
    const sub = /^\*([^*]+?):?\*:?$/.exec((l.cols ? l.cols[0] : l.text).trim());
    if (sub && !date) {
      subgroup = sub[1].replace(/:$/, '');
      if (l.cols && l.cols.length > 1) { const it = kind === 'list' ? { text: l.cols.slice(1).join(' ') } : { date: '', text: l.cols.slice(1).join(' ') }; it.subgroup = subgroup; if (group) it.group = group; items.push(last = it); mark(i, 'entry'); }
      else mark(i, 'group');
      lastLine = l; continue;
    }
    if (dateAfter && !date && !own && !l.cols && F.join[i] !== true) { pending.push({ i, text }); lastLine = l; continue; }
    // An undated line under a dated entry belongs to it (dissertation, supervisor).
    if (kind === 'entries' && !date && !own && last && last.date && !l.cols && !subgroup && F.join[i] !== false) {
      last.text = last.text ? last.text + '\n' + text : text; mark(i, 'joined'); lastLine = l; continue;
    }
    let body = text;
    if (pending.length) { body = pending.map((x) => x.text).concat(text).join('\n'); pending.forEach((x, k) => mark(x.i, k ? 'joined' : 'entry')); pending = []; }
    // (A list's date goes at the end of the entry, once the lines after it have joined: see below.)
    const it = kind === 'list' ? { text: body.replace(/^\s*([•◦▪–-])\s+/, '') } : { date, text: body.replace(/^\s*([•◦▪–-])\s+/, '') };
    if (kind === 'list' && date) listDate.set(it, date);
    if (group) it.group = group;
    if (subgroup) it.subgroup = subgroup;
    items.push(last = it); mark(i, date ? 'dated' : 'entry', date, raw);
    lastLine = l;
  }
  for (const x of pending) { items.push(kind === 'list' ? { text: x.text } : { date: '', text: x.text }); mark(x.i, 'entry'); }
  // The marks after names, by what the CV says they mean; its own note then has the CV's mark for it.
  let marked = 0;
  for (const [it, md] of raws) marked += keepMarks(it, md, key);
  if (marked && s.note) for (const [from, to] of Object.entries(key)) if (from !== to) s.note = s.note.replace(from === '∗' ? /\\?\*(?=\s*[=:]?\s*\p{L})/u : from, (x, at, all) => (MEANS.find(([c]) => c === to)[1].test(all.slice(at).split(/[;,]/)[0]) ? to : x));
  for (const [it, d] of listDate) it.text = it.text.replace(/[\s,;.]+$/, '') + ', ' + d;
  return items;
}

// Sections from an import added to this CV: sections of the same name are merged and
// entries already there are skipped.
export function mergeInto(into, from) {
  const key = (s) => s.title.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
  const sig = (it) => (it.title || it.text || '').replace(/[*\[\]()]/g, '').replace(/\s+/g, ' ').trim().toLowerCase() + '|' + (it.year || it.date || '');
  let secs = 0, items = 0, same = 0;
  for (const s of from.sections) {
    const there = into.sections.find((x) => key(x) === key(s) && x.kind === s.kind);
    if (!there) {
      let id = s.id; while (into.sections.some((x) => x.id === id)) id += '-2';
      into.sections.push({ ...s, id }); secs++; items += s.items.length; continue;
    }
    const have = new Set(there.items.map(sig)), fits = fieldsetOf(there) === fieldsetOf(s);   // (else its entries stay one line)
    for (const it of s.items) { if (have.has(sig(it))) { same++; continue; } there.items.push(fits ? it : (({ parts, ...x }) => x)(it)); items++; }
  }
  // Details this CV hasn't got yet; links it hasn't.
  for (const k of ['email', 'website', 'phone', 'pronouns', 'orcid']) if (!into.person[k] && from.person[k]) into.person[k] = from.person[k];
  const had = new Set((into.person.links || []).map((l) => bareUrl(l.url))), links = (from.person.links || []).filter((l) => !had.has(bareUrl(l.url)) && bareUrl(l.url) !== bareUrl(into.person.website));
  if (links.length) into.person.links = [...(into.person.links || []), ...links];
  return { secs, items, same };
}
