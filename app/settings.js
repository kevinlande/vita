// Settings: choices about Vita itself (not about a CV), kept in this browser: Appearance, then
// Account (where your CVs are kept, and Sign out).
// root: the sheet's .scrim. Each group is a section; a new setting is a new row in SETTINGS.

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

// account(): { place, who, where, signOut } — what to show under Account; signOut only when signed in.
export function makeSettings(root, { announce = () => {}, account = () => null } = {}) {
  let back = null;
  const row = (s) => '<div class="setrow"><div class="setl"><span class="setname" id="set-' + s.id + '">' + esc(s.label) + '</span>' +
    (s.hint ? '<span class="sethint" id="set-' + s.id + '-h">' + esc(s.hint) + '</span>' : '') + '</div>' +
    '<div class="seg setseg" role="group" aria-labelledby="set-' + s.id + '"' + (s.hint ? ' aria-describedby="set-' + s.id + '-h"' : '') + '>' +
    s.options.map(([v, l]) => '<button type="button" data-set="' + s.id + '" data-v="' + v + '" aria-pressed="' + (s.get() === v) + '">' + esc(l) + '</button>').join('') +
    '</div></div>';

  // Account: the place, who's signed in, which file; Sign out.
  function accountHtml() {
    const a = account(); if (!a) return '';
    const hint = [a.who ? 'Signed in as ' + a.who + '.' : '', a.where ? 'This CV: ' + a.where + '.' : ''].filter(Boolean).join(' ');
    return '<section class="setgroup"><h3>Account</h3><div class="setrow"><div class="setl"><span class="setname">' + esc(a.place) + '</span>' +
      (hint ? '<span class="sethint">' + esc(hint) + '</span>' : '') + '</div>' +
      (a.signOut ? '<button type="button" class="b" data-s="signout">Sign out</button>' : '') + '</div></section>';
  }
  function open(from) {
    back = from || document.activeElement;
    root.innerHTML = '<div class="sheet setsheet" role="dialog" aria-modal="true" aria-labelledby="setH">' +
      '<div class="shd"><h2 id="setH">Settings</h2><button type="button" class="b" data-s="close">Done</button></div><div class="sbody">' +
      SETTINGS.map(([g, list]) => '<section class="setgroup"><h3>' + esc(g) + '</h3>' + list.map(row).join('') + '</section>').join('') + accountHtml() +
      '<p class="hint setfoot">Light or dark is kept in this browser.</p></div></div>';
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
    if (e.target.closest('[data-s="signout"]')) { const a = account(); if (a && a.signOut) a.signOut(); return; }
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
