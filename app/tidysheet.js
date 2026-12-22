// The check-up's sheet: one thing at a time, each a short list with a suggested answer to keep or
// untick. What's found, and the fixing, are in tidy.js.

import { findTidy, fix, lookUp, dontAsk, noteLooked, askAgain, setAside } from './tidy.js?v=2026-12-21.09';
import { formatPubStyled, resolveStyle } from './cvstyle.js?v=2026-12-21.09';
import { today, talkTitle } from './model.js?v=2026-12-21.09';
import { toHtml, toPlain } from './text.js?v=2026-12-21.09';
import { icon } from './icons.js?v=2026-12-21.09';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (k, one, many = one + 's') => k + ' ' + (k === 1 ? one : many);
const LABEL = { doi: 'DOI', year: 'Year', venue: 'Venue', status: 'Status' };
export const things = (k) => n(k, 'thing') + ' to tidy';

const SAY = {
  out: { h: (k) => (k === 1 ? 'Is this one out now?' : 'Are any of these out now?'), p: 'Forthcoming or online first on your CV. Crossref can say whether it has been published, and where.', none: 'Crossref has nothing newer. Vita will ask again in three months.' },
  doi: { h: (k) => n(k, 'publication has', 'publications have') + ' no DOI', p: 'With a DOI, readers can click through to the paper. Crossref can find it by the title.', none: 'Crossref didn’t find a match by title. Vita will ask again in three months.' },
  chapter: { h: (k) => (k === 1 ? 'This looks like a book chapter' : 'These look like book chapters'), p: 'As chapters, the editors, book, pages and publisher each get their own field.', go: (k) => (k === 1 ? 'Make it a chapter' : 'Make ' + k + ' chapters') },
  journal: { h: (k) => n(k, 'publication has', 'publications have') + ' no journal filled in', p: 'The journal’s name is in the box for volume, issue and pages. Moving it to its own field changes nothing on the page.', go: (k) => 'Move ' + (k === 1 ? 'it' : k + ' journals') },
  date: { h: (k) => n(k, 'entry has', 'entries have') + ' no date', p: 'The entries around them do. Fill in the ones you know.', go: () => 'Save the dates' },
  refereed: { h: () => 'Which of these are refereed?', p: 'These aren’t marked. Vita can’t tell for sure, so it has ticked the journal articles; change any that are wrong.', go: (k) => 'Mark ' + k + ' as refereed' },
};
// [one, many]: “Seeing Shapes” is now a chapter. 3 are now chapters.
const DONE = { out: ['is updated', 'are updated'], doi: ['has its DOI', 'have their DOIs'], chapter: ['is now a chapter', 'are now chapters'], journal: ['has its journal filled in', 'have their journals filled in'], refereed: ['is marked as refereed', 'are marked as refereed'] };

export function makeTidySheet(root, { getCv, change, undo, render, open: openEntry, announce }) {
  let back = null, skipped = new Set(), step = 0, total = 0, said = null, found = null, run = 0;
  const left = () => findTidy(getCv(), today()).filter((t) => !skipped.has(t.kind));

  function close() { run++; root.hidden = true; root.innerHTML = ''; found = null; render(); const b = document.querySelector('#side [data-tidy]') || back; if (b && b.isConnected) b.focus(); }

  // How a reference prints now, and would.
  const ref = (it) => { const cv = getCv(); return toHtml(formatPubStyled(it, cv.person.citeName, resolveStyle(cv.style || {}))); };
  const place = (r) => toPlain(r.s.vtitle || r.s.title);
  function row(t, r, i) {
    const title = esc(toPlain(r.ev ? talkTitle(r.it, r.ev) : r.s.kind === 'publications' ? r.it.title : r.it.text) || '(untitled)');
    const sub = '<small>' + esc(r.ev ? toPlain(r.ev.venue) || 'No event given' : place(r) + (r.it.year ? ' · ' + r.it.year : '')) + '</small>';
    const go = '<button type="button" class="b ghost" data-t="open" data-i="' + i + '" aria-label="Open “' + title + '”">Open</button>';
    if (t.kind === 'date') return '<li class="tdrow"><label class="tdmain" for="td' + i + '"><b>' + title + '</b>' + sub + '</label><input type="text" id="td' + i + '" data-i="' + i + '" placeholder="' + (r.ev ? 'Mar 2026' : r.s.kind === 'publications' ? '2026' : '2024–26') + '">' + go + '</li>';
    let more = '', tick = true;
    if (t.kind === 'chapter') more = '<dl><dt>Now</dt><dd>' + ref(r.it) + '</dd><dt>As a chapter</dt><dd>' + ref(r.to) + '</dd></dl>';
    if (t.kind === 'journal') more = '<dl><dt>Journal</dt><dd>' + esc(r.to.journal) + '</dd>' + (r.to.venue ? '<dt>Volume, issue, pages</dt><dd>' + esc(toPlain(r.to.venue)) + '</dd>' : '') + '</dl>';
    if (t.kind === 'refereed') tick = r.likely;
    if (found) {
      const f = found.get(r.key), m = f && f.meta;
      if (!f) return '';
      more = '<dl>' + (t.kind === 'doi' ? '<dt>Found</dt><dd>' + esc([toPlain(m.title), m.container, m.year].filter(Boolean).join(', ')) + (m.type === 'posted-content' ? ' <span class="bd">Preprint</span>' : '') + '</dd>' : '') +
        Object.entries(f.changes).map(([k, [was, now]]) => '<dt>' + LABEL[k] + '</dt><dd>' + (was ? '<s>' + toHtml(was) + '</s> ' : '') + (now ? toHtml(now) : 'removed') + '</dd>').join('') + '</dl>';
      if (t.kind === 'doi' && (m.type === 'posted-content' || (m.year && Math.abs(+m.year - parseInt(r.it.year, 10)) > 1))) tick = false;
    } else if (t.kind === 'out' || t.kind === 'doi') return '<li class="tdrow"><span class="tdmain"><b>' + title + '</b>' + sub + '</span>' + go + '</li>';
    return '<li class="tdrow"><label class="chk tdmain"><input type="checkbox" data-pick data-i="' + i + '"' + (tick ? ' checked' : '') + '><span><b>' + title + '</b>' + sub + more + '</span></label>' + go + '</li>';
  }

  let cur = null;
  function draw(focus = true) {
    const l = left(), cv = getCv(); cur = l[0] || null;
    const shut = '<button type="button" class="b icon ghost" data-t="close" aria-label="Close">' + icon('x') + '</button>';
    const was = said ? '<p class="tdsaid" role="status">' + icon('check') + '<span>' + esc(said) + '</span><button type="button" class="linkish" data-t="undo">Undo</button></p>' : '';
    let h;
    if (!cur) {
      const more = findTidy(cv, today()).length, aside = setAside(cv);
      h = '<div class="shd"><h2 id="tdH">Check-up</h2>' + shut + '</div><div class="sbody">' + was +
        '<div class="tdend">' + icon('check') + '<p><b>' + (more ? 'That’s all for now.' : step ? 'All tidy.' : 'Nothing to tidy.') + '</b></p><p class="muted">' +
        (more ? n(more, 'thing') + ' left for later, under Check-up in the sidebar.' : 'Vita looks for papers that may be out, missing DOIs and dates, chapters and journals in the wrong field, and refereed work not marked.') + '</p>' +
        (aside ? '<p class="muted">You’ve asked Vita to leave ' + n(aside, 'entry', 'entries') + ' alone. <button type="button" class="linkish" data-t="again">Ask about them again</button></p>' : '') +
        '</div><div class="acts end"><button type="button" class="b pri" data-t="close">Done</button></div></div>';
    } else {
      const say = SAY[cur.kind], k = cur.rows.length, look = cur.kind === 'out' || cur.kind === 'doi', hits = found ? cur.rows.filter((r) => found.get(r.key)).length : 0;
      const mark = cur.kind === 'refereed' ? { star: ' On the CV, each gets a * before it, explained under the section (Style changes the mark).', word: ' On the CV, each gets “(refereed)” after it (Style changes the mark).', none: ' Your style doesn’t print a mark; the list shows a badge.' }[resolveStyle(cv.style || {}).ref] || '' : '';
      const intro = found ? (hits ? 'Crossref found ' + (hits === k ? (k === 1 ? 'it' : 'all ' + k) : hits + ' of ' + k) + '. Untick any that aren’t yours.' : say.none) : say.p + mark;
      h = '<div class="shd"><h2 id="tdH">' + things(l.length) + '</h2><span class="tdstep">' + Math.min(step + 1, total) + ' of ' + total + '</span>' + shut + '</div><div class="sbody">' + was +
        '<div><h3 class="tdq">' + say.h(k) + '</h3><p class="hint" id="tdP">' + intro + (cur.kind !== 'date' && (found ? hits : !look) ? ' Vita won’t ask again about ones left unticked.' : '') + '</p></div>' +
        (found && !hits ? '' : '<ul class="tdl">' + cur.rows.map((r, i) => row(cur, r, i)).join('') + '</ul>') +
        '<p class="hint" role="status" id="tdProg"></p>' +
        '<div class="acts tdacts">' + (found && !hits ? '' : '<button type="button" class="b ghost" data-t="never">Don’t ask again</button>') + '<span class="sp"></span>' +
        (found && !hits ? '' : '<button type="button" class="b" data-t="skip">Not now</button>') +
        '<button type="button" class="b pri" data-t="' + (look && !found ? 'look' : 'go') + '">' + (look ? (!found ? 'Look on Crossref' : hits ? '' : 'Next') : '') + '</button></div></div>';
    }
    root.innerHTML = '<div class="sheet tds" role="dialog" aria-modal="true" aria-labelledby="tdH">' + h + '</div>'; root.hidden = false;
    label();
    if (focus) { const el = root.querySelector('.tdrow input[type=text]') || root.querySelector('.b.pri'); if (el) el.focus({ preventScroll: true }); }
    if (cur && focus) announce(root.querySelector('.tdq').textContent);
  }
  // The main button says how many are ticked.
  function label() {
    const b = root.querySelector('[data-t="go"]'); if (!b || !cur) return;
    const boxes = [...root.querySelectorAll('[data-pick]')], k = boxes.filter((x) => x.checked).length;
    if (boxes.length) { b.textContent = !k ? (cur.kind === 'refereed' ? 'None of them' : 'Leave as they are') : found ? (cur.kind === 'doi' ? 'Add ' + n(k, 'DOI') : 'Update ' + (k === 1 ? 'it' : k)) : SAY[cur.kind].go(k); }
    else if (cur.kind === 'date') b.textContent = SAY.date.go();
  }

  function next(msg) { found = null; run++; step++; said = msg || null; render(); draw(); }
  function apply() {
    const cv = getCv(), t = cur;
    if (t.kind === 'date') {
      const vals = [...root.querySelectorAll('.tdrow input[data-i]')].map((x) => [t.rows[+x.dataset.i], x.value.trim()]).filter(([, v]) => v);
      if (!vals.length) { announce('Type a date first, or choose Not now.'); root.querySelector('.tdrow input').focus(); return; }
      for (const [r, v] of vals) fix('date', r, v);
      change(); if (vals.length < t.rows.length) skipped.add('date');
      next(n(vals.length, 'date') + ' saved.'); return;
    }
    if (found) noteLooked(cv, t.rows.filter((r) => !found.get(r.key)).map((r) => r.key), today());
    const yes = [], no = [];
    root.querySelectorAll('[data-pick]').forEach((x) => (x.checked ? yes : no).push(t.rows[+x.dataset.i]));
    for (const r of yes) fix(t.kind, r, found && found.get(r.key).changes);
    dontAsk(cv, no.map((r) => r.key));   // (unticked: that's an answer too)
    change(); next(yes.length ? (yes.length === 1 ? '“' + toPlain(yes[0].it.title) + '” ' + DONE[t.kind][0] : yes.length + ' ' + DONE[t.kind][1]) + '.' : null);
  }
  async function look(b) {
    const mine = ++run, t = cur, got = new Map(), rows = t.rows.slice(0, 40); let bad = 0, i = 0;
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    for (const r of rows) {
      const p = root.querySelector('#tdProg'); if (p) p.textContent = 'Asking Crossref… ' + (++i) + ' of ' + rows.length;
      try { const f = await lookUp(t.kind, r); if (f) got.set(r.key, f); } catch (e) { if (e.status !== 404) bad++; }
      if (mine !== run || root.hidden) return;
    }
    if (bad === rows.length || (bad && !got.size)) { root.querySelector('#tdProg').textContent = 'Couldn’t reach Crossref. Try again in a moment, or choose Not now.'; b.disabled = false; b.removeAttribute('aria-busy'); b.focus(); return; }
    found = got; draw();
  }

  root.addEventListener('change', (e) => { if (e.target.matches('[data-pick]')) label(); });
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const b = e.target.closest('[data-t]'); if (!b) return;
    switch (b.dataset.t) {
      case 'close': close(); break;
      case 'go': apply(); break;
      case 'look': look(b); break;
      case 'skip': skipped.add(cur.kind); next(); break;
      case 'never': dontAsk(getCv(), cur.rows.map((r) => r.key)); change(); next('Vita won’t ask about ' + (cur.rows.length === 1 ? 'that' : 'those') + ' again.'); break;
      case 'undo': undo(); said = null; found = null; run++; step = Math.max(0, step - 1); render(); draw(); announce('Undone'); break;
      case 'again': askAgain(getCv()); change(); said = null; begin(); break;
      case 'open': { const r = cur.rows[+b.dataset.i]; back = null; run++; root.hidden = true; root.innerHTML = ''; found = null; openEntry((r.ev || r.it).id); break; }
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Enter' && e.target.matches('.tdrow input[type=text]')) { e.preventDefault(); apply(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  function begin() { skipped = new Set(); step = 0; found = null; total = left().length; draw(); }
  return { open(from) { back = from || document.activeElement; said = null; begin(); }, count: (cv) => findTidy(cv, today()).length };
}
