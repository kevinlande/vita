// The panel beside an open snapshot: what has changed on the CV since, and what the snapshot holds
// (worked out in snapdiff.js), with Put back beside what can go back as it was (putback.js).

import { compareSnap, wordDiff } from './snapdiff.js?v=2026-12-23.04';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (k, one, many = one + 's') => k + ' ' + (k === 1 ? one : many);
const FEW = 8;
// [key, heading, sign, on the snapshot's page?]
const GROUPS = [['added', 'New on your CV', '+', false], ['back', 'Now included', '+', false], ['changed', 'Reworded or moved', '~', true],
  ['out', 'Now left out', '–', true], ['gone', 'No longer on your CV', '–', true]];

export function makeSnapside(root, { announce, goTo, putBack }) {
  let d = null, all = new Set();

  function line(r) {
    if (r.was == null) return esc(r.line);
    return '<span class="sr-only">Was: ' + esc(r.was) + '. Now: ' + esc(r.line) + '</span><span aria-hidden="true">' +
      wordDiff(r.was, r.line).map((x) => (x.op === '-' ? '<del>' + esc(x.t) + '</del>' : x.op === '+' ? '<ins>' + esc(x.t) + '</ins>' : esc(x.t))).join('').replace(/<\/del><ins>/g, '</del> <ins>') + '</span>';
  }
  // Rows to put back, by what a button says: 'gone:<id>', 'gone' (all of them), 'other:<n>'.
  const CAN = ['changed', 'out', 'gone'];
  const able = (key) => d[key].filter((r) => !r.stuck);
  function pick(v) {
    const i = v.indexOf(':'), key = i < 0 ? v : v.slice(0, i), id = i < 0 ? null : v.slice(i + 1);
    if (key === 'other') return [{ key, ...d.other[+id] }];
    return able(key).filter((r) => id == null || r.id === id).map((r) => ({ key, ...r }));
  }
  const btn = (v, what) => '<button type="button" class="pb" data-back="' + esc(v) + '" aria-label="Put back: ' + esc(what) + '">Put back</button>';
  function row(r, sign, there, key) {
    const body = '<span class="tlop" aria-hidden="true">' + sign + '</span><span><span class="' + (r.was == null ? 'tlt' : 'sndf') + '">' + line(r) + '</span><small>' + esc([r.sec, ...(r.notes || [])].join(' · ')) + '</small></span>';
    return '<li>' + (there ? '<button type="button" data-go="' + esc(r.id) + '" title="Show in the snapshot">' + body + '</button>' : '<div class="snr">' + body + '</div>') + (CAN.includes(key) && !r.stuck ? btn(key + ':' + r.id, (r.was || r.line).slice(0, 120)) : '') + '</li>';
  }
  function group([key, title, sign, there]) {
    const rows = d[key]; if (!rows.length) return '';
    const shown = all.has(key) || rows.length <= FEW + 2 ? rows : rows.slice(0, FEW);
    const all2 = CAN.includes(key) && able(key).length > 1;
    return '<div class="snh"><h4>' + title + ' <span class="vcount">' + rows.length + '</span></h4>' + (all2 ? '<button type="button" class="pb" data-back="' + key + '" aria-label="Put all back: ' + title + '">Put all back</button>' : '') + '</div>' +
      (key === 'changed' && d.many ? '<p class="hint">Words are shared: put back here, they change in every version.</p>' : '') + '<ul class="tlwhat">' + shown.map((r) => row(r, sign, there, key)).join('') + '</ul>' +
      (shown.length < rows.length ? '<button type="button" class="b ghost" data-all="' + key + '">Show ' + (rows.length - shown.length) + ' more</button>' : '');
  }
  function draw() {
    const h = d.holds, against = d.same ? (d.many ? '“' + d.version + '” as it is now' : 'your CV as it is now') : '“' + d.version + '”, as the version it was taken of is gone';
    root.innerHTML = '<h3 id="snsH" tabindex="-1">What’s changed since</h3><p class="hint">' + (d.n ? 'Compared with ' : 'Nothing: it’s the same as ') + esc(against) + '.</p>' +
      GROUPS.map(group).join('') +
      (d.other.length ? '<h4>Also different</h4><ul class="snoth">' + d.other.map((o, i) => '<li><span>' + esc(o.t) + '</span>' + btn('other:' + i, o.t) + '</li>').join('') + '</ul>' : '') +
      (d.elsewhere ? '<p class="hint snels">' + n(d.elsewhere, 'other new entry isn’t', 'other new entries aren’t') + ' in this version.</p>' : '') +
      '<h3>In this snapshot</h3><p class="hint">' + n(h.entries, 'entry', 'entries') + ' in ' + n(h.sections.length, 'section') + (h.style ? ', in the ' + esc(h.style) + ' style' : '') + '.' +
      (h.since ? ' Only work from ' + esc(h.since) + ' on.' : '') + (h.left ? ' ' + n(h.left, 'entry', 'entries') + ' of the CV ' + (h.left === 1 ? 'was' : 'were') + ' left out.' : '') + '</p>' +
      '<ul class="snsec">' + h.sections.map((s) => '<li><span>' + esc(s.title) + '</span><span class="cnt">' + s.n + '</span></li>').join('') + '</ul>';
  }
  root.addEventListener('click', (e) => {
    const back = e.target.closest('[data-back]');
    if (back) {
      // (On to the next single one: never “Put all back”, where a second press would do far more.)
      const ones = () => [...root.querySelectorAll('[data-back*=":"]')], at = Math.max(0, back.dataset.back.includes(':') ? ones().indexOf(back) : 0), top = root.scrollTop, rows = pick(back.dataset.back);
      if (!rows.length || !putBack(rows)) return;
      // (Drawn again by now.)
      root.scrollTop = top;
      const l = ones(), f = l[Math.min(at, l.length - 1)] || root.querySelector('#snsH');
      if (f) f.focus({ preventScroll: true });
      return;
    }
    const go = e.target.closest('[data-go]'), more = e.target.closest('[data-all]');
    if (go) { goTo(go.dataset.go); return; }
    if (more) {
      const k = more.dataset.all; all.add(k); draw();
      const ul = [...root.querySelectorAll('.tlwhat')][GROUPS.filter(([g]) => d[g].length).findIndex(([g]) => g === k)];
      const next = ul && ul.children[FEW]; if (next) { const f = next.querySelector('button') || next; if (f === next) f.tabIndex = -1; f.focus(); }
      announce('All shown.');
    }
  });
  return {
    // Work it out for an open snapshot. -> how many things have changed
    set(snap, cv, snapshot) { d = compareSnap(snap, cv, snapshot); d.many = cv.versions.length > 1; all = new Set(); draw(); return d.n; },
    refresh(snap, cv, snapshot) { const a = all; const k = this.set(snap, cv, snapshot); all = a; draw(); return k; },
  };
}
