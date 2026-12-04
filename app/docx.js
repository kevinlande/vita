// Vita JSON -> a Word document (.docx) in the CV's layout: the name over a rule, each
// section a borderless two-column table (its name in small caps on the left), dated rows
// with a hanging indent, highlighted entries shaded cyan, "Lande CV (date), page N of M"
// in the footer. Word, Pages and Google Docs all open it.

import { parseInline, fullUrl } from './text.js?v=2026-12-04.04';
import { grouped, formatPub, visibleSections, today, isLit, eventsByDate, talkTitle, sortNewestFirst } from './model.js?v=2026-12-04.04';
import { zip } from './zip.js?v=2026-12-04.04';

const FONT = 'Times New Roman';
const LINK = '00004D', HL = '9FF0F0';
const TW = 20;                       // twips per point
const IN = 1440;                     // twips per inch
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toDocx(cv, opts = {}) {
  const date = opts.date || today();
  const p = cv.person;
  const a4 = cv.style?.paper === 'a4';
  const pageW = a4 ? 11906 : 12240, pageH = a4 ? 16838 : 15840;
  const textW = pageW - 2 * IN;
  const leftW = Math.round(1.25 * IN), rightW = textW - leftW;
  const size = (cv.style?.fontSize || 10) * 2;   // half-points
  const surname = (p.citeName || p.name).split(',')[0].trim().split(' ').pop();
  const hl = cv.highlight;
  const links = [];

  /* ---- runs ---- */
  const rPr = (f) => {
    const s = [];
    if (f.style) s.push('<w:rStyle w:val="' + f.style + '"/>');
    if (f.b) s.push('<w:b/>');
    if (f.i) s.push('<w:i/>');
    if (f.caps) s.push('<w:smallCaps/>');
    if (f.sz) s.push('<w:sz w:val="' + f.sz + '"/><w:szCs w:val="' + f.sz + '"/>');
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

  /* ---- paragraphs ---- */
  function para(content, o = {}) {
    const s = [];
    if (o.keepNext) s.push('<w:keepNext/>');
    if (o.keepLines) s.push('<w:keepLines/>');
    if (o.border) s.push('<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>');
    if (o.shd) s.push('<w:shd w:val="clear" w:color="auto" w:fill="' + HL + '"/>');
    if (o.tabs) s.push('<w:tabs>' + o.tabs.map((t) => '<w:tab w:val="' + (t.right ? 'right' : 'left') + '" w:pos="' + (t.pos ?? t) + '"/>').join('') + '</w:tabs>');
    s.push('<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after || 0) + '"/>');
    if (o.left || o.hanging) s.push('<w:ind w:left="' + (o.left || 0) + '"' + (o.hanging ? ' w:hanging="' + o.hanging + '"' : '') + '/>');
    if (o.jc) s.push('<w:jc w:val="' + o.jc + '"/>');
    return '<w:p><w:pPr>' + s.join('') + '</w:pPr>' + content + '</w:p>';
  }
  const lit = (it, kind) => !!(hl && hl.on && isLit(it, kind, hl));
  const cell = (w, content) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' + (content || para('')) + '</w:tc>';
  const table = (cols, cells) => '<w:tbl><w:tblPr><w:tblW w:w="' + textW + '" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
    '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>' +
    '<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    '<w:tblGrid>' + cols.map((c) => '<w:gridCol w:w="' + c + '"/>').join('') + '</w:tblGrid>' +
    '<w:tr>' + cells.map((c, i) => cell(cols[i], c)).join('') + '</w:tr></w:tbl>';

  /* ---- section bodies, as in render.js ---- */
  const DATE = 54 * TW, WIDE = 60 * TW, WIDE_IN = Math.round(.2 * IN);
  function dated(date, md, o = {}) {
    const left = (o.indent || 0) + (o.wide ? WIDE : DATE);
    return para((o.dateRuns || runs(date || '')) + text('\t') + runs(md), { left, hanging: o.wide ? WIDE : DATE, tabs: [left], shd: o.shd, keepLines: true, after: o.after || 0 });
  }
  function body(s) {
    const out = [];
    if (s.kind === 'text') return s.items.map((it) => para(runs(it.text), { after: 60 })).join('');
    if (s.kind === 'publications' || (s.kind === 'list' && !s.items.some((i) => i.group) && !s.columns)) {
      for (const it of s.items) {
        const md = s.kind === 'publications' ? formatPub(it, p.citeName) : it.text;
        out.push(para(runs(md), { left: 720, hanging: 360, after: 6 * TW, keepLines: true, shd: lit(it, s.kind) }));
      }
      return out.join('');
    }
    if (s.kind === 'talks') {
      if (s.order === 'talk') {
        for (const t of s.items) {
          out.push(para(runs(t.title, { i: true }), { keepNext: true, before: out.length ? 6 * TW : 0 }));
          for (const e of sortNewestFirst(t.events)) {
            const extra = [e.title && e.title !== t.title ? '“' + e.title + '”' : '', e.with ? 'w/ ' + e.with : '', e.format ? e.format.toLowerCase() : ''].filter(Boolean).join(', ');
            out.push(dated(e.date, (e.refereed ? '*' : '') + e.venue + (extra ? ' (' + extra + ')' : ''), { indent: 240, shd: lit(e, 'talks') }));
          }
        }
        return out.join('');
      }
      for (const { talk, ev } of eventsByDate(s.items)) {
        const shd = lit(ev, 'talks');
        out.push(dated(ev.date, (ev.refereed ? '*' : '') + talkTitle(talk, ev), { shd, after: 0 }).replace('<w:pPr>', '<w:pPr><w:keepNext/>'));
        out.push(para(runs(ev.venue), { left: DATE + 280, after: 4 * TW, shd, keepLines: true }));
      }
      return out.join('');
    }
    if (s.columns) return s.items.map((it) => para(runs(it.text), { shd: lit(it, s.kind) })).join('');
    const wide = s.dateWidth === 60;
    grouped(s.items).forEach((g, gi) => {
      if (g.group) out.push(para(runs(g.group, { b: true }), { keepNext: true, before: gi ? 6 * TW : 0, after: 3 * TW }));
      for (const sg of g.subs) {
        if (sg.subgroup && s.kind === 'list') out.push(para(runs(sg.subgroup + ':', { i: true }), { keepNext: true, before: 6 * TW }));
        sg.items.forEach((it, k) => {
          if (s.kind === 'list') { out.push(para(runs(it.text), { shd: lit(it, s.kind) })); return; }
          const sub = sg.subgroup && k === 0 && !it.date;
          out.push(dated(it.date, it.text, { wide, indent: wide ? WIDE_IN : 0, shd: lit(it, s.kind), dateRuns: sub ? runs(sg.subgroup, { i: true }) + text(':') : null }));
        });
      }
    });
    return out.join('');
  }

  /* ---- the document ---- */
  const parts = [];
  parts.push(para(text(p.name, { b: true, sz: size + 4 }) + text('\t') + text('Curriculum Vitae', { b: true, i: true, sz: size + 4 }) + text(' | ' + date, { b: true, sz: size + 4 }),
    { tabs: [{ pos: textW, right: true }], border: true, after: 14 * TW }));
  const right = [];
  if (p.email) right.push(text('E-mail: ', { i: true }) + runs('[' + p.email + '](mailto:' + p.email + ')'));
  if (p.website) right.push(text('Website: ', { i: true }) + runs('[' + p.website + '](' + p.website + ')'));
  const contactW = Math.round(2.35 * IN);
  parts.push(table([leftW, rightW], [
    para(text('Contact Information', { caps: true })),
    table([rightW - contactW, contactW], [
      para((p.address || []).map((l, i) => (i ? '<w:r><w:br/></w:r>' : '') + runs(l)).join('')),
      para(right.join('<w:r><w:br/></w:r>')),
    ]) + para(''),
  ]));
  for (const s of visibleSections(cv)) {
    if (!s.items.length) continue;
    const title = para(runs(s.title, { caps: true }) + (s.note ? '<w:r><w:br/></w:r>' + runs('(' + s.note + ')', { caps: true }) : ''), { keepNext: true });
    parts.push(para(''));
    parts.push(table([leftW, rightW], [title, body(s) || para('')]));
  }

  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="' + pageW + '" w:h="' + pageH + '"/>' +
    '<w:pgMar w:top="' + IN + '" w:right="' + IN + '" w:bottom="' + IN + '" w:left="' + IN + '" w:header="720" w:footer="576" w:gutter="0"/></w:sectPr>';
  const document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + parts.join('') + sect + '</w:body></w:document>';
  const fld = (code) => '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ' + code + ' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  const footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '>' +
    para(text(surname + ' CV (' + date + '), ') + fld('PAGE') + text(' of ') + fld('NUMPAGES'), { jc: 'right' }) + '</w:ftr>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + FONT + '" w:hAnsi="' + FONT + '" w:eastAsia="' + FONT + '" w:cs="' + FONT + '"/><w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/><w:lang w:val="en-CA"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="245" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="' + LINK + '"/><w:u w:val="none"/></w:rPr></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    '</w:styles>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
    links.map((u, i) => '<Relationship Id="rIdL' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + x(u) + '" TargetMode="External"/>').join('') +
    '</Relationships>';
  const types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
  const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:title>' + x(p.name + ', Curriculum Vitae') + '</dc:title><dc:creator>' + x(p.name) + '</dc:creator></cp:coreProperties>';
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
    { name: 'word/_rels/document.xml.rels', data: rels },
  ]);
}
