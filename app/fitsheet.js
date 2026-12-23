// "Fit to a form": the open version's date filter (only work from a year on, in chosen sections)
// and page limit. Many grant and job forms ask for "the last 5 years" and "at most 2 pages".
// The filter lives on the CV while the version is open (cv.since; model.js sinceOut), the limit
// on the version's record (pageLimit: a warning on the page, nothing is cut).

import { currentVersion } from './versions.js?v=2026-12-23.06';
import { datable, filterByDefault, sinceOut, secTitle } from './model.js?v=2026-12-23.06';
import { toPlain } from './text.js?v=2026-12-23.06';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Publications in the filter's sections with no year, which it can't leave out: said, so an old one isn't missed.
export function noYear(cv, since) {
  let n = 0;
  if (since && since.from) for (const s of cv.sections) if (s.kind === 'publications' && !s.hidden && since.secs.includes(s.id)) n += s.items.filter((it) => !it.hidden && !String(it.year || '').trim() && !String(it.status || '').trim()).length;
  return n;
}
export const noYearSays = (n) => n ? n + (n === 1 ? ' publication has' : ' publications have') + ' no year, so ' + (n === 1 ? 'it stays' : 'they stay') + ' in' : '';
// Entries a filter would leave out (those not already left out by hand).
export function sinceCount(cv, since) {
  const at = { ...cv, since };
  let n = 0;
  for (const s of cv.sections) {
    if (s.hidden) continue;
    for (const it of s.items) {
      if (it.hidden) continue;
      if (s.kind === 'talks') { for (const e of it.events || []) if (!e.hidden && sinceOut(at, s, e)) n++; }
      else if (sinceOut(at, s, it)) n++;
    }
  }
  return n;
}

// The menu's line for it: "Since 2020 · 2 pages", or empty.
export function fitSummary(cv) {
  const v = currentVersion(cv), bits = [];
  if (cv.since && cv.since.from) bits.push('Since ' + cv.since.from);
  if (v && v.pageLimit) bits.push(v.pageLimit + (v.pageLimit === 1 ? ' page' : ' pages'));
  return bits.join(' · ');
}

export const yearOptions = (from, y = new Date().getFullYear()) => '<option value="">Any year</option>' +
  Array.from({ length: y - 1979 }, (_, i) => y - i).map((x) => '<option value="' + x + '"' + (from === x ? ' selected' : '') + '>' + x + ' on' + (x === y - 5 ? ' (the last 5 years)' : x === y - 6 ? ' (the last 6 years)' : '') + '</option>').join('');
export const limitOptions = (limit) => '<option value="">No limit</option>' +
  [1, 2, 3, 4, 5, 6, 8, 10].map((k) => '<option value="' + k + '"' + (limit === k ? ' selected' : '') + '>' + k + (k === 1 ? ' page' : ' pages') + '</option>').join('');

// What a new version is for: a name to start from, and what such forms usually ask for (shown, to change).
export const PURPOSES = {
  grant: { label: 'A grant', name: 'Grant', years: 5, limit: 2 },
  job: { label: 'A job', name: 'Job market' },
  web: { label: 'My website', name: 'Website' },
  other: { label: 'Other', name: '' },
};
// The open version, fitted: work from a year on (in the sections usually cut so), and so many pages. 0: neither.
export function fitTo(cv, from, limit) {
  const v = currentVersion(cv);
  if (from) cv.since = { from, secs: cv.since ? cv.since.secs : cv.sections.filter(filterByDefault).map((s) => s.id) }; else delete cv.since;
  if (limit) v.pageLimit = limit; else delete v.pageLimit;
  return cv.since ? sinceCount(cv, cv.since) : 0;
}

export function makeFitSheet(root, { getCv, change, announce }) {
  let back = null, secs = null;   // (secs: the sections ticked, kept while no year is chosen)
  const cv = () => getCv();

  function close() { root.hidden = true; root.innerHTML = ''; secs = null; if (back && back.isConnected) back.focus(); }

  function html() {
    const c = cv(), v = currentVersion(c), since = c.since || null;
    const ticked = new Set(since ? since.secs : secs);
    const list = c.sections.filter(datable);
    const n = since ? sinceCount(c, since) : 0;
    return '<div class="sheet fits" role="dialog" aria-modal="true" aria-labelledby="fitH">' +
      '<div class="shd"><h2 id="fitH">Fit “' + esc(v.name) + '” to a form</h2><button type="button" class="b" data-x="close">Done</button></div><div class="sbody">' +
      '<p class="hint">For forms that ask for recent work only, or a CV of so many pages. Only this version changes; your entries stay as they are.</p>' +
      // The date filter
      '<section class="fitopt"><h3>Recent work only</h3>' +
      '<label class="fld"><span>Show entries from</span><select data-x="from">' + yearOptions(since && since.from) + '</select></label>' +
      '<fieldset class="fitsecs"><legend>In these sections</legend>' +
      list.map((s) => '<label class="chk"><input type="checkbox" data-sec="' + esc(s.id) + '"' + (ticked.has(s.id) ? ' checked' : '') + '> ' + esc(toPlain(secTitle(s))) + '</label>').join('') +
      '</fieldset>' +
      '<p class="hint" role="status">' + (since ? (n ? n + (n === 1 ? ' entry' : ' entries') + ' from before ' + since.from + ' left out.' : 'Nothing is from before ' + since.from + '.') + ' ' + (noYear(c, since) ? '<b>' + noYearSays(noYear(c, since)) + '.</b> ' : '') : '') +
      'Undated, ongoing (“2015–present”) and forthcoming entries stay. Posts and degrees are usually listed in full, so they start unticked.</p></section>' +
      // The page limit
      '<section class="fitopt"><h3>Page limit</h3>' +
      '<label class="fld"><span>Fit on</span><select data-x="limit">' + limitOptions(v.pageLimit) + '</select></label>' +
      '<p class="hint">In Page view the page count turns amber when it’s over, and the pages past the limit are marked. Nothing is cut: leave out entries, or choose a tighter style, to fit.' + (getCv().versions.length > 1 ? ' (In Style, this version can have its own.)' : '') + '</p></section>' +
      '</div></div>';
  }
  function draw(focus) {
    const was = root.hidden ? 0 : (root.querySelector('.sbody') || {}).scrollTop || 0;
    root.innerHTML = html(); root.hidden = false;
    const body = root.querySelector('.sbody'); if (body) body.scrollTop = was;
    const el = focus && root.querySelector(focus); (el || root.querySelector('[data-x="from"]')).focus({ preventScroll: true });
  }

  root.addEventListener('click', (e) => { if (e.target === root || e.target.closest('[data-x="close"]')) close(); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  root.addEventListener('change', (e) => {
    const t = e.target, c = cv(), v = currentVersion(c);
    if (t.dataset.x === 'from') {
      if (t.value) { c.since = { from: +t.value, secs: c.since ? c.since.secs : [...secs] }; change('Only entries from ' + t.value + ' on'); }
      else { if (c.since) secs = c.since.secs; delete c.since; change('No date filter'); }
      draw('[data-x="from"]');
      const n = c.since ? sinceCount(c, c.since) : 0;
      announce(c.since ? n + (n === 1 ? ' entry' : ' entries') + ' left out' : 'Every year shown');
      return;
    }
    if (t.dataset.sec) {
      const list = new Set(c.since ? c.since.secs : secs);
      if (t.checked) list.add(t.dataset.sec); else list.delete(t.dataset.sec);
      const keep = c.sections.filter((s) => list.has(s.id)).map((s) => s.id);   // (in the CV's order)
      if (c.since) { c.since.secs = keep; change(); } else secs = keep;
      draw('[data-sec="' + CSS.escape(t.dataset.sec) + '"]'); return;
    }
    if (t.dataset.x === 'limit') {
      if (t.value) v.pageLimit = +t.value; else delete v.pageLimit;
      change(t.value ? 'Page limit ' + t.value : 'No page limit'); draw('[data-x="limit"]');
    }
  });

  return {
    open(from) {
      back = from || document.activeElement;
      const c = cv(); secs = c.since ? null : c.sections.filter(filterByDefault).map((s) => s.id);
      draw();
    },
  };
}
