// The Style panel: preset cards (each a small picture of your own CV in that style), then the
// choices a style is made of, in groups (Page, Type, Layout, Entries). "Exact sizes" adds number
// fields for the margins, spacing and columns, in mm, inches or points. Every change is a change
// to cv.style (a preset plus what you changed, see cvstyle.js), with undo, and the page redraws.
// The style is the CV's: every version uses it.

import { OPTIONS, PRESETS, SIZES, resolveStyle, matchPreset, styleFor, styleFrom, styleUpdate, updateStyle,
  sizeNow, setSize, resetSize, resetStyle, changes, limitsOf, upgradeStyle, MM_PER, ACCENTS } from './cvstyle.js?v=2026-12-05.10';
import { renderCv } from './render.js?v=2026-12-05.10';
import { icon } from './icons.js?v=2026-12-05.10';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const OPT = Object.fromEntries(OPTIONS.flatMap((g) => g.items).map((x) => [x.k, x]));
const SZ = Object.fromEntries(SIZES.map((x) => [x.path, x]));
// The groups, their choices, and the sizes shown with them when "Exact sizes" is on.
const GROUPS = [
  { id: 'page', name: 'Page', keys: ['paper', 'footer'], sizes: ['page.margins.top', 'page.margins.bottom', 'page.margins.left', 'page.margins.right'], sizesLabel: 'Margins' },
  { id: 'type', name: 'Type and spacing', keys: ['font', 'fontSize', 'accent', 'density'], sizes: ['text.line', 'text.sectionGap', 'text.groupGap', 'text.entryGap'] },
  { id: 'layout', name: 'Layout', keys: ['header', 'heads', 'dates', 'aos'], sizes: ['heads.width', 'heads.gap', 'dates.width'] },
  { id: 'entries', name: 'Entries', keys: ['cite', 'me', 'ref'], sizes: [] },
];
const UNITS = { mm: 'mm', in: 'in', pt: 'pt' };
const DIGITS = { mm: 1, in: 2, pt: 1 };
const ls = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

// The first few sections, a few entries each: enough to fill a thumbnail.
function sample(cv) {
  const secs = cv.sections.filter((s) => !s.hidden && s.items.length).slice(0, 7)
    .map((s) => ({ ...s, items: s.kind === 'talks' ? s.items.slice(0, 2).map((t) => ({ ...t, events: (t.events || []).slice(0, 2) })) : s.items.slice(0, 4) }));
  return { ...cv, sections: secs, highlight: null };
}

export function makeStylePanel(el, { getCv, change, onClose }) {
  let thumbs = '';
  const closed = new Set();   // groups the user folded
  const unit = () => UNITS[ls('vita.styleUnit', 'mm')] || 'mm';
  const exact = () => ls('vita.styleExact', '0') === '1';

  // A size in its stored unit (mm or pt, or a multiple) <-> as shown.
  const toShown = (x, v) => x.kind === 'len' ? +(v / MM_PER[unit()]).toFixed(DIGITS[unit()]) : x.kind === 'x' ? +v.toFixed(2) : +v.toFixed(1);
  const fromShown = (x, v) => x.kind === 'len' ? v * MM_PER[unit()] : v;
  const unitOf = (x) => x.kind === 'len' ? unit() : x.kind === 'pt' ? 'pt' : '× type size';

  function cards(cv, base) {
    if (!thumbs) {
      const s = sample(cv), paper = resolveStyle(cv.style).paper;
      thumbs = PRESETS.map((p) => renderCv({ ...s, style: styleFor(p.id, paper) }, {}));
    }
    return PRESETS.map((p, i) =>
      '<button type="button" class="preset" data-preset="' + p.id + '" aria-pressed="' + (p.id === base) + '" aria-describedby="pd-' + p.id + '">' +
      '<span class="thumb" aria-hidden="true"><span class="tpage">' + thumbs[i] + '</span></span>' +
      '<b>' + esc(p.name) + '</b><span class="pd" id="pd-' + p.id + '">' + esc(p.sub) + (p.credit ? ' <span class="credit">' + esc(p.credit) + '</span>' : '') + '</span></button>').join('');
  }
  function choice(o, k) {
    const x = OPT[k];
    return '<div class="srow" role="group" aria-labelledby="sl-' + x.k + '"><span class="lbl" id="sl-' + x.k + '">' + x.l + '</span><div class="sseg' + (x.k !== 'accent' && x.v.length <= 4 && x.v.every(([, l]) => l.length <= 12) ? ' joined' : '') + '">' +
      x.v.map(([v, l]) => '<button type="button" data-k="' + x.k + '" data-v="' + v + '" aria-pressed="' + (String(o[x.k]) === String(v)) + '">' +
        (x.k === 'accent' ? '<span class="sw" style="background:#' + ACCENTS[v] + '"></span>' : '') + esc(l) + '</button>').join('') +
      '</div>' + (x.hint ? '<p class="hint">' + esc(x.hint) + '</p>' : '') + '</div>';
  }
  function size(o, set, path) {
    const x = SZ[path]; if (x.when && !x.when(o)) return '';
    const [lo, hi] = limitsOf(path), id = 'sz-' + path.replace(/\./g, '-'), mine = path in set;
    const step = x.kind === 'len' ? { mm: 0.5, in: 0.05, pt: 1 }[unit()] : x.step;
    return '<div class="szrow' + (mine ? ' mine' : '') + '"><label for="' + id + '">' + esc(x.l) + '</label>' +
      '<span class="szin"><input type="number" id="' + id + '" data-path="' + path + '" inputmode="decimal" value="' + toShown(x, sizeNow(o, path)) + '"' +
      ' min="' + toShown(x, lo) + '" max="' + toShown(x, hi) + '" step="' + step + '" aria-describedby="' + id + '-u"><span class="unit" id="' + id + '-u">' + esc(unitOf(x)) + '</span></span>' +
      (mine ? '<button type="button" class="szreset" data-reset="' + path + '" title="Back to the style’s value" aria-label="Reset ' + esc(x.l.toLowerCase()) + ' to the style’s value">' + icon('undo') + '</button>' : '') + '</div>';
  }
  function groups(o, set) {
    return GROUPS.map((g) => {
      const sizes = exact() ? g.sizes.map((p) => size(o, set, p)).filter(Boolean) : [];
      return '<details class="sgrp" data-g="' + g.id + '"' + (closed.has(g.id) ? '' : ' open') + '><summary><h3>' + g.name + '</h3></summary>' +
        g.keys.map((k) => choice(o, k)).join('') +
        (sizes.length ? '<div class="szs' + (g.id === 'page' ? ' grid2' : '') + '" role="group" aria-label="' + esc(g.sizesLabel || g.name) + ' (exact sizes)">' + (g.sizesLabel ? '<span class="lbl">' + g.sizesLabel + '</span>' : '') + sizes.join('') + '</div>' : '') +
        '</details>';
    }).join('');
  }
  // fresh: redraw the thumbnails too. While a size field is being typed in, the panel isn't
  // redrawn under the cursor (the page still is); force redraws it when the field is done.
  function render(fresh, force) {
    const cv = getCv(); if (!cv) return;
    const a = el.contains(document.activeElement) ? document.activeElement : null;
    if (!force && !fresh && a && a.matches('input[type=number]')) return;
    const again = a && (a.dataset.preset ? '[data-preset="' + a.dataset.preset + '"]' : a.dataset.k ? '[data-k="' + a.dataset.k + '"][data-v="' + a.dataset.v + '"]'
      : a.dataset.path ? '[data-path="' + a.dataset.path + '"]' : a.dataset.reset ? '[data-path="' + a.dataset.reset + '"]' : a.id ? '#' + a.id : null);
    const top = el.scrollTop;
    if (fresh) thumbs = '';
    const st = upgradeStyle(cv.style), o = resolveStyle(st), base = st.base.split('@')[0];
    const pre = PRESETS.find((p) => p.id === base), n = changes(st).length, upd = styleUpdate(st);
    const several = cv.versions && cv.versions.length > 1;
    el.innerHTML = '<div class="shead"><button type="button" class="b icon ghost" data-close aria-label="Close style">' + icon('x') + '</button>' +
      '<h2 id="styleH" tabindex="-1">CV style</h2><button type="button" class="b" data-close>Done</button></div>' +
      '<p class="lead">Start from a style, then adjust it. Used for the page, the PDF, Word and the .tex (which keeps its headings in the margin).' + (several ? ' Every version uses this style.' : '') + '</p>' +
      '<p class="now">Now: <b>' + esc(pre ? pre.name : 'Margin') + '</b>' + (n ? ', ' + n + (n === 1 ? ' change' : ' changes') + ' <button type="button" class="linkish" data-resetall>Reset</button>' : '') + '</p>' +
      (upd ? '<p class="supd" role="status">A style update for ' + esc(upd.name) + ' is available. <button type="button" class="linkish" data-supd>Update</button></p>' : '') +
      '<div class="presets" role="group" aria-label="Styles">' + cards(cv, n ? null : base) + '</div>' +
      '<div class="sexact"><label class="chk"><input type="checkbox" data-exact' + (exact() ? ' checked' : '') + '> Exact sizes</label>' +
      (exact() ? '<label class="sunit">Units <select data-unit>' + Object.keys(UNITS).map((u) => '<option value="' + u + '"' + (u === unit() ? ' selected' : '') + '>' + u + '</option>').join('') + '</select></label>' : '') + '</div>' +
      groups(o, st.set) + '<p class="sr-only" id="szLive" aria-live="polite"></p>';
    el.scrollTop = top;
    if (again) { const b = el.querySelector(again); if (b) b.focus({ preventScroll: true }); }
  }
  const say = (t) => { const l = el.querySelector('#szLive'); if (l) l.textContent = t; };

  el.addEventListener('click', (e) => {
    const cv = getCv(); if (!cv) return;
    if (e.target.closest('[data-close]')) { onClose(); return; }
    if (e.target.closest('[data-supd]')) { const u = styleUpdate(cv.style); cv.style = updateStyle(cv.style); thumbs = ''; change('Style updated: ' + u.name); render(false, true); return; }
    if (e.target.closest('[data-resetall]')) { cv.style = resetStyle(cv.style); change('Style reset to ' + (PRESETS.find((p) => p.id === cv.style.base.split('@')[0]) || PRESETS[0]).name); render(false, true); return; }
    const r = e.target.closest('[data-reset]');
    if (r) { cv.style = resetSize(cv.style, r.dataset.reset); change(SZ[r.dataset.reset].l + ' reset'); render(false, true); const f = el.querySelector('[data-path="' + r.dataset.reset + '"]'); if (f) f.focus(); return; }
    const p = e.target.closest('[data-preset]');
    if (p) {
      cv.style = styleFor(p.dataset.preset, resolveStyle(cv.style).paper);
      change('Style: ' + PRESETS.find((x) => x.id === p.dataset.preset).name);
      render(false, true); return;
    }
    const b = e.target.closest('[data-k]');
    if (b) {
      const o = resolveStyle(cv.style);
      o[b.dataset.k] = b.dataset.k === 'fontSize' ? +b.dataset.v : b.dataset.v;
      cv.style = styleFrom(o, cv.style);
      if (b.dataset.k === 'paper') thumbs = '';
      const lab = b.closest('.srow').querySelector('.lbl').textContent;
      change(lab + ': ' + b.textContent.trim());
      render(false, true);
    }
  });
  // Typing a size previews it as soon as it's in range; leaving the field keeps it (held within the
  // limits, and said so) as one undo step.
  el.addEventListener('input', (e) => {
    const f = e.target.closest('[data-path]'); const cv = getCv(); if (!f || !cv) return;
    const x = SZ[f.dataset.path], [lo, hi] = limitsOf(x.path), v = fromShown(x, parseFloat(f.value));
    if (!(v >= lo && v <= hi)) return;
    cv.style = setSize(cv.style, x.path, v).style; change('typing');
  });
  el.addEventListener('change', (e) => {
    const cv = getCv(); if (!cv) return;
    if (e.target.matches('[data-exact]')) { lsSet('vita.styleExact', e.target.checked ? '1' : '0'); render(false, true); return; }
    if (e.target.matches('[data-unit]')) { lsSet('vita.styleUnit', e.target.value); render(false, true); el.querySelector('[data-unit]').focus(); return; }
    const f = e.target.closest('[data-path]'); if (!f) return;
    const x = SZ[f.dataset.path];
    if (f.value.trim() === '') { render(false, true); return; }
    const r = setSize(cv.style, x.path, fromShown(x, parseFloat(f.value)));
    if (r.value == null) { render(false, true); return; }
    cv.style = r.style;
    const shown = toShown(x, r.value) + ' ' + unitOf(x);
    change(x.l + ': ' + shown);
    render(false, true);
    if (r.held) say(x.l + ' kept at ' + shown + ', the ' + (r.value === limitsOf(x.path)[1] ? 'most' : 'least') + ' allowed.');
  });
  el.addEventListener('toggle', (e) => {
    const d = e.target.closest && e.target.closest('details[data-g]'); if (!d) return;
    if (d.open) closed.delete(d.dataset.g); else closed.add(d.dataset.g);
  }, true);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } });
  return { render, focus: () => { const h = el.querySelector('#styleH'); if (h) h.focus(); } };
}
