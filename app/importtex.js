// Import a LaTeX CV (the \section / \job / \dateitem / \talk / \item[] style)
// into Vita's JSON. Unknown markup is kept as text, so nothing is lost silently;
// the import report lists anything it could not place.

import { styleFor } from './cvstyle.js?v=2026-12-22.13';
import { contactParts, contactPart, takePronouns } from './importcontact.js?v=2026-12-22.13';
import { texToMd, tidy, readGroup, readOpt } from './text.js?v=2026-12-22.13';
import { newId, slug, upgrade } from './model.js?v=2026-12-22.13';

const md = (tex) => tidy(texToMd(tex));

export function importTex(source) {
  const report = [];
  let src = String(source).replace(/\r\n?/g, '\n');
  const b = src.indexOf('\\begin{document}');
  const e = src.lastIndexOf('\\end{document}');
  let body = src.slice(b < 0 ? 0 : b + 16, e < 0 ? src.length : e);
  // strip comments, keep line structure
  body = body.split('\n').map((l) => l.replace(/(^|[^\\])%.*$/, '$1')).join('\n');

  const person = { name: '', citeName: '', address: [], email: '', website: '' };
  const sections = [];
  let sec = null, group = '', subgroup = '', para = '';

  const add = (item) => {
    if (!sec) { report.push('Text before the first section: ' + JSON.stringify(item).slice(0, 80)); return; }
    if (group) item.group = group;
    if (subgroup) item.subgroup = subgroup;
    sec.items.push({ id: newId(), ...item });
  };
  const flushPara = () => {
    const t = md(para); para = '';
    if (!t || t === '\\' || /^[{}\s]*$/.test(t)) return;
    add({ text: t });
  };

  let i = 0;
  const arg = () => { while (/\s/.test(body[i])) i++; const g = readGroup(body, i); if (!g) return ''; i = g[1]; return g[0]; };

  while (i < body.length) {
    const rest = body.slice(i, i + 40);
    // paragraph break
    if (/^\n[ \t]*\n/.test(rest)) { flushPara(); i = body.indexOf('\n', i + 1) + 1; continue; }
    const m = /^\\([a-zA-Z]+)\*?/.exec(rest);
    if (!m) {
      // A top-level "{" opening {\raggedright ... (never closed) is just noise.
      if (body[i] === '{' && /^\{\\raggedright/.test(rest)) { i += 13; continue; }
      if (body[i] === '}' && !para.trim()) { i++; continue; }
      para += body[i]; i++; continue;
    }
    const name = m[1];
    const startI = i;
    i += m[0].length;
    switch (name) {
      case 'makeheading': {
        const o = readOpt(body, i); if (o) i = o[1];
        person.name = takePronouns(md(arg()).replace(/\s+/g, ' '), person);
        break;
      }
      case 'section': {
        flushPara();
        const raw = arg();
        const [t, ...n] = raw.split('\\\\');
        sec = { id: slug(md(t)), title: md(t), kind: 'entries', items: [] };
        if (n.length) sec.note = md(n.join(' ')).replace(/^\((.*)\)$/, '$1');
        sections.push(sec);
        group = ''; subgroup = '';
        break;
      }
      case 'job': case 'dateitem': {
        flushPara();
        const d = md(arg()), t = md(arg());
        add({ date: d, text: t });
        if (sec && name === 'job') sec.dateWidth = 60;
        break;
      }
      case 'talk': {
        flushPara();
        const d = md(arg()); let t = md(arg()); const v = md(arg());
        const refereed = /^\*/.test(t);
        t = t.replace(/^\*\s*/, '');
        add({ date: d, title: t, venue: v, refereed });
        if (sec) sec.kind = 'talks';
        break;
      }
      case 'item': {
        flushPara();
        const o = readOpt(body, i); if (o) i = o[1];
        // up to the next \item or \end{...}
        const next = body.slice(i).search(/\\item\b|\\end\{/);
        const raw = next < 0 ? body.slice(i) : body.slice(i, i + next);
        i += raw.length;
        add({ text: md(raw) });
        if (sec && sec.kind === 'entries') sec.kind = 'list';
        break;
      }
      case 'textbf': case 'href': case 'emph': case 'textit': {
        // A heading on its own line: \textbf{Org}, \href{url}{\textbf{Org}}, \emph{Level:}
        const lineEnd = body.indexOf('\n', i);
        const lineStart = body.lastIndexOf('\n', startI - 1) + 1;
        const before = body.slice(lineStart, startI).trim();
        const line = body.slice(startI, lineEnd < 0 ? body.length : lineEnd).trim();
        const asHeading = !para.trim() && !before && sec && (
          (name === 'textbf' && /^\\textbf\{[^{}]*\}$/.test(line)) ||
          (name === 'href' && /^\\href\{[^{}]*\}\{\\textbf\{[^{}]*\}\}$/.test(line)) ||
          ((name === 'emph' || name === 'textit') && /^\\(emph|textit)\{[^{}]*:\}$/.test(line)));
        if (asHeading) {
          const h = md(line);
          if (name === 'emph' || name === 'textit') subgroup = h.replace(/^\*(.*)\*$/, '$1').replace(/:$/, '');
          else { group = h.replace(/\*\*(.*?)\*\*/, '$1'); subgroup = ''; }
          i = lineEnd < 0 ? body.length : lineEnd;
        } else {
          para += body.slice(startI, i);
        }
        break;
      }
      case 'begin': {
        const env = arg();
        if (env === 'tabular' && sec && /contact/i.test(sec.title)) {
          const end = body.indexOf('\\end{tabular}', i);
          readContact(body.slice(i, end), person);
          i = end + 13;
          sections.pop(); sec = null;
        } else if (env === 'multicols') { arg(); if (sec) { sec.kind = 'list'; sec.columns = 2; } }
        else { const o = readOpt(body, i); if (o) i = o[1]; while (body[i] === '{') arg(); }
        break;
      }
      case 'end': flushPara(); arg(); break;
      case 'vspace': case 'hspace': flushPara(); if (body[i] === '*') i++; arg(); break;
      case 'newlength': case 'setlength': arg(); arg(); break;
      case 'raggedright': case 'blankline': case 'halfblankline': case 'noindent': case 'clearpage': case 'newpage': flushPara(); break;
      default:
        para += body.slice(startI, i);
    }
  }
  flushPara();

  // Section kinds by content
  for (const s of sections) {
    if (s.kind === 'entries' && s.items.every((it) => !it.date && it.text)) {
      s.kind = s.items.length <= 2 && !s.items.some((it) => it.group) ? 'text' : 'list';
    }
    if (s.kind === 'list' && /publication|in progress|forthcoming|under review|papers/i.test(s.title)) {
      s.kind = 'publications';
      s.items = s.items.map((it) => {
        const p = parsePub(it.text);
        if (!p) { report.push('Could not split a reference in “' + s.title + '”: ' + it.text.slice(0, 70)); return it; }
        const { text, ...rest } = it;
        return { ...rest, ...p };
      });
    }
  }

  // The person's name as it appears in references ("Lande, K.J.")
  const bolds = {};
  for (const s of sections) for (const it of s.items) {
    for (const m of String(it.authors || '').matchAll(/\*\*([^*]+?)\s*\*\*/g)) bolds[m[1]] = (bolds[m[1]] || 0) + 1;
  }
  person.citeName = Object.entries(bolds).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  for (const s of sections) for (const it of s.items) if (it.authors) it.authors = it.authors.replace(/\*\*/g, '').replace(/\s+,/g, ',');

  return { cv: upgrade({ version: 1, person, style: defaultStyle(), sections }), report };
}

// A new CV's style: Margin, at its newest version.
export function defaultStyle() {
  return styleFor('margin');
}

function readContact(tab, person) {
  let t = tab.trimStart();
  const o = readOpt(t, 0); if (o) t = t.slice(o[1]);
  const g = readGroup(t, 0); if (g) t = t.slice(g[1]);
  const rows = t.split(/\\\\|\n\s*\n/);
  for (const row of rows) {
    const [l, r] = row.split(/(?<!\\)&/);
    const L = md(l || ''), R = md(r || '');
    if (L) person.address.push(L);
    const link = /\[([^\]]+)\]\(([^)]+)\)/.exec(R);
    if (link && /mail/i.test(R)) person.email = link[1];
    else if (link && /web|site|url/i.test(R)) person.website = link[2].replace(/^https?:\/\//, '');
    else if (R) for (const part of contactParts({ text: R.replace(/\*/g, '') })) if (!contactPart(part, person, 'sure') && link) (person.links ||= []).push({ label: link[1], url: link[2] });
  }
}

// ---- references ---------------------------------------------------------

const AUTH = String.raw`(?:\*\*)?[\p{Lu}][\p{L}'’\-]+(?: [\p{Lu}][\p{L}'’\-]+)*, (?:[\p{Lu}]\.\s?)+(?:\s*\*\*)?`;
const AUTHORS = new RegExp(String.raw`^(${AUTH}(?:,?\s*(?:&\s*)?${AUTH})*)`, 'u');

export function parsePub(text) {
  let t = text.trim();
  const am = AUTHORS.exec(t);
  if (!am) return null;
  const authors = am[1].trim();
  t = t.slice(am[0].length).trim();
  let year = '';
  const ym = /^\(([^)]*?)\.?\)\.?\s*/.exec(t);
  if (ym && /^(\d{4}[a-z]?|Forthcoming|In press|n\.d)$/i.test(ym[1].trim())) { year = ym[1].trim(); t = t.slice(ym[0].length); }
  t = t.replace(/^[.,]\s*/, '');
  // trailing status "(Under review at *Mind*)" for unpublished work
  let status = '';
  const sm = /\s*\(([^()]*(?:\([^()]*\))?[^()]*)\)\s*$/.exec(t);
  if (sm && /review|revis|prep|submitted|invited|accepted|draft|resubmit/i.test(sm[1])) { status = sm[1].trim(); t = t.slice(0, sm.index).trim(); }
  // trailing [note]
  let note = '';
  const nm = /\s*\[([^\]]+)\](?!\()\s*$/.exec(t);
  if (nm) { note = nm[1]; t = t.slice(0, nm.index).trim(); }
  // DOI
  let doi = '';
  const dm = /\s*(?:DOI:\s*)?\[(?:DOI:\s*)?(10\.\d{4,}\/[^\]\s]+)\]\([^)]*\)\.?\s*$/i.exec(t) || /\s*DOI:\s*(10\.\d{4,}\/\S+?)\.?\s*$/i.exec(t);
  if (dm) { doi = dm[1]; t = t.slice(0, dm.index).trim(); }
  // title / venue: the title ends at the first ". " followed by the venue (*Journal*, In ...)
  let title = t, venue = '';
  const vm = /\.\s+(?=\*|In )/.exec(t);
  if (vm) { title = t.slice(0, vm.index); venue = t.slice(vm.index + vm[0].length).trim(); }
  title = title.replace(/\.$/, '').trim();
  venue = venue.replace(/\.$/, '').trim();
  const p = { authors, year, title, venue };
  if (doi) p.doi = doi;
  if (note) p.note = note;
  if (status) p.status = status;
  return p;
}
