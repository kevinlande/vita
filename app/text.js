// Inline text in Vita is a small Markdown: **bold**, *italic*, [label](url),
// and a line break as "\n". Everything else is plain Unicode (– — “ ” é). In an entry's text a
// line starting "- " or "• " is a bullet under it (blocks, below).
// This file turns that into HTML or LaTeX, and turns LaTeX into it.

// ---- Markdown -> tokens -------------------------------------------------

// Parse inline markdown into a tree: strings and {t:'b'|'i'|'a'|'br', c:[...], href}
export function parseInline(s) {
  let i = 0;
  function run(stop) {
    const out = [];
    let buf = '';
    const flush = () => { if (buf) { out.push(buf); buf = ''; } };
    while (i < s.length) {
      if (stop && s.startsWith(stop, i)) { flush(); i += stop.length; return { out, closed: true }; }
      const ch = s[i];
      if (ch === '\\' && i + 1 < s.length && '*[]()\\'.includes(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
      if (ch === '\n') { flush(); out.push({ t: 'br' }); i++; continue; }
      if (s.startsWith('**', i)) {
        const save = i; i += 2; flush();
        const r = run('**');
        if (r.closed) { out.push({ t: 'b', c: r.out }); continue; }
        i = save; buf += '**'; i += 2; continue;
      }
      if (ch === '*') {
        const save = i; i += 1; flush();
        const r = run('*');
        if (r.closed) { out.push({ t: 'i', c: r.out }); continue; }
        i = save; buf += '*'; i += 1; continue;
      }
      if (ch === '[') {
        const close = findLinkEnd(s, i);
        if (close) {
          flush();
          const label = s.slice(i + 1, close.labelEnd);
          const href = s.slice(close.labelEnd + 2, close.end);
          const sub = parseInline(label);
          out.push({ t: 'a', href, c: sub });
          i = close.end + 1; continue;
        }
      }
      buf += ch; i++;
    }
    flush();
    return { out, closed: false };
  }
  return run(null).out;
}

// "[label](url)" starting at i; label may hold nested [..] and markup.
function findLinkEnd(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) {
        if (s[j + 1] !== '(') return null;
        const end = s.indexOf(')', j + 2);
        if (end < 0) return null;
        return { labelEnd: j, end };
      }
    }
  }
  return null;
}

// ---- tokens -> HTML / LaTeX / plain ------------------------------------

const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toHtml(md) {
  if (md == null || md === '') return '';
  const walk = (nodes) => nodes.map((n) => {
    if (typeof n === 'string') return escHtml(n);
    if (n.t === 'br') return '<br>';
    if (n.t === 'b') return '<strong>' + walk(n.c) + '</strong>';
    if (n.t === 'i') return '<em>' + walk(n.c) + '</em>';
    if (n.t === 'a') return '<a href="' + escHtml(fullUrl(n.href)) + '">' + walk(n.c) + '</a>';
    return '';
  }).join('');
  return walk(parseInline(String(md)));
}

export function toPlain(md) {
  if (md == null) return '';
  const walk = (nodes) => nodes.map((n) => typeof n === 'string' ? n : n.t === 'br' ? '\n' : walk(n.c)).join('');
  return walk(parseInline(String(md)));
}

// ---- bullets under an entry ----------------------------------------------
// Text as blocks: runs of ordinary lines ({ md }) and bullets ({ li: true, md }).
const BUL = /^[ \t]*[-•][ \t]+(?=\S)/;
export const hasBullets = (md) => String(md ?? '').split('\n').some((l) => BUL.test(l));
export function blocks(md) {
  const out = [];
  for (const l of String(md ?? '').split('\n')) {
    const last = out[out.length - 1];
    if (BUL.test(l)) out.push({ li: true, md: l.replace(BUL, '') });
    else if (last && !last.li) last.md += '\n' + l;
    else if (l.trim() || !out.length) out.push({ md: l });
  }
  return out.length > 1 && !out[0].md.trim() ? out.slice(1) : out;
}
// The text before the first bullet, and from it on (no bullets: all of it, and '').
export function splitLead(md) {
  const ls = String(md ?? '').split('\n'), i = ls.findIndex((l) => BUL.test(l));
  return i < 0 ? [String(md ?? ''), ''] : [ls.slice(0, i).join('\n').trim(), ls.slice(i).join('\n')];
}
// A date printed after the text goes after its first part, before the bullets.
export function withDate(md, date) {
  if (!date) return md;
  const [lead, rest] = splitLead(md);
  return (lead || !rest ? lead + ', ' : '') + date + (rest ? '\n' + rest : '');
}
// (Spans, so they can sit in a paragraph; list: a real list, for the clipboard.)
export function toBlockHtml(md, list) {
  if (!hasBullets(md)) return toHtml(md);
  let out = '', open = false;
  const [ul, li, eul, eli] = list ? ['<ul>', '<li>', '</ul>', '</li>'] : ['<span class="bul" role="list">', '<span role="listitem">', '</span>', '</span>'];
  for (const b of blocks(md)) {
    if (!!b.li !== open) { out += open ? eul : ul; open = !!b.li; }
    out += b.li ? li + toHtml(b.md) + eli : toHtml(b.md);
  }
  return out + (open ? eul : '');
}
// (\vitabul is defined in tex.js when the CV has bullets.)
export function toBlockTex(md) {
  if (!hasBullets(md)) return toTex(md);
  return blocks(md).map((b, i) => (b.li ? '\\vitabul{' + toTex(b.md) + '}' : (i ? '\n\n' : '') + toTex(b.md))).join('');
}

export function fullUrl(u) {
  if (/^[a-z]+:/i.test(u)) return u;
  if (/^[^@\s]+@[^@\s]+$/.test(u)) return 'mailto:' + u;
  return 'https://' + u;
}

const TEX_CHARS = {
  '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_', '{': '\\{', '}': '\\}',
  '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '\\': '\\textbackslash{}',
  '–': '--', '—': '---', '“': '``', '”': "''", '‘': '`', '’': "'", ' ': '~', '…': '\\ldots{}',
};

export function escTex(s) {
  // "x. y" after an initial gets a normal space; LaTeX would treat "K. Lande" fine, but
  // "F. de" after a capital is fine too, so only abbreviations need "\ ". Keep it simple.
  return s.replace(/[&%$#_{}~^\\–—“”‘’ …]/g, (c) => TEX_CHARS[c]);
}

export function toTex(md) {
  if (md == null || md === '') return '';
  const walk = (nodes) => nodes.map((n) => {
    if (typeof n === 'string') return escTex(n);
    if (n.t === 'br') return '\n\n';
    if (n.t === 'b') return '\\textbf{' + walk(n.c) + '}';
    if (n.t === 'i') return '\\emph{' + walk(n.c) + '}';
    if (n.t === 'a') return '\\href{' + n.href.replace(/[%#&_]/g, (c) => '\\' + c) + '}{' + walk(n.c) + '}';
    return '';
  }).join('');
  return walk(parseInline(String(md)));
}

// ---- LaTeX -> Markdown --------------------------------------------------

const ACCENTS = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇', u: '̆', v: '̌', H: '̋', c: '̧', k: '̨' };

// Read a {group} at s[i] === '{'; returns [content, indexAfter].
export function readGroup(s, i) {
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return [s.slice(i + 1, j), j + 1]; }
  }
  return [s.slice(i + 1), s.length];
}

export function readOpt(s, i) {
  if (s[i] !== '[') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}') depth--;
    else if (s[j] === ']' && depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

function skipSpace(s, i) { const st = i; while (i < s.length && /[ \t\n]/.test(s[i])) i++; return /\n[ \t]*\n/.test(s.slice(st, i)) ? st : i; }

// Convert an inline LaTeX fragment to Markdown.
export function texToMd(src) {
  src = String(src ?? '').replace(/\\fontsize\{[^{}]*\}\{[^{}]*\}(\\selectfont)?\s?/g, '');   // (a size's numbers aren't text)
  let s = String(src).replace(/\r\n?/g, '\n');
  // Drop comments (a % not preceded by a backslash), keeping the line break.
  s = s.replace(/(^|[^\\])%.*$/gm, '$1');
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const m = /^\\([a-zA-Z]+|[\s\S])?/.exec(s.slice(i)); if (!m[1]) { i++; continue; }
      const name = m[1];
      i += m[0].length;
      if (/^[a-zA-Z]+$/.test(name)) {
        // Accent commands with letters (\v{s}, \c c)
        if (ACCENTS[name] && name.length === 1) {
          let arg;
          if (s[i] === '{') { const g = readGroup(s, i); arg = g[0]; i = g[1]; } else { i = skipSpace(s, i); arg = s[i]; i++; }
          out += (texToMd(arg) + ACCENTS[name]).normalize('NFC');
          continue;
        }
        const arg = () => { i = skipSpace(s, i); const g = readGroup(s, i); if (!g) return ''; i = g[1]; return g[0]; };
        switch (name) {
          case 'textbf': out += '**' + texToMd(arg()).trim() + '**'; break;
          case 'emph': case 'textit': case 'textsl': out += '*' + texToMd(arg()).trim() + '*'; break;
          case 'texttt': case 'textrm': case 'textsc': case 'mbox': case 'text': out += texToMd(arg()); break;
          case 'href': { const u = arg(); const l = texToMd(arg()); out += '[' + l + '](' + u.replace(/\\([%#&_])/g, '$1') + ')'; break; }
          case 'url': { const u = arg().replace(/\\([%#&_])/g, '$1'); out += '[' + u + '](' + u + ')'; break; }
          case 'email': { const u = arg(); out += '[' + u + '](mailto:' + u + ')'; break; }
          case 'em': case 'it': case 'itshape': out += '\u0001I'; break; // marker: italic till group end
          case 'bf': case 'bfseries': out += '\u0001B'; break;
          case 'small': case 'footnotesize': case 'normalsize': case 'large': case 'raggedright': case 'centering':
          case 'noindent': case 'hfill': case 'protect': case 'phantomsection': case 'newline': break;
          case 'ldots': case 'dots': out += '…'; break;
          case 'today': out += '{{today}}'; break;
          case 'vspace': case 'hspace': i = skipSpace(s, i); if (s[i] === '*') i++; arg(); break;
          case 'vitabul': out += '\n\n- ' + texToMd(arg()).trim() + '\n\n'; break;   // (Vita's own bullets, tex.js)
          case 'BibTeX': out += 'BibTeX'; break;
          case 'Matlab': out += 'Matlab'; break;
          case 'textasciitilde': out += '~'; break;
          case 'i': out += 'ı'; break;
          case 'ss': out += 'ß'; break;
          case 'o': out += 'ø'; break;
          case 'ae': out += 'æ'; break;
          default: { // unknown: keep its argument text
            if (s[skipSpace(s, i)] === '{') out += texToMd(arg());
          }
        }
        // a command word eats following spaces
        if (/^[a-zA-Z]+$/.test(name) && !['textbf', 'emph', 'textit', 'href', 'url', 'texttt', 'email', 'textsl', 'textrm', 'textsc', 'mbox', 'text'].includes(name)) {
          while (s[i] === ' ') i++;
        }
        continue;
      }
      // Symbol commands
      if (ACCENTS[name]) {
        let arg;
        if (s[i] === '{') { const g = readGroup(s, i); arg = g[0]; i = g[1]; } else { i = skipSpace(s, i); arg = s[i]; i++; }
        out += (texToMd(arg) + ACCENTS[name]).normalize('NFC');
        continue;
      }
      if ('&%$#_{}'.includes(name)) { out += name; continue; }
      if (name === ' ' || name === '\n') { out += ' '; continue; }
      if (name === ',' || name === '/' || name === '-') continue;
      if (name === '\\') { out += '\n'; continue; }
      out += name;
      continue;
    }
    if (c === '{') {
      const g = readGroup(s, i); i = g[1];
      let inner = texToMd(g[0]);
      // {\em x} / {\bf x}
      inner = inner.replace(/\u0001I\s*([\s\S]*)$/, (m, x) => x.trim() ? '*' + x.trim() + '*' + (/\s$/.test(x) ? ' ' : '') : '');
      inner = inner.replace(/\u0001B\s*([\s\S]*)$/, (m, x) => x.trim() ? '**' + x.trim() + '**' : '');
      out += inner;
      continue;
    }
    if (c === '}') { i++; continue; }
    if (c === '$') { // tiny math: superscripts, symbols
      const end = s.indexOf('$', i + 1);
      const math = s.slice(i + 1, end < 0 ? s.length : end);
      i = end < 0 ? s.length : end + 1;
      out += math.replace(/\^\{?([^}]*)\}?/g, '$1').replace(/\\ast|\*/g, '*').replace(/\\?\|/g, '|').replace(/\\cdot/g, '·');
      continue;
    }
    if (c === '~') { out += ' '; i++; continue; }
    if (s.startsWith('---', i)) { out += '—'; i += 3; continue; }
    if (s.startsWith('--', i)) { out += '–'; i += 2; continue; }
    if (s.startsWith('``', i)) { out += '“'; i += 2; continue; }
    if (s.startsWith("''", i)) { out += '”'; i += 2; continue; }
    if (c === '`') { out += '‘'; i++; continue; }
    if (c === "'") { out += '’'; i++; continue; }
    out += c; i++;
  }
  // Unclosed declarations at top level
  out = out.replace(/\u0001I\s*([\s\S]*)$/, (m, x) => '*' + x.trim() + '*').replace(/\u0001B\s*([\s\S]*)$/, (m, x) => '**' + x.trim() + '**');
  return out;
}

// Normalise whitespace in imported text: single spaces, paragraph breaks as "\n".
export function tidy(md) {
  return md.replace(/[ \t]*\n[ \t]*\n\s*/g, '\u0002').replace(/\s+/g, ' ').replace(/\u0002/g, '\n').trim()
    .replace(/\*\*\s+\*\*/g, ' ').replace(/\*\*([^*]*?)\s+\*\*/g, '**$1** ').replace(/ +/g, ' ')
    .replace(/“{2,}/g, '“').replace(/”{2,}/g, '”').trim(); // a doubled ```` in the source is a typo
}
