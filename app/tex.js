// Vita JSON -> a .tex file in the original CV's style (same preamble and commands).

import { PREAMBLE } from './tex-preamble.js?v=2026-12-04.04';
import { toTex } from './text.js?v=2026-12-04.04';
import { grouped, formatPub, visibleSections, isLit, eventsByDate, talkTitle, sortNewestFirst } from './model.js?v=2026-12-04.04';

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

function sectionTitle(s) {
  let t = toTex(s.title);
  if (s.note) t += ' \\\\ (' + toTex(s.note).replace(/``\*''/, () => "``$*$''") + ')';
  return '\\section{' + t + '}';
}

function body(s, cv) {
  const out = [];
  const lit = (it, kind = s.kind) => isLit(it, kind, cv.highlight);
  const groups = grouped(s.items);
  const cmd = (it) => (lit(it) ? '\\hl' : '\\') + (s.dateWidth === 60 ? 'job' : 'dateitem');
  if (s.kind === 'text') return s.items.map((it) => toTex(it.text)).join('\n\n');
  if (s.kind === 'publications' || (s.kind === 'list' && !s.items.some((i) => i.group) && !s.columns)) {
    out.push('\\begin{lonelist}');
    for (const it of s.items) {
      const t = toTex(s.kind === 'publications' ? formatPub(it, cv.person.citeName) : it.text);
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
          out.push((lit(e) ? '\\hldateitem' : '\\dateitem') + '{' + toTex(e.date) + '}{' + (e.refereed ? '*' : '') + toTex(e.venue) + (extra ? ' (' + toTex(extra) + ')' : '') + '}');
        }
        out.push('\\vspace{4pt}');
      }
      return out.join('\n');
    }
    out.push('\\begin{talks}');
    for (const { talk, ev } of eventsByDate(s.items)) out.push((lit(ev) ? '\\hltalk{' : '\\talk{') + toTex(ev.date) + '}{' + (ev.refereed ? '*' : '') + toTex(talkTitle(talk, ev)) + '}{' + toTex(ev.venue) + '}\n');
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
  const st = cv.style || {};
  const p = cv.person;
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const pre = PREAMBLE.replace('{{fontSize}}', String(st.fontSize || 10)).replace('{{paper}}', st.paper === 'a4' ? 'a4' : 'letter')
    .replace('{{surname}}', toTex(surname));
  const anyLit = cv.highlight && cv.highlight.on;
  const lines = [pre + (anyLit ? HL_MACROS : ''), '\\begin{document}', '',
    '\\makeheading[\\emph{Curriculum Vitae} $|$ \\today]{' + toTex(p.name).replace(/\. /g, '.\\ ') + '}', ''];
  // Contact
  const right = [];
  if (p.email) right.push('\\textit{E-mail:} \\email{' + toTex(p.email) + '}');
  if (p.website) right.push('\\textit{Website:} \\href{' + p.website + '}{' + toTex(p.website) + '}');
  const n = Math.max(p.address.length, right.length);
  lines.push('\\section{Contact Information}',
    '\\newlength{\\rcollength}\\setlength{\\rcollength}{2.35in}%',
    '\\begin{tabular}[t]{@{}p{\\textwidth-\\rcollength}p{\\rcollength}}');
  for (let i = 0; i < n; i++) lines.push('\t' + toTex(p.address[i] || '') + ' & ' + (right[i] || '') + (i < n - 1 ? ' \\\\' : ''));
  lines.push('\\end{tabular}', '', '{\\raggedright', '');
  for (const s of visibleSections(cv)) {
    if (!s.items.length) continue;
    lines.push(sectionTitle(s), body(s, cv), '');
  }
  lines.push('}', '\\end{document}', '');
  // initials: "K.J. Lande" style spacing after abbreviations inside names
  return lines.join('\n').replace(/\b([A-Z])\. (?=[A-Z][a-z])/g, '$1.\\ ');
}
