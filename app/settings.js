// Settings: choices about Vita itself (not about a CV), kept in this browser. For now, Appearance.
// root: the sheet's .scrim. Each group is a section; a new setting is a new row in SETTINGS.
import { icon } from './icons.js?v=2026-12-06.04';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// [group, [{ id, label, hint, options: [[value, label]], get(), set(value) }]]
const SETTINGS = [
  ['Appearance', [
    { id: 'theme', label: 'Light or dark', hint: 'System follows your device. Your CV’s page stays white, as it prints.',
      options: [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']],
      get: () => (window.vitaTheme ? window.vitaTheme.get() : 'system'),
      set: (v) => window.vitaTheme && window.vitaTheme.set(v) },
  ]],
];

export function makeSettings(root, { announce = () => {} } = {}) {
  let back = null;
  const row = (s) => '<div class="setrow"><div class="setl"><span class="setname" id="set-' + s.id + '">' + esc(s.label) + '</span>' +
    (s.hint ? '<span class="sethint" id="set-' + s.id + '-h">' + esc(s.hint) + '</span>' : '') + '</div>' +
    '<div class="seg setseg" role="group" aria-labelledby="set-' + s.id + '"' + (s.hint ? ' aria-describedby="set-' + s.id + '-h"' : '') + '>' +
    s.options.map(([v, l]) => '<button type="button" data-set="' + s.id + '" data-v="' + v + '" aria-pressed="' + (s.get() === v) + '">' + esc(l) + '</button>').join('') +
    '</div></div>';

  function open(from) {
    back = from || document.activeElement;
    root.innerHTML = '<div class="sheet setsheet" role="dialog" aria-modal="true" aria-labelledby="setH">' +
      '<div class="shd"><button type="button" class="b icon ghost" data-s="close" aria-label="Close">' + icon('x') + '</button>' +
      '<h2 id="setH">Settings</h2></div><div class="sbody">' +
      SETTINGS.map(([g, list]) => '<section class="setgroup"><h3>' + esc(g) + '</h3>' + list.map(row).join('') + '</section>').join('') +
      '<p class="hint setfoot">Settings are kept in this browser.</p></div></div>';
    root.hidden = false;
    (root.querySelector('[data-set][aria-pressed="true"]') || root.querySelector('button')).focus();
  }
  function close() {
    root.hidden = true; root.innerHTML = '';
    if (back && back.isConnected) back.focus();
  }
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    if (e.target.closest('[data-s="close"]')) { close(); return; }
    const b = e.target.closest('[data-set]'); if (!b) return;
    const s = SETTINGS.flatMap(([, l]) => l).find((x) => x.id === b.dataset.set);
    s.set(b.dataset.v);
    b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    announce(s.label + ': ' + b.textContent);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button')].filter((x) => x.offsetParent);
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });
  return { open, close, isOpen: () => !root.hidden };
}
