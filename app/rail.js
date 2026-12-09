// The sidebar as a rail (wide windows): docked open as before, or folded to its icons. Folded, it
// peeks open over the entries when the pointer rests on it, when it gets the keyboard focus, or on
// a tap (touch), and closes again when left (not mid-drag), on Esc, or on a tap elsewhere.
// The sidebar icon at its top, or ⌘\ (Ctrl+\), docks or folds it; the choice is remembered.

import { icon } from './icons.js?v=2026-12-09.02';

export function makeRail(ws, side) {
  const KEY = 'vita.rail', wide = matchMedia('(min-width: 900px)');
  let peekT = 0, closeT = 0;
  const folded = () => ws.classList.contains('rail') && wide.matches;
  const peeking = () => ws.classList.contains('peek');
  // The word by the icon says what a click does: fold it (open), or keep it open (peeking).
  const word = () => (ws.classList.contains('rail') ? 'Keep open' : 'Fold sidebar');
  const label = () => (ws.classList.contains('rail') ? 'Keep the sidebar open' : 'Fold the sidebar to icons');

  function peek(on) {
    clearTimeout(peekT); clearTimeout(closeT);
    if (on && !folded()) return;
    ws.classList.toggle('peek', on);
  }
  function setFolded(fold) {
    ws.classList.toggle('rail', fold); peek(false);
    localStorage.setItem(KEY, fold ? '1' : '0');
    const b = side.querySelector('#railBtn');
    if (b) { b.title = label() + ' (⌘\\)'; b.setAttribute('aria-pressed', String(!fold)); b.querySelector('.t').textContent = word(); }
  }
  ws.classList.toggle('rail', localStorage.getItem(KEY) === '1');
  side.addEventListener('click', (e) => { if (e.target.closest('#railBtn')) setFolded(!ws.classList.contains('rail')); });
  // Touch: the first tap on the folded rail opens it, rather than acting on what's under it.
  side.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && folded() && !peeking() && !e.target.closest('#railBtn')) {
      peek(true); side.addEventListener('click', (c) => { c.preventDefault(); c.stopPropagation(); }, { capture: true, once: true });
    }
  }, true);
  document.addEventListener('pointerdown', (e) => { if (peeking() && !side.contains(e.target)) peek(false); });
  side.addEventListener('pointerover', () => clearTimeout(closeT));
  side.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || !folded()) return;
    clearTimeout(closeT); if (!peeking()) peekT = setTimeout(() => peek(true), 250);
  });
  side.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(peekT);
    // Not while a section is being dragged; a mouse-clicked button keeps no focus once it closes.
    const close = () => {
      if (document.body.classList.contains('moving') || side.querySelector('input:focus')) { closeT = setTimeout(close, 300); return; }
      if (side.contains(document.activeElement)) document.activeElement.blur();
      peek(false);
    };
    if (peeking()) closeT = setTimeout(close, 300);
  });
  side.addEventListener('focusin', () => { if (folded() && !peeking()) peek(true); });
  side.addEventListener('focusout', (e) => { if (peeking() && !side.contains(e.relatedTarget) && !side.matches(':hover')) peek(false); });
  side.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && peeking()) { e.preventDefault(); peek(false); document.activeElement?.blur(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '\\' && (e.metaKey || e.ctrlKey) && !e.altKey && wide.matches) { e.preventDefault(); setFolded(!ws.classList.contains('rail')); }
  });
  // (Re-drawn with the sidebar; aria-pressed: kept open.)
  const btnHtml = () => '<button type="button" id="railBtn" class="nv railbtn" aria-label="Keep the sidebar open" aria-pressed="' + !ws.classList.contains('rail') +
    '" title="' + label() + ' (⌘\\)">' + icon('rail') + '<span class="t">' + word() + '</span></button>';
  return { btnHtml, setFolded };
}
