// Reading contact details from an imported CV: e-mail, phone, website, ORCID iD, pronouns and
// links to known sites go in their own fields; what's left is the address.
import { plain, isDate } from './importfind.js?v=2026-12-22.13';
import { orcidOk } from './orcid.js?v=2026-12-22.13';

export const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
export const URL = /\b(?:https?:\/\/|www\.)[^\s,;)>]+|\b[\w-]+(\.[\w-]+)*\.(com|org|net|edu|ca|io|me|app|ac\.uk|co\.uk|de|nl|be|fr|ch|au|info)(\/[^\s,;)]*)?\b/i;
const ORCID = /\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/;
const PRONOUNS = /\(?\b((?:he|she|they|ze|xe)\s?\/\s?\p{L}+(?:\s?\/\s?\p{L}+)?)(?!\p{L})\)?/iu;
const LABEL = /^(?:(?:e-?mail|web(?:site)?|home ?page|url|www|phone|tel(?:ephone)?|mobile|cell(?:phone)?|office(?: phone)?|t|p|m)\s*:|(?:tel|ph|t|p|m)\.:?)\s*/i;
// Sites that are a link of their own, never "the website".
const SITES = [['Google Scholar', /scholar\.google\./], ['PhilPapers', /philpapers\.org/], ['PhilPeople', /philpeople\.org/], ['GitHub', /github\.com/], ['LinkedIn', /linkedin\.com/],
  ['OSF', /(^|\/|\.)osf\.io/], ['ResearchGate', /researchgate\.net/], ['Academia.edu', /academia\.edu/], ['Bluesky', /bsky\.app/], ['SSRN', /ssrn\.com/], ['Twitter', /(^|\/|\.)(twitter|x)\.com/]];
const siteOf = (url) => (SITES.find(([, re]) => re.test(url)) || [])[0];
export const bareUrl = (u) => String(u || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();

// A phone number and nothing else (an extension is fine). Ten digits, or a +, or its label: a
// postcode or a date has fewer.
export function phoneOf(t) {
  const lab = LABEL.exec(t), bare = t.replace(LABEL, '').trim();
  if (!/^\+?[(\d][\d ()./\u2010-\u2013-]*\d(\s*,?\s*(ext(ension)?|x)\.?\s*\d+)?$/i.test(bare)) return '';
  const n = bare.replace(/(ext|x).*$/i, '').replace(/\D/g, '').length;
  return n <= 15 && (n >= 10 || (n >= 7 && (/^\+/.test(bare) || (lab && /^(ph|tel|mobile|cell|office|t\b|p\b|m\b)/i.test(lab[0]))))) ? bare : '';
}
// Pronouns after a name, "Ana Moreno (she/her)": into person, and the name without them.
export function takePronouns(name, person) {
  const m = PRONOUNS.exec(name); if (!m || !m.index) return name;
  person.pronouns ||= m[1].replace(/\s/g, '').toLowerCase();
  return (name.slice(0, m.index) + name.slice(m.index + m[0].length)).replace(/[\s,]+$/, '').trim();
}
function addLink(person, label, url) {
  const id = ORCID.exec(url);
  if (id && /orcid\.org/i.test(url) && orcidOk(id[0])) { person.orcid ||= id[0]; return; }
  const u = bareUrl(url); if (!u || u === bareUrl(person.website) || (person.links || []).some((l) => bareUrl(l.url) === u)) return;
  (person.links ||= []).push({ label, url: url.replace(/\/$/, '') });
}

// A contact line in its parts, split at bars, dots and wide spaces.
export function contactParts(line) {
  const t = line.cols ? line.cols.join(' · ') : line.text;
  // A link labelled "Website" or "E-mail": its address. One to a known site stays a link.
  const md = t.replace(/\[([^\]]*)\]\(([^)]*)\)/g, (all, label, href) =>
    /^mailto:/i.test(href) ? href.slice(7) : /^https?:/i.test(href) && (siteOf(href) || /orcid\.org\//i.test(href)) ? ' · ' + all + ' · ' : URL.test(label) || EMAIL.test(label) ? label : /web|site|home|page|url/i.test(label) ? href : label);
  // A symbol font's bullet between the parts can read as a lone letter ("Toronto w 416-… w www.…").
  const dingbat = (md.match(/ [wnlu] /g) || []).length >= 2 ? / [wnlu] / : null;
  return md.replace(/\b(he|she|they|ze|xe) \/ (?=\p{L}+\b)/giu, '$1/').split(/\s+[·|•◦∙]\s+|\s{3,}| \/ |\n|\t/).flatMap((x) => (dingbat ? x.split(dingbat) : [x])).map((x) => x.replace(/^[\s·|•]+|[\s·|•]+$/g, '')).filter(Boolean);
}

// One piece of a contact line into person. how: 'any' (what's left is an address line, whatever its
// length), 'sure' (only what is plainly a contact detail). False: not a contact detail.
export function contactPart(part, person, how) {
  const md = /^(?:([^[\]]*?)[:\s]*)?\[([^\]]+)\]\((https?:[^)]+)\)$/i.exec(part.trim());
  if (md) { addLink(person, siteOf(md[3]) || md[2], md[3]); return true; }
  const pp = plain(part), bare = pp.replace(LABEL, '').trim();
  if (!bare || /^(orcid( id)?|google scholar|philpapers|philpeople|github|linkedin)\s*:?$/i.test(bare)) return how !== 'sure' && !!bare;
  const pr = PRONOUNS.exec(bare.replace(/^pronouns\s*:\s*/i, ''));
  if (pr && pr[0].length === bare.replace(/^pronouns\s*:\s*/i, '').length) { person.pronouns ||= pr[1].replace(/\s/g, '').toLowerCase(); return true; }
  const id = ORCID.exec(bare);
  if (id && orcidOk(id[0]) && !bare.replace(id[0], '').replace(/https?:\/\/|orcid(\.org)?|\bid\b|[\s:/()]/gi, '')) { person.orcid ||= id[0]; return true; }
  const em = EMAIL.exec(bare);
  if (em && bare.length - em[0].length < 4) { if (!person.email) person.email = em[0]; return true; }
  // An address on its own, or after its site's name ("PhilPapers: philpapers.org/…").
  const named = /^([^:/]{2,30}):\s+(\S+)$/.exec(bare), only = named ? named[2] : bare, ur = URL.exec(only);
  if (ur && !/\s/.test(only)) {
    const site = siteOf(ur[0]);
    if (site || person.website) addLink(person, site || (named ? named[1] : ''), ur[0]);
    else person.website = ur[0].replace(/^https?:\/\//, '').replace(/\/$/, '');
    return true;
  }
  const ph = phoneOf(pp);
  if (ph && !person.phone) { person.phone = ph; return true; }
  if (how === 'sure') return false;
  // Not contact details: "Abridged CV", the date it's dated.
  if (!ph && (/^((abridged|short|full|academic|brief)\s+)?(cv|c\.v\.|curriculum vitae|vita|résumé|resume)$/i.test(bare) || isDate(bare))) return true;
  if (em) {
    if (!person.email) person.email = em[0];
    for (const rest of [bare.slice(0, em.index), bare.slice(em.index + em[0].length)].map((x) => x.replace(/^[\s|·,;:]+|[\s|·,;:]+$/g, '')).filter(Boolean)) contactPart(rest.replace(/[\s,;]*\b(e-?mail)$/i, ''), person, how);
    return true;
  }
  // "Philosophy, S448 Ross, 416-555-0100": the number at the end, the rest an address.
  const cut = /^(.*[^\s,;])[\s]*[,;]\s*([^,;]+)$/.exec(pp), tail = cut && phoneOf(cut[2].trim());
  if (tail && !person.phone && !/\bfax\b/i.test(pp)) { person.phone = tail; return contactPart(cut[1], person, how); }
  if (how === 'any' || (pp.length <= 80 && person.address.length < 8)) { person.address.push(pp); return true; }
  return false;
}
