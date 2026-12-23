// The "Your year" sheet: pick a year, untick what doesn't belong, copy the rest (or save it for Word).
// What happened in a year is worked out in year.js.

import { period, periodNow, yearOf, yearsIn, lineOf, asText, asCv } from './year.js?v=2026-12-23.03';
import { thisMonth } from './model.js?v=2026-12-23.03';
import { toHtml, toPlain } from './text.js?v=2026-12-23.03';
import { icon } from './icons.js?v=2026-12-23.03';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const noLinks = (h) => h.replace(/<a [^>]*>/g, '<span>').replace(/<\/a>/g, '</span>');   // (a click on a line ticks it)
const n = (k, one, many = one + 's') => k + ' ' + (k === 1 ? one : many);
const STARTS = [[1, 'January'], [5, 'May'], [7, 'July'], [9, 'September']];
const KEY = 'vita.yearStart';

export function makeYearSheet(root, { getCv, saveWord, announce }) {
  let back = null, p = null, secs = [], on = true;
  const picks = new Map();   // period and entry -> ticked or not, by hand (kept while Vita is open)
  const pk = (r) => p.label + '\u0001' + r.id;
  const ticked = (r) => picks.get(pk(r)) ?? (!r.out && (on || r.state !== 'on'));
  const chosen = () => secs.map((x) => ({ ...x, rows: x.rows.filter(ticked) })).filter((x) => x.rows.length);
  const $ = (q) => root.querySelector(q);

  function close() { root.hidden = true; root.innerHTML = ''; const b = document.querySelector('#side [data-year]') || back; if (b && b.isConnected) b.focus(); }
  function begin(np) { p = np; secs = yearOf(getCv(), p, thisMonth()); }

  function row(x, r, i, j) {
    const g = x.s.kind === 'talks' ? '' : [r.it.group, r.it.subgroup].filter(Boolean).map(toPlain).join(' › ');
    const note = r.out ? 'Left out of your CV' : r.note, sub = [esc(g), /check/.test(note) ? '<span class="yrchk">' + esc(note) + '</span>' : esc(note)].filter(Boolean).join(' · ');
    return '<li class="tdrow"><label class="chk tdmain"><input type="checkbox" data-r="' + i + '.' + j + '"' + (ticked(r) ? ' checked' : '') + '><span>' + noLinks(toHtml(lineOf(getCv(), x.s, r))) + (sub ? '<small>' + sub + '</small>' : '') + '</span></label></li>';
  }
  function draw(focus) {
    const cv = getCv(), now = thisMonth(), carried = secs.some((x) => x.rows.some((r) => r.state === 'on'));
    const years = yearsIn(cv, now, p.start); if (!years.includes(p.y)) years.push(p.y);
    root.innerHTML = '<div class="sheet tds yrs" role="dialog" aria-modal="true" aria-labelledby="yrH"><div class="shd"><h2 id="yrH">Your year</h2><button type="button" class="b icon ghost" data-y="close" aria-label="Close">' + icon('x') + '</button></div><div class="sbody">' +
      '<p class="hint">What your CV has for a year, to copy into an annual report. Unticking here changes nothing on your CV.</p>' +
      '<div class="yrpick"><label class="fld"><span>Year</span><select id="yrY">' + years.map((y) => '<option value="' + y + '"' + (y === p.y ? ' selected' : '') + '>' + period(y, p.start).label + '</option>').join('') + '</select></label>' +
      '<label class="fld"><span>Starts in</span><select id="yrS">' + STARTS.map(([k, l]) => '<option value="' + k + '"' + (k === p.start ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      (carried ? '<label class="chk"><input type="checkbox" id="yrOn"' + (on ? ' checked' : '') + '> Include what carried on from before</label>' : '') + '</div>' +
      (secs.length ? secs.map((x, i) => '<section aria-labelledby="yrs' + i + '"><h3 class="yrh"><label class="chk"><input type="checkbox" data-sec="' + i + '" aria-label="All of ' + esc(x.title) + '"><span id="yrs' + i + '">' + esc(x.title) + '</span></label><span class="tdstep" data-n="' + i + '"></span></h3>' +
        '<ul class="tdl">' + x.rows.map((r, j) => row(x, r, i, j)).join('') + '</ul></section>').join('')
        : '<div class="tdend"><p><b>Nothing dated ' + esc(p.label) + ' on your CV.</b></p><p class="muted">Vita goes by the dates of your entries. Try another year.</p></div>') +
      '<div class="acts tdacts"><span class="hint yrsum" role="status"></span><span class="sp"></span><button type="button" class="b" data-y="word">Save for Word</button><button type="button" class="b pri" data-y="copy">' + icon('copy') + '<span>Copy</span></button></div></div></div>';
    root.hidden = false; tally();
    const el = focus && $(focus); if (el) el.focus({ preventScroll: true });
  }
  // The counts, the section boxes and the buttons follow the ticks.
  function tally() {
    let k = 0;
    secs.forEach((x, i) => {
      const t = x.rows.filter(ticked).length, b = $('[data-sec="' + i + '"]'); k += t;
      b.checked = t === x.rows.length; b.indeterminate = t > 0 && t < x.rows.length;
      $('[data-n="' + i + '"]').textContent = t === x.rows.length ? String(t) : t + ' of ' + x.rows.length;
    });
    $('.yrsum').textContent = secs.length ? n(k, 'entry', 'entries') + ' ticked' : '';
    for (const b of root.querySelectorAll('[data-y="copy"], [data-y="word"]')) b.disabled = !k;
  }
  const reticks = () => { root.querySelectorAll('[data-r]').forEach((b) => { const [i, j] = b.dataset.r.split('.'); b.checked = ticked(secs[i].rows[j]); }); tally(); };

  async function copy(b) {
    const { text, html } = asText(getCv(), chosen(), p);
    try {
      if (window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(text);
    } catch { $('.yrsum').textContent = 'Your browser didn’t allow copying. Save for Word instead.'; return; }
    b.innerHTML = icon('check') + '<span>Copied</span>'; announce('Copied. Paste it into your report.');
    setTimeout(() => { if (b.isConnected) b.innerHTML = icon('copy') + '<span>Copy</span>'; }, 2500);
  }

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'yrY') { begin(period(+t.value, p.start)); draw('#yrY'); }
    else if (t.id === 'yrS') { const s = +t.value; localStorage.setItem(KEY, String(s)); begin(periodNow(thisMonth(), s)); draw('#yrS'); }
    else if (t.id === 'yrOn') { on = t.checked; for (const x of secs) for (const r of x.rows) if (r.state === 'on') picks.delete(pk(r)); reticks(); }
    else if (t.dataset.sec) { for (const r of secs[t.dataset.sec].rows) picks.set(pk(r), t.checked); reticks(); }
    else if (t.dataset.r) { const [i, j] = t.dataset.r.split('.'); picks.set(pk(secs[i].rows[j]), t.checked); tally(); }
  });
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const b = e.target.closest('[data-y]'); if (!b) return;
    if (b.dataset.y === 'close') close();
    else if (b.dataset.y === 'copy') copy(b);
    else { saveWord(asCv(getCv(), chosen(), p), p.label); announce('Saved for Word'); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button, input, select')].filter((x) => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });
  return { open(from) { back = from || document.activeElement; const s = +localStorage.getItem(KEY); begin(periodNow(thisMonth(), STARTS.some(([k]) => k === s) ? s : 1)); draw('#yrY'); } };
}
