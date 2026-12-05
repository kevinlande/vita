// The Style panel: preset cards (each a small picture of your own CV in that style) and
// the options a style is made of. Shown beside the page view; every choice is a change
// to cv.style (with undo) and the page redraws.

import { OPTIONS, PRESETS, resolveStyle, matchPreset, styleFor, styleFrom, styleUpdate, updateStyle, ACCENTS } from './cvstyle.js?v=2026-12-05.08';
import { renderCv } from './render.js?v=2026-12-05.08';
import { icon } from './icons.js?v=2026-12-05.08';
import { currentVersion } from './versions.js?v=2026-12-05.08';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// The first few sections, a few entries each: enough to fill a thumbnail.
function sample(cv) {
  const secs = cv.sections.filter((s) => !s.hidden && s.items.length).slice(0, 7)
    .map((s) => ({ ...s, items: s.kind === 'talks' ? s.items.slice(0, 2).map((t) => ({ ...t, events: (t.events || []).slice(0, 2) })) : s.items.slice(0, 4) }));
  return { ...cv, sections: secs, highlight: null };
}

export function makeStylePanel(el, { getCv, change, onClose }) {
  let thumbs = '';
  function cards(cv) {
    const cur = matchPreset(resolveStyle(cv.style));
    if (!thumbs) {
      const s = sample(cv);
      const paper = resolveStyle(cv.style).paper;
      thumbs = PRESETS.map((p) => renderCv({ ...s, style: styleFor(p.id, paper) }, {}));
    }
    return PRESETS.map((p, i) =>
      '<button type="button" class="preset" data-preset="' + p.id + '" aria-pressed="' + (p.id === cur) + '" aria-describedby="pd-' + p.id + '">' +
      '<span class="thumb" aria-hidden="true"><span class="tpage">' + thumbs[i] + '</span></span>' +
      '<b>' + esc(p.name) + '</b><span class="pd" id="pd-' + p.id + '">' + esc(p.sub) + '</span></button>').join('');
  }
  function controls(o) {
    return OPTIONS.map((g) => '<div class="sgrp"><h3>' + g.group + '</h3>' + g.items.map((x) =>
      '<div class="srow" role="group" aria-labelledby="sl-' + x.k + '"><span class="lbl" id="sl-' + x.k + '">' + x.l + '</span><div class="sseg' + (x.k !== 'accent' && x.v.length <= 4 && x.v.every(([, l]) => l.length <= 12) ? ' joined' : '') + '">' +
      x.v.map(([v, l]) => '<button type="button" data-k="' + x.k + '" data-v="' + v + '" aria-pressed="' + (String(o[x.k]) === String(v)) + '">' +
        (x.k === 'accent' ? '<span class="sw" style="background:#' + ACCENTS[v] + '"></span>' : '') + esc(l) + '</button>').join('') +
      '</div>' + (x.hint ? '<p class="hint">' + esc(x.hint) + '</p>' : '') + '</div>').join('') + '</div>').join('');
  }
  function render(fresh) {
    const cv = getCv(); if (!cv) return;
    // Keep focus on the same control across the redraw.
    const a = el.contains(document.activeElement) ? document.activeElement : null;
    const again = a && (a.dataset.preset ? '[data-preset="' + a.dataset.preset + '"]' : a.dataset.k ? '[data-k="' + a.dataset.k + '"][data-v="' + a.dataset.v + '"]' : a.id ? '#' + a.id : null);
    const top = el.scrollTop;
    if (fresh) thumbs = '';
    const o = resolveStyle(cv.style);
    const cur = matchPreset(o);
    const pre = PRESETS.find((p) => p.id === cur), upd = styleUpdate(cv.style);
    el.innerHTML = '<div class="shead"><button type="button" class="b icon ghost" data-close aria-label="Close style">' + icon('x') + '</button>' +
      '<h2 id="styleH" tabindex="-1">' + (cv.versions && cv.versions.length > 1 ? 'Style for ' + esc(currentVersion(cv).name) : 'CV style') + '</h2><button type="button" class="b" data-close>Done</button></div>' +
      '<p class="lead">Start from a style, then adjust it. Used for the page, the PDF and Word; the .tex keeps its margin layout but takes the type, colour, references and footer.</p>' +
      '<p class="now">Now: <b>' + (pre ? esc(pre.name) : 'Custom') + '</b></p>' +
      (upd ? '<p class="supd" role="status">A style update for ' + esc(upd.name) + ' is available. <button type="button" class="linkish" data-supd>Update</button></p>' : '') +
      '<div class="presets" role="group" aria-label="Styles">' + cards(cv) + '</div>' + controls(o);
    el.scrollTop = top;
    if (again) { const b = el.querySelector(again); if (b) b.focus({ preventScroll: true }); }
  }
  el.addEventListener('click', (e) => {
    const cv = getCv(); if (!cv) return;
    if (e.target.closest('[data-close]')) { onClose(); return; }
    if (e.target.closest('[data-supd]')) { const u = styleUpdate(cv.style); cv.style = updateStyle(cv.style); thumbs = ''; change('Style updated: ' + u.name); render(); return; }
    const p = e.target.closest('[data-preset]');
    if (p) {
      cv.style = styleFor(p.dataset.preset, resolveStyle(cv.style).paper);
      change('Style: ' + PRESETS.find((x) => x.id === p.dataset.preset).name);
      render(); return;
    }
    const b = e.target.closest('[data-k]');
    if (b) {
      const o = resolveStyle(cv.style);
      o[b.dataset.k] = b.dataset.k === 'fontSize' ? +b.dataset.v : b.dataset.v;
      cv.style = styleFrom(o, cv.style);
      if (b.dataset.k === 'paper') thumbs = '';
      const lab = b.closest('.srow').querySelector('.lbl').textContent;
      change(lab + ': ' + b.textContent.trim());
      render();
    }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } });
  return { render, focus: () => { const h = el.querySelector('#styleH'); if (h) h.focus(); } };
}
