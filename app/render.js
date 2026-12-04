// Vita JSON -> printable HTML in the original CV's layout: section names in a
// left margin column (small caps), name and rule on top, "Lande CV (date), N of M"
// at the foot of each printed page.

import { toHtml } from './text.js?v=2026-12-04.04';
import { grouped, formatPub, visibleSections, today, isLit, eventsByDate, talkTitle, sortNewestFirst } from './model.js?v=2026-12-04.04';

const h = toHtml;

function sectionBody(s, cv) {
  const hl = cv.highlight;
  const lit = (it) => isLit(it, s.kind, hl) ? ' hl' : '';
  if (s.kind === 'text') return s.items.map((it) => '<p class="para">' + h(it.text) + '</p>').join('');
  if (s.kind === 'publications') {
    return '<div class="refs">' + s.items.map((it) => '<p class="ref' + lit(it) + '" data-id="' + it.id + '">' + h(formatPub(it, cv.person.citeName)) + '</p>').join('') + '</div>';
  }
  if (s.kind === 'talks') {
    if (s.order === 'talk') {
      return '<div class="talks bytalk">' + s.items.map((t) => '<div class="tgroup" data-id="' + t.id + '"><div class="tgtitle">' + h(t.title) + '</div>' +
        sortNewestFirst(t.events).map((e) => {
          const extra = [e.title && e.title !== t.title ? '“' + e.title + '”' : '', e.with ? 'w/ ' + e.with : '', e.format ? e.format.toLowerCase() : ''].filter(Boolean).join(', ');
          return '<div class="row' + (isLit(e, 'talks', hl) ? ' hl' : '') + '" data-id="' + e.id + '"><span class="date">' + h(e.date) + '</span><span class="what">' + (e.refereed ? '*' : '') + h(e.venue) + (extra ? ' (' + h(extra) + ')' : '') + '</span></div>';
        }).join('') + '</div>').join('') + '</div>';
    }
    return '<div class="talks">' + eventsByDate(s.items).map(({ talk, ev }) =>
      '<div class="talk' + (isLit(ev, 'talks', hl) ? ' hl' : '') + '" data-id="' + ev.id + '"><span class="tdate">' + h(ev.date) + '</span><span class="ttitle">' + (ev.refereed ? '*' : '') + h(talkTitle(talk, ev)) +
      '</span><span class="tvenue">' + h(ev.venue) + '</span></div>').join('') + '</div>';
  }
  if (s.columns) {
    return '<ul class="cols" style="columns:' + s.columns + '">' + s.items.map((it) => '<li class="' + lit(it).trim() + '" data-id="' + it.id + '">' + h(it.text) + '</li>').join('') + '</ul>';
  }
  if (s.kind === 'list' && !s.items.some((i) => i.group)) {
    return '<div class="refs">' + s.items.map((it) => '<p class="ref' + lit(it) + '" data-id="' + it.id + '">' + h(it.text) + '</p>').join('') + '</div>';
  }
  const wide = s.dateWidth === 60;
  return grouped(s.items).map((g) => {
    let out = '<div class="grp' + (wide ? ' wide' : '') + '">';
    if (g.group) out += '<div class="ghead">' + h(g.group) + '</div>';
    for (const sg of g.subs) {
      if (sg.subgroup && s.kind === 'list') out += '<div class="sghead">' + h(sg.subgroup) + ':</div>';
      sg.items.forEach((it, k) => {
        if (s.kind === 'list') out += '<p class="line' + lit(it) + '" data-id="' + it.id + '">' + h(it.text) + '</p>';
        else {
          // In dated sections a subgroup ("Affiliations") sits in the date column of its first row.
          const date = sg.subgroup && s.kind !== 'list' && k === 0 && !it.date ? '<em>' + h(sg.subgroup) + '</em>:' : h(it.date);
          out += '<div class="row' + lit(it) + '" data-id="' + it.id + '"><span class="date">' + date + '</span><span class="what">' + h(it.text) + '</span></div>';
        }
      });
    }
    return out + '</div>';
  }).join('');
}

export function renderCv(cv, opts = {}) {
  const p = cv.person;
  const date = opts.date || today();
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const right = [];
  if (p.email) right.push('<em>E-mail:</em> <a href="mailto:' + p.email + '">' + h(p.email) + '</a>');
  if (p.website) right.push('<em>Website:</em> ' + h('[' + p.website + '](' + p.website + ')'));
  let html = '<article class="cv" data-foot="' + h(surname) + '">';
  html += '<header class="cvhead"><span class="name">' + h(p.name) + '</span><span class="what"><em>Curriculum Vitae</em> | ' + h(date) + '</span></header>';
  html += '<section class="sec"><h2>Contact Information</h2><div class="body contact"><div>' + p.address.map(h).join('<br>') + '</div><div>' + right.join('<br>') + '</div></div></section>';
  for (const s of visibleSections(cv)) {
    if (!s.items.length) continue;
    html += '<section class="sec k-' + s.kind + '" data-sec="' + s.id + '"><h2>' + h(s.title) + (s.note ? '<span class="note">(' + h(s.note) + ')</span>' : '') + '</h2><div class="body">' + sectionBody(s, cv) + '</div></section>';
  }
  return html + '</article>';
}

// Print CSS: the page footer text lives here because @page can't read the DOM.
export function printCss(cv, date) {
  const p = cv.person;
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const paper = cv.style?.paper === 'a4' ? 'A4' : 'letter';
  const q = (s) => '"' + String(s).replace(/["\\]/g, '\\$&') + '"';
  return `@page { size: ${paper}; margin: 1in 1in 1in 1in;
  @bottom-right { content: ${q(surname + ' ')} ${q('CV')} ${q(' (' + date + '), ')} counter(page) " of " counter(pages); font: 10pt var(--cv-font); } }`;
}
