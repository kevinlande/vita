// A PDF -> lines for the importer (importfind.js), using PDF.js (Linden's vendored build,
// loaded only when a PDF is chosen). Text pieces are grouped into lines by their baseline;
// a wide gap within a line becomes a column (a date column); bold and italic come from the
// fonts, links from the link annotations. Lines repeated at the top or bottom of the pages
// (running heads, page numbers) are marked so the finder drops them. A continuation line
// (indented under the text above, or carrying on a full line) is marked join.
//
// A line: { text, size, bold, caps, center, indent, page, edge, join, cols }

const PDFJS = './vendor/pdf.js/6.5.438/pdf.min.mjs';
const WORKER = './vendor/pdf.js/6.5.438/pdf.worker.min.mjs';

export async function loadPdfjs() {
  const lib = await import(PDFJS);
  lib.GlobalWorkerOptions.workerSrc = new URL(WORKER, import.meta.url).href;
  return lib;
}

// bytes -> lines. lib: PDF.js (tests pass their own).
export async function pdfLines(bytes, lib) {
  lib = lib || await loadPdfjs();
  const task = lib.getDocument({ data: bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes), isEvalSupported: false, fontExtraProperties: true });
  const doc = await task.promise;
  const pages = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const [w, h] = [page.view[2] - page.view[0], page.view[3] - page.view[1]];
      const tc = await page.getTextContent();
      // Fonts (bold, italic) are known once the page's drawing has been read.
      const fonts = {};
      try {
        await page.getOperatorList();
        for (const f of Object.keys(tc.styles)) { try { const o = page.commonObjs.get(f); fonts[f] = { bold: !!(o.bold || o.black || /bold|black|heavy|semibold|demi/i.test(o.name || '')), italic: !!(o.italic || /italic|oblique/i.test(o.name || '')) }; } catch { /* unknown */ } }
      } catch { /* bold and italic unknown */ }
      let links = [];
      try { links = (await page.getAnnotations()).filter((a) => a.subtype === 'Link' && (a.url || a.unsafeUrl)).map((a) => ({ rect: a.rect, url: a.url || a.unsafeUrl })); } catch { /* none */ }
      const items = tc.items.filter((it) => it.str !== undefined).map((it) => ({ ...it, str: unspace(unligate(it.str)) })).map((it) => {
        const [a, b, , d, x, y] = it.transform;
        const size = Math.hypot(a, b) || Math.abs(d);
        const f = fonts[it.fontName] || {};
        const href = links.find((l) => x + it.width / 2 >= l.rect[0] && x + it.width / 2 <= l.rect[2] && y + size / 3 >= l.rect[1] && y + size / 3 <= l.rect[3]);
        return { str: it.str, x, y, w: it.width, size, bold: f.bold, italic: f.italic, href: href && href.url, upright: Math.abs(b) < 0.01 };
      });
      pages.push({ w, h, items });
      page.cleanup();
    }
  } finally { task.destroy(); }
  if (!pages.some((p) => p.items.some((it) => it.str.trim()))) {
    const e = new Error('This PDF has no text in it: it’s probably a scan (pictures of pages). Open it in Word or Google Docs, which can read scans, save it as .docx, and import that.');
    e.scan = true; throw e;
  }
  return itemsToLines(pages);
}

// Ligatures as letters: Unicode's (ﬁ ﬂ ﬀ ﬃ ﬄ) and Apple's private-use fi and fl, which
// Chrome and Pages write for Mac fonts.
const LIG = { '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\uFB05': 'st', '\uFB06': 'st', '\uF001': 'fi', '\uF002': 'fl' };
export const unligate = (s) => s.replace(/[\uFB00-\uFB06\uF001\uF002]/g, (c) => LIG[c]);

// (Not "(2022)." at the start of a line: that's a wrapped APA reference.)
// Letter-spaced capitals come out as "E M P L OY M E N T": close them up (words stay apart
// where the gap was wider).
export function unspace(str) {
  if (!/^(?:\S{1,2} +){3,}\S{1,2}$/.test(str.trim())) return str;
  return str.trim().split(/ {2,}/).map((w) => w.replace(/ /g, '')).join(' ');
}

const DATE_START = /^\(?((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Spring|Summer|Fall|Autumn|Winter)[a-z]*\.?\s+)?(19|20)\d\d\b(?![a-z]?\)\.)/i;

// pages: [{ w, h, items: [{ str, x, y, w, size, bold, italic, href, upright }] }] -> lines
// A page set in two columns (a narrow one beside a wide one, each with its own headings): the
// left column is read first, then the right, as if the right one were set below it. Not a margin
// of headings, nor a column of dates: each side has to carry a good share of the words.
const DATEISH = /^[\s(]*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|spring|summer|fall|autumn|winter)[a-z.]*\s*)?(?:\d{1,2},?\s*)?(?:19|20)\d\d|^\s*(?:present|current|now)\b/i;
export function splitColumns(p) {
  const items = p.items.filter((it) => it.str.trim());
  if (items.length < 30) return null;
  const x0 = Math.min(...items.map((i) => i.x)), x1 = Math.max(...items.map((i) => i.x + i.w)), wd = x1 - x0;
  const top = Math.max(...items.map((i) => i.y)), low = Math.min(...items.map((i) => i.y));
  // A name across the top may cross the gap between the columns, and so may a page number at the foot.
  const header = (it) => it.y > top - (top - low) * 0.12 || (it.y < low + (top - low) * 0.04 && it.str.trim().length <= 12);
  let best = null;
  for (let g = x0 + wd * 0.22; g < x0 + wd * 0.62; g += 2) {
    if (items.some((it) => !header(it) && it.x < g - 1 && it.x + it.w > g + 1)) continue;
    const L = items.filter((it) => it.x + it.w <= g + 1), R = items.filter((it) => it.x >= g - 1);
    if (L.length < 10 || R.length < 10) continue;
    const chars = (a) => a.reduce((n, it) => n + it.str.trim().length, 0), all = chars(items);
    if (chars(L) < all * 0.2 || chars(R) < all * 0.2) continue;
    const dates = (a) => a.filter((it) => DATEISH.test(it.str)).length / a.length;
    // (A column of dates is almost all dates; a column of dated entries has its words too.)
    if (dates(L) > 0.7 || dates(R) > 0.7) continue;
    // Each side has lines of its own (not one column of labels beside the text).
    const rowsOf = (a) => new Set(a.map((it) => Math.round(it.y))).size;
    if (rowsOf(L) < 8 || rowsOf(R) < 8) continue;
    const gap = Math.min(...R.map((it) => it.x)) - Math.max(...L.map((it) => it.x + it.w));
    if (gap < 8) continue;
    if (!best || gap > best.gap) best = { g, gap, L, R };
  }
  if (!best) return null;
  const shift = Math.min(...best.R.map((it) => it.x)) - x0, drop = top - low + 40;
  const L = items.filter((it) => !best.R.includes(it));
  return { ...p, h: p.h + drop, items: [...L.map((it) => ({ ...it, y: it.y + drop })), ...best.R.map((it) => ({ ...it, x: it.x - shift }))] };
}

export function itemsToLines(pages) {
  pages = pages.map((p) => splitColumns(p) || p);
  const lines = [];
  // The left margin: where most lines start.
  const lefts = {};
  for (const p of pages) for (const it of p.items) if (it.str.trim()) lefts[Math.round(it.x)] = (lefts[Math.round(it.x)] || 0) + 1;
  // A margin column (headings in the margin): most lines start at a body column well to the
  // right of where the leftmost lines start.
  const starts = {}, after = {};
  let minX = Infinity;
  const rowsOf = (p) => {
    const byY = {};
    for (const it of p.items) if (it.str.trim()) (byY[Math.round(it.y)] ||= []).push(it);
    return Object.values(byY).map((r) => r.sort((a, b) => a.x - b.x));
  };
  for (const p of pages) for (const r of rowsOf(p)) { starts[Math.round(r[0].x)] = (starts[Math.round(r[0].x)] || 0) + 1; minX = Math.min(minX, r[0].x); }
  // Where the body text starts on rows that begin at the far left after a gap.
  for (const p of pages) for (const r of rowsOf(p)) {
    if (Math.abs(r[0].x - minX) > 2) continue;
    for (let k = 1; k < r.length; k++) if (r[k].x - (r[k - 1].x + r[k - 1].w) > Math.max(6, r[k].size)) { const x = Math.round(r[k].x); after[x] = (after[x] || 0) + 1; break; }
  }
  const near = (tab, x) => Object.entries(tab).filter(([k]) => Math.abs(+k - x) <= 3).reduce((a, [, n]) => a + n, 0);
  const cands = Object.keys(starts).map(Number).filter((x) => x > minX + 40);
  let margin = null, best = 0;
  for (const x of cands) { const score = Math.min(near(starts, x), near(after, x)); if (near(after, x) >= 2 && near(starts, x) >= 2 && score > best) { best = score; margin = x; } }
  pages.forEach((p, pi) => {
    const items = p.items.filter((it) => it.str.trim() && it.upright !== false && it.size > 0);
    // Group by baseline (top of the page first).
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items) {
      const row = rows.find((r) => Math.abs(r.y - it.y) <= Math.max(1.5, Math.min(r.size, it.size) * 0.35));
      if (row) { row.items.push(it); row.size = Math.max(row.size, it.size); } else rows.push({ y: it.y, size: it.size, items: [it] });
    }
    rows.sort((a, b) => b.y - a.y);
    const left = Math.min(...rows.map((r) => Math.min(...r.items.map((i) => i.x))));
    const right = Math.max(...rows.map((r) => Math.max(...r.items.map((i) => i.x + i.w))));
    let prev = null;
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      const line = rowToLine(r.items, margin, minX);
      if (!line) continue;
      const x0 = r.items[0].x, x1 = Math.max(...r.items.map((i) => i.x + i.w));
      line.page = pi + 1;
      line.indent = Math.max(0, x0 - left);
      line.x = x0; line.end = x1; line.y = r.y; line.right = right; line.left = left;
      const mid = (x0 + x1) / 2, pageMid = (left + right) / 2;
      line.center = x0 - left > 20 && Math.abs(mid - pageMid) < (right - left) * 0.04;
      line.edge = r.y > p.h * 0.93 || r.y < p.h * 0.07;
      // Space above, in lines: a section break is more than the usual leading.
      if (prev && prev.page === line.page) line.gap = Math.round(((prev.y - r.y) / line.size) * 100) / 100;
      lines.push(line);
      prev = line;
    }
  });
  // The usual leading, and whether entries are set apart by extra space (then a line that
  // follows at the usual leading belongs to the entry above).
  const gaps = {};
  for (const l of lines) if (l.gap > 0.8 && l.gap < 1.6) { const k = Math.round(l.gap * 20) / 20; gaps[k] = (gaps[k] || 0) + 1; }
  const leading = +(Object.entries(gaps).sort((a, b) => b[1] - a[1])[0] || [1.2])[0];
  const spaced = lines.filter((l) => l.gap > leading + 0.35 && l.gap < leading + 1.3).length >= 5;
  let prev = null;
  for (const line of lines) {
    // A continuation: indented under the line above (a hanging indent, a venue under a talk)
    // or carrying on a line that ran to the right margin. Never one that starts with a date.
    if (prev && prev.page === line.page && !line.cols && !line.lead && !DATE_START.test(line.text) && Math.abs(prev.size - line.size) < 0.6 && !!prev.bold === !!line.bold) {
      const x0 = line.x, right = line.right, size = line.size;
      const close = line.gap > 0 && line.gap < 1.75;
      const tight = spaced && line.gap <= leading + 0.15 && (prev.join ? prev.entryGap : prev.gap) > leading + 0.35;
      const base = prev.join ? prev.base : prev.x;
      // A line that ran (nearly) to the margin wraps; a right-hand date column doesn't count.
      const rightCol = prev.starts.length > 1 && prev.starts[prev.starts.length - 1] > right - size * 12;
      const textEnd = rightCol ? prev.ends[prev.ends.length - 2] : prev.ends[prev.ends.length - 1];
      const full = textEnd > (rightCol ? prev.starts[prev.starts.length - 1] : right) - size * 6;
      const under = (full || tight) && x0 > base + size * 0.8 && (!prev.cols || x0 >= prev.colX - 2) && (!prev.join || Math.abs(x0 - prev.x) < 2);
      const ranOn = !prev.cols && x0 <= prev.x + 2 && prev.end > right - size * 2.5 && !/[.:;]$/.test(prev.text) && x0 - line.left < 30;
      if (close && (under || ranOn)) line.join = true;
    }
    line.base = line.join && prev ? (prev.join ? prev.base : prev.x) : line.x;
    line.entryGap = line.join && prev ? (prev.join ? prev.entryGap : prev.gap) : line.gap;
    prev = line;
  }
  for (const l of lines) for (const k of ['x', 'end', 'y', 'colX', 'base', 'entryGap', 'starts', 'ends', 'right', 'left']) delete l[k];
  return lines;
}

// Pieces on one baseline -> { text (Markdown), cols, size, bold, caps, colX }
function rowToLine(items, margin, minX = -Infinity) {
  const parts = [[]];
  let last = null, colX = null, lead = false;
  // Letter-spaced capitals ("E M P L O Y M E N T"): a space only where the gap is wider than
  // the spacing between letters.
  const singles = items.filter((i) => i.str.trim().length <= 2).length;
  let letterGap = null;
  if (items.length >= 5 && singles >= items.length * 0.6) {
    const gs = items.slice(1).map((it, k) => it.x - (items[k].x + items[k].w)).sort((a, b) => a - b);
    letterGap = gs[Math.floor(gs.length / 2)];
  }
  for (const it of items) {
    // In a margin layout, words in the margin and words in the body are two columns.
    if (last && margin != null && last.x < margin - 8 && it.x >= margin - 2 && last.x + last.w < margin - 2 && !lead) {
      parts.push([]); colX = it.x; lead = true; parts[parts.length - 1].push(it); last = it; continue;
    }
    if (last) {
      const gap = it.x - (last.x + last.w);
      const size = Math.min(it.size, last.size);
      if (gap > size * 1.6) { parts.push([]); if (colX == null) colX = it.x; }
      else if (gap > (letterGap != null ? letterGap + size * 0.2 : size * 0.12) && !/\s$/.test(last.str) && !/^\s/.test(it.str)) parts[parts.length - 1].push({ ...it, str: ' ' });
    }
    parts[parts.length - 1].push(it);
    last = it;
  }
  // A heading in the margin that reaches close to the body still makes a margin column.
  if (!lead && margin != null && parts.length > 1 && parts[0][0].x < margin - 8 && parts[1][0].x >= margin - 4) lead = true;
  const cols = parts.map(toMd).filter(Boolean);
  if (!cols.length) return null;
  // Bold and size are judged on the body (not a heading in the margin).
  const all = (lead ? parts.slice(1).flat() : items).filter((i) => i.str.trim());
  const chars = (f) => all.filter(f).reduce((a, i) => a + i.str.trim().length, 0);
  const total = chars(() => true);
  const w = {};
  for (const i of all) w[Math.round(i.size * 2) / 2] = (w[Math.round(i.size * 2) / 2] || 0) + i.str.trim().length;
  const size = +Object.entries(w).sort((a, b) => b[1] - a[1])[0][0];
  const bold = chars((i) => i.bold) >= total * 0.9;
  const plainText = all.map((i) => i.str).join('');
  const caps = !/[a-z]/.test(plainText) && /[A-Za-z]{3}/.test(plainText);
  const line = { text: cols.join('\t'), size, bold, caps, head: 0 };
  if (bold) for (let k = lead ? 1 : 0; k < cols.length; k++) cols[k] = cols[k].replace(/\*\*/g, '');
  line.text = cols.join('\t');
  if (cols.length > 1) { line.cols = cols; line.colX = colX; }
  const real = parts.filter((ps) => ps.some((i) => i.str.trim()));
  line.starts = real.map((ps) => ps[0].x);
  line.ends = real.map((ps) => Math.max(...ps.map((i) => i.x + i.w)));
  if (lead && cols.length > 1) line.lead = { margin: true };
  else if (lead && cols.length === 1 && items[0].x < margin - 8) line.lead = { margin: true, only: true };
  // (Only at the far left, or set right against the body: not a wrapped line's last words.)
  const lastEnd = items[items.length - 1].x + items[items.length - 1].w;
  if (margin != null && !lead && items[0].x < margin - 8 && lastEnd < margin + 4 && (items[0].x - minX < 3 || lastEnd > margin - size * 2.5)) line.lead = { margin: true, only: true };
  return line;
}

// Pieces -> Markdown, with bold/italic/link runs.
function toMd(pieces) {
  let md = '', cur = null;
  const flush = () => {
    if (!cur) return;
    let t = cur.str.replace(/([*\\])/g, '\\$1');
    const lead = /^\s*/.exec(t)[0], trail = /\s*$/.exec(t)[0];
    t = t.trim();
    if (t) {
      if (cur.italic) t = '*' + t + '*';
      if (cur.bold) t = '**' + t + '**';
      if (cur.href && /^(https?:|mailto:)/i.test(cur.href)) t = '[' + t + '](' + cur.href + ')';
    }
    md += lead + t + trail; cur = null;
  };
  for (const p of pieces) {
    if (cur && (!!cur.bold === !!p.bold || !p.str.trim()) && (!!cur.italic === !!p.italic || !p.str.trim()) && cur.href === p.href) cur.str += p.str;
    else { flush(); cur = { ...p }; }
  }
  flush();
  return md.replace(/\*\*\s*\*\*/g, ' ').replace(/(?<!\*)\*\s*\*(?!\*)/g, ' ').replace(/\[\s+/g, '[').replace(/\s+\]\(/g, '](').replace(/\s+/g, ' ').replace(/ ([,.;:)])/g, '$1').trim();
}
