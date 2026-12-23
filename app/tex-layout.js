// The .tex for the layouts besides the original (headings in the margin, dates on the left):
// headings above their entries (ruled, centred capitals, colour bar, small bold), dates flush
// right or after the entry, and the centred or large-name header. tex.js adds these to the
// original preamble, redefining its commands (\section, \dateitem, \job, \talk, the lists), so
// the body is written the same way for every layout. Sizes come from metrics(), as on the page.

import { linksOf, addressesOf, pronounsOf } from './details.js?v=2026-12-23.03';
import { toTex } from './text.js?v=2026-12-23.03';
import { ACCENTS, metrics } from './cvstyle.js?v=2026-12-23.03';

const r2 = (x) => Math.round(x * 100) / 100;
// Measures of the page's CSS (style.css), in inches: the colour bar's column and its gap.
const BAR = 0.95, BARGAP = 0.14;

// Type at a multiple of the CV's size, with the page's line height.
const at = (o, m, k) => '\\fontsize{' + r2(o.fontSize * k) + '}{' + r2(o.fontSize * k * m.line) + '}\\selectfont';

// Your own heading's title (#1): its size, weight, capitals and letter spacing, in the accent.
function ownHead(o, m, caps = true) {
  const H = m.hd;
  // \\lsstyle (its amount set where microtype is loaded), as \\textls can't take a line break.
  return '{' + at(o, m, H.size) + (H.weight === 'bold' ? '\\bfseries' : '\\mdseries') + (H.caps === 'small' ? '\\scshape' : '') + (H.spacing ? '\\lsstyle' : '') +
    '\\color{vitaac}' + (H.caps === 'all' && caps ? '\\MakeUppercase{#1}' : '#1') + '}';
}

// Is this the original layout (nothing to add)?
export const original = (o) => o.heads === 'margin' && o.dates === 'left';
// Headings in the margin, flush (Margin's v2): publications and plain lists start at the main column,
// the rest of each at the hanging indent (1em unless set), instead of indented as a LaTeX list.
// Numbered publications: the number in its own column (#1 wide), the text hanging after it. In the margin
// layout a list, as lonelist is there; with headings above, paragraphs with a left skip.
export const numList = (o, m, anyLit) => o.heads === 'margin'
  ? '\\newenvironment{numlist}[1]{\\vspace{-\\baselineskip}\\begin{list}{}{\\setlength{\\leftmargin}{' + (o.indent === 'flush' ? '#1' : '\\dimexpr\\leftmargini+#1\\relax') + '}\\setlength{\\itemindent}{0pt}\\setlength{\\labelwidth}{#1}\\setlength{\\labelsep}{0pt}\\setlength{\\partopsep}{0pt}\\setlength{\\topsep}{0pt}\\renewcommand{\\makelabel}[1]{##1\\hfil}}}{\\end{list}\\vspace{-.6\\baselineskip}}'
  : '\\newenvironment{numlist}[1]{\\par\\begingroup\\advance\\leftskip #1\\relax\\setlength{\\parindent}{0pt}\\setlength{\\parskip}{' + m.groupGap + 'pt}' +
    (anyLit ? '\\renewcommand{\\hlbox}[1]{\\colorbox{hl}{\\parbox[t]{\\dimexpr\\vitaw-#1-2\\fboxsep\\relax}{##1}}}' : '') +
    '\\renewcommand{\\item}[1][]{\\par\\noindent\\hskip-#1\\makebox[#1][l]{##1}\\ignorespaces}}{\\par\\endgroup}';
export const flushList = (m) => { const hg = m.hangSet ? m.hang + 'pt' : '1em'; return '\\renewenvironment{lonelist}[1][]{\\vspace{-\\baselineskip}\\begin{list}{}{\\setlength{\\leftmargin}{' + hg + '}\\setlength{\\itemindent}{-' + hg + '}\\setlength{\\labelwidth}{0pt}\\setlength{\\labelsep}{0pt}\\setlength{\\partopsep}{0pt}\\setlength{\\topsep}{0pt}}}{\\end{list}\\vspace{-.6\\baselineskip}}'; };

// The body is \\raggedright (no left indent); headings and the name block come before it.
// The preamble's additions for this layout (after the original preamble and any highlight macros).
// sos: each section's own style (withSection), for what a section's own placement needs.
export function layoutTex(o, m, anyLit, sos = []) {
  const out = [], all = [o, ...sos], uses = (h) => all.some((x) => x.heads === h);
  const above = o.heads !== 'margin';
  out.push('\\definecolor{vitaac}{HTML}{' + ACCENTS[o.accent] + '}');
  // \\vitaw: the width of a section's entries; past a colour bar it's narrower (barbody).
  out.push('\\newlength{\\vitaw}\\setlength{\\vitaw}{\\textwidth}');
  if (uses('bar')) out.push('\\newenvironment{barbody}{\\par\\advance\\leftskip ' + (BAR + BARGAP) + 'in\\addtolength{\\vitaw}{-' + (BAR + BARGAP) + 'in}}{\\par}');
  const H = m.hd;
  if (uses('caps') || uses('run') || (H.own && H.spacing)) out.push('\\usepackage[protrusion=false,expansion=false,tracking=true' + (H.own && H.spacing ? ',letterspace=' + Math.round(H.spacing * 1000) : '') + ']{microtype}');
  if (above) {
    out.push(sectionDef(o, m));
    // Publications and plain lists: a hanging indent, the gap between references.
    const hang = m.hangSet ? m.hang + 'pt' : '.3in';
    out.push('\\renewenvironment{lonelist}{\\par\\begingroup\\advance\\leftskip ' + hang + '\\setlength{\\parindent}{-' + hang + '}\\setlength{\\parskip}{' + m.groupGap + 'pt}\\renewcommand{\\item}[1][]{\\par}}{\\par\\endgroup}');
  }
  else {
    // In the margin: your own heading, and your own hanging indent (the first line stays where it is).
    if (H.own) out.push('\\renewcommand{\\section}[2]{\\pagebreak[3]\\vspace{1\\baselineskip}\\phantomsection\\addcontentsline{toc}{section}{#1}\\hspace{0in}\\marginpar{\\raggedright ' + ownHead(o, m, false) + '}#2}');
    if (o.indent === 'flush') out.push(flushList(m));
    else if (m.hangSet) out.push('\\renewenvironment{lonelist}[1][]{\\vspace{-\\baselineskip}\\begin{list}{}{\\setlength{\\leftmargin}{\\dimexpr\\leftmargini+' + m.hang + 'pt\\relax}\\setlength{\\itemindent}{-' + m.hang + 'pt}\\setlength{\\partopsep}{0pt}\\setlength{\\topsep}{0pt}}}{\\end{list}\\vspace{-.6\\baselineskip}}');
  }
  // A highlighted reference or line: as wide as the entries.
  if (anyLit && above) out.push('\\renewcommand{\\hlbox}[1]{\\colorbox{hl}{\\parbox[t]{\\dimexpr\\vitaw-2\\fboxsep\\relax}{\\hangindent=1em\\hangafter=1 #1}}}');
  if (!original(o)) {
    if (anyLit) out.push('\\providecommand{\\hldateitem}{}\\providecommand{\\hljob}{}\\providecommand{\\hltalk}{}');
    // A section back to the original's dates (datedTex, over.section) takes its talks back too.
    if (sos.some(original)) out.push('\\let\\vitaotalk\\talk\\let\\vitaotalks\\talks\\let\\endvitaotalks\\endtalks' + (anyLit ? '\\let\\vitaohltalk\\hltalk' : ''));
    out.push(...datedTex(o, m, anyLit), '\\renewenvironment{talks}{}{}');
  } else if (m.entryGap) out.push(...datedTex(o, m, anyLit));
  return '\n' + out.join('\n') + '\n';
}

// \\section{title}{note} for headings above (out of the hanging indent the body uses), in the
// style's heading style; for one section's own (tex.js), with that style's heading look.
export function sectionDef(o, m) {
  const H = m.hd;
  const gap = '\\par\\pagebreak[3]\\vspace{' + m.sectionGap + 'pt}';
  const note = (k) => '\\ifx\\relax#2\\relax\\else\\ {' + at(o, m, k) + '\\mdseries\\upshape #2}\\fi';
  const sec = {
    ruled: '{\\setlength{\\leftskip}{0pt}\\noindent{' + at(o, m, 1.08) + '\\bfseries\\color{vitaac}#1}' + note(0.9) + '\\par\\nopagebreak\\vspace{1pt}{\\color{vitaac}\\hrule height 0.75pt}\\nopagebreak\\vspace{4pt}}',
    caps: '{\\setlength{\\leftskip}{0pt}\\centering{' + at(o, m, 0.92) + '\\color{vitaac}\\textls[140]{\\MakeUppercase{#1}}}' + note(0.9) + '\\par\\nopagebreak\\vspace{6pt}}',
    bar: '{\\setlength{\\leftskip}{0pt}\\noindent\\makebox[' + BAR + 'in][l]{\\color{vitaac}\\rule[.3em]{' + BAR + 'in}{.3em}}\\hspace{' + BARGAP + 'in}{' + at(o, m, 1.15) + '\\color{vitaac}#1}' +
      '\\ifx\\relax#2\\relax\\else\\\\\\hspace*{' + (BAR + BARGAP) + 'in}{' + at(o, m, 0.9) + '\\color{vitaac}#2}\\fi\\par\\nopagebreak\\vspace{4pt}}',
    run: '{\\setlength{\\leftskip}{0pt}\\noindent{' + at(o, m, 0.92) + '\\bfseries\\color{vitaac}\\textls[50]{\\MakeUppercase{#1}}}' + note(0.9) + '\\par\\nopagebreak\\vspace{2pt}}',
  }[o.heads];
  // Your own headings: the title as you set it; above the entries, its alignment, rule and space after.
  const mine = !H.own ? sec : o.heads === 'bar'
    ? sec.replace('{' + at(o, m, 1.15) + '\\color{vitaac}#1}', () => ownHead(o, m)).replace(/\\vspace\{4pt\}\}$/, '\\vspace{' + H.after + 'pt}}')
    : '{\\setlength{\\leftskip}{0pt}' + (H.align === 'center' ? '\\centering' : '\\noindent') + ownHead(o, m) + note(0.9) + '\\par\\nopagebreak' +
      (H.rule ? '\\vspace{1pt}{\\color{vitaac}\\hrule height 0.75pt}\\nopagebreak' : '') + '\\vspace{' + H.after + 'pt}}';
  return '\\renewcommand{\\section}[2]{' + gap + mine + '}';
}

// The commands for dated entries: the date column (left), flush right, or after the entry.
// Colour-bar headings put left dates in the bar's column, as the page does. over: one
// section's own date column (pt) and gap between entries (pt), for tex.js to use in a group;
// over.section: o is the section's own placement (withSection), not the CV's.
export function datedTex(o, m, anyLit, over = {}) {
  const bar = o.heads === 'bar', dw = over.dateW ?? m.date.width, egv = over.entryGap ?? m.entryGap;
  const W = bar && over.dateW == null ? BAR + 'in' : dw + 'pt', G = bar ? BARGAP + 'in' : m.date.gap + 'pt';
  const pull = bar ? '@{\\hspace{-' + (BAR + BARGAP) + 'in}}' : '@{}';
  const dc = (x) => bar ? '\\textcolor{vitaac}{' + x + '}' : x;
  const eg = egv ? '\\vspace{' + egv + 'pt}' : '';
  const tg = r2(Math.max(0, m.groupGap - 2));
  const row = (hl) => hl ? '\\rowcolor{hl}' : '';
  const defs = (hl) => {
    const p = hl ? 'hl' : '';
    // The original layout keeps its own commands, with this column and gap.
    if (original(o)) return [
      '\\renewcommand{\\' + p + 'dateitem}[2]{\\begin{tabularx}{\\textwidth}{@{}p{' + dw + 'pt} X}' + row(hl) + '#1 & #2 \\end{tabularx}\\par' + eg + '}',
      '\\renewcommand{\\' + p + 'job}[2]{\\begin{tabularx}{\\textwidth}{@{\\hspace{0.2in}}p{' + m.date.wide + 'pt} X}' + row(hl) + '#1 & #2 \\end{tabularx}\\par' + eg + '}',
    ];
    if (o.dates === 'right') return [
      '\\renewcommand{\\' + p + 'dateitem}[2]{\\begin{tabularx}{\\vitaw}{@{}X@{\\hspace{.25in}}r@{}}' + row(hl) + '#2 & #1\\end{tabularx}\\par' + eg + '}',
      '\\renewcommand{\\' + p + 'job}[2]{\\' + p + 'dateitem{#1}{#2}}',
      '\\renewcommand{\\' + p + 'talk}[3]{\\begin{tabularx}{\\vitaw}{@{}X@{\\hspace{.25in}}r@{}}' + row(hl) + '#2 & #1\\\\' + row(hl) + '#3 & \\end{tabularx}\\par\\vspace{' + tg + 'pt}}',
    ];
    if (o.dates === 'after') return [
      '\\renewcommand{\\' + p + 'dateitem}[2]{{\\noindent' + (hl ? '\\colorbox{hl}{\\parbox[t]{\\dimexpr\\vitaw-2\\fboxsep\\relax}{' : '{') + '#2\\ifx\\relax#1\\relax\\else, #1\\fi}' + (hl ? '}' : '') + '\\par}' + eg + '}',
      '\\renewcommand{\\' + p + 'job}[2]{\\' + p + 'dateitem{#1}{#2}}',
      (hl ? '\\renewcommand{\\hltalk}[1]{{\\ifhmode\\else\\noindent\\fi\\hlbox{#1}\\par}\\vspace{' + tg + 'pt}}'
        : '\\renewcommand{\\talk}[1]{{\\advance\\leftskip 1em\\setlength{\\parindent}{-1em}\\ifhmode\\hskip-1em\\fi #1\\par}\\vspace{' + tg + 'pt}}'),
    ];
    return [   // left, with headings above (or the colour bar)
      '\\renewcommand{\\' + p + 'dateitem}[2]{\\begin{tabularx}{\\vitaw}{' + pull + 'p{' + W + '}@{\\hspace{' + G + '}}X@{}}' + row(hl) + dc('#1') + ' & #2\\end{tabularx}\\par' + eg + '}',
      '\\renewcommand{\\' + p + 'job}[2]{\\' + p + 'dateitem{#1}{#2}}',
      '\\renewcommand{\\' + p + 'talk}[3]{\\begin{tabularx}{\\vitaw}{' + pull + 'p{' + W + '}@{\\hspace{' + G + '}}X@{}}' + row(hl) + dc('#1') + ' & #2\\\\' + row(hl) + '& #3\\end{tabularx}\\par\\vspace{' + tg + 'pt}}',
    ];
  };
  // One section's own placement (over.section): its talks as the placement has them.
  const talks = !over.section ? [] : original(o) ? ['\\let\\talk\\vitaotalk\\let\\talks\\vitaotalks\\let\\endtalks\\endvitaotalks' + (anyLit ? '\\let\\hltalk\\vitaohltalk' : '')] : ['\\renewenvironment{talks}{}{}'];
  return [...defs(false), ...(anyLit ? defs(true) : []), ...talks];
}

// A section heading: the original's margin note, or a heading above with its note beside it.
export function sectionTex(title, note, o) {
  // Your own all-capitals heading in the margin: the title only (its note can't be, past the line break).
  if (o.heads === 'margin') return '\\section{' + (metrics(o).hd.caps === 'all' ? '\\texorpdfstring{\\MakeUppercase{' + title + '}}{' + title + '}' : title) + (note ? ' \\\\ (' + note + ')' : '') + '}';
  return '\\section{' + title + '}{' + (note ? '(' + note + ')' : '') + '}';
}

// The name block for the centred and large-name headers ('split' is the original \makeheading).
// The contact details the style shows, in its order, labelled or not (for every header).
export function contactTex(p, m) {
  const lab = (l) => m.name.labels ? '\\textit{' + l + ':} ' : '';
  const links = linksOf(p).map((l) => '\\href{' + l.url.replace(/([%#&_])/g, '\\$1') + '}{' + toTex(l.label) + '}');
  return m.name.contact.flatMap((k) => k === 'links' ? links : k === 'email' ? p.email && lab('E-mail') + '\\email{' + toTex(p.email) + '}'
    : k === 'website' ? p.website && lab('Website') + '\\href{' + p.website + '}{' + toTex(p.website) + '}'
    : k === 'phone' ? p.phone && lab('Phone') + '\\mbox{' + toTex(p.phone) + '}'
      : p.orcid && '\\orcidlink{' + p.orcid + '}\\,\\href{https://orcid.org/' + p.orcid + '}{' + p.orcid + '}').filter(Boolean);
}
// Pronouns after the name, plain and at the text's size.
export const pronTex = (pr, o) => '{\\normalfont\\fontsize{' + r2(o.fontSize) + '}{' + r2(o.fontSize * 1.2) + '}\\selectfont\\ (' + toTex(pr) + ')}';
export function nameBlockTex(cv, o, m) {
  const p = cv.person, sep = ' \\textperiodcentered\\ ';
  const contact = contactTex(p, m);
  const addrs = addressesOf(p, m.name).map((a) => a.map(toTex).join(', ')).filter(Boolean), addr = addrs.join(sep);
  const pr = pronounsOf(p, m.name), name = toTex(p.name), pron = pr ? pronTex(pr, o) : '';
  const size = (k, lh) => '\\fontsize{' + r2(o.fontSize * k) + '}{' + r2(o.fontSize * k * lh) + '}\\selectfont';
  if (o.header === 'center') {
    return ['{\\setlength{\\leftskip}{0pt}\\centering\\hyphenpenalty=10000', '{' + size(m.name.size, 1.15) + '\\scshape\\color{vitaac}' + name + pron + '\\par}',
      ...(m.name.title ? ['\\emph{' + toTex(m.name.title) + '}\\par'] : []), ...addrs.map((a) => a + '\\par'), ...(contact.length ? [contact.join(sep) + '\\par'] : []), '}\\vspace{1.1em}', ''];
  }
  return ['{\\raggedright\\noindent{' + size(m.name.size, 1.1) + '\\bfseries\\color{vitaac}' + name + pron + '\\par}\\vspace{2pt}',
    '\\noindent' + (m.name.title ? '\\emph{' + toTex(m.name.title) + '}' : '{}') + (addr ? (m.name.title ? sep : '') + addr : '') + (contact.length ? (m.name.title || addr ? sep : '') + contact.join(sep) : '') + '\\par}\\vspace{1.1em}', ''];
}

// AOS and AOC under the header, label and text in two columns.
export function aosTex(rows) {
  return ['{\\setlength{\\leftskip}{0pt}\\noindent\\begin{tabularx}{\\textwidth}{@{}l@{\\hspace{.4em}}X@{}}',
    rows.map(([l, t]) => '\\textbf{' + l + '} & ' + t).join(' \\\\\n'), '\\end{tabularx}\\par}\\vspace{.4em}', ''];
}
