// The Timeline: the CV played back year by year (the CV as of a year: past.js). It takes over the
// page, as an open snapshot does; main.js shows each year's CV on it. This draws what's round it:
// the bar over the page, the slider and Play under it, and the side panel (a chart of entries per
// year, what that year brought, and how it's worked out).

import { careerOf } from './past.js?v=2026-12-22.09';
import { icon } from './icons.js?v=2026-12-22.09';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LESS = matchMedia('(prefers-reduced-motion: reduce)');
const n = (k, one, many) => k + ' ' + (k === 1 ? one : many);

// bar, foot, side: the elements it draws in. show(cv, year, last): put that CV on the page.
// mark(ids): wash the lines that are new. onClose: Close pressed.
export function makeTimeline({ bar, foot, side, show, mark, goTo, announce, onClose }) {
  let c = null, i = 0, timer = null, name = '';
  const $ = (q) => foot.querySelector(q);
  const last = () => c.years.length - 1;
  const speed = () => { const v = +localStorage.getItem('vita.tlSpeed'); return [1, 2, 4].includes(v) ? v : 1; };

  // -> false when there's nothing to play (fewer than two years of dated entries).
  function open(cv, versionName) {
    const got = careerOf(cv, new Date().getFullYear());
    if (got.years.length < 2) return false;
    c = got; name = versionName; i = last();
    bar.innerHTML = '<span class="snaptag">' + icon('clock') + 'Timeline</span><h2 id="snapH" tabindex="-1"><b id="tlWhen"></b> <span>' + (name ? '· ' + esc(name) + ' ' : '') + '· as your CV read at the end of the year</span></h2><span class="sp"></span>' +
      '<button type="button" class="b icon ghost" data-tl="close" aria-label="Close the Timeline" title="Close (Esc)">' + icon('x') + '</button>';
    const every = Math.max(1, Math.ceil(c.years.length / 8)), pos = (k) => 'left:calc(10px + (100% - 20px) * ' + (k / last()).toFixed(4) + ')';
    // Labelled from the last year back, so today's is always there.
    foot.innerHTML = '<div class="tlbtns"><button type="button" class="b icon" data-tl="prev" aria-label="Year before" title="Year before (←)">' + icon('back') + '</button>' +
      '<button type="button" class="b icon pri" data-tl="play"></button>' +
      '<button type="button" class="b icon" data-tl="next" aria-label="Year after" title="Year after (→)">' + icon('chevR') + '</button></div>' +
      '<div class="tltrack"><input type="range" id="tlRange" min="0" max="' + last() + '" step="1" aria-label="Year">' +
      '<div class="tlticks" aria-hidden="true">' + c.years.map((y, k) => ((last() - k) % every ? '' : '<span' + ((last() - k) / every % 3 ? ' class="tlx"' : '') + ' style="' + pos(k) + '">' + y + '</span>')).join('') + '</div></div>' +
      '<label class="tlspeed"><span class="sr-only">Speed</span><select id="tlSpeed">' + [1, 2, 4].map((v) => '<option value="' + v + '"' + (v === speed() ? ' selected' : '') + '>' + v + '×</option>').join('') + '</select></label>';
    bar.hidden = foot.hidden = side.hidden = false;
    playing(false); go(i, { quiet: true, still: true });
    return true;
  }
  function close() { stop(); c = null; bar.hidden = foot.hidden = side.hidden = true; bar.innerHTML = foot.innerHTML = side.innerHTML = ''; }

  function go(k, { quiet, still } = {}) {
    i = Math.max(0, Math.min(last(), k));
    const y = c.years[i], now = i === last(), what = c.changes(y);
    show(now ? 'today' : String(y), c.at(y), y, now);
    bar.querySelector('#tlWhen').textContent = now ? y + ', today' : String(y);
    const adds = what.filter((x) => x.op === 'add').length, chg = what.length - adds;
    const say = y + ': ' + (what.length ? [adds && n(adds, 'new entry', 'new entries'), chg && n(chg, 'changed', 'changed')].filter(Boolean).join(', ') : 'nothing new');
    const r = $('#tlRange'); r.value = i; r.setAttribute('aria-valuetext', say);
    $('[data-tl="prev"]').disabled = i === 0; $('[data-tl="next"]').disabled = now;
    drawSide(y, what, now);
    if (!still) mark(what.map((x) => x.id));
    if (!quiet) announce(say);
  }

  function drawSide(y, what, now) {
    const t = c.totals(y), max = Math.max(...c.counts), at = side.scrollTop;
    const tot = [[t.pubs, 'publication', 'publications'], [t.talks, 'talk', 'talks'], [t.awards, 'award or grant', 'awards & grants']];
    const secs = []; for (const x of what) { let s = secs.find((q) => q.sec === x.sec); if (!s) secs.push(s = { sec: x.sec, rows: [] }); s.rows.push(x); }
    const dated = (d) => (/\d/.test(d || '') ? d : '');
    side.innerHTML = '<h3 id="tlChartH">New entries each year</h3>' +
      '<div class="tlchart" role="img" aria-label="New entries each year: ' + c.years.map((q, k) => q + ', ' + c.counts[k]).join('; ') + '">' +
      c.years.map((q, k) => '<button type="button" tabindex="-1" aria-hidden="true" data-year="' + k + '" class="' + (k === i ? 'on' : k < i ? 'past' : '') + '" title="' + q + ': ' + n(c.counts[k], 'new entry', 'new entries') + '"><i style="height:' + (c.counts[k] ? Math.max(3, Math.round(100 * c.counts[k] / max)) : 0) + '%"></i></button>').join('') +
      '</div><div class="tlax" aria-hidden="true"><span>' + c.years[0] + '</span><span>' + c.years[last()] + '</span></div>' +
      '<dl class="tltot">' + tot.map(([k, one, many]) => '<div><dt>' + (k === 1 ? one : many) + '</dt><dd>' + k + '</dd></div>').join('') + '</dl>' +
      '<h3>' + (i === 0 ? 'Your CV begins in ' + y : 'In ' + y) + '</h3>' +
      (what.length ? secs.map((s) => '<h4>' + esc(s.sec) + '</h4><ul class="tlwhat">' + s.rows.map((x) => '<li><button type="button" data-goto="' + esc(x.id) + '"><span class="tlop" aria-hidden="true">' + (x.op === 'add' ? '+' : '→') + '</span><span><span class="tlt">' + esc(x.text || '(untitled)') + '</span>' +
        (x.op === 'change' ? '<small><span class="sr-only">Changed: </span>' + esc(x.was || '–') + ' → ' + esc(x.is || '–') + '</small>' : dated(x.is) && dated(x.is) !== String(y) ? '<small>' + esc(x.is) + '</small>' : '') + '</span></button></li>').join('') + '</ul>').join('')
        : '<p class="hint">Nothing new.</p>') +
      '<p class="hint tlnote">Worked out from the dates on your entries. Your details are as they are today' + (c.undated ? ', and ' + n(c.undated, 'entry without a date shows', 'entries without a date show') + ' in every year' : '') + '.</p>';
    side.scrollTop = timer ? 0 : at;
  }

  const playing = (on) => { const b = $('[data-tl="play"]'); b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? 'Pause' : 'Play'); b.title = (on ? 'Pause' : 'Play') + ' (Space)'; };
  function stop() { if (!timer) return; clearTimeout(timer); timer = null; if (c) playing(false); }
  function play() {
    if (i === last()) go(0, { still: true });
    playing(true);
    const wait = () => (LESS.matches ? 2000 : 1600 / speed());
    // (Read aloud year by year only when there's time to; then where it ended.)
    const tick = () => { const end = i + 1 >= last(); go(i + 1, { quiet: !end && wait() < 1500 }); if (end) stop(); else timer = setTimeout(tick, wait()); };
    timer = setTimeout(tick, wait());
  }
  const move = (k) => { stop(); if (k !== i && k >= 0 && k <= last()) go(k); };

  foot.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tl]'); if (!b || !c) return;
    if (b.dataset.tl === 'play') { if (timer) stop(); else play(); return; }
    move(i + (b.dataset.tl === 'next' ? 1 : -1));
    if (b.disabled) $('[data-tl="play"]').focus();   // (the end reached: its focus isn't lost)
  });
  foot.addEventListener('input', (e) => { if (c && e.target.id === 'tlRange') { stop(); go(+e.target.value, { quiet: true }); } });
  foot.addEventListener('change', (e) => { if (e.target.id === 'tlSpeed') localStorage.setItem('vita.tlSpeed', e.target.value); });
  bar.addEventListener('click', (e) => { if (e.target.closest('[data-tl="close"]')) onClose(); });
  side.addEventListener('click', (e) => {
    if (!c) return;
    const y = e.target.closest('[data-year]'); if (y) { move(+y.dataset.year); return; }
    const g = e.target.closest('[data-goto]'); if (g) { stop(); goTo(g.dataset.goto); }
  });
  document.addEventListener('keydown', (e) => {
    if (!c || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input, textarea, select') || document.querySelector('.scrim:not([hidden]), .pop:not([hidden]), #tour')) return;
    if (e.key === ' ' && !e.target.closest('button, a, [role="button"]')) { e.preventDefault(); if (timer) stop(); else play(); return; }
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last() }[e.key];
    if (to != null) { e.preventDefault(); move(to); }
  });
  return { open, close };
}
