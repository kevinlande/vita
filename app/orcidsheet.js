// The ORCID sheet: new works (tick, choose a section) and updates to entries already in the
// CV (tick); "Not mine" hides a work for good. Add and update applies the ticked ones as one
// change (Undo takes it back). The checking itself is in orcid.js.

import { checkOrcid, guessSection, orcidOk } from './orcid.js?v=2026-12-23.04';
import { newId, today, splitVenue, sortInGroups } from './model.js?v=2026-12-23.04';
import { placeByType, placeByStage, hasHeads } from './bytype.js?v=2026-12-23.04';
import { formatPubStyled, resolveStyle } from './cvstyle.js?v=2026-12-23.04';
import { toHtml, toPlain } from './text.js?v=2026-12-23.04';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LABEL = { doi: 'DOI', year: 'Year', venue: 'Venue', status: 'Status' };

// Where a new reference goes in its section: above the first dated one that's older.
function insertAt(s, ref) {
  if (hasHeads(s)) return 0;   // (above the first heading, not in the middle of a group)
  const y = /^\d{4}/.test(ref.year) ? +ref.year.slice(0, 4) : Infinity;
  const i = s.items.findIndex((it) => /^\d{4}/.test(it.year || '') && +it.year.slice(0, 4) <= y);
  return i < 0 ? s.items.length : i;
}

export function makeOrcidSheet(root, { getCv, change, announce, render, toDetails }) {
  let found = null, back = null;
  const pubSecs = () => getCv().sections.filter((s) => s.kind === 'publications');

  function close() { root.hidden = true; root.innerHTML = ''; found = null; if (back && back.isConnected) back.focus(); }

  function frame(body, canApply) {
    root.innerHTML = '<div class="sheet orc" role="dialog" aria-modal="true" aria-labelledby="orcH">' +
      '<div class="shd"><button type="button" class="b icon ghost" data-o="close" aria-label="Close"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<h2 id="orcH">Publications from ORCID</h2>' + (canApply ? '<button type="button" class="b pri" data-o="apply">Add and update</button>' : '') + '</div>' +
      '<div class="sbody">' + body + '</div></div>';
  }

  function list() {
    const cv = getCv(), o = resolveStyle(cv.style || {}), secs = pubSecs();
    const ref = (r) => toHtml(formatPubStyled(r, cv.person.citeName, o));
    let h = '<p class="hint orcsum" role="status">' + summary() + '</p>';
    if (found.added.length) {
      h += '<h3 class="orch">New on ORCID <span class="cnt">' + found.added.length + '</span></h3><ul class="orcl">';
      found.added.forEach((a, i) => {
        const sec = guessSection(cv, a.ref);
        h += '<li class="orcrow" data-new="' + i + '"><label class="chk"><input type="checkbox" data-pick checked' + '><span class="ref">' + ref(a.ref) + (a.w.type === 'preprint' || /preprint/.test(a.ref.venue) ? ' <span class="bd">Preprint</span>' : '') + '</span></label>' +
          '<div class="orcacts"><label class="fld inl"><span>Add to</span><select data-sec>' + secs.map((s) => '<option value="' + esc(s.id) + '"' + (sec && s.id === sec.id ? ' selected' : '') + '>' + esc(toPlain(s.title)) + '</option>').join('') + '</select></label>' +
          '<button type="button" class="b ghost" data-o="ignore" aria-label="Not mine: don’t show “' + esc(a.ref.title) + '” again">Not mine</button></div></li>';
      });
      h += '</ul>';
    }
    if (found.changed.length) {
      h += '<h3 class="orch">Updates to your entries <span class="cnt">' + found.changed.length + '</span></h3><ul class="orcl">';
      found.changed.forEach((c, i) => {
        h += '<li class="orcrow" data-chg="' + i + '"><label class="chk"><input type="checkbox" data-pick checked><span><span class="ref"><b>' + esc(toPlain(c.it.title)) + '</b> <span class="muted">(' + esc(toPlain(c.s.title)) + ')</span></span>' +
          '<dl class="orcdiff">' + Object.entries(c.changes).map(([k, [was, now]]) => '<dt>' + LABEL[k] + '</dt><dd><span class="was">' + (was ? toHtml(was) : '<i>none</i>') + '</span> → <span class="now">' + (now ? toHtml(now) : '<i>none</i>') + '</span></dd>').join('') + '</dl></span></label>' +
          '<div class="orcacts"><button type="button" class="b ghost" data-o="ignore" aria-label="Don’t suggest this update to “' + esc(toPlain(c.it.title)) + '” again">Don’t suggest again</button></div></li>';
      });
      h += '</ul>';
    }
    if (!found.added.length && !found.changed.length) h += '<p class="orcok">Your publications are up to date with ORCID.</p>';
    frame(h, found.added.length + found.changed.length > 0);
  }
  function summary() {
    const n = found.works.length, a = found.added.length, c = found.changed.length;
    const rest = [found.same && found.same + ' already in your CV as they are', found.ignored && found.ignored + ' set aside'].filter(Boolean);
    return n + ' work' + (n === 1 ? '' : 's') + ' on ORCID' + (a || c ? '' : ', all in your CV') + (rest.length && (a || c) ? '; ' + rest.join(', ') : rest.length && found.ignored ? ' (' + found.ignored + ' set aside)' : '') + '.';
  }

  function apply() {
    const cv = getCv();
    let added = 0, updated = 0;
    root.querySelectorAll('[data-new]').forEach((li) => {
      if (!li.querySelector('[data-pick]').checked) return;
      const a = found.added[+li.dataset.new], s = cv.sections.find((x) => x.id === li.querySelector('[data-sec]').value); if (!s) return;
      const it = { id: newId(), added: today(), ...splitVenue(a.ref) };
      s.items.splice(insertAt(s, it), 0, it); placeByType(s, it); added++;
    });
    root.querySelectorAll('[data-chg]').forEach((li) => {
      if (!li.querySelector('[data-pick]').checked) return;
      const c = found.changed[+li.dataset.chg];
      // A new venue replaces the journal and volume both (split again when it can be).
      for (const [k, [, now]] of Object.entries(c.changes)) {
        if (k === 'venue') { delete c.it.journal; Object.assign(c.it, splitVenue({ venue: now })); continue; }
        if (now) c.it[k] = now; else delete c.it[k];
      }
      placeByStage(c.s, c.it); if (c.changes.year && c.s.keepDate) c.s.items = sortInGroups(c.s.items);
      updated++;
    });
    if (!added && !updated) { announce('Nothing is ticked.'); return; }
    change([added && 'Added ' + added + ' from ORCID', updated && 'Updated ' + updated].filter(Boolean).join('; '));
    render(); close();
  }
  function ignore(li) {
    const cv = getCv(), item = li.dataset.new != null ? found.added[+li.dataset.new] : found.changed[+li.dataset.chg];
    cv.orcid = cv.orcid || {}; cv.orcid.ignore = [...new Set([...(cv.orcid.ignore || []), item.w.key])];
    if (li.dataset.new != null) found.added.splice(+li.dataset.new, 1); else found.changed.splice(+li.dataset.chg, 1);
    found.ignored++;
    change(); list();
    const next = root.querySelector('[data-pick]') || root.querySelector('[data-o="close"]'); next.focus();
    announce('Set aside. It won’t be suggested again.');
  }

  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const b = e.target.closest('[data-o]'); if (!b) return;
    if (b.dataset.o === 'close') close();
    else if (b.dataset.o === 'apply') apply();
    else if (b.dataset.o === 'ignore') ignore(b.closest('.orcrow'));
    else if (b.dataset.o === 'details') { back = null; close(); if (toDetails) toDetails(); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button, input, select')].filter((x) => !x.disabled && x.offsetParent);
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  // Open the sheet: check now, or show what a quiet check already found.
  async function open({ from, result } = {}) {
    back = from || document.activeElement;
    const cv = getCv();
    root.hidden = false;
    if (!orcidOk(cv.person.orcid)) {
      frame('<p>Vita needs your ORCID iD to look up your publications.</p><p><button type="button" class="b pri" data-o="details">Add it in Your details</button></p>', false);
      root.querySelector('[data-o="details"]').focus(); return;
    }
    if (result) found = result;
    else {
      frame('<p class="hint" role="status" id="orcProg">Asking ORCID…</p>', false);
      root.querySelector('[data-o="close"]').focus();
      try {
        found = await checkOrcid(cv, { onProgress: (n, t) => { const p = root.querySelector('#orcProg'); if (p) p.textContent = 'Reading details from Crossref… ' + n + ' of ' + t; } });
      } catch (err) { if (!root.hidden) { frame('<p>' + esc(err.message) + '</p>', false); root.querySelector('[data-o="close"]').focus(); } return; }
      if (root.hidden) return;
    }
    list();
    (root.querySelector('[data-pick]') || root.querySelector('[data-o="close"]')).focus();
  }
  return { open, close };
}
