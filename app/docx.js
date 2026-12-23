// Vita JSON -> a Word document (.docx) in the chosen style (cvstyle.js). The margin style
// is the CV's own layout: the name over a rule, each section a borderless two-column table
// (its name in small caps on the left), dated rows with a hanging indent. The other styles
// put headings above their entries. Highlighted entries are shaded cyan; the footer is
// "Lande CV (date), page N of M", a page number, or nothing. Word, Pages and Google Docs open it.

import { linksOf, addressesOf, addressLines, pronounsOf } from './details.js?v=2026-12-23.06';
import { parseInline, fullUrl, blocks, hasBullets, splitLead, withDate } from './text.js?v=2026-12-23.06';
import { grouped, visibleSections, today, isLit, eventsByDate, talkTitle, sortNewestFirst, inlineSep, hlHex, secTitle } from './model.js?v=2026-12-23.06';
import { resolveStyle, metrics, fitHeads, formatPubStyled, refMark, aosSections, showNote, pubNumber, numberWidth, runningOf, slotParts, fieldText, sectionOf, withSection, FONTS, ACCENTS } from './cvstyle.js?v=2026-12-23.06';
import { zip } from './zip.js?v=2026-12-23.06';

const LINK = '00004D';
let HL = '9FF0F0';   // the highlight colour, set from the CV in toDocx
const TW = 20;                       // twips per point
const IN = 1440;                     // twips per inch
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toDocx(cv, opts = {}) {
  const o = resolveStyle(cv.style);
  const date = opts.date || today();
  const p = cv.person;
  const FONT = FONTS[o.font].word;
  const AC = ACCENTS[o.accent], coloured = o.accent !== 'none';
  const a4 = o.paper === 'a4';
  const m = fitHeads(metrics(o), cv, o), tw = (ptv) => Math.round(ptv * TW);   // the layout's numbers, pt -> twips
  const pageW = tw(m.page.w), pageH = tw(m.page.h);
  const textW = pageW - tw(m.margins.left) - tw(m.margins.right);
  const margin = o.heads === 'margin';
  const leftW = tw(m.head.width + m.head.gap), rightW = textW - leftW;
  const W = margin ? rightW : textW;           // width of a section's entries
  const size = o.fontSize * 2;                 // half-points
  const pt = o.fontSize * TW;                  // one em, in twips
  // Word's line spacing (240 = single) for the page's line height; the three Spacing choices were matched by eye.
  const D = { gap: m.sectionGap, rg: m.groupGap, line: { 1.3: 270, 1.22: 245, 1.12: 228 }[m.line] ?? Math.round(m.line * 204) };
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const hl = cv.highlight;
  HL = hlHex(hl);
  const links = [];

  /* ---- runs ---- */
  const rPr = (f) => {
    const s = [];
    if (f.style) s.push('<w:rStyle w:val="' + f.style + '"/>');
    if (f.b) s.push('<w:b/>');
    if (f.i) s.push('<w:i/>');
    if (f.caps) s.push('<w:smallCaps/>');
    if (f.allCaps) s.push('<w:caps/>');
    if (f.color) s.push('<w:color w:val="' + f.color + '"/>');
    if (f.spacing) s.push('<w:spacing w:val="' + f.spacing + '"/>');
    if (f.sz) s.push('<w:sz w:val="' + f.sz + '"/><w:szCs w:val="' + f.sz + '"/>');
    if (f.shd) s.push('<w:shd w:val="clear" w:color="auto" w:fill="' + HL + '"/>');
    if (f.fill) s.push('<w:shd w:val="clear" w:color="auto" w:fill="' + f.fill + '"/>');
    return s.length ? '<w:rPr>' + s.join('') + '</w:rPr>' : '';
  };
  const text = (t, f = {}) => {
    const bits = String(t).split('\t');
    return bits.map((b, i) => (i ? '<w:r>' + rPr(f) + '<w:tab/></w:r>' : '') + (b ? '<w:r>' + rPr(f) + '<w:t xml:space="preserve">' + x(b) + '</w:t></w:r>' : '')).join('');
  };
  // Markdown (**bold**, *italic*, [label](url), line breaks) -> runs
  function runs(md, f = {}) {
    const walk = (nodes, fmt) => nodes.map((n) => {
      if (typeof n === 'string') return text(n, fmt);
      if (n.t === 'br') return '<w:r><w:br/></w:r>';
      if (n.t === 'b') return walk(n.c, { ...fmt, b: true });
      if (n.t === 'i') return walk(n.c, { ...fmt, i: !fmt.i });
      if (n.t === 'a') {
        links.push(fullUrl(n.href));
        return '<w:hyperlink r:id="rIdL' + links.length + '" w:history="1">' + walk(n.c, { ...fmt, style: 'Hyperlink' }) + '</w:hyperlink>';
      }
      return '';
    }).join('');
    return walk(parseInline(String(md ?? '')), f);
  }
  const br = '<w:r><w:br/></w:r>';
  // A one-line list: the entries joined by its separator, each shaded on its own when highlighted.
  const inlineRuns = (s) => s.items.map((it) => runs(it.text, lit(it, s.kind) ? { shd: true } : {})).join(text(inlineSep(s)));

  /* ---- paragraphs ---- */
  let base = 0;   // extra left indent for a section's entries (the colour-bar style)
  function para(content, q = {}) {
    const s = [];
    if (base) q = { ...q, left: (q.left || 0) + base, tabs: q.tabs && q.tabs.map((t) => t.right ? t : (t.pos ?? t) + base) };
    if (q.style) s.push('<w:pStyle w:val="' + q.style + '"/>');
    if (q.keepNext) s.push('<w:keepNext/>');
    if (q.keepLines) s.push('<w:keepLines/>');
    if (q.pageBreak) s.push('<w:pageBreakBefore/>');
    if (q.border || q.topRule) s.push('<w:pBdr>' + (q.topRule ? '<w:top w:val="single" w:sz="4" w:space="1" w:color="000000"/>' : '') +
      (q.border ? '<w:bottom w:val="single" w:sz="' + (q.borderSz || 6) + '" w:space="1" w:color="' + (q.border === true ? '000000' : q.border) + '"/>' : '') + '</w:pBdr>');
    if (q.shd) s.push('<w:shd w:val="clear" w:color="auto" w:fill="' + HL + '"/>');
    if (q.tabs) s.push('<w:tabs>' + q.tabs.map((t) => '<w:tab w:val="' + (t.right ? 'right' : t.center ? 'center' : 'left') + '" w:pos="' + (t.pos ?? t) + '"/>').join('') + '</w:tabs>');
    s.push('<w:spacing w:before="' + (q.before || 0) + '" w:after="' + (q.after || 0) + '"/>');
    if (q.left || q.hanging || q.right) s.push('<w:ind w:left="' + (q.left || 0) + '"' + (q.right ? ' w:right="' + q.right + '"' : '') + (q.hanging ? ' w:hanging="' + q.hanging + '"' : '') + '/>');
    if (q.jc) s.push('<w:jc w:val="' + q.jc + '"/>');
    return '<w:p><w:pPr>' + s.join('') + '</w:pPr>' + content + '</w:p>';
  }
  // An entry's text as paragraphs: one, or its first lines and then a paragraph for each bullet, kept
  // together. pre: runs before the text (a date and its tab); q.points: the bullets' left edge, if not the text's.
  function paras(md, q = {}, pre = '') {
    if (!hasBullets(md)) return para(pre + runs(md), q);
    const bs = blocks(md), left = q.points ?? (q.left || 0), B = Math.round(1.1 * pt);
    return bs.map((b, i) => {
      const last = i === bs.length - 1, r = { ...q, before: i ? 0 : q.before, after: last ? q.after : 0, keepNext: q.keepNext || !last, keepLines: true };
      if (b.li) return para((i ? '' : pre) + text('•\t') + runs(b.md), { ...r, left: left + B, hanging: B, tabs: [left + B] });
      return para((i ? '' : pre) + runs(b.md), i ? { ...r, hanging: 0, tabs: null } : r);
    }).join('');
  }
  const lit = (it, kind) => !!(hl && hl.on && isLit(it, kind, hl));
  // A cell ends with a paragraph (Word's rule): a hairline one after a table.
  const tail = (c) => /<\/w:tbl>$/.test(c) ? c + '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>' : c;
  const cell = (w, content) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' + (tail(content) || para('')) + '</w:tc>';
  const table = (cols, cells, width = textW) => '<w:tbl><w:tblPr><w:tblW w:w="' + width + '" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
    '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>' +
    '<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    '<w:tblGrid>' + cols.map((c) => '<w:gridCol w:w="' + c + '"/>').join('') + '</w:tblGrid>' +
    '<w:tr>' + cells.map((c, i) => cell(cols[i], c)).join('') + '</w:tr></w:tbl>';

  /* ---- dated lines ---- */
  const DATE = tw(m.date.width + m.date.gap), WIDE = tw(m.date.wide + m.date.gap), WIDE_IN = Math.round(.2 * IN);
  // The colour bar's column and gap (style.css, tex-layout.js): left dates sit under the bar.
  const BAR_TW = Math.round(.95 * IN), BARGAP_TW = Math.round(.14 * IN);
  // The section being written: its own date placement and heading style, or the CV's (withSection).
  let so, HD, barLeft, dcol;
  const forSection = (x) => { so = x; HD = x === o ? m.hd : metrics(x).hd; barLeft = so.heads === 'bar' && so.dates === 'left'; dcol = so.heads === 'bar' && coloured ? AC : null; };
  forSection(o);
  // The date column and the space after each entry, for the section being written (its own, or the CV's).
  let cur = { date: DATE, eg: tw(m.entryGap) };
  const RIGHT_COL = Math.round(1.05 * IN);
  // date + text: in a left column (hanging indent), flush right (a right tab), or after the text
  function dated(date, md, q = {}) {
    const indent = q.indent || 0, after = q.after ?? cur.eg;
    const dRuns = q.dateRuns || runs(date || '', dcol ? { color: dcol } : {});
    // q.sub: a second line under the text (a talk's venue), in the same cell.
    const textParas = () => paras(md, { after: q.sub ? 0 : after }) + (q.sub ? para(runs(q.sub), { after }) : '');
    const full = W - indent - base - (margin ? 80 : 0);
    // Flush right: the date on the entry's first line and the shading under both, as on the page.
    if (so.dates === 'right') return row(indent, q.shd, [[full - RIGHT_COL, textParas], [RIGHT_COL, () => para(date || q.dateRuns ? dRuns : '', { jc: 'right', after })]]);
    if (so.dates === 'after') return paras(withDate(md, date), { points: indent, left: indent + 240, hanging: 240, shd: q.shd, keepLines: true, after });
    const wide = q.wide && margin;
    // Under a colour bar, left dates take the bar's column (a section's own date column, if set).
    const pull = barLeft ? base : 0;
    const col = wide ? WIDE : barLeft && cur.date === DATE ? BAR_TW + BARGAP_TW : cur.date, gap = barLeft && cur.date === DATE ? BARGAP_TW : tw(m.date.gap);
    // A date too wide for its column ("2021–present" in a narrow one) wraps in it, as on the page:
    // a two-cell row instead of the tab, which can't wrap.
    // (So does an entry that's bullets from its first line: the first is beside the date.)
    if (!q.dateRuns && date && (dateWidth(date) > col - gap || (hasBullets(md) && !splitLead(md)[0]))) return row(indent - pull, q.shd, [[col, () => para(dRuns, { right: gap, after })], [full + pull - col, textParas]]);
    const left = indent + col - pull;
    return paras(md, { left, hanging: col, tabs: [left], shd: q.shd, keepLines: true, after }, dRuns + text('\t')) +
      (q.sub ? para(runs(q.sub), { left, after, shd: q.shd, keepLines: true }) : '');
  }
  // A borderless table row of [width, paragraphs] cells, kept on one page and shaded when highlighted;
  // indented as a whole (the cells' paragraphs aren't).
  // In the margin layout the row is a table in a table's cell: Word starts it at the cell's text whatever
  // its indent, and clips paragraphs' shading there too, so the row's first cell has no padding (measured).
  // Word shades a paragraph a little past its text (29 twips each side, measured); the row reaches
  // (the table's indent is to its first cell's text, so that cell's padding moves its edge out)
  // as far, its first and last cells padded by the same, so text and shading line up with paragraphs.
  const OVER = 29;
  function row(indent, shd, cells) {
    const b0 = base; base = 0;
    const last = cells.length - 1, L = margin ? 0 : OVER;
    const tc = cells.map(([w, p], i) => {
      const mar = (i === 0 && L ? '<w:left w:w="' + L + '" w:type="dxa"/>' : '') + (i === last ? '<w:right w:w="' + OVER + '" w:type="dxa"/>' : '');
      const cw = w + (i === 0 ? L : 0) + (i === last ? OVER : 0);
      return '<w:tc><w:tcPr><w:tcW w:w="' + cw + '" w:type="dxa"/>' + (mar ? '<w:tcMar>' + mar + '</w:tcMar>' : '') + (shd ? '<w:shd w:val="clear" w:color="auto" w:fill="' + HL + '"/>' : '') + '</w:tcPr>' + (typeof p === 'function' ? p() : p) + '</w:tc>';
    }).join('');
    base = b0;
    const widths = cells.map(([w], i) => w + (i === 0 ? L : 0) + (i === last ? OVER : 0));
    return '<w:tbl><w:tblPr><w:tblW w:w="' + widths.reduce((t, w) => t + w, 0) + '" w:type="dxa"/><w:tblInd w:w="' + (indent + base) + '" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
      '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>' +
      '<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblGrid>' + widths.map((w) => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>' + tc + '</w:tr></w:tbl>';
  }
  // About how wide a date prints, in twips (a serif's figures and dashes are half an em; letters a bit less).
  const dateWidth = (d) => [...String(d).replace(/\*\*|\*/g, '')].reduce((w, c) => w + (/[\d–—-]/.test(c) ? .5 : c === ' ' ? .25 : /[A-Z]/.test(c) ? .68 : .46), 0) * tw(o.fontSize);

  /* ---- section bodies, as in render.js ---- */
  function body(s) {
    const out = [];
    if (s.kind === 'text') return s.items.map((it) => paras(it.text, { after: 60 })).join('');
    if (s.inline) return para(inlineRuns(s), { after: 60 });
    if (s.kind === 'publications' || (s.kind === 'list' && !s.items.some((i) => i.group) && !s.columns)) {
      // The first line where it always is; the rest at your own hanging indent, if set.
      // (Margin's v2, flush: the first line at the main column, the rest one em in unless set.)
      const flush = o.indent === 'flush', first = margin && !flush ? 360 : 0, hang = m.hangSet ? tw(m.hang) : margin ? (flush ? pt : 360) : 432;
      const bul = s.kind === 'list' && m.bullet !== 'none' ? (m.bullet === 'dash' ? '–' : '•') + '\u00a0\u00a0' : '';
      // (Publications in groups: a heading over each run, as in render.js.)
      let pg = null, ps = null;
      s.items.forEach((it, k) => {
        if (s.kind === 'publications' && (it.group || '') !== pg) { if (it.group) out.push(para(runs(it.group, { b: true }), { keepNext: true, before: k ? D.rg * TW : 0, after: 3 * TW })); pg = it.group || ''; ps = null; }
        if (s.kind === 'publications' && (it.subgroup || '') !== ps) { if (it.subgroup) out.push(para(runs(it.subgroup + ':', { i: true }), { keepNext: true, before: k ? D.rg * TW : 0 })); ps = it.subgroup || ''; }
        const md = s.kind === 'publications' ? formatPubStyled(it, p.citeName, o) : it.text;
        // Numbered: the number, a tab, and the text hanging after it.
        const num = s.kind === 'publications' && m.number !== 'none' ? pubNumber(m, k, s.items.length) : '';
        if (num) { const w = tw(numberWidth(m, s.items.length)); out.push(para(text(num + '\t') + runs(md), { left: first + w, hanging: w, tabs: [first + w], after: D.rg * TW, keepLines: true, shd: lit(it, s.kind) })); return; }
        out.push(paras(md, { left: first + hang, hanging: hang, after: D.rg * TW, keepLines: true, shd: lit(it, s.kind) }, bul ? text(bul) : ''));
      });
      return out.join('');
    }
    if (s.kind === 'talks') {
      if (s.order === 'talk') {
        for (const t of s.items) {
          out.push(para(runs(t.title, { i: true }), { keepNext: true, before: out.length ? D.rg * TW : 0 }));
          for (const e of sortNewestFirst(t.events)) {
            const extra = [e.title && e.title !== t.title ? '“' + e.title + '”' : '', e.with ? 'w/ ' + e.with : '', e.format ? e.format.toLowerCase() : ''].filter(Boolean).join(', ');
            out.push(dated(e.date, refMark(e.venue + (extra ? ' (' + extra + ')' : ''), e.refereed, o), { indent: 240, shd: lit(e, 'talks') }));
          }
        }
        return out.join('');
      }
      for (const { talk, ev } of eventsByDate(s.items)) {
        const shd = lit(ev, 'talks');
        const title = o.ref === 'word' ? talkTitle(talk, ev) : refMark(talkTitle(talk, ev), ev.refereed, o);
        const venue = o.ref === 'word' ? refMark(ev.venue, ev.refereed, o) : ev.venue;
        if (so.dates === 'after') { out.push(dated(ev.date, title.replace(/([^.?!”])$/, '$1.') + ' ' + venue, { shd, after: (D.rg - 2) * TW })); continue; }
        if (so.dates === 'right') { out.push(dated(ev.date, title, { shd, sub: venue, after: (D.rg - 2) * TW })); continue; }
        out.push(dated(ev.date, title, { shd, after: 0 }).replace('<w:pPr>', '<w:pPr><w:keepNext/>'));
        const vLeft = barLeft ? (cur.date === DATE ? BAR_TW + BARGAP_TW : cur.date) - base : margin ? cur.date + 280 : cur.date;
        out.push(para(runs(venue), { left: vLeft, after: (D.rg - 2) * TW, shd, keepLines: true }));
      }
      return out.join('');
    }
    if (s.columns) return s.items.map((it) => paras(it.text, { shd: lit(it, s.kind) })).join('');
    const wide = s.dateWidth === 60;
    grouped(s.items).forEach((g, gi) => {
      if (g.group) out.push(para(runs(g.group, { b: true }), { keepNext: true, before: gi ? D.rg * TW : 0, after: 3 * TW }));
      for (const sg of g.subs) {
        if (sg.subgroup && s.kind === 'list') out.push(para(runs(sg.subgroup + ':', { i: true }), { keepNext: true, before: D.rg * TW }));
        sg.items.forEach((it, k) => {
          if (s.kind === 'list') { out.push(paras(it.text, { shd: lit(it, s.kind), after: cur.eg })); return; }
          const sub = sg.subgroup && k === 0 && !it.date;
          const label = !!it.date && !/\d/.test(it.date);
          if (sg.subgroup && k === 0 && (so.dates !== 'left' || it.date)) out.push(para(runs(sg.subgroup + ':', { i: true }), { keepNext: true }));
          if (so.dates !== 'left' && label) out.push(para(runs(it.date), { keepNext: true }));
          const d = so.dates !== 'left' && label ? '' : it.date;
          out.push(dated(d, it.text, { wide, indent: wide && margin ? WIDE_IN : 0, shd: lit(it, s.kind), dateRuns: sub && so.dates === 'left' ? runs(sg.subgroup, { i: true }) + text(':') : null }));
        });
      }
    });
    return out.join('');
  }

  /* ---- a section: margin table, or a heading above ---- */
  // A heading in the margin: small capitals, or your own.
  function marginHead() {
    const H = HD, color = coloured ? AC : null;
    return H.own ? { b: H.weight === 'bold', caps: H.caps === 'small', allCaps: H.caps === 'all', sz: Math.round(size * H.size), spacing: Math.round(H.spacing * o.fontSize * H.size * 20), color } : { caps: true, color };
  }
  function heading(title, note) {
    const nt = note ? '(' + note + ')' : '';
    const col = coloured ? AC : null;
    // Your own headings: the size, weight, capitals and letter spacing; above the entries, also the
    // alignment, a rule and the space after.
    const H = HD, own = { b: H.weight === 'bold', caps: H.caps === 'small', allCaps: H.caps === 'all', color: col,
      sz: Math.round(size * H.size), spacing: Math.round(H.spacing * o.fontSize * H.size * 20) };
    if (H.own && so.heads !== 'bar') return para(runs(title, own) + (nt ? text(' ') + runs(nt, { sz: size - 2 }) : ''),
      { style: 'Heading1', keepNext: true, border: H.rule ? col || true : false, jc: H.align === 'center' ? 'center' : null, after: Math.round(H.after * TW) });
    if (so.heads === 'ruled') return para(runs(title, { b: true, color: col, sz: Math.round(size * 1.08) }) + (nt ? text(' ') + runs(nt, { sz: size - 2 }) : ''), { style: 'Heading1', keepNext: true, border: col || true, after: 4 * TW });
    if (so.heads === 'caps') return para(runs(title, { allCaps: true, spacing: 28, color: col, sz: size - 1 }) + (nt ? text(' ') + runs(nt, { sz: size - 2 }) : ''), { style: 'Heading1', keepNext: true, jc: 'center', after: 6 * TW });
    if (so.heads === 'bar') {
      // As on the page: a bar in the dates' column, level with the title, and the title after the gap.
      const tsz = Math.round(size * (H.own ? H.size : 1.15)), line = tsz / 2 * 1.2 * TW, barH = Math.round(tsz / 2 * .3 * TW);
      const bar = () => '<w:p><w:pPr><w:keepNext/><w:shd w:val="clear" w:color="auto" w:fill="' + (col || '000000') + '"/><w:spacing w:before="' + Math.round((line - barH) / 2) + '" w:after="0" w:line="' + barH + '" w:lineRule="exact"/></w:pPr></w:p>';
      const t = () => para(runs(title, H.own ? { ...own, sz: tsz } : { color: col, sz: tsz }) + (nt ? br + runs(nt, { color: col, sz: size - 2 }) : ''), { style: 'Heading1', keepNext: true, left: BARGAP_TW, after: Math.round(H.after * TW) });
      return row(0, false, [[BAR_TW, bar], [textW - BAR_TW, t]]);
    }
    return para(runs(title, { b: true, allCaps: true, spacing: 10, color: col, sz: size - 1 }) + (nt ? text(' ') + runs(nt, { sz: size - 2 }) : ''), { style: 'Heading1', keepNext: true, after: 2 * TW });
  }
  const parts = [];
  // sx: the section's own changes (sectionOf): the space before it, a new page.
  function section(title, note, content, sx = {}) {
    const gap = sx.sectionGap ?? D.gap;
    if (margin) {
      const t = para(runs(title, marginHead()) + (note ? br + runs('(' + note + ')', { caps: true }) : ''), { style: 'Heading1', keepNext: true });
      parts.push(para('', { after: (gap - 12) * TW > 0 ? Math.round((gap - 12) * TW) : 0, pageBreak: sx.newPage }));
      parts.push(table([leftW, rightW], [t, content || para('')]));
    } else {
      // The space before: on the heading's paragraph, or (a colour bar's row) a hairline one before it.
      let hd = so.heads === 'bar' ? '<w:p><w:pPr><w:keepNext/><w:spacing w:before="' + Math.round(gap * TW) + '" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>' + heading(title, note)
        : heading(title, note).replace('w:before="0"', 'w:before="' + Math.round(gap * TW) + '"');
      // (after the style and keep-with-next, as Word's schema orders them)
      if (sx.newPage) hd = hd.replace(/<w:pPr>((?:<w:pStyle [^>]*\/>)?(?:<w:keepNext\/>)?(?:<w:keepLines\/>)?)/, '<w:pPr>$1<w:pageBreakBefore/>');
      parts.push(hd, content);
    }
  }

  /* ---- the document ---- */
  const mail = p.email ? runs('[' + p.email + '](mailto:' + p.email + ')') : '';
  const web = p.website ? runs('[' + p.website + '](' + p.website + ')') : '';
  // ORCID iD: a green "iD" mark (Word has no icon to hand) and the iD, linked to the record.
  const orcid = p.orcid ? text(' iD ', { b: true, color: 'FFFFFF', fill: 'A6CE39', sz: size - 2 }) + text(' ') + runs('[' + p.orcid + '](https://orcid.org/' + p.orcid + ')') : '';
  // The contact details the style shows, in its order, labelled or not; and the address.
  const nb = m.name, lab = (l) => nb.labels ? text(l + ': ', { i: true }) : '';
  const shown = nb.contact.map((k) => k === 'email' ? mail && lab('E-mail') + mail : k === 'website' ? web && lab('Website') + web
    : k === 'phone' ? p.phone && lab('Phone') + text(p.phone) : k === 'links' ? linksOf(p).map((l) => runs('[' + l.label + '](' + l.url + ')')).join(o.header === 'split' ? br : text(' · ')) : orcid).filter(Boolean);
  const lines = addressLines(p, nb), pr = pronounsOf(p, nb), pron = pr ? text(' (' + pr + ')', { sz: size }) : '';
  if (o.header === 'split') {
    parts.push(para(text(p.name, { b: true, sz: nb.own ? Math.round(size * nb.size) : size + 4 }) + pron + text('\t') + (nb.title ? text(nb.title, { b: true, i: true, sz: size + 4 }) : '') + text((nb.title ? ' | ' : '') + date, { b: true, sz: size + 4 }),
      { tabs: [{ pos: textW, right: true }], border: true, after: 14 * TW }));
    const right = shown;
    const contactW = Math.round(2.35 * IN);
    const contact = table([W - contactW, contactW], [
      para(lines.map((l, i) => (i ? br : '') + runs(l)).join('')),
      para(right.join(br)),
    ], W) + para('');
    if (margin) parts.push(table([leftW, rightW], [para(text('Contact Information', marginHead()), { style: 'Heading1' }), contact]));
    else section('Contact Information', '', contact);
  } else {
    const addrs = addressesOf(p, nb).map((a) => a.join(', ')).filter(Boolean);
    const sep = text(' · ');
    const contact = shown.join(sep);
    if (o.header === 'center') {
      parts.push(para(text(p.name, { caps: true, color: coloured ? AC : null, sz: Math.round(size * nb.size) }) + pron, { jc: 'center' }));
      if (nb.title) parts.push(para(text(nb.title, { i: true }), { jc: 'center' }));
      for (const a of addrs) parts.push(para(runs(a), { jc: 'center' }));
      if (contact) parts.push(para(contact, { jc: 'center' }));
    } else {
      parts.push(para(text(p.name, { b: true, color: coloured ? AC : null, sz: Math.round(size * nb.size) }) + pron, { after: 2 * TW }));
      parts.push(para([nb.title ? text(nb.title, { i: true }) : '', ...addrs.map((a) => runs(a)), contact].filter(Boolean).join(sep)));
    }
    parts.push(para('', { after: 4 * TW }));
  }
  const top = aosSections(cv, o);
  for (const [l, s] of top.lines) {
    if (!s) continue;
    const ind = Math.round(3.1 * pt);
    parts.push(para(text(l, { b: true }) + text('\t') + (s.kind === 'list' ? inlineRuns(s) : runs(s.items.map((it) => it.text).join(' '))), { left: ind, hanging: ind, tabs: [ind] }));
  }
  for (const s of visibleSections(cv)) {
    if (!s.items.length || (top.aos && s.id === top.aos.id) || (top.aoc && s.id === top.aoc.id)) continue;
    forSection(withSection(o, s.id));
    base = so.heads === 'bar' ? BAR_TW + BARGAP_TW : 0;
    const sx = sectionOf(o, s.id);
    cur = { date: sx.dateW != null ? tw(sx.dateW + m.date.gap) : DATE, eg: tw(sx.entryGap ?? m.entryGap) };
    const b = body(s) || para('');
    base = 0;
    section(secTitle(s), showNote(s, o, p.citeName), b, sx);
    forSection(o);
  }

  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const fld = (code, f = {}) => '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ' + code + ' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r>' + rPr(f) + '<w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  // Your own header and footer: left, centre and right slots on tab stops, with PAGE and NUMPAGES
  // fields; a first page without the header is Word's "different first page".
  const run = runningOf(o), rsz = Math.round(m.run * 2);
  // The built-in footers are at the body's size unless the type size was set.
  const fs = o.tree.running.size != null ? { sz: rsz } : {};
  const slotRuns = (t) => slotParts(t).map((x) => typeof x === 'string' ? text(x, { sz: rsz }) : x.f === 'page' ? fld('PAGE', { sz: rsz }) : x.f === 'pages' ? fld('NUMPAGES', { sz: rsz }) : text(fieldText(x.f, cv, date), { sz: rsz })).join('');
  const runPara = (slots, rule, top) => para(slotRuns(slots.l) + text('\t') + slotRuns(slots.c) + text('\t') + slotRuns(slots.r),
    { tabs: [{ pos: Math.round(textW / 2), center: true }, { pos: textW, right: true }], border: rule && !top, borderSz: 4, topRule: rule && top });
  const headRefs = run ? '<w:headerReference w:type="default" r:id="rIdH"/>' + (run.firstHead ? '' : '<w:headerReference w:type="first" r:id="rIdH2"/>') +
    '<w:footerReference w:type="default" r:id="rIdF"/>' + (run.firstHead ? '' : '<w:footerReference w:type="first" r:id="rIdF"/>') : '';
  const sect = '<w:sectPr>' + (run ? headRefs : o.footer !== 'none' ? '<w:footerReference w:type="default" r:id="rIdF"/>' : '') + '<w:pgSz w:w="' + pageW + '" w:h="' + pageH + '"/>' +
    '<w:pgMar w:top="' + tw(m.margins.top) + '" w:right="' + tw(m.margins.right) + '" w:bottom="' + tw(m.margins.bottom) + '" w:left="' + tw(m.margins.left) + '" w:header="' + tw(m.header) + '" w:footer="' + tw(m.footer) + '" w:gutter="0"/>' + (run && !run.firstHead ? '<w:titlePg/>' : '') + '</w:sectPr>';
  const document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + parts.join('') + sect + '</w:body></w:document>';
  const footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '>' +
    (run ? runPara(run.foot, run.footRule, true) : o.footer === 'num' ? para(fld('PAGE', fs), { jc: 'center' }) : para(text(surname + ' CV (' + date + '), ', fs) + fld('PAGE', fs) + text(' of ', fs) + fld('NUMPAGES', fs), { jc: 'right' })) + '</w:ftr>';
  const header = run && '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' + runPara(run.head, run.headRule, false) + '</w:hdr>';
  const header2 = run && '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' + para('') + '</w:hdr>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + FONT + '" w:hAnsi="' + FONT + '" w:eastAsia="' + FONT + '" w:cs="' + FONT + '"/><w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/><w:lang w:val="en-CA"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="' + D.line + '" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    // Section headings are Word's Heading 1 (the navigation pane, outline, screen readers), looking as set.
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr></w:style>' +
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="' + (coloured ? AC : LINK) + '"/><w:u w:val="none"/></w:rPr></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    '</w:styles>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
    (run ? '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
      '<Relationship Id="rIdH2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/>' : '') +
    links.map((u, i) => '<Relationship Id="rIdL' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + x(u) + '" TargetMode="External"/>').join('') +
    '</Relationships>';
  const types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    (run ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
      '<Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : '') +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
  const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:title>' + x(p.name + ', ' + (nb.title || 'Curriculum Vitae')) + '</dc:title><dc:creator>' + x(p.name) + '</dc:creator></cp:coreProperties>';
  const pkgRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
  return zip([
    { name: '[Content_Types].xml', data: types },
    { name: '_rels/.rels', data: pkgRels },
    { name: 'docProps/core.xml', data: core },
    { name: 'word/document.xml', data: document },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/footer1.xml', data: footer },
    ...(run ? [{ name: 'word/header1.xml', data: header }, { name: 'word/header2.xml', data: header2 }] : []),
    { name: 'word/_rels/document.xml.rels', data: rels },
  ]);
}
