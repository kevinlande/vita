// A LaTeX CV that isn't in Vita's own macros -> lines for the importer (importfind.js).
// Knows moderncv (\cventry, \cvitem, \cvlistitem), Awesome-CV (\cventry, \cvhonor,
// \cvsection), res.cls-style and plain article CVs (\section, itemize, tabular).
// Everything else becomes text with the commands taken out.

import { texToMd, tidy, readGroup, readOpt } from './text.js?v=2026-12-06.08';

const md = (tex) => tidy(texToMd(String(tex || '').replace(/\\(begin|end)\s*\{[^}]*\}/g, ' ').replace(/\\item\b\s*/g, '; ').replace(/^\s*;\s*/, ''))).replace(/\n/g, ' ').replace(/^[;\s]+/, '');

// Vita's own .tex (the \job / \dateitem / \talk macros) is read exactly by importtex.js.
export const isVitaTex = (src) => /\\(job|dateitem|talk)\s*\{/.test(src) && /\\makeheading/.test(src);

export function texLines(source) {
  let src = String(source).replace(/\r\n?/g, '\n');
  src = src.split('\n').map((l) => l.replace(/(^|[^\\])%.*$/, '$1')).join('\n');
  const cls = (/\\documentclass(?:\[[^\]]*\])?\{([^}]*)\}/.exec(src) || [])[1] || '';
  const awesome = /awesome-cv/i.test(cls) || /\\cvsection\b/.test(src);
  const lines = [];
  const push = (l) => { if (l.text && l.text.trim()) lines.push({ size: 10, bold: false, caps: false, indent: 0, head: 0, ...l }); };

  // Preamble: name and contact details.
  const one = (re) => { const m = re.exec(src); if (!m) return ''; const g = readGroup(src, m.index + m[0].length); return g ? g[0] : ''; };
  const two = (re) => { const m = re.exec(src); if (!m) return ''; let i = m.index + m[0].length; const o = readOpt(src, i); if (o) i = o[1]; const a = readGroup(src, i); if (!a) return ''; const b = readGroup(src, a[1]); return b ? a[0] + ' ' + b[0] : a[0]; };
  let name = two(/\\name\s*/) || one(/\\author\s*/) || '';
  const contact = [];
  for (const [re, pre] of [[/\\email\s*/, ''], [/\\homepage\s*/, ''], [/\\mobile\s*/, ''], [/\\phone\s*(?:\[[^\]]*\])?\s*/, ''], [/\\position\s*/, '']]) { const v = one(re); if (v) contact.push(pre + md(v)); }
  const addr = (() => { const m = /\\address\s*/.exec(src); if (!m) return []; let i = m.index + m[0].length; const out = []; for (let k = 0; k < 3; k++) { while (/\s/.test(src[i])) i++; const g = readGroup(src, i); if (!g) break; out.push(md(g[0])); i = g[1]; } return out.filter(Boolean); })();

  const b = src.indexOf('\\begin{document}');
  const e = src.lastIndexOf('\\end{document}');
  let body = src.slice(b < 0 ? 0 : b + 16, e < 0 ? src.length : e);
  if (name) push({ text: md(name), size: 20, center: true });
  for (const a of addr) push({ text: a, center: true });
  if (contact.length) push({ text: contact.join(' · '), center: true });

  let para = '';
  const flush = (extra = {}) => {
    const t = md(para); para = '';
    if (t && !/^[{}\s]*$/.test(t)) push({ text: t, ...extra });
  };
  let i = 0;
  const ws = () => { while (/\s/.test(body[i])) i++; };
  const arg = () => { ws(); const g = readGroup(body, i); if (!g) return ''; i = g[1]; return g[0]; };
  const opt = () => { ws(); const o = readOpt(body, i); if (!o) return ''; i = o[1]; return o[0]; };
  const args = (n) => { const out = []; for (let k = 0; k < n; k++) out.push(arg()); return out; };

  while (i < body.length) {
    const rest = body.slice(i, i + 40);
    if (/^\n[ \t]*\n/.test(rest)) { flush(); i = body.indexOf('\n', i + 1) + 1; continue; }
    if (rest.startsWith('\\\\')) { flush(); i += 2; opt(); continue; }
    if (body[i] === '&') { para += '\t'; i++; continue; }
    const m = /^\\([a-zA-Z]+)\*?/.exec(rest);
    if (!m) { para += body[i]; i++; continue; }
    const cmd = m[1], start = i;
    i += m[0].length;
    switch (cmd) {
      case 'section': case 'cvsection': case 'chapter': {
        flush(); opt(); push({ text: md(arg()), head: 1, size: 13, bold: true }); break;
      }
      case 'subsection': case 'cvsubsection': case 'subsubsection': {
        flush(); opt(); push({ text: md(arg()), bold: true }); break;
      }
      case 'cventry': {
        flush();
        const a = args(awesome ? 5 : 6).map(md);
        // moderncv: {dates}{title}{employer}{city}{grade}{description}
        // Awesome-CV: {position}{organisation}{location}{dates}{description}
        const [date, parts, desc] = awesome ? [a[3], [a[0], a[1], a[2]], a[4]] : [a[0], [a[1], a[2], a[3], a[4]], a[5]];
        push({ date, text: parts.filter(Boolean).join(', ') });
        if (desc) push({ text: desc, join: true });
        break;
      }
      case 'cvhonor': {
        flush();
        const [award, event, where, date] = args(4).map(md);
        push({ date, text: [award, event, where].filter(Boolean).join(', ') });
        break;
      }
      case 'cvitem': case 'cvitemwithcomment': {
        flush(); opt();
        const a = args(cmd === 'cvitem' ? 2 : 3).map(md);
        if (/^(\(?(19|20)\d\d)/.test(a[0])) push({ date: a[0], text: a.slice(1).filter(Boolean).join(', ') });
        else push({ text: (a[0] ? a[0] + ': ' : '') + a.slice(1).filter(Boolean).join(', ') });
        break;
      }
      case 'cvlistitem': case 'cvparagraph': { flush(); opt(); push({ text: md(arg()) }); break; }
      case 'cvdoubleitem': { flush(); const a = args(4).map(md); push({ text: (a[0] ? a[0] + ': ' : '') + a[1] }); if (a[2] || a[3]) push({ text: (a[2] ? a[2] + ': ' : '') + a[3] }); break; }
      case 'cvlistdoubleitem': { flush(); const a = args(2).map(md); for (const x of a) push({ text: x }); break; }
      case 'item': {
        flush(); const label = opt();
        const next = body.slice(i).search(/\\item\b|\\end\{(itemize|enumerate|description|cvitems)\}/);
        const raw = next < 0 ? body.slice(i) : body.slice(i, i + next);
        i += raw.length;
        const t = md(raw);
        if (label && /(19|20)\d\d/.test(label)) push({ date: md(label), text: t, bullet: true });
        else push({ text: (label ? md(label) + ' ' : '') + t, bullet: true });
        break;
      }
      case 'textbf': {
        // A bold line on its own: a group heading.
        const lineEnd = body.indexOf('\n', i);
        const line = body.slice(start, lineEnd < 0 ? body.length : lineEnd).trim();
        if (!para.trim() && /^\\textbf\{[^{}]*\}\s*(\\\\)?$/.test(line)) { push({ text: md(arg()), bold: true }); break; }
        para += body.slice(start, i); break;
      }
      case 'begin': {
        const env = arg();
        if (/^(tabular|tabularx|longtable|tabu)\*?$/.test(env)) { if (env === 'tabularx' || env === 'tabular*') arg(); opt(); arg(); flush(); }
        else if (/^(itemize|enumerate|description|cvitems|cventries|cvhonors|cvparagraph|center|flushleft|multicols|minipage|rSection|rSubsection)$/.test(env)) {
          flush();
          if (env === 'multicols') arg();
          if (env === 'minipage') { opt(); arg(); }
          if (env === 'rSection') push({ text: md(arg()), head: 1, size: 13, bold: true });
          if (env === 'rSubsection') { const a = args(4).map(md); push({ text: a[0], bold: true }); if (a[1] || a[2] || a[3]) push({ date: a[1], text: [a[2], a[3]].filter(Boolean).join(', ') }); }
        } else opt();
        break;
      }
      case 'end': { const env = arg(); if (/^(tabular|tabularx|longtable)/.test(env)) flush(); else flush(); break; }
      case 'hline': case 'toprule': case 'midrule': case 'bottomrule': case 'cline': if (cmd === 'cline') arg(); break;
      case 'vspace': case 'hspace': case 'vskip': case 'hskip': if (body[i] === '*') i++; if (body[i] === '{') arg(); else i = body.slice(i).search(/\s/) + i; break;
      case 'newpage': case 'clearpage': case 'pagebreak': case 'par': case 'medskip': case 'bigskip': case 'smallskip': case 'noindent': case 'centering': case 'raggedright': flush(); break;
      case 'makecvtitle': case 'maketitle': case 'makecvheader': case 'makecvfooter': case 'makeheading': flush(); if (cmd !== 'maketitle' && cmd !== 'makecvtitle') { opt(); if (cmd === 'makecvfooter') args(3); } break;
      case 'setlength': case 'addtolength': args(2); break;
      case 'nocite': case 'bibliographystyle': case 'bibliography': case 'printbibliography': case 'addbibresource': case 'pagestyle': case 'thispagestyle': case 'label': opt(); if (body[i] === '{' || /\s/.test(body[i])) arg(); flush(); break;
      default: para += body.slice(start, i);
    }
  }
  flush();
  // Bring rows split at & into columns.
  for (const l of lines) if (l.text.includes('\t')) { const c = l.text.split('\t').map((x) => x.trim()).filter(Boolean); l.text = c.join('\t'); if (c.length > 1) l.cols = c; }
  // A description under a \cventry: join it to its entry.
  return lines;
}
