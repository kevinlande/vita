// + Add, in the bar in every view (N): choose what's being added, by section, and the entry goes
// there. With many sections, typing narrows them; Enter takes the first, the arrows move.

import { icon, KIND_ICON } from './icons.js?v=2026-12-22.13';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MANY = 7;
export const pickSections = (all, q) => { const f = String(q || '').trim().toLowerCase(); return f ? all.filter((s) => s.title.toLowerCase().includes(f)) : all; };

export function makeAddMenu(pop, { sections, pick }) {
  let all = [];
  const rows = (q) => {
    const l = pickSections(all, q);
    return l.length ? l.map((s) => '<button type="button" data-addto="' + esc(s.id) + '">' + icon(KIND_ICON[s.kind] || 'text') + '<span class="t">' + esc(s.title) + '</span>' + (s.hidden ? '<small>Left out</small>' : '') + '</button>').join('')
      : '<p class="hint">' + (all.length ? 'No section by that name.' : 'Add a section first, in the sidebar.') + '</p>';
  };
  function fill() {
    all = sections();
    pop.innerHTML = '<p class="mh" id="addH">Add to</p>' + (all.length > MANY ? '<input type="text" id="addFind" aria-label="Find a section" placeholder="Find a section" autocomplete="off">' : '') +
      '<div class="addrows" role="group" aria-labelledby="addH">' + rows('') + '</div>';
  }
  const btns = () => [...pop.querySelectorAll('[data-addto]')];
  // (On a touch screen the keyboard would cover the list, so nothing's focused but the first row.)
  function focus() { const i = pop.querySelector('#addFind'), el = i && !matchMedia('(pointer: coarse)').matches ? i : btns()[0]; if (el) el.focus({ preventScroll: true }); }
  pop.addEventListener('input', (e) => { if (e.target.id === 'addFind') pop.querySelector('.addrows').innerHTML = rows(e.target.value); });
  pop.addEventListener('click', (e) => { const b = e.target.closest('[data-addto]'); if (b) { e.stopPropagation(); pick(b.dataset.addto); } });
  pop.addEventListener('keydown', (e) => {
    const l = btns(), i = l.indexOf(document.activeElement);
    if (e.key === 'Enter' && e.target.id === 'addFind') { e.preventDefault(); if (l[0]) pick(l[0].dataset.addto); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (e.key === 'ArrowUp' && i === 0 && pop.querySelector('#addFind')) { pop.querySelector('#addFind').focus(); return; }
    const t = l[Math.max(0, Math.min(l.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (t) t.focus();
  });
  return { fill, focus };
}
