// The page view split into its printed pages (main.js calls layPages after each render; the
// print check, test/print-check.html, runs the same code). Breaks are worked out from the page,
// a spacer before the entry that starts each page makes the gap between sheets, and each sheet
// carries the header and footer it prints with. Print CSS hides the sheets and spacers.
import { runningSlots, slotText } from './render.js?v=2026-12-23.04';
import { FONTS } from './cvstyle.js?v=2026-12-23.04';

// Where the pages will break when printed, worked out from the page (the margins metrics() gives the print
// CSS sets): rows, references, talks and lists in columns aren't split, and a heading stays with what follows.
// Each break is { y, el }: y in the CV's own px, el the element that starts the new page (none
// when the break falls inside something). Close, not exact.
export function pageBreaks(cvEl, pageH) {
  const scale = cvEl.getBoundingClientRect().height / (cvEl.offsetHeight || 1) || 1;
  const top0 = cvEl.getBoundingClientRect().top;
  // A heading by its text: in the margin layout it's a grid cell as tall as its whole section.
  const box = (el) => { if (!el.matches('h2')) return el.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  const pos = (el) => { const r = box(el); return { t: (r.top - top0) / scale, b: (r.bottom - top0) / scale }; };
  // A list set in columns is one block (print keeps it whole when it fits): a break inside it
  // would put the gap between sheets in its first column and send the rest up the second.
  const units = [...cvEl.querySelectorAll('.row, .ref, .talk, .tgroup, .sec h2, .ghead, .sghead, .cvhead, p, ul.cols, li')].filter((el) => !el.parentElement.closest('.row, .ref, .talk, .tgroup, ul.cols'));
  const total = cvEl.offsetHeight, breaks = [];
  let start = 0, keep = null;
  for (const el of units) {
    const { t, b } = pos(el); if (b <= t) continue;
    while (t >= start + 2 * pageH) { start += pageH; breaks.push({ y: start }); }   // text that can break anywhere
    // A section set to start a new page.
    if (el.matches('.sec.newpage > h2') && t > start + 1) { const top = pos(el.parentElement).t; start = top; breaks.push({ y: top, el: el.parentElement }); }
    // A heading in the margin sits beside its entries: the whole section goes to the next page when
    // the heading or its first entry doesn't fit, as in print.
    if (el.matches('.hd-margin .sec h2')) {
      const sec = el.parentElement, top = pos(sec).t;
      if (b > start + pageH && top > start && b - top < pageH) { start = top; breaks.push({ y: top, el: sec }); }
      keep = { t: top, el: sec };
      continue;
    }
    // Past the page's end, or running over it: a new page from here, or from the heading it follows.
    const from = () => keep && keep.t > start ? keep : { t, el };
    if (t >= start + pageH) { const k = from(); start = k.t; breaks.push({ y: k.t, el: k.el }); }
    if (b > start + pageH && b - t < pageH) { const k = from(); start = k.t; breaks.push({ y: k.t, el: k.el }); }
    // A heading stays with what follows (a group's or a subgroup's too).
    // Keep the first of a run of them (a section heading, then its first group's).
    const kept = el.matches('.ghead, .sghead, .sec h2');
    keep = kept ? (keep || { t, el }) : null;
  }
  while (total > start + pageH + 2) { start += pageH; breaks.push({ y: start }); }
  return breaks;
}
// The page view as the printed pages: a sheet of paper for each, a gap between them (a spacer put
// before the entry that starts each page), and each page's header and footer in its margins.
// Narrow screens keep one long sheet.
const PAGE_GAP = 28;   // px between sheets
export function clearPages(paper) {
  for (const x of paper.querySelectorAll('.pbreak, .pgap, .psheet')) x.remove();
  paper.classList.remove('paged'); paper.style.minHeight = '';
}
// paper: the .paper holding the rendered .cv; at: { cv, o, m, date } (the CV shown, its resolved
// style and metrics(), the date it's dated). Returns the number of pages, or 0 when it isn't split.
export function layPages(paper, at) {
  const cvEl = paper.querySelector('.cv');
  clearPages(paper);
  if (!cvEl || !at || paper.offsetWidth < 500) return 0;
  const px = (pt) => pt * 96 / 72, { cv: shown, o, m, date, limit } = at;   // (limit: the version's page limit, or none)
  const PH = px(m.page.h), MT = px(m.margins.top), pageH = px(m.textH);
  const breaks = pageBreaks(cvEl, pageH), n = breaks.length + 1;
  paper.classList.add('paged');
  const scale = paper.getBoundingClientRect().width / (paper.offsetWidth || 1) || 1;
  const yOf = (el) => (el.getBoundingClientRect().top - paper.getBoundingClientRect().top) / scale;
  // Sheets: { top, h, page, lines: [y of a break inside the sheet] }.
  const sheets = [{ top: 0, h: PH, page: 1, lines: [] }];
  breaks.forEach((br, i) => {
    const cur = sheets[sheets.length - 1];
    if (!br.el) { cur.lines.push({ y: yOf(cvEl) + br.y, page: i + 2 }); cur.h += PH; return; }
    const top = cur.top + cur.h + PAGE_GAP, gap = document.createElement('div');
    gap.className = 'pgap'; gap.setAttribute('aria-hidden', 'true');
    br.el.before(gap);
    // Twice: once the spacer has height, margins no longer collapse through it.
    for (let k = 0; k < 2; k++) gap.style.height = Math.max(0, (parseFloat(gap.style.height) || 0) + top + MT - yOf(br.el)) + 'px';
    sheets.push({ top: Math.max(top, yOf(br.el) - MT), h: PH, page: i + 2, lines: [] });
  });
  const last = sheets[sheets.length - 1], end = yOf(cvEl) + cvEl.offsetHeight + px(m.margins.bottom);
  if (end > last.top + last.h) last.h = end - last.top;   // more than fits: the sheet runs on
  paper.style.minHeight = (last.top + last.h) + 'px';
  const slots = runningSlots(shown, o, date);
  const size = m.run, font = size + 'pt/' + Math.round(size * 1.2 * 100) / 100 + 'pt ' + FONTS[o.font].css;
  for (const s of sheets) {
    const d = document.createElement('div');
    d.className = 'psheet' + (limit && s.page > limit ? ' over' : ''); d.setAttribute('aria-hidden', 'true');
    // Past the version's page limit: the sheet is tinted and says so at its top.
    if (limit && s.page > limit) { const t = document.createElement('div'); t.className = 'plimit'; t.textContent = 'Past the ' + limit + '-page limit'; d.append(t); }
    d.style.top = s.top + 'px'; d.style.height = s.h + 'px';
    d.style.setProperty('--ml', m.margins.left + 'pt'); d.style.setProperty('--mr', m.margins.right + 'pt');
    const band = (where, set, rule) => {
      if (!set || !(set.l || set.c || set.r) && !rule) return;
      const b = document.createElement('div');
      b.className = 'prun ' + where + (rule ? ' rule' : '') + (slots.place === 'middle' ? ' mid' : '');
      b.style.font = font;
      if (where === 'top') b.style.top = m.header + 'pt';
      else if (slots.place === 'middle') b.style.top = (s.h - px(m.margins.bottom) / 2) + 'px';
      else b.style.bottom = m.footer + 'pt';
      for (const k of ['l', 'c', 'r']) { const x = document.createElement('span'); x.className = k; x.textContent = slotText(set[k], shown, date, s.page, n); b.append(x); }
      d.append(b);
    };
    if (slots) {
      if (s.page > 1 || slots.firstHead !== false) band('top', slots.head, slots.headRule);
      band('bottom', slots.foot, slots.footRule);
    }
    for (const l of s.lines) {
      const x = document.createElement('div');
      x.className = 'pbreak' + (limit && l.page === limit + 1 ? ' limit' : ''); x.style.top = (l.y - s.top - 4) + 'px';
      x.innerHTML = '<span>Page ' + l.page + (limit && l.page === limit + 1 ? ': past the ' + limit + '-page limit' : '') + '</span>';
      d.append(x);
    }
    paper.prepend(d);
  }
  return n;
}
