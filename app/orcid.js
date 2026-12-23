// Publications from ORCID: what's there that the CV doesn't have yet, and what has moved on
// (an online-first paper now in an issue, a forthcoming one out, a DOI that's missing, a wrong year).
// ORCID's public API lists the works; Crossref fills in authors, volume, issue and pages for
// those with a DOI; ORCID's full records do for the others. Nothing here touches the page:
// orcidsheet.js shows what was found and applies what you tick.
//
// cv.person.orcid = '0000-0002-1825-0097'
// cv.orcid = { checked: 'YYYY-MM-DD', ignore: [key, ...] }   (key: 'doi:…' or 'orcid:<put-code>')

import { pubVenue } from './model.js?v=2026-12-23.05';

const ORCID = 'https://pub.orcid.org/v3.0/';
const CROSSREF = 'https://api.crossref.org/works/';

export const orcidOk = (s) => /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(s || '');
// "https://orcid.org/0000-…" or with spaces -> "0000-…" (or '' if it isn't one).
export function cleanOrcid(s) {
  const m = /(\d{4})[-\s]?(\d{4})[-\s]?(\d{4})[-\s]?(\d{3}[\dXx])/.exec(String(s || ''));
  if (!m) return '';
  const id = [m[1], m[2], m[3], m[4].toUpperCase()].join('-');
  return checksum(id) ? id : '';
}
// ORCID's check digit (ISO 7064 11,2).
function checksum(id) {
  const d = id.replace(/-/g, '');
  let total = 0;
  for (const c of d.slice(0, 15)) total = (total + +c) * 2;
  const r = (12 - (total % 11)) % 11;
  return d[15] === (r === 10 ? 'X' : String(r));
}

export const normDoi = (d) => String(d || '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').toLowerCase();
const val = (o) => (o && o.value != null ? o.value : '');

// ---- reading ---------------------------------------------------------------

async function getJson(url, fetchFn) {
  const r = await fetchFn(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) { const e = new Error(r.status === 404 ? 'not found' : 'HTTP ' + r.status); e.status = r.status; throw e; }
  return r.json();
}

// ORCID iD -> [{ key, putCode, title, type, year, journal, doi }] (one per work, ORCID's groups).
export async function orcidWorks(id, fetchFn = fetch) {
  const d = await getJson(ORCID + id + '/works', fetchFn);
  return (d.group || []).map((g) => {
    const sums = g['work-summary'] || [];
    const w = sums[0] || {};
    const ids = [...((g['external-ids'] || {})['external-id'] || []), ...sums.flatMap((s) => ((s['external-ids'] || {})['external-id'] || []))];
    const doiId = ids.find((x) => x['external-id-type'] === 'doi' && x['external-id-relationship'] !== 'part-of');
    const doi = doiId ? normDoi(doiId['external-id-value']) : '';
    const pd = w['publication-date'] || {};
    return {
      key: doi ? 'doi:' + doi : 'orcid:' + w['put-code'],
      putCode: w['put-code'],
      title: val((w.title || {}).title),
      subtitle: val((w.title || {}).subtitle),
      type: w.type || '',
      year: val(pd.year),
      journal: val(w['journal-title']),
      doi,
    };
  }).filter((w) => w.title);
}

// A DOI -> what Crossref knows: { authors: [{given, family}], editors, year, title, container,
// volume, issue, page, number, publisher, type, online } (online: out online, not yet in an issue).
export async function crossrefWork(doi, fetchFn = fetch) {
  return metaOf((await getJson(CROSSREF + encodeURIComponent(doi), fetchFn)).message || {});
}
// Several DOIs -> Map(doi -> its dates, as crossrefWork's), 50 to a request.
export async function crossrefDates(dois, fetchFn = fetch) {
  const out = new Map(), all = [...new Set(dois)].filter((d) => /^10\.[^\s,]+$/.test(d));   // (a comma would end it)
  for (let i = 0; i < all.length; i += 50) {
    const l = all.slice(i, i + 50);
    const d = await getJson(CROSSREF.replace(/\/$/, '') + '?rows=' + l.length + '&select=DOI,type,volume,page,article-number,issued,published,published-print,published-online&filter=' + l.map((x) => 'doi:' + encodeURIComponent(x)).join(','), fetchFn);
    for (const m of (d.message || {}).items || []) out.set(normDoi(m.DOI), metaOf(m));
  }
  return out;
}
// A title (and its first author's surname) -> Crossref's record with that very title, or null.
// For entries ORCID doesn't list: a forthcoming paper that's now out (as Linden checks).
export async function crossrefSearch(title, author, fetchFn = fetch) {
  const q = CROSSREF.replace(/\/$/, '') + '?rows=5&query.bibliographic=' + encodeURIComponent(title) + (author ? '&query.author=' + encodeURIComponent(author) : '');
  const items = ((await getJson(q, fetchFn)).message || {}).items || [];
  const want = plain(title).replace(/ /g, '');
  const m = items.find((w) => plain([(w.title || [])[0], (w.subtitle || [])[0]].filter(Boolean).join(' ')).replace(/ /g, '') === want || plain((w.title || [])[0]).replace(/ /g, '') === want);
  return m ? { ...metaOf(m), doi: normDoi(m.DOI) } : null;
}
// A reference that couldn't be read -> Crossref's record of it, or null: only one whose title is in
// the text, with its first author's family name.
export async function crossrefFind(text, fetchFn = fetch) {
  const q = CROSSREF.replace(/\/$/, '') + '?rows=5&query.bibliographic=' + encodeURIComponent(String(text).slice(0, 500));
  const items = ((await getJson(q, fetchFn)).message || {}).items || [], here = ' ' + plain(text) + ' ';
  const m = items.find((w) => {
    const t = plain((w.title || [])[0]), a = plain(((w.author || w.editor || [])[0] || {}).family);
    return t.split(' ').length >= 2 && t.length >= 10 && here.includes(' ' + t + ' ') && a && here.includes(' ' + a + ' ');
  });
  return m ? { ...metaOf(m), doi: normDoi(m.DOI) } : null;
}
function metaOf(m) {
  const yearOf = (d) => ((d || {})['date-parts'] || [[]])[0][0], first = yearOf(m.issued) || yearOf(m.published);
  // (issued is the first of the dates, often online. In an issue, the paper is cited by the issue's year.)
  const print = m.volume || m['article-number'] || m.page ? yearOf(m['published-print']) : 0, year = print || first;
  const people = (a) => (a || []).filter((p) => p.family || p.name).map((p) => ({ given: p.given || '', family: p.family || p.name }));
  return {
    authors: people(m.author), editors: people(m.editor),
    year: year ? String(year) : '', print: print ? String(print) : '', onlineDate: !!m['published-online'],
    title: [(m.title || [])[0], (m.subtitle || [])[0]].filter(Boolean).join(': '),
    container: (m['container-title'] || [])[0] || '',
    volume: m.volume || '', issue: m.issue || '', page: m.page || '', number: m['article-number'] || '',
    publisher: m.publisher || '', type: m.type || '', server: ((m.institution || [])[0] || {}).name || '',
    // (Pages without a volume are the article's own, "1–5", before it's in an issue.)
    online: !m.volume && !m['article-number'] && !!m['published-online'],
  };
}

// Works without a DOI: authors and the journal from ORCID's full records (100 at a time).
export async function orcidDetails(id, putCodes, fetchFn = fetch) {
  const out = new Map();
  for (let i = 0; i < putCodes.length; i += 100) {
    const d = await getJson(ORCID + id + '/works/' + putCodes.slice(i, i + 100).join(','), fetchFn);
    for (const b of d.bulk || []) {
      const w = b.work; if (!w) continue;
      const people = ((w.contributors || {}).contributor || []).map((c) => val(c['credit-name'])).filter(Boolean).map(splitName);
      out.set(w['put-code'], { authors: people, journal: val(w['journal-title']) });
    }
  }
  return out;
}
// "Kevin J. Lande" or "Lande, Kevin J." -> { given, family }
function splitName(n) {
  n = n.trim();
  if (n.includes(',')) { const [family, given] = n.split(/,\s*/, 2); return { given: given || '', family }; }
  const parts = n.split(/\s+/);
  return { given: parts.slice(0, -1).join(' '), family: parts[parts.length - 1] };
}

// ---- in the CV's form --------------------------------------------------------

// { given: 'Kevin J.', family: 'Lande' } -> 'Lande, K.J.'
export function initials(p) {
  const ini = String(p.given || '').split(/[\s.]+/).filter(Boolean).map((w) => w.split('-').map((x) => x[0].toUpperCase() + '.').join('-')).join('');
  return ini ? p.family + ', ' + ini : p.family;
}
// APA's list: 'A', 'A, & B', 'A, B, & C'.
export function authorList(people) {
  const n = people.map(initials);
  if (n.length <= 1) return n[0] || '';
  return n.slice(0, -1).join(', ') + ', & ' + n[n.length - 1];
}
const tidyTitle = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
const esc = (t) => String(t || '').replace(/([*\\])/g, '\\$1');
const dash = (p) => String(p || '').replace(/(\d)\s*[-–—]\s*(\d)/g, '$1–$2');

// The venue as Vita writes it (APA): '*Journal, 77*(2), 537–568', a chapter 'In E. Ed (Ed.),
// *Book* (pp. 1–20). Publisher', '*Journal*. Advance online publication', or '*bioRxiv* preprint'.
export function venueOf(m) {
  if (m.type === 'posted-content') return '*' + esc(m.server || m.publisher || 'Preprint') + '*' + (m.server ? ' preprint' : '');
  if (/chapter|book-part|reference-entry/.test(m.type)) {
    const eds = m.editors && m.editors.length ? m.editors.map((p) => (p.given ? p.given.split(/\s+/).map((w) => w[0] + '.').join(' ') + ' ' : '') + p.family) : [];
    const edStr = eds.length ? (eds.length > 2 ? eds.slice(0, -1).join(', ') + ', & ' + eds[eds.length - 1] : eds.join(' & ')) + (eds.length > 1 ? ' (Eds.), ' : ' (Ed.), ') : '';
    return 'In ' + edStr + '*' + esc(m.container) + '*' + (m.page ? ' (pp. ' + dash(m.page) + ')' : '') + (m.publisher ? '. ' + m.publisher : '');
  }
  if (!m.container) return '';
  if (m.online) return '*' + esc(m.container) + '*. Advance online publication';
  return '*' + esc(m.container) + (m.volume ? ', ' + esc(m.volume) : '') + '*' + (m.issue ? '(' + m.issue + ')' : '') + (m.page || m.number ? ', ' + dash(m.page || m.number) : '');
}

// An ORCID work (with Crossref's or ORCID's details) -> a Vita reference.
export function toRef(w, meta) {
  const ref = { authors: '', year: '', title: '', venue: '' };
  if (meta && meta.authors) ref.authors = authorList(meta.authors);
  ref.year = (meta && meta.year) || w.year || '';
  ref.title = tidyTitle((meta && meta.title) || w.title);
  ref.venue = meta && meta.container !== undefined ? venueOf(meta) : (w.journal || (meta && meta.journal) ? '*' + esc(w.journal || meta.journal) + '*' : '');
  // A preprint, a dataset, a report: the type, with where it is in that type's fields.
  const t = (meta && meta.type) || '';
  if (t === 'posted-content' && (meta.server || meta.publisher)) { ref.type = 'preprint'; ref.journal = meta.server || meta.publisher; ref.venue = ''; }
  else if (/^(dataset|report)$/.test(t) && meta.publisher) { ref.type = t; ref.publisher = meta.publisher; ref.venue = ''; }
  if (w.doi) ref.doi = w.doi;
  return ref;
}

// ---- matching ----------------------------------------------------------------

const plain = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Same title? Equal, or one is the other with a subtitle, or nearly the same words.
export function sameTitle(a, b) {
  a = plain(a); b = plain(b);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length > 15 && b.length > 15 && (a.startsWith(b + ' ') || b.startsWith(a + ' '))) return true;
  const wa = new Set(a.split(' ')), wb = new Set(b.split(' '));
  const both = [...wa].filter((x) => wb.has(x)).length;
  return both / Math.max(wa.size, wb.size) >= 0.85 && Math.min(wa.size, wb.size) >= 4;
}

// The CV's references: [{ s, it }] from every publications section.
const refsOf = (cv) => cv.sections.filter((s) => s.kind === 'publications').flatMap((s) => s.items.map((it) => ({ s, it })));
export function findInCv(cv, w) {
  const all = refsOf(cv);
  if (w.doi) { const hit = all.find((x) => normDoi(x.it.doi) === w.doi); if (hit) return hit; }
  return all.find((x) => sameTitle(x.it.title, w.title)) || null;
}

const unpub = (y) => !/^\d{4}/.test(y || '');
// What a matched entry would gain: { field: [now, then] } (empty when nothing).
// (A venue is compared as it prints: an entry's journal and volume together, pubVenue.)
export function changesFor(it0, ref) {
  const c = {}, it = { ...it0, venue: pubVenue(it0) };
  if (ref.doi && !normDoi(it.doi)) c.doi = [it.doi || '', ref.doi];
  if (/^\d{4}$/.test(ref.year) && unpub(it.year)) c.year = [it.year || '', ref.year];
  const has = (v) => /\d/.test(plain(v).replace(/\b(19|20)\d\d\b/g, ''));   // a volume or pages
  const onlineNow = /advance(d)? online|online first|early view|in press|forthcoming/i.test(it.venue || '');
  const refOnline = /advance online/i.test(ref.venue);
  if (ref.venue && !refOnline && (onlineNow || !it.venue || (!has(it.venue) && has(ref.venue)))) c.venue = [it.venue || '', ref.venue];
  if (c.year && it.status) c.status = [it.status, ''];
  return c;
}

// The year an entry should have, where that isn't the one it has ('' if it may stay). meta: Crossref's
// record of its DOI; there: ORCID's year for it. The issue's year settles it. Without one, the dates may
// be only the online ones, so a later year on the CV (its issue's, likely) isn't taken back.
export function yearFix(it, meta, there) {
  const now = String(it.year || '').trim(); if (!/^\d{4}$/.test(now)) return '';
  if (meta && meta.print) return meta.print !== now ? meta.print : '';
  const years = [meta && meta.year, there].filter((y) => /^\d{4}$/.test(y || '')); if (!years.length || years.includes(now)) return years.some((y) => y > now) ? years.sort().pop() : '';
  const y = years.sort().pop();
  return y > now || (meta && !meta.onlineDate) || !it.doi ? y : '';
}
// A work without a DOI is the entry's own only in the same journal (a talk or a preprint may share its title).
const sameJournal = (it, w) => { const j = plain(w.journal).replace(/\band\b/g, '').replace(/ +/g, ' '); return !!j && (' ' + plain(pubVenue(it)).replace(/\band\b/g, '').replace(/ +/g, ' ') + ' ').includes(' ' + j + ' '); };

// Everything: { works, added: [{ w, ref }], changed: [{ w, ref, s, it, changes }], same, ignored }.
// onProgress(n, total) while Crossref is asked.
export async function checkOrcid(cv, { fetchFn = fetch, onProgress } = {}) {
  const id = cv.person && cv.person.orcid;
  if (!orcidOk(id)) throw new Error('Add your ORCID iD first (in Your details).');
  let works;
  try { works = await orcidWorks(id, fetchFn); }
  catch (e) { throw new Error(e.status === 404 ? 'ORCID has no record ' + id + '.' : 'Couldn’t reach ORCID (' + e.message + ').'); }
  const ignore = new Set((cv.orcid && cv.orcid.ignore) || []);
  const out = { works, added: [], changed: [], same: 0, ignored: 0 };
  // Only works that are new, or matched with something that could still change, need details.
  const todo = [], whole = [];   // (whole: nothing missing, but the year may be wrong)
  for (const w of works) {
    if (ignore.has(w.key)) { out.ignored++; continue; }
    const hit = findInCv(cv, w);
    if (hit && normDoi(hit.it.doi) && !unpub(hit.it.year) && !/advance(d)? online|online first|in press/i.test(pubVenue(hit.it)) && /\d/.test(pubVenue(hit.it))) { whole.push({ w, hit }); continue; }
    todo.push({ w, hit });
  }
  let dates = new Map();
  if (whole.length) { try { dates = await crossrefDates(whole.map((x) => normDoi(x.hit.it.doi)), fetchFn); } catch { /* ORCID's years */ } }
  const fixed = new Set();
  for (const { w, hit } of whole) {
    const doi = normDoi(hit.it.doi), y = yearFix(hit.it, dates.get(doi), w.doi === doi ? w.year : '');
    if (!y || fixed.has(hit.it)) { out.same++; continue; }
    fixed.add(hit.it);
    out.changed.push({ w, ref: { ...hit.it, year: y }, s: hit.s, it: hit.it, changes: { year: [hit.it.year, y] } });
  }
  const noDoi = todo.filter((x) => !x.w.doi).map((x) => x.w.putCode);
  let details = new Map();
  if (noDoi.length) { try { details = await orcidDetails(id, noDoi, fetchFn); } catch { /* titles only */ } }
  let n = 0;
  for (const { w, hit } of todo) {
    let meta = null;
    if (w.doi) { try { meta = await crossrefWork(w.doi, fetchFn); } catch { /* ORCID's summary only */ } }
    else meta = details.get(w.putCode) || null;
    if (onProgress) onProgress(++n, todo.length);
    const ref = toRef(w, meta);
    if (!hit) { out.added.push({ w, ref }); continue; }
    const changes = changesFor(hit.it, ref), doi = normDoi(hit.it.doi);
    if (!changes.year && !fixed.has(hit.it) && (doi ? doi === w.doi : !w.doi && sameJournal(hit.it, w))) {
      const y = yearFix(hit.it, w.doi ? meta : null, w.year); if (y) changes.year = [hit.it.year, y];
    }
    if (Object.keys(changes).length) out.changed.push({ w, ref, s: hit.s, it: hit.it, changes }); else out.same++;
  }
  // Entries ORCID didn't list, still forthcoming or online first: Crossref, by title and first author.
  const listed = new Set(works.map((w) => findInCv(cv, w)).filter(Boolean).map((x) => x.it));
  const waiting = refsOf(cv).filter(({ it }) => !listed.has(it) && plain(it.title).length > 8 && !ignore.has('cr:' + plain(it.title)) &&
    (unpub(it.year) || /advance(d)? online|online first|early view|in press|forthcoming/i.test(pubVenue(it)) ||
      (normDoi(it.doi) && !/\d/.test(plain(pubVenue(it)).replace(/\b(19|20)\d\d\b/g, ''))))).slice(0, 30);   // (out online: a DOI, no volume yet)
  for (const { s, it } of waiting) {
    const first = (plain(it.authors).split(' ')[0] || '');
    let meta = null;
    try { meta = normDoi(it.doi) ? { ...(await crossrefWork(normDoi(it.doi), fetchFn)), doi: normDoi(it.doi) } : await crossrefSearch(String(it.title).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_]/g, ''), first, fetchFn); } catch { /* not found this time */ }
    if (!meta) continue;
    const w = { key: 'cr:' + plain(it.title), title: meta.title, doi: meta.doi, year: meta.year };
    const ref = toRef(w, meta);
    const changes = changesFor(it, ref);
    if (Object.keys(changes).length) out.changed.push({ w, ref, s, it, changes });
  }
  // Newest first.
  out.added.sort((a, b) => (b.ref.year || '9999').localeCompare(a.ref.year || '9999'));
  return out;
}

// Which publications section a new work probably belongs in: the one holding most of the
// references with the same journal, else the first that's for published work.
export function guessSection(cv, ref) {
  const secs = cv.sections.filter((s) => s.kind === 'publications');
  const j = plain((/\*([^*]+)\*/.exec(ref.venue) || [])[1] || '').split(' ').slice(0, 4).join(' ');
  if (j) for (const s of secs) if (s.items.some((it) => plain(pubVenue(it)).includes(j))) return s;
  return secs.find((s) => !/progress|review|prep|submitted|draft/i.test(s.title)) || secs[0] || null;
}

// ORCID iDs Crossref gives for the CV's own DOIs, for the person whose name is in citeName.
export async function suggestOrcid(cv, fetchFn = fetch) {
  const p = cv.person || {};
  const fam = p.citeName ? p.citeName.split(',')[0].trim() : String(p.name || '').trim().split(/\s+/).pop();
  const dois = refsOf(cv).map((x) => normDoi(x.it.doi)).filter(Boolean).slice(0, 4);
  for (const d of dois) {
    try {
      const m = (await getJson(CROSSREF + encodeURIComponent(d), fetchFn)).message || {};
      const me = (m.author || []).find((a) => a.ORCID && plain(a.family) === plain(fam));
      if (me) return cleanOrcid(me.ORCID);
    } catch { /* next */ }
  }
  return '';
}
