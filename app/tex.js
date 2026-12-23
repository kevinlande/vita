// Vita JSON -> a .tex file: the original CV's preamble and commands, in the CV's style
// (cvstyle.js): typeface, size, colour, spacing, references, refereed marks, header and footer,
// and the layout (tex-layout.js redefines the commands for headings above and other dates).

import { PREAMBLE } from './tex-preamble.js?v=2026-12-23.01';
import { layoutTex, sectionTex, sectionDef, nameBlockTex, contactTex, aosTex, datedTex, original, flushList, numList, pronTex } from './tex-layout.js?v=2026-12-23.01';
import { addressLines, pronounsOf } from './details.js?v=2026-12-23.01';
import { toTex, toBlockTex, hasBullets, withDate } from './text.js?v=2026-12-23.01';
import { grouped, visibleSections, isLit, eventsByDate, talkTitle, sortNewestFirst, inlineSep, hlHex, secTitle } from './model.js?v=2026-12-23.01';
import { resolveStyle, metrics, fitHeads, formatPubStyled, refMark, aosSections, showNote, pubNumber, numberWidth, runningOf, slotParts, fieldText, sectionOf, withSection, FONTS, ACCENTS } from './cvstyle.js?v=2026-12-23.01';

// Highlighting (only added when something is lit): rows get a cyan band, references a cyan box.
const HL_MACROS = String.raw`
\usepackage{colortbl}
\definecolor{hl}{rgb}{0.62,0.94,0.94}
\newcommand{\hljob}[2]{\begin{tabularx}{\textwidth}{@{\hspace{0.2in}}p{60pt} X}\rowcolor{hl}#1 & #2 \end{tabularx}

}
\newcommand{\hldateitem}[2]{\begin{tabularx}{\textwidth}{@{}p{42pt} X}\rowcolor{hl}#1 & #2 \end{tabularx}

}
\newcommand{\hltalk}[3]{
\ifvmode\vspace{-.8\baselineskip}\fi % (after a margin heading, still in its paragraph: none)
\begin{tabularx}{\textwidth+6pt}{@{\hspace{0in}} l X}
\rowcolor{hl}\texttt{#1} \hspace{0pt} & #2 \\
\rowcolor{hl}& \vspace{-.6\baselineskip} \begin{innerlist}\item[] #3\end{innerlist}
\end{tabularx}
}
\newcommand{\hlbox}[1]{\colorbox{hl}{\parbox[t]{\dimexpr\linewidth-2\fboxsep\relax}{\hangindent=1em\hangafter=1 #1}}}
`;

const VITABUL = String.raw`\newcommand{\vitabul}[1]{\par\ifnum\parshape>0 {\advance\leftskip 1.1em\noindent\hskip-1.1em\makebox[1.1em][l]{\textbullet}#1\par}\else\noindent\hangindent=1.1em\hangafter=1 \makebox[1.1em][l]{\textbullet}#1\fi}`;
const groupLine = (g) => {
  const m = /^\[(.*)\]\((.*)\)$/.exec(g);
  if (m) return '\\href{' + m[2].replace(/[%#&_]/g, (c) => '\\' + c) + '}{\\textbf{' + toTex(m[1]) + '}}';
  return '\\textbf{' + toTex(g) + '}';
};

function sectionTitle(s, o, citeName) {
  const note = showNote(s, o, citeName);
  return sectionTex(toTex(secTitle(s)), note ? toTex(note).replace(/``\*''/, () => "``$*$''") : '', o);
}

// A one-line list: the entries joined by its separator, each highlighted on its own.
function inlineTex(s, cv) {
  return s.items.map((it) => isLit(it, s.kind, cv.highlight) ? '\\hlbox{' + toTex(it.text) + '}' : toTex(it.text)).join(toTex(inlineSep(s)));
}
function body(s, cv, o) {
  const out = [], m = metrics(o);
  const lit = (it, kind = s.kind) => isLit(it, kind, cv.highlight);
  const groups = grouped(s.items);
  const cmd = (it) => (lit(it) ? '\\hl' : '\\') + (s.dateWidth === 60 ? 'job' : 'dateitem');
  if (s.kind === 'text') return s.items.map((it) => toBlockTex(it.text)).join('\n\n');
  if (s.inline) return inlineTex(s, cv);
  if (s.kind === 'publications' || (s.kind === 'list' && !s.items.some((i) => i.group) && !s.columns)) {
    const bul = s.kind === 'list' && m.bullet !== 'none' ? (m.bullet === 'dash' ? '\\textendash' : '\\textbullet') + '\\ \\ ' : '';
    // (Publications in groups: a heading over each run, each run its own list, as in render.js.)
    const runsOf = s.kind === 'publications' && s.items.some((it) => it.group || it.subgroup) ? grouped(s.items) : [{ group: '', subs: [{ subgroup: '', items: s.items }] }];
    const num = s.kind === 'publications' && m.number !== 'none', n = s.items.length; let k = 0;
    runsOf.forEach((g, gi) => {
      if (g.group) out.push((gi ? '\\vspace{6pt}\n' : '') + groupLine(g.group));
      g.subs.forEach((sg, si) => {
        if (sg.subgroup) out.push((si || gi ? '\\vspace{6pt}\n' : '') + '\\emph{' + toTex(sg.subgroup) + ':}\n');
        out.push(num ? '\\begin{numlist}{' + numberWidth(m, n) + 'pt}' : '\\begin{lonelist}');
        for (const it of sg.items) {
          const t = s.kind === 'publications' ? toTex(formatPubStyled(it, cv.person.citeName, o)) : toBlockTex(it.text);
          out.push((num ? '\\item[' + pubNumber(m, k++, n) + '] ' : '\\item[] ') + bul + (lit(it) ? '\\hlbox{' + t + '}' : t));
        }
        out.push(num ? '\\end{numlist}' : '\\end{lonelist}');
      });
    });
    if (o.heads === 'margin') out.push('\\');
    return out.join('\n');
  }
  if (s.kind === 'talks') {
    if (s.order === 'talk') {
      for (const t of s.items) {
        out.push('\\emph{' + toTex(t.title) + '}\n');
        for (const e of sortNewestFirst(t.events)) {
          const extra = [e.title && e.title !== t.title ? '“' + e.title + '”' : '', e.with ? 'w/ ' + e.with : '', e.format ? e.format.toLowerCase() : ''].filter(Boolean).join(', ');
          out.push((lit(e) ? '\\hldateitem' : '\\dateitem') + '{' + toTex(e.date) + '}{' + toTex(refMark(e.venue + (extra ? ' (' + extra + ')' : ''), e.refereed, o)) + '}');
        }
        out.push('\\vspace{4pt}');
      }
      return out.join('\n');
    }
    out.push('\\begin{talks}');
    for (const { talk, ev } of eventsByDate(s.items)) {
      const title = o.ref === 'word' ? talkTitle(talk, ev) : refMark(talkTitle(talk, ev), ev.refereed, o);
      const venue = o.ref === 'word' ? refMark(ev.venue, ev.refereed, o) : ev.venue;
      // Dates after: one line, as the page writes it.
      if (o.dates === 'after') { out.push((lit(ev) ? '\\hltalk{' : '\\talk{') + toTex(title.replace(/([^.?!”])$/, '$1.') + ' ' + venue + (ev.date ? ', ' + ev.date : '')) + '}\n'); continue; }
      out.push((lit(ev) ? '\\hltalk{' : '\\talk{') + toTex(ev.date) + '}{' + toTex(title) + '}{' + toTex(venue) + '}\n');
    }
    out.push('\\end{talks}');
    return out.join('\n');
  }
  if (s.columns) {
    out.push((o.heads === 'margin' ? '\\vspace{-25pt} ' : '') + '\\begin{multicols}{' + s.columns + '}');
    out.push(s.items.map((it) => toBlockTex(it.text)).join('\n\n'));
    out.push('\\end{multicols}');
    return out.join('\n');
  }
  groups.forEach((g, gi) => {
    // With dates after the entry, a group's or subgroup's name is a line of its own.
    const own = s.kind !== 'list' && o.dates === 'after' ? '\\par' : '';
    if (g.group) out.push((gi ? '\n\\vspace{6pt}\n' : '') + groupLine(g.group) + own + (s.kind === 'list' ?'\n\\vspace{6pt}\n' : ''));
    g.subs.forEach((sg, si) => {
      // As on the page: with dates on the left, a subgroup whose first entry has no date sits in
      // its date column; otherwise it's a line of its own. A label in the date column ("Affiliations:")
      // is a line of its own unless dates are on the left.
      const first = sg.items[0], inCol = s.kind !== 'list' && o.dates === 'left' && first && !first.date;
      if (sg.subgroup && !inCol) out.push((si ? '\\vspace{6pt}\n' : '') + '\\emph{' + toTex(sg.subgroup) + ':}' + own + '\n');
      sg.items.forEach((it, k) => {
        if (s.kind === 'list') { out.push((lit(it) ? '\\hlbox{' + toBlockTex(it.text) + '}' : toBlockTex(it.text)) + '\n'); return; }
        const label = !!it.date && !/\d/.test(it.date) && o.dates !== 'left';
        if (label) out.push('\\textit{' + toTex(it.date.replace(/\*/g, '')) + '}' + (o.dates === 'after' ? '\\par' : '') + '\n');
        const date = sg.subgroup && inCol && k === 0 ? '\\emph{' + toTex(sg.subgroup) + '}:' : label ? '' : toTex(it.date);
        // (Dates after an entry with bullets: the date before them, and its last paragraph ended here.)
        if (o.dates === 'after' && hasBullets(it.text)) { out.push(cmd(it) + '{}{' + toBlockTex(withDate(it.text, date ? it.date : '')) + '\\par}'); return; }
        out.push(cmd(it) + '{' + date + '}{' + toBlockTex(it.text) + '}');
      });
    });
  });
  return out.join('\n');
}

const r2 = (x) => Math.round(x * 100) / 100;
// Your own header and footer with fancyhdr: each slot's text and fields (\\thepage, the last
// page's number), the rules, and a first page without the header.
function runningTex(cv, o, run, m) {
  const size = m.run, font = '\\fontsize{' + size + '}{' + r2(size * 1.2) + '}\\selectfont ';
  const slot = (t) => slotParts(t).map((x) => typeof x === 'string' ? toTex(x) : x.f === 'page' ? '\\thepage' : x.f === 'pages' ? '\\pageref*{LastPage}' : x.f === 'updated' ? '\\today' : toTex(fieldText(x.f, cv, ''))).join('');
  const out = [];
  for (const [cmd, slots] of [['fancyhead', run.head], ['fancyfoot', run.foot]]) {
    for (const k of ['l', 'c', 'r']) if (slots[k]) out.push('\\' + cmd + '[' + k.toUpperCase() + ']{' + font + slot(slots[k]) + '}');
  }
  out.push('\\renewcommand{\\headrulewidth}{' + (run.headRule ? '0.4pt' : '0pt') + '}', '\\renewcommand{\\footrulewidth}{' + (run.footRule ? '0.4pt' : '0pt') + '}');
  if (!run.firstHead) {
    out.push('\\fancypagestyle{vitafirst}{\\fancyhf{}' + ['l', 'c', 'r'].filter((k) => run.foot[k]).map((k) => '\\fancyfoot[' + k.toUpperCase() + ']{' + font + slot(run.foot[k]) + '}').join('') +
      '\\renewcommand{\\headrulewidth}{0pt}\\renewcommand{\\footrulewidth}{' + (run.footRule ? '0.4pt' : '0pt') + '}}');
  }
  return out.join('\n');
}

export function toTexFile(cv) {
  const o = resolveStyle(cv.style);
  const p = cv.person;
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  let pre = PREAMBLE.replace('{{fontSize}}', String(o.fontSize)).replace('{{paper}}', o.paper === 'a4' ? 'a4' : 'letter')
    .replace('{{surname}}', toTex(surname));
  // The page and its columns, from metrics() (the numbers the page and Word use).
  const m = fitHeads(metrics(o), cv, o), mg = m.margins, above = o.heads !== 'margin';
  pre = pre.replace('marginparwidth=1.2in,', 'marginparwidth=' + m.head.width + 'pt,').replace('marginparsep=.05in,', 'marginparsep=' + m.head.gap + 'pt,')
    .replace('margin=1in,               % 1 inch margins', 'top=' + mg.top + 'pt, bottom=' + mg.bottom + 'pt, left=' + mg.left + 'pt, right=' + mg.right + 'pt,')
    .replace(/p\{42pt\}/g, 'p{' + m.date.width + 'pt}').replace(/p\{60pt\}/g, 'p{' + m.date.wide + 'pt}');
  const FOOT = /\\fancyfoot\[FR\][^]*?\\hfill \\,\}\}/;
  if (o.footer === 'num') pre = pre.replace(FOOT, () => '\\fancyfoot[C]{\\thepage}');
  else if (o.footer === 'none') pre = pre.replace(FOOT, '');
  const run = runningOf(o);
  if (run) pre = pre.replace(FOOT, () => runningTex(cv, o, run, m)).replace('\\fancyfootoffset{', '\\fancyhfoffset[L]{')
    .replace('includemp]{geometry}', () => 'headheight=' + r2(m.run * 1.2) + 'pt, headsep=' + r2(Math.max(2, mg.top - m.header - m.run * 1.2)) + 'pt, footskip=' + r2(Math.max(m.run * 1.2, mg.bottom - m.footer)) + 'pt,\n            includemp]{geometry}');
  const extra = [];
  if (FONTS[o.font].tex) extra.push(FONTS[o.font].tex);
  // Line spacing: LaTeX's single spacing is about the page's 1.22.
  if (Math.abs(m.line - 1.22) > 0.001) extra.push('\\linespread{' + Math.round(m.line / 1.22 * 1000) / 1000 + '}');
  if (o.accent !== 'none') {
    extra.push('\\definecolor{accent}{HTML}{' + ACCENTS[o.accent] + '}', '\\hypersetup{allcolors=accent}');
    if (!above) extra.push('\\let\\oldsection\\section', '\\renewcommand{\\section}[2]{\\oldsection{\\color{accent}#1}{#2}}');
  }
  // Headings above: no margin column.
  if (above) pre = pre.replace(/marginparwidth=[\d.]+pt,/, 'marginparwidth=0pt,').replace(/marginparsep=[\d.]+pt,/, 'marginparsep=0pt,').replace(/,(\s*)includemp\]/, ']');
  // The ORCID iD icon (orcidlink, TeX Live 2021 and later; without it, no icon).
  if (p.orcid) extra.push('\\IfFileExists{orcidlink.sty}{\\usepackage{orcidlink}}{\\providecommand{\\orcidlink}[1]{ORCID:}}');
  // A bullet under an entry: a paragraph with a hanging indent (by \leftskip in a list, whose
  // \parshape would override \hangindent; not grouped otherwise, as a table cell can't end after a \par).
  if (visibleSections(cv).some((s) => !s.inline && ['entries', 'list', 'text'].includes(s.kind) && s.items.some((it) => hasBullets(it.text)))) extra.push(VITABUL);
  if (m.number !== 'none') extra.push(numList(o, m, cv.highlight && cv.highlight.on));
  if (extra.length) pre += '\n' + extra.join('\n') + '\n';
  const anyLit = cv.highlight && cv.highlight.on;
  // Sections with their own date placement or heading style.
  const sos = visibleSections(cv).map((s) => withSection(o, s.id)).filter((x) => x !== o);
  const hlMacros = HL_MACROS.replace(/p\{42pt\}/g, 'p{' + m.date.width + 'pt}').replace(/p\{60pt\}/g, 'p{' + m.date.wide + 'pt}');
  const lines = [pre + (anyLit ? hlMacros.replace('\\definecolor{hl}{rgb}{0.62,0.94,0.94}', '\\definecolor{hl}{HTML}{' + hlHex(cv.highlight) + '}') : '') +
    (original(o) && o.header === 'split' && o.aos !== 'top' && !m.entryGap && !m.hd.own && !m.hangSet && !Object.keys(o.sections).length ? (o.indent === 'flush' ? flushList(m) : '') : layoutTex(o, m, anyLit, sos)), '\\begin{document}', '',
    ...(run && !run.firstHead ? ['\\thispagestyle{vitafirst}'] : [])];
  if (o.header !== 'split') lines.push(...nameBlockTex(cv, o, m), '{\\raggedright', '');
  else {
    const nm = toTex(p.name).replace(/\. /g, '.\\ ');
    lines.push('\\makeheading[' + (m.name.title ? '\\emph{' + toTex(m.name.title).replace(/\]/g, '{]}') + '} $|$ ' : '') + '\\today]{' + (m.name.own ? '{\\fontsize{' + r2(o.fontSize * m.name.size) + '}{' + r2(o.fontSize * m.name.size * 1.2) + '}\\selectfont ' + nm + '}' : nm) + (pronounsOf(p, m.name) ? pronTex(pronounsOf(p, m.name), o) : '') + '}', '');
  }
  // Contact: the details the style shows, in its order; the address if shown.
  const right = contactTex(p, m), addr = addressLines(p, m.name);
  const n = Math.max(addr.length, right.length);
  if (o.header === 'split') lines.push(sectionTex('Contact Information', '', o),
    '\\newlength{\\rcollength}\\setlength{\\rcollength}{2.35in}%',
    '\\begin{tabular}[t]{@{}p{\\textwidth-\\rcollength}p{\\rcollength}}');
  if (o.header === 'split') for (let i = 0; i < n; i++) lines.push('\t' + toTex(addr[i] || '') + ' & ' + (right[i] || '') + (i < n - 1 ? ' \\\\' : ''));
  if (o.header === 'split') lines.push('\\end{tabular}', '', '{\\raggedright', '');
  const top = aosSections(cv, o);
  // AOS and AOC under the header, as on the page.
  if (top.aos || top.aoc) lines.push(...aosTex(top.lines.map(([l, s]) => [l, s.kind === 'list' ? inlineTex(s, cv) : s.items.map((it) => toTex(it.text)).join(' ')])));
  for (const s of visibleSections(cv)) {
    if (!s.items.length || (top.aos && s.id === top.aos.id) || (top.aoc && s.id === top.aoc.id)) continue;
    // The section's own changes: a new page, the space before it; its date column and the
    // space between its entries redefine the commands for it alone (in a group).
    const sx = sectionOf(o, s.id);
    if (sx.newPage) lines.push('\\clearpage');
    if (sx.sectionGap != null && sx.sectionGap !== m.sectionGap) lines.push('\\vspace{' + r2(sx.sectionGap - m.sectionGap) + 'pt}');
    // Its own date placement and heading style (withSection): the commands for it, in the group too.
    const so = withSection(o, s.id), own = so !== o;
    const local = own || (sx.dateW != null && o.dates === 'left') || sx.entryGap != null ? datedTex(so, m, anyLit, { dateW: so.dates === 'left' ? sx.dateW : null, entryGap: sx.entryGap, section: own }) : null;
    if (so.heads !== o.heads) local.unshift(sectionDef(so, { ...m, hd: metrics(so).hd }));
    const group = (x) => local ? '\\begingroup' + local.map((l) => l + '%\n').join('') + x + '\n\\endgroup' : x;
    // Colour-bar headings: the entries are indented past the bar. A section's own placement
    // takes in its heading too; otherwise the group is the entries'.
    const b = own ? body(s, cv, so) : group(body(s, cv, so));
    const sec = [sectionTitle(s, so, p.citeName), ...(so.heads === 'bar' ? ['\\begin{barbody}', b, '\\end{barbody}'] : [b])];
    lines.push(own ? group(sec.join('\n')) : sec.join('\n'), '');
  }
  lines.push('}', '\\end{document}', '');
  // initials: "K.J. Lande" style spacing after abbreviations inside names
  // A space after an initial ("A. Moreno") isn't a sentence's end; comment lines are left as written.
  return lines.join('\n').split('\n').map((l) => l.startsWith('%') ? l : l.replace(/\b([A-Z])\. (?=[A-Z][a-z])/g, '$1.\\ ')).join('\n');
}
