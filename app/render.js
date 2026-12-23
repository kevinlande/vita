// Vita JSON -> printable HTML in the chosen style (cvstyle.js). The margin style is the
// original CV's layout: section names in a left margin column (small caps), name and rule
// on top, "Lande CV (date), N of M" at the foot of each printed page.

import { toHtml, toBlockHtml, splitLead } from './text.js?v=2026-12-23.02';
import { grouped, visibleSections, today, isLit, eventsByDate, talkTitle, sortNewestFirst, inlineSep, hlHex, secTitle } from './model.js?v=2026-12-23.02';
import { pronounsOf, addressesOf, addressLines, linksOf } from './details.js?v=2026-12-23.02';
import { resolveStyle, metrics, fitHeads, withSection, formatPubStyled, refMark, aosSections, showNote, pubNumber, numberWidth, runningOf, slotParts, fieldText, sectionOf, FONTS, ACCENTS } from './cvstyle.js?v=2026-12-23.02';

const h = toHtml, hb = toBlockHtml;   // (hb: an entry's text, with any bullets)

// A dated line: the date in its column (left or right, by CSS), or after the text.
// A month or season stays with its year ("Nov 2026" doesn't break in a narrow date column).
const keep = (date) => String(date || '').replace(/\b([A-Z][a-z]{2,8}\.?) (?=\d)/g, '$1&nbsp;');
// under: the bullets under the text, which stay after a date printed after it.
function row(cls, date, what, o, attrs, under = '') {
  date = keep(date);
  if (o.dates === 'after') return '<div class="' + cls + ' after"' + attrs + '><span class="what">' + what + (date ? ', <span class="date">' + date + '</span>' : '') + under + '</span></div>';
  return '<div class="' + cls + '"' + attrs + '><span class="date">' + date + '</span><span class="what">' + what + under + '</span></div>';
}

// A one-line list: each entry its own span (to click, to highlight), joined by the separator.
function inlineItems(s, cv) {
  return s.items.map((it) => '<span class="ient' + (isLit(it, s.kind, cv.highlight) ? ' hl' : '') + '" data-id="' + it.id + '">' + h(it.text) + '</span>').join(h(inlineSep(s)));
}
function sectionBody(s, cv, o) {
  const hl = cv.highlight;
  const lit = (it) => isLit(it, s.kind, hl) ? ' hl' : '';
  if (s.kind === 'text') return s.items.map((it) => '<p class="para">' + hb(it.text) + '</p>').join('');
  if (s.inline) return '<p class="para inline">' + inlineItems(s, cv) + '</p>';
  if (s.kind === 'publications') {
    // (Numbered, if the style does: through the whole section, its groups and all.)
    const m = metrics(o), on = m.number !== 'none', n = s.items.length, at = new Map(on ? s.items.map((it, i) => [it, i]) : []);
    const refs = on ? '<div class="refs numd" style="--nw:' + numberWidth(m, n) + 'pt">' : '<div class="refs">';
    const ref = (it) => '<p class="ref' + lit(it) + '" data-id="' + it.id + '">' + (on ? '<span class="num">' + pubNumber(m, at.get(it), n) + '</span> ' : '') + h(formatPubStyled(it, cv.person.citeName, o)) + '</p>';
    if (!s.items.some((it) => it.group || it.subgroup)) return refs + s.items.map(ref).join('') + '</div>';
    // Groups ("Journal articles") and subgroups ("Refereed"): a heading over each run of references.
    return grouped(s.items).map((g) => '<div class="grp">' + (g.group ? '<div class="ghead">' + h(g.group) + '</div>' : '') +
      g.subs.map((sg) => (sg.subgroup ? '<div class="sghead">' + h(sg.subgroup) + ':</div>' : '') + refs + sg.items.map(ref).join('') + '</div>').join('') + '</div>').join('');
  }
  if (s.kind === 'talks') {
    if (s.order === 'talk') {
      return '<div class="talks bytalk">' + s.items.map((t) => '<div class="tgroup" data-id="' + t.id + '"><div class="tgtitle">' + h(t.title) + '</div>' +
        sortNewestFirst(t.events).map((e) => {
          const extra = [e.title && e.title !== t.title ? '“' + e.title + '”' : '', e.with ? 'w/ ' + e.with : '', e.format ? e.format.toLowerCase() : ''].filter(Boolean).join(', ');
          return row('row' + (isLit(e, 'talks', hl) ? ' hl' : ''), h(e.date), h(refMark(e.venue + (extra ? ' (' + extra + ')' : ''), e.refereed, o)), o, ' data-id="' + e.id + '"');
        }).join('') + '</div>').join('') + '</div>';
    }
    return '<div class="talks">' + eventsByDate(s.items).map(({ talk, ev }) => {
      const title = o.ref === 'word' ? h(talkTitle(talk, ev)) : h(refMark(talkTitle(talk, ev), ev.refereed, o));
      const venue = o.ref === 'word' ? h(refMark(ev.venue, ev.refereed, o)) : h(ev.venue);
      if (o.dates === 'after') return '<div class="talk after' + (isLit(ev, 'talks', hl) ? ' hl' : '') + '" data-id="' + ev.id + '">' + title.replace(/([^.?!”])$/, '$1.') + ' ' + venue + (ev.date ? ', ' + h(ev.date) : '') + '</div>';
      return '<div class="talk' + (isLit(ev, 'talks', hl) ? ' hl' : '') + '" data-id="' + ev.id + '"><span class="tdate">' + keep(h(ev.date)) + '</span><span class="ttitle">' + title +
        '</span><span class="tvenue">' + venue + '</span></div>';
    }).join('') + '</div>';
  }
  if (s.columns) {
    return '<ul class="cols" style="columns:' + s.columns + '">' + s.items.map((it) => '<li class="' + lit(it).trim() + '" data-id="' + it.id + '">' + hb(it.text) + '</li>').join('') + '</ul>';
  }
  if (s.kind === 'list' && !s.items.some((i) => i.group)) {
    return '<div class="refs">' + s.items.map((it) => '<p class="ref' + lit(it) + '" data-id="' + it.id + '">' + hb(it.text) + '</p>').join('') + '</div>';
  }
  const wide = s.dateWidth === 60;
  return grouped(s.items).map((g) => {
    let out = '<div class="grp' + (wide ? ' wide' : '') + '">';
    if (g.group) out += '<div class="ghead">' + h(g.group) + '</div>';
    for (const sg of g.subs) {
      if (sg.subgroup && s.kind === 'list') out += '<div class="sghead">' + h(sg.subgroup) + ':</div>';
      sg.items.forEach((it, k) => {
        if (s.kind === 'list') out += '<p class="line' + lit(it) + '" data-id="' + it.id + '">' + hb(it.text) + '</p>';
        else {
          // In dated sections a subgroup ("Affiliations") sits in the date column of its first row.
          const sub = sg.subgroup && k === 0 && !it.date;
          // A label in the date column ("*Affiliations*:") goes on a line of its own unless dates are on the left.
          const label = !!it.date && !/\d/.test(it.date);
          // A subgroup that can't sit in the date column gets a line of its own (as in the .tex and Word).
          if (sg.subgroup && k === 0 && (o.dates !== 'left' || it.date)) out += '<div class="sghead">' + h(sg.subgroup) + ':</div>';
          if (o.dates !== 'left' && label) out += '<div class="sghead">' + h(it.date) + '</div>';
          const date = o.dates !== 'left' && label ? '' : sub && o.dates === 'left' ? '<em>' + h(sg.subgroup) + '</em>:' : h(it.date);
          const [lead, points] = splitLead(it.text);
          out += row('row' + lit(it), date, h(lead), o, ' data-id="' + it.id + '"', points && hb(points));
        }
      });
    }
    return out + '</div>';
  }).join('');
}

// The CSS custom properties and classes a style sets on the article.
const ORCID_ICON = '<svg class="orcid-ic" viewBox="0 0 256 256" aria-hidden="true"><path fill="#A6CE39" d="M256 128c0 70.7-57.3 128-128 128S0 198.7 0 128 57.3 0 128 0s128 57.3 128 128z"/><path fill="#fff" d="M86.3 186.2H70.9V79.1h15.4v107.1zM108.9 79.1h41.6c39.6 0 57 28.3 57 53.6 0 27.5-21.5 53.6-56.8 53.6h-41.8V79.1zm15.4 93.3h24.5c34.9 0 42.9-26.5 42.9-39.7 0-21.5-13.7-39.7-43.7-39.7h-23.7v79.4zM88.7 56.8c0 5.5-4.5 10.1-10.1 10.1s-10.1-4.6-10.1-10.1c0-5.6 4.5-10.1 10.1-10.1s10.1 4.6 10.1 10.1z"/></svg>';

export function styleAttrs(o, hl = '9FF0F0', m = metrics(o)) {
  // Lengths from metrics(), the same numbers Word and LaTeX use.
  const vars = '--cv-font:' + FONTS[o.font].css + ';--cv-size:' + o.fontSize + 'pt;--ac:#' + ACCENTS[o.accent] + ';--hl:#' + hl + ';' +
    '--lh:' + m.line + ';--gap:' + m.sectionGap + 'pt;--eg:' + m.entryGap + 'pt;--rg:' + m.groupGap + 'pt;' +
    '--hw:' + m.head.width + 'pt;--hg:' + m.head.gap + 'pt;--dw:' + m.date.width + 'pt;--dg:' + m.date.gap + 'pt;--ww:' + m.date.wide + 'pt;' +
    // Only what the user changed: their headings, name size, hanging indent.
    (m.hd.own ? hdVars(m.hd) : '') +
    (m.name.own ? '--nm:' + m.name.size + ';' : '') + (m.hangSet ? '--hang:' + m.hang + 'pt;' : '');
  const more = (m.hd.own ? ' hown hc-' + m.hd.caps : '') + (m.name.own ? ' nown' : '') + (m.hangSet ? ' hang' : '') + (m.bullet !== 'none' ? ' bl-' + m.bullet : '') + (o.heads === 'margin' && o.indent === 'flush' ? ' ind-flush' : '');
  return ' class="cv hd-' + o.heads + ' d-' + o.dates + ' hdr-' + o.header + ' dn-' + o.density + ' f-' + o.font + (o.accent !== 'none' ? ' accent' : '') + more + '" style=\'' + vars + '\'';
}

// Your own headings as CSS variables (on the article, or on a section with its own heading style).
const hdVars = (hd) => '--hsz:' + hd.size + 'em;--hwt:' + (hd.weight === 'bold' ? 700 : 400) + ';--htt:' + (hd.caps === 'all' ? 'uppercase' : 'none') +
  ';--hfv:' + (hd.caps === 'small' ? 'small-caps' : 'normal') + ';--hls:' + hd.spacing + 'em;--hal:' + hd.align + ';--hmb:' + hd.after + 'pt;--hbd:' + (hd.rule ? '1px solid var(--ac);--hpb:1px;' : '0;--hpb:0;');
// A section's placement classes: its dates, and its headings' style when they're above the entries.
const secCls = (so) => ' d-' + so.dates + (so.heads !== 'margin' ? ' hd-' + so.heads : '');

export function renderCv(cv, opts = {}) {
  const o = resolveStyle(cv.style);
  const p = cv.person;
  const date = opts.date || today();
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const mail = p.email ? '<a href="mailto:' + p.email + '">' + h(p.email) + '</a>' : '';
  const web = p.website ? h('[' + p.website + '](' + p.website + ')') : '';
  // The ORCID iD with its icon, linked to the record (as ORCID asks it to be shown).
  const orcid = p.orcid ? '<span class="orcid"><a href="https://orcid.org/' + h(p.orcid) + '" aria-label="ORCID iD ' + h(p.orcid) + '">' + ORCID_ICON + h(p.orcid) + '</a></span>' : '';
  let html = '<article' + styleAttrs(o, hlHex(cv.highlight), fitHeads(metrics(o), cv, o)) + ' data-foot="' + h(surname) + '">';
  // The contact details the style shows, in its order, labelled or not; and the address.
  const nb = metrics(o).name, lab = (l) => nb.labels ? '<em>' + l + ':</em> ' : '';
  const shown = nb.contact.map((k) => k === 'email' ? mail && lab('E-mail') + mail : k === 'website' ? web && lab('Website') + web
    : k === 'phone' ? p.phone && lab('Phone') + '<span class="tel">' + h(p.phone) + '</span>' : k === 'links' ? linksOf(p).map((l) => h('[' + l.label + '](' + l.url + ')')).join(o.header === 'split' ? '<br>' : ' · ') : orcid).filter(Boolean);
  const lines = addressLines(p, nb), pr = pronounsOf(p, nb), pron = pr ? ' <span class="pron">(' + h(pr) + ')</span>' : '';
  if (o.header === 'split') {
    html += '<header class="cvhead"><span class="name">' + h(p.name) + pron + '</span><span class="what">' + (nb.title ? '<em>' + h(nb.title) + '</em> | ' : '') + h(date) + '</span></header>';
    html += '<section class="sec contactsec' + secCls(o) + '"><h2>Contact Information</h2><div class="body contact"><div>' + lines.map(h).join('<br>') + '</div><div>' + shown.join('<br>') + '</div></div></section>';
  } else {
    const contact = shown.join(' · ');
    const addrs = addressesOf(p, nb).map((a) => a.map(h).join(', ')), addr = addrs.join(' · ');
    html += '<header class="cvhead"><div class="name">' + h(p.name) + pron + '</div>' +
      (o.header === 'center' ? (nb.title ? '<div class="ln"><em>' + h(nb.title) + '</em></div>' : '') + addrs.map((a) => '<div class="ln">' + a + '</div>').join('') + '<div class="ln">' + contact + '</div>'
        : '<div class="ln">' + [nb.title ? '<em>' + h(nb.title) + '</em>' : '', addr, contact].filter(Boolean).join(' · ') + '</div>') + '</header>';
  }
  const top = aosSections(cv, o);
  if (top.aos || top.aoc) {
    html += '<div class="aostop">' + top.lines.map(([l, s]) =>
      '<div class="aosline"><b>' + l + '</b><span>' + (s.kind === 'list' ? inlineItems(s, cv) : s.items.map((it) => h(it.text)).join(' ')) + '</span></div>').join('') + '</div>';
  }
  for (const s of visibleSections(cv)) {
    if (!s.items.length || (top.aos && s.id === top.aos.id) || (top.aoc && s.id === top.aoc.id)) continue;
    const note = showNote(s, o, p.citeName);
    const title = '<span class="tt">' + h(secTitle(s)) + '</span>' + (note ? '<span class="note">(' + h(note) + ')</span>' : '');
    // A section's own changes: its date column, the space before it and between its entries, a new page.
    const sx = sectionOf(o, s.id);
    let own = (sx.dateW != null ? '--dw:' + sx.dateW + 'pt;' : '') + (sx.sectionGap != null ? '--gap:' + sx.sectionGap + 'pt;' : '') + (sx.entryGap != null ? '--eg:' + sx.entryGap + 'pt;' : '');
    // Its own dates and headings, if set: the classes the layout's CSS reads are on each section.
    const so = withSection(o, s.id), hd = so.heads !== o.heads && metrics(so).hd;
    if (hd && hd.own) own += hdVars(hd);
    html += '<section class="sec k-' + s.kind + secCls(so) + (sx.newPage ? ' newpage' : '') + '" data-sec="' + s.id + '"' + (own ? ' style="' + own + '"' : '') + '><h2>' + title + '</h2><div class="body">' + sectionBody(s, cv, so) + '</div></section>';
  }
  return html + '</article>';
}

// Print CSS: the page footer text lives here because @page can't read the DOM.
export function printCss(cv, date) {
  const o = resolveStyle(cv.style);
  const p = cv.person;
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const paper = o.paper === 'a4' ? 'A4' : 'letter', mg = metrics(o).margins;
  const q = (s) => '"' + String(s).replace(/["\\]/g, '\\$&') + '"';
  const font = 'font: ' + metrics(o).run + 'pt ' + FONTS[o.font].css + ';';
  const foot = o.footer === 'full' ? `@bottom-right { content: ${q(surname + ' ')} ${q('CV')} ${q(' (' + date + '), ')} counter(page) " of " counter(pages); ${font} }`
    : o.footer === 'num' ? `@bottom-center { content: counter(page); ${font} }` : '';
  const run = runningOf(o);
  if (run) return `@page { size: ${paper}; margin: ${mg.top}pt ${mg.right}pt ${mg.bottom}pt ${mg.left}pt; ${runningBoxes(cv, o, run, date, q, font)} }` +
    (run.firstHead ? '' : ' @page :first { @top-left { content: none; } @top-center { content: none; } @top-right { content: none; } }');
  return `@page { size: ${paper}; margin: ${mg.top}pt ${mg.right}pt ${mg.bottom}pt ${mg.left}pt; ${foot} }`;
}
// The header and footer a printed page carries, for the page view to draw in each page's margins:
// { head, foot } slots ({ l, c, r } as text with fields), the rules, whether page 1 has the header,
// and where they sit: 'edge' (your own, metrics().header/footer from the paper's edge) or 'middle'
// (the Footer choices, centred in the bottom margin as @page puts them). null when there's none.
export function runningSlots(cv, o, date) {
  const run = runningOf(o);
  if (run) return { head: run.head, foot: run.foot, headRule: run.headRule, footRule: run.footRule, firstHead: run.firstHead, place: 'edge' };
  const surname = (cv.person.citeName || cv.person.name || '').split(',')[0].trim().split(' ').pop();
  if (o.footer === 'full') return { head: {}, foot: { r: surname + ' CV (' + date + '), {page} of {pages}' }, place: 'middle' };
  if (o.footer === 'num') return { head: {}, foot: { c: '{page}' }, place: 'middle' };
  return null;
}
// A slot's text on page p of n.
export function slotText(t, cv, date, p, n) {
  return slotParts(t).map((x) => typeof x === 'string' ? x : x.f === 'page' ? String(p) : x.f === 'pages' ? String(n) : fieldText(x.f, cv, date)).join('');
}

// Your own header and footer as @page margin boxes (Chrome, Edge and Safari print them; Firefox
// doesn't). The header's top is metrics().header from the paper's edge and the footer's foot is
// metrics().footer from the bottom edge, as in Word; a rule sits just under / over the text.
function runningBoxes(cv, o, run, date, q, font) {
  const m = metrics(o), size = m.run, lh = Math.round(size * 1.2 * 100) / 100;
  const content = (t) => { const ps = slotParts(t); return ps.length ? ps.map((x) => typeof x === 'string' ? q(x) : x.f === 'page' || x.f === 'pages' ? 'counter(' + x.f + ')' : q(fieldText(x.f, cv, date))).join(' ') : '""'; };
  const out = [];
  for (const [where, slots, rule] of [['top', run.head, run.headRule], ['bottom', run.foot, run.footRule]]) {
    const edge = where === 'top' ? m.header : m.footer, room = where === 'top' ? m.margins.top : m.margins.bottom;
    const away = Math.max(0, Math.round((room - edge - lh - 2) * 100) / 100);
    const pos = where === 'top' ? `vertical-align: top; margin-top: ${edge}pt; margin-bottom: ${away}pt;` + (rule ? ' border-bottom: .4pt solid #000; padding-bottom: 2pt;' : '')
      : `vertical-align: bottom; margin-bottom: ${edge}pt; margin-top: ${away}pt;` + (rule ? ' border-top: .4pt solid #000; padding-top: 2pt;' : '');
    for (const [k, side, align] of [['l', 'left', 'left'], ['c', 'center', 'center'], ['r', 'right', 'right']]) {
      if (!slots[k] && !rule) continue;
      out.push(`@${where}-${side} { content: ${content(slots[k])}; ${font} line-height: ${lh}pt; text-align: ${align}; ${pos} }`);
    }
  }
  return out.join(' ');
}
