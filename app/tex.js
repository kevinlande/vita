// Vita JSON -> a .tex file in the original CV's layout (same preamble and commands). Of the
// style (cvstyle.js) it follows the typeface, size, colour, references, refereed marks,
// AOS/AOC lines and footer; headings stay in the margin and dates on the left.

import { PREAMBLE } from './tex-preamble.js?v=2026-12-05.10';
import { toTex } from './text.js?v=2026-12-05.10';
import { grouped, visibleSections, isLit, eventsByDate, talkTitle, sortNewestFirst, inlineSep, hlHex } from './model.js?v=2026-12-05.10';
import { resolveStyle, metrics, formatPubStyled, refMark, aosSections, showNote, FONTS, ACCENTS } from './cvstyle.js?v=2026-12-05.10';

// Highlighting (only added when something is lit): rows get a cyan band, references a cyan box.
const HL_MACROS = String.raw`
\usepackage{colortbl}
\definecolor{hl}{rgb}{0.62,0.94,0.94}
\newcommand{\hljob}[2]{\begin{tabularx}{\textwidth}{@{\hspace{0.2in}}p{60pt} X}\rowcolor{hl}#1 & #2 \end{tabularx}

}
\newcommand{\hldateitem}[2]{\begin{tabularx}{\textwidth}{@{}p{42pt} X}\rowcolor{hl}#1 & #2 \end{tabularx}

}
\newcommand{\hltalk}[3]{
\vspace{-.8\baselineskip}
\begin{tabularx}{\textwidth+6pt}{@{\hspace{0in}} l X}
\rowcolor{hl}\texttt{#1} \hspace{0pt} & #2 \\
\rowcolor{hl}& \vspace{-.6\baselineskip} \begin{innerlist}\item[] #3\end{innerlist}
\end{tabularx}
}
\newcommand{\hlbox}[1]{\colorbox{hl}{\parbox[t]{\dimexpr\linewidth-2\fboxsep\relax}{\hangindent=1em\hangafter=1 #1}}}
`;

const groupLine = (g) => {
  const m = /^\[(.*)\]\((.*)\)$/.exec(g);
  if (m) return '\\href{' + m[2].replace(/[%#&_]/g, (c) => '\\' + c) + '}{\\textbf{' + toTex(m[1]) + '}}';
  return '\\textbf{' + toTex(g) + '}';
};

function sectionTitle(s, o) {
  let t = toTex(s.title);
  const note = showNote(s, o);
  if (note) t += ' \\\\ (' + toTex(note).replace(/``\*''/, () => "``$*$''") + ')';
  return '\\section{' + t + '}';
}

// A one-line list: the entries joined by its separator, each highlighted on its own.
function inlineTex(s, cv) {
  return s.items.map((it) => isLit(it, s.kind, cv.highlight) ? '\\hlbox{' + toTex(it.text) + '}' : toTex(it.text)).join(toTex(inlineSep(s)));
}
function body(s, cv, o) {
  const out = [];
  const lit = (it, kind = s.kind) => isLit(it, kind, cv.highlight);
  const groups = grouped(s.items);
  const cmd = (it) => (lit(it) ? '\\hl' : '\\') + (s.dateWidth === 60 ? 'job' : 'dateitem');
  if (s.kind === 'text') return s.items.map((it) => toTex(it.text)).join('\n\n');
  if (s.inline) return inlineTex(s, cv);
  if (s.kind === 'publications' || (s.kind === 'list' && !s.items.some((i) => i.group) && !s.columns)) {
    out.push('\\begin{lonelist}');
    for (const it of s.items) {
      const t = toTex(s.kind === 'publications' ? formatPubStyled(it, cv.person.citeName, o) : it.text);
      out.push('\\item[] ' + (lit(it) ? '\\hlbox{' + t + '}' : t));
    }
    out.push('\\end{lonelist}', '\\');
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
      out.push((lit(ev) ? '\\hltalk{' : '\\talk{') + toTex(ev.date) + '}{' + toTex(title) + '}{' + toTex(venue) + '}\n');
    }
    out.push('\\end{talks}');
    return out.join('\n');
  }
  if (s.columns) {
    out.push('\\vspace{-25pt} \\begin{multicols}{' + s.columns + '}');
    out.push(s.items.map((it) => toTex(it.text)).join('\n\n'));
    out.push('\\end{multicols}');
    return out.join('\n');
  }
  groups.forEach((g, gi) => {
    if (g.group) out.push((gi ? '\n\\vspace{6pt}\n' : '') + groupLine(g.group) + (s.kind === 'list' ?'\n\\vspace{6pt}\n' : ''));
    g.subs.forEach((sg, si) => {
      if (sg.subgroup) out.push((si ? '\\vspace{6pt}\n' : '') + '\\emph{' + toTex(sg.subgroup) + ':}\n');
      for (const it of sg.items) {
        if (s.kind === 'list') out.push((lit(it) ? '\\hlbox{' + toTex(it.text) + '}' : toTex(it.text)) + '\n');
        else out.push(cmd(it) + '{' + toTex(it.date) + '}{' + toTex(it.text) + '}');
      }
    });
  });
  return out.join('\n');
}

export function toTexFile(cv) {
  const o = resolveStyle(cv.style);
  const p = cv.person;
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  let pre = PREAMBLE.replace('{{fontSize}}', String(o.fontSize)).replace('{{paper}}', o.paper === 'a4' ? 'a4' : 'letter')
    .replace('{{surname}}', toTex(surname));
  // The page and its columns, from metrics() (the numbers the page and Word use). The .tex always
  // has the margin layout, so its date column is the margin layout's.
  const m = metrics(o, 'margin'), mg = m.margins;
  pre = pre.replace('marginparwidth=1.2in,', 'marginparwidth=' + m.head.width + 'pt,').replace('marginparsep=.05in,', 'marginparsep=' + m.head.gap + 'pt,')
    .replace('margin=1in,               % 1 inch margins', 'top=' + mg.top + 'pt, bottom=' + mg.bottom + 'pt, left=' + mg.left + 'pt, right=' + mg.right + 'pt,')
    .replace(/p\{42pt\}/g, 'p{' + m.date.width + 'pt}').replace(/p\{60pt\}/g, 'p{' + m.date.wide + 'pt}');
  const FOOT = /\\fancyfoot\[FR\][^]*?\\hfill \\,\}\}/;
  if (o.footer === 'num') pre = pre.replace(FOOT, () => '\\fancyfoot[C]{\\thepage}');
  else if (o.footer === 'none') pre = pre.replace(FOOT, '');
  const extra = [];
  if (FONTS[o.font].tex) extra.push(FONTS[o.font].tex);
  // Line spacing: LaTeX's single spacing is about the page's 1.22.
  if (Math.abs(m.line - 1.22) > 0.001) extra.push('\\linespread{' + Math.round(m.line / 1.22 * 1000) / 1000 + '}');
  if (o.accent !== 'none') {
    extra.push('\\definecolor{accent}{HTML}{' + ACCENTS[o.accent] + '}', '\\hypersetup{allcolors=accent}',
      '\\let\\oldsection\\section', '\\renewcommand{\\section}[2]{\\oldsection{\\color{accent}#1}{#2}}');
  }
  // The ORCID iD icon (orcidlink, TeX Live 2021 and later; without it, no icon).
  if (p.orcid) extra.push('\\IfFileExists{orcidlink.sty}{\\usepackage{orcidlink}}{\\providecommand{\\orcidlink}[1]{ORCID:}}');
  if (extra.length) pre += '\n' + extra.join('\n') + '\n';
  const anyLit = cv.highlight && cv.highlight.on;
  const hlMacros = HL_MACROS.replace(/p\{42pt\}/g, 'p{' + m.date.width + 'pt}').replace(/p\{60pt\}/g, 'p{' + m.date.wide + 'pt}');
  const lines = [pre + (anyLit ? hlMacros.replace('\\definecolor{hl}{rgb}{0.62,0.94,0.94}', '\\definecolor{hl}{HTML}{' + hlHex(cv.highlight) + '}') : ''), '\\begin{document}', '',
    '\\makeheading[\\emph{Curriculum Vitae} $|$ \\today]{' + toTex(p.name).replace(/\. /g, '.\\ ') + '}', ''];
  // Contact
  const right = [];
  if (p.email) right.push('\\textit{E-mail:} \\email{' + toTex(p.email) + '}');
  if (p.website) right.push('\\textit{Website:} \\href{' + p.website + '}{' + toTex(p.website) + '}');
  if (p.orcid) right.push('\\orcidlink{' + p.orcid + '}\\,\\href{https://orcid.org/' + p.orcid + '}{' + p.orcid + '}');
  const n = Math.max(p.address.length, right.length);
  lines.push('\\section{Contact Information}',
    '\\newlength{\\rcollength}\\setlength{\\rcollength}{2.35in}%',
    '\\begin{tabular}[t]{@{}p{\\textwidth-\\rcollength}p{\\rcollength}}');
  for (let i = 0; i < n; i++) lines.push('\t' + toTex(p.address[i] || '') + ' & ' + (right[i] || '') + (i < n - 1 ? ' \\\\' : ''));
  lines.push('\\end{tabular}', '', '{\\raggedright', '');
  const top = aosSections(cv, o);
  if (top.aos || top.aoc) {
    lines.push('\\section{Areas}');
    for (const [l, s] of [['AOS', top.aos], ['AOC', top.aoc]]) if (s) lines.push('\\dateitem{\\textbf{' + l + '}}{' + (s.kind === 'list' ? inlineTex(s, cv) : s.items.map((it) => toTex(it.text)).join(' ')) + '}');
    lines.push('');
  }
  for (const s of visibleSections(cv)) {
    if (!s.items.length || (top.aos && s.id === top.aos.id) || (top.aoc && s.id === top.aoc.id)) continue;
    lines.push(sectionTitle(s, o), body(s, cv, o), '');
  }
  lines.push('}', '\\end{document}', '');
  // initials: "K.J. Lande" style spacing after abbreviations inside names
  // A space after an initial ("A. Moreno") isn't a sentence's end; comment lines are left as written.
  return lines.join('\n').split('\n').map((l) => l.startsWith('%') ? l : l.replace(/\b([A-Z])\. (?=[A-Z][a-z])/g, '$1.\\ ')).join('\n');
}
