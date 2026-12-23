// "Your year": what happened in a year (or an academic year), read off the CV's own dates, to copy
// into an annual report. Nothing is stored in the CV. The sheet is yearsheet.js.

import { spans, ym, talkTitle, secTitle, dateKey } from './model.js?v=2026-12-23.04';
import { inVersion } from './versions.js?v=2026-12-23.04';
import { formatPubStyled, resolveStyle } from './cvstyle.js?v=2026-12-23.04';
import { toHtml, toPlain, toBlockHtml, blocks } from './text.js?v=2026-12-23.04';

const str = (x) => String(x ?? '').trim();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The twelve months from month `start` (1 = January) of year y, as months since year 0.
export function period(y, start = 1) {
  const from = y * 12 + start - 1, to = from + 11;
  return { y, start, from, to, label: start === 1 ? String(y) : MON[start - 1] + ' ' + y + '–' + MON[(start + 10) % 12] + ' ' + (y + 1) };
}
// The one to open on: the current, or in its first three months the one just ended (that's when reports are due).
export function periodNow(now, start = 1) {
  const m = now - (start - 1), y = Math.floor(m / 12);
  return period(m % 12 < 3 ? y - 1 : y, start);
}

// How a date sits in the period: { state: 'new' (began or happened in it) | 'on' (carried on), unsure
// (only a year is given, and it's partly outside), ended }, or null.
export function sits(text, p) {
  let on = null;
  for (const x of spans(text)) {
    if (x.lo <= p.to && x.hi >= p.from) return { state: 'new', unsure: x.lo < p.from || x.hi > p.to };
    if (x.lo < p.from && x.end >= p.from) on = { state: 'on', ended: x.end <= p.to };
  }
  return on;
}

// [{ s, title, rows: [{ id, it, ev?, state: 'new' | 'on' | 'wip', note, out }] }], in the CV's order.
// now: this month. out: in none of the CV's versions.
export function yearOf(cv, p, now) {
  const inP = (d) => { const n = ym(d); return n != null && n >= p.from && n <= p.to; };
  // (Work in progress and forthcoming are as they stand today: for the current year, or one lately over.)
  const lately = p.from <= now && p.to >= now - 6;
  const versions = cv.versions && cv.versions.length ? cv.versions : null;
  const inAny = (s, x, up) => (versions ? versions.some((v) => [s, up, x].every((t) => !t || !t.id || inVersion(cv, v, t.id))) : ![s, up, x].some((t) => t && t.hidden));
  const out = [];
  for (const s of cv.sections) {
    if (s.kind === 'text') continue;
    const rows = [], put = (it, ev, r) => r && rows.push({ id: (ev || it).id, it, ...(ev ? { ev } : {}), note: '', ...r, out: !inAny(s, ev || it) });
    const dated = (text) => {
      const w = sits(text, p); if (!w) return null;
      return { state: w.state, note: w.unsure ? 'Only a year is given: check it belongs here' : w.ended ? 'Ended this year' : w.state === 'on' ? 'Carried on' : '' };
    };
    for (const it of s.items) {
      if (s.kind === 'talks') {
        for (const ev of it.events || []) {
          const r = dated(ev.date); if (r && spans(ev.date).every((x) => x.lo > now)) r.note = 'Coming up';
          put(it, ev, r);
        }
      } else if (s.kind === 'publications') {
        if (/^\d{4}/.test(str(it.year))) put(it, null, dated(it.year));
        else if (str(it.title) && (lately || inP(it.statusAt))) {
          const soon = /forthcoming|in press|accepted|to appear/i.test(str(it.year) + ' ' + str(it.status));
          put(it, null, { state: soon ? 'new' : 'wip', note: soon ? 'Forthcoming, as it stands today' : 'In progress, as it stands today' });
        }
      } else if (str(it.text)) {
        const d = str(it.date) || it.text;
        if (spans(d).length) put(it, null, dated(d));
        // (No date: new if it was put on the CV in Vita that year.)
        else if (!s.inline && !it.via && !it.about && inP(it.added)) put(it, null, { state: 'new', note: 'No date; added to your CV this year' });
      }
    }
    if (s.kind === 'talks') rows.sort((a, b) => dateKey(b.ev) - dateKey(a.ev));
    if (rows.length) out.push({ s, title: toPlain(secTitle(s)), rows });
  }
  return out;
}

// The years there's something to report from, newest first.
export function yearsIn(cv, now, start = 1) {
  let lo = Infinity;
  for (const s of cv.sections) if (s.kind !== 'text') for (const it of s.items) for (const x of it.events || [it]) for (const sp of spans(x.date || x.year || x.text)) lo = Math.min(lo, sp.lo);
  const last = Math.floor((now - start + 1) / 12), first = Math.max(last - 60, Math.min(last - 1, Number.isFinite(lo) ? Math.floor((lo - start + 1) / 12) : last));
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}

// An entry's line, in the CV's *italics* and [links](…).
export function lineOf(cv, s, r) {
  if (r.ev) {
return (str(r.ev.date) ? str(r.ev.date) + ': ' : '') + str(talkTitle(r.it, r.ev)).replace(/([^.?!”])$/, '$1.') + ' ' + str(r.ev.venue) + (r.ev.refereed ? ' (refereed)' : '');
  }
  if (s.kind === 'publications') return formatPubStyled(r.it, cv.person.citeName, resolveStyle(cv.style || {}));
  return (str(r.it.date) ? str(r.it.date).replace(/[–-]$/, '–present') + ': ' : '') + str(r.it.text);
}

// The chosen rows as text and as HTML: a heading for each section, its groups in bold, a list under each.
export function asText(cv, secs, p) {
  const name = str(cv.person && cv.person.name), head = (name ? name + ', ' : '') + p.label;
  let text = head + '\n', html = '<h2>' + toHtml(head) + '</h2>';
  for (const { s, title, rows } of secs) {
    text += '\n' + title + '\n'; html += '<h3>' + toHtml(title) + '</h3>';
    let g = null, open = false;
    for (const r of rows) {
      const here = s.kind === 'talks' ? '' : [r.it.group, r.it.subgroup].map(str).filter(Boolean).join(', ');
      if (here !== g) {
        if (open) html += '</ul>'; open = false; g = here;
        if (here) { text += toPlain(here) + '\n'; html += '<p><b>' + toHtml(here) + '</b></p>'; }
      }
      if (!open) { html += '<ul>'; open = true; }
      const l = lineOf(cv, s, r); text += '- ' + blocks(l).map((b, i) => (b.li ? (i ? '\n  - ' : '') : i ? ' ' : '') + toPlain(b.md).replace(/\s*\n\s*/g, ' ')).join('') + '\n'; html += '<li>' + toBlockHtml(l, true) + '</li>';
    }
    if (open) html += '</ul>';
  }
  return { text, html };
}

// The chosen rows as a CV of their own, for Word: the same sections and style, nothing hidden or highlighted.
export function asCv(cv, secs, p) {
  const c = JSON.parse(JSON.stringify({ ...cv, sections: [], versions: undefined, history: undefined }));
  delete c.highlight; delete c.since; c.title = p.label;
  c.sections = secs.map(({ s, rows }) => {
    const ids = new Set(rows.map((r) => r.id)), copy = JSON.parse(JSON.stringify(s));
    const show = (x) => { delete x.hidden; delete x.hl; return x; };
    copy.items = copy.items.map((it) => (it.events ? { ...it, events: it.events.filter((e) => ids.has(e.id)).map(show) } : it)).filter((it) => (it.events ? it.events.length : ids.has(it.id))).map(show);
    return show(copy);
  });
  return c;
}
