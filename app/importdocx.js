// A Word file (.docx) -> lines for the importer (importfind.js).
//
// A line: { text (Markdown), size (pt), bold (the whole line), caps, center, indent (pt),
//           head (a Word heading level: 1, 2, … or 0; the Title style is 1), cols ([Markdown]
//           when tabs or a table row split it), para (lines broken by ⇧↵ share it), bullet }
// Footnotes, headers, footers and pictures are left out.

import { unzip } from './unzip.js?v=2026-12-22.13';

// ---- a small XML reader: enough for Word's own files ----------------------------------
// -> { name, attrs, kids: [node | string] }
export function parseXml(src) {
  const root = { name: '#root', attrs: {}, kids: [] };
  const stack = [root];
  const re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[6] != null) { top.kids.push(unent(m[6])); continue; }
    if (m[5] != null) { top.kids.push(m[5]); continue; }
    if (!m[2]) continue;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const attrs = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unent(a[2] ?? a[3]);
    const node = { name: m[2], attrs, kids: [] };
    top.kids.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]);
const kid = (n, name) => n && n.kids.find((k) => k.name === name);
const kidsOf = (n, name) => (n ? n.kids.filter((k) => k.name === name) : []);
const val = (n, name) => { const k = kid(n, name); return k ? k.attrs['w:val'] ?? '' : undefined; };
const on = (n, name) => { const v = val(n, name); return v !== undefined && v !== '0' && v !== 'false' && v !== 'none'; };

// ---- styles --------------------------------------------------------------------------
function readStyles(xml) {
  const styles = {}, def = { size: 11 };
  if (!xml) return { styles, def };
  const root = parseXml(xml);
  const all = kid(root, 'w:styles');
  const dd = kid(all, 'w:docDefaults');
  const drp = kid(kid(kid(dd, 'w:rPrDefault'), 'w:rPr'), 'w:sz');
  if (drp) def.size = +drp.attrs['w:val'] / 2;
  for (const s of kidsOf(all, 'w:style')) {
    const id = s.attrs['w:styleId'];
    const rPr = kid(s, 'w:rPr'), pPr = kid(s, 'w:pPr');
    const name = (val(s, 'w:name') || id || '').toLowerCase();
    const sz = val(rPr, 'w:sz');
    const lvl = val(pPr, 'w:outlineLvl');
    let head = 0;
    const hm = /^heading\s*(\d)$/.exec(name);
    if (hm) head = +hm[1]; else if (name === 'title') head = 1; else if (lvl != null && +lvl < 9) head = +lvl + 1;
    styles[id] = { type: s.attrs['w:type'], basedOn: val(s, 'w:basedOn'), size: sz ? +sz / 2 : null,
      bold: rPr ? on(rPr, 'w:b') : null, caps: rPr ? on(rPr, 'w:caps') || on(rPr, 'w:smallCaps') : null,
      italic: rPr ? on(rPr, 'w:i') : null, head, center: val(pPr, 'w:jc') === 'center' };
    if (s.attrs['w:default'] === '1' && s.attrs['w:type'] === 'paragraph' && sz) def.size = +sz / 2;
  }
  // Fill in from basedOn.
  const get = (id, k, seen = 0) => { const s = styles[id]; if (!s || seen > 10) return null; return s[k] ?? (s.basedOn ? get(s.basedOn, k, seen + 1) : null); };
  for (const id in styles) for (const k of ['size', 'bold', 'caps', 'italic']) styles[id][k] = get(id, k);
  return { styles, def };
}

// ---- the document --------------------------------------------------------------------
export async function docxLines(bytes) {
  const files = await unzip(bytes, (n) => /^word\/(document|styles)\.xml$|^word\/_rels\/document\.xml\.rels$/.test(n));
  const dec = new TextDecoder();
  const docXml = files['word/document.xml'];
  if (!docXml) throw new Error('not a Word document (no word/document.xml)');
  const { styles, def } = readStyles(files['word/styles.xml'] && dec.decode(files['word/styles.xml']));
  const rels = {};
  if (files['word/_rels/document.xml.rels']) {
    for (const r of kidsOf(kid(parseXml(dec.decode(files['word/_rels/document.xml.rels'])), 'Relationships'), 'Relationship')) rels[r.attrs.Id] = r.attrs.Target;
  }
  const body = kid(kid(parseXml(dec.decode(docXml)), 'w:document'), 'w:body');
  const lines = [];
  let paraNo = 0;

  // A paragraph -> lines (one per ⇧↵ break), each split at tabs.
  function paragraph(p, extra = {}) {
    const pPr = kid(p, 'w:pPr');
    const sid = val(pPr, 'w:pStyle');
    const st = (sid && styles[sid]) || {};
    const pStyleRun = kid(pPr, 'w:rPr');
    const segs = [[]];   // per broken line: [{t, b, i, caps, size, href}]
    const runOf = (r, href) => {
      const rPr = kid(r, 'w:rPr');
      const rs = val(rPr, 'w:rStyle'); const rst = (rs && styles[rs]) || {};
      const f = {
        b: rPr && kid(rPr, 'w:b') ? on(rPr, 'w:b') : !!(rst.bold ?? st.bold),
        i: rPr && kid(rPr, 'w:i') ? on(rPr, 'w:i') : !!(rst.italic ?? st.italic),
        caps: rPr && (kid(rPr, 'w:caps') || kid(rPr, 'w:smallCaps')) ? on(rPr, 'w:caps') || on(rPr, 'w:smallCaps') : !!(rst.caps ?? st.caps),
        size: val(rPr, 'w:sz') ? +val(rPr, 'w:sz') / 2 : rst.size || st.size || def.size,
        href,
      };
      if (rPr && kid(rPr, 'w:vanish')) return;
      for (const k of r.kids) {
        if (typeof k === 'string') continue;
        if (k.name === 'w:t') segs[segs.length - 1].push({ ...f, t: k.kids.join('') });
        else if (k.name === 'w:tab' || k.name === 'w:ptab') segs[segs.length - 1].push({ ...f, t: '\t' });
        else if (k.name === 'w:br' || k.name === 'w:cr') { if (k.attrs['w:type'] !== 'page') segs.push([]); }
        else if (k.name === 'w:noBreakHyphen') segs[segs.length - 1].push({ ...f, t: '-' });
        else if (k.name === 'w:sym') segs[segs.length - 1].push({ ...f, t: ' ' });
      }
    };
    const walk = (n, href) => {
      for (const k of n.kids) {
        if (typeof k === 'string') continue;
        if (k.name === 'w:r') runOf(k, href);
        else if (k.name === 'w:hyperlink') walk(k, rels[k.attrs['r:id']] || (k.attrs['w:anchor'] ? null : href));
        else if (['w:smartTag', 'w:ins', 'w:fldSimple', 'w:sdt', 'w:sdtContent', 'w:customXml'].includes(k.name)) walk(k, href);
      }
    };
    walk(p);
    const ind = kid(pPr, 'w:ind');
    const indent = ind ? (+(ind.attrs['w:left'] || ind.attrs['w:start'] || 0) - +(ind.attrs['w:hanging'] || 0)) / 20 : 0;
    const center = (val(pPr, 'w:jc') ?? (st.center ? 'center' : '')) === 'center';
    const bullet = !!kid(pPr, 'w:numPr');
    const para = ++paraNo;
    for (const seg of segs) {
      const line = toLine(seg, { size: def.size });
      if (!line) continue;
      lines.push({ ...line, center, indent, head: st.head || 0, para, bullet, ...extra });
    }
    if (pStyleRun) { /* paragraph mark formatting: ignored */ }
  }

  function table(tbl) {
    for (const tr of kidsOf(tbl, 'w:tr')) {
      const cells = kidsOf(tr, 'w:tc');
      const paras = cells.map((tc) => blocks(tc));
      // One paragraph per cell: a row of columns. Otherwise each cell's paragraphs in turn.
      if (paras.every((ps) => ps.length <= 1) && cells.length > 1) {
        const at = lines.length;
        const cols = [];
        let first = null;
        for (const ps of paras) {
          const mark = lines.length;
          if (ps[0]) paragraph(ps[0]);
          const got = lines.splice(mark);
          if (!first && got[0]) first = got[0];
          cols.push(got.map((l) => (l.cols || [l.text]).join(' ')).join('\n'));
        }
        if (!first) continue;
        const nonEmpty = cols.filter((c) => c.trim());
        lines.splice(at, 0, { ...first, text: nonEmpty.join('\t'), cols: nonEmpty.length > 1 ? nonEmpty : undefined, row: true, lead: { caps: first.caps, bold: first.bold, size: first.size } });
        if (nonEmpty.length <= 1) delete lines[at].cols;
      } else {
        const at = lines.length;
        for (const ps of paras) for (const p of ps) p.name === 'w:tbl' ? table(p) : paragraph(p, { cell: true });
        // An entry over several lines with its date in a last column: the date goes with the first line.
        const d = lines[lines.length - 1], one = paras.length === 2 && paras[1].length === 1 && paras[0].length > 1 && paras[0].every((p) => p.name === 'w:p');
        if (one && lines.length > at + 1 && !lines[at].cols && /\b(19|20)\d\d\b/.test(d.text) && d.text.length < 30) {
          lines.pop(); lines[at] = { ...lines[at], text: lines[at].text + '\t' + d.text, cols: [lines[at].text, d.text], row: true };
        }
      }
    }
  }
  const blocks = (n) => n.kids.filter((k) => k.name === 'w:p' || k.name === 'w:tbl' || k.name === 'w:sdt').flatMap((k) => k.name === 'w:sdt' ? blocks(kid(k, 'w:sdtContent') || { kids: [] }) : [k]);

  for (const b of blocks(body)) b.name === 'w:tbl' ? table(b) : paragraph(b);
  return lines;
}

// Runs -> a line: Markdown text, columns at tabs, size, whole-line bold and caps.
function toLine(segs, { size }) {
  const plain = segs.map((s) => s.t).join('');
  if (!plain.trim()) return null;
  const textSegs = segs.filter((s) => s.t.trim() && s.t !== '\t');
  const bold = textSegs.length > 0 && textSegs.every((s) => s.b);
  const caps = textSegs.length > 0 && textSegs.every((s) => s.caps || !/[a-z]/.test(s.t));
  // Size: the size most of the characters have.
  const w = {};
  for (const s of textSegs) w[s.size] = (w[s.size] || 0) + s.t.trim().length;
  const sz = +Object.entries(w).sort((a, b) => b[1] - a[1])[0]?.[0] || size;
  // Markdown, merging neighbouring runs of the same kind; whole-line bold is left to the line.
  let md = '', cur = null;
  const flush = () => {
    if (!cur) return;
    let t = cur.t.replace(/([*\\])/g, '\\$1');
    const lead = /^\s*/.exec(t)[0], trail = /\s*$/.exec(t)[0];
    t = t.trim();
    if (t) {
      if (cur.i) t = '*' + t + '*';
      if (cur.b && !bold) t = '**' + t + '**';
      if (cur.href && /^(https?:|mailto:)/i.test(cur.href)) t = '[' + t + '](' + cur.href.replace(/^mailto:/i, 'mailto:') + ')';
    }
    md += lead + t + trail;
    cur = null;
  };
  for (const s of segs) {
    if (s.t === '\t') { flush(); md += '\t'; continue; }
    if (cur && cur.b === s.b && cur.i === s.i && cur.href === s.href) cur.t += s.t;
    else { flush(); cur = { ...s }; }
  }
  flush();
  md = md.replace(/[  ]+/g, ' ').replace(/ ?\t ?/g, '\t').replace(/\t{2,}/g, '\t').replace(/^\t+|\t+$/g, '').trim();
  if (!md) return null;
  const cols = md.split('\t');
  return { text: md, size: sz, bold, caps: caps && /[A-Za-z]{3}/.test(plain), ...(cols.length > 1 ? { cols } : {}) };
}
