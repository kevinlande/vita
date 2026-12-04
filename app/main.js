// Vita: open the CV (Drive, or ?local for a test copy in this browser), edit it,
// preview it, save it, and export it.
import { renderCv, printCss } from './render.js?v=2026-12-04.07';
import { toTexFile } from './tex.js?v=2026-12-04.07';
import { importTex } from './importtex.js?v=2026-12-04.07';
import { today, upgrade, rangePresets, isLit } from './model.js?v=2026-12-04.07';
import { makeAuth, makeDrive, store } from './google.js?v=2026-12-04.07';
import { makeDriveStorage, makeLocalStorage, decode, TEX_OUT, DOCX_OUT } from './storage.js?v=2026-12-04.07';
import { toDocx } from './docx.js?v=2026-12-04.07';
import { defaultStyle } from './importtex.js?v=2026-12-04.07';
import { makeEditor } from './editor.js?v=2026-12-04.07';
import { makeStylePanel } from './stylepanel.js?v=2026-12-04.07';
import { ensureVersions, syncIn, currentVersion, isFirst, addVersion, removeVersion, setMode, forSave, exportName } from './versions.js?v=2026-12-04.07';

const $ = (id) => document.getElementById(id);
const local = new URLSearchParams(location.search).has('local');
let cv = null, storage = null, auth = null;

/* ---------------------------------------------------------------- toast/status */
let toastTimer;
function toast(t, ms = 3500, withUndo = false) {
  const el = $('toast'); $('toastText').textContent = t; $('toastUndo').hidden = !withUndo; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
$('toastUndo').onclick = () => { $('toast').hidden = true; step(undo, redo); ($('undo').disabled ? $('redo') : $('undo')).focus(); };
// The status line isn't read aloud on every save; only failures are announced.
function status(t, cls = '') { const el = $('status'); el.textContent = t; el.className = 'status ' + cls; if (cls === 'bad') announce(t); }

/* ---------------------------------------------------------------- undo */
const undo = [], redo = [];
let lastSnap = null, typingTimer = null;
function snapshot() { lastSnap = JSON.stringify(cv); }
function pushUndo() {
  if (lastSnap && lastSnap !== JSON.stringify(cv)) { undo.push(lastSnap); if (undo.length > 100) undo.shift(); redo.length = 0; }
  snapshot(); buttons();
}
function buttons() { $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; }
function step(from, to) {
  if (!from.length) return;
  clearTimeout(typingTimer); pushUndo(); // fold in any typing first
  to.push(JSON.stringify(cv)); cv = JSON.parse(from.pop()); snapshot();
  editor.render(); preview(); renderTabs(); scheduleSave(); buttons();
}

/* ---------------------------------------------------------------- preview */
let previewTimer;
function preview() {
  const date = today();
  $('paper').innerHTML = renderCv(cv, { date });
  for (const el of $('paper').querySelectorAll('[data-id]')) { el.tabIndex = 0; el.setAttribute('role', 'button'); el.title = 'Select to edit'; }
  $('printcss').textContent = printCss(cv, date);
  markSel();
  if (styling()) stylePanel.render();
}
// Click to edit: a click on the page selects that entry (its fields open on the right) and
// shows a small toolbar over it. Enter or Space does the same from the keyboard.
$('paper').addEventListener('click', (e) => {
  const el = e.target.closest('[data-id]');
  if (e.target.closest('a')) e.preventDefault();
  if (styling()) return;
  if (!el) { editor.deselect(); return; }
  editor.select(el.dataset.id);
});
$('paper').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-id]')) {
    e.preventDefault(); editor.select(e.target.dataset.id);
    const b = $('ptools').querySelector('[data-pt="edit"]'); if (!$('ptools').hidden) b.focus();
  }
});
// Outline the selected entry on the page and put the toolbar above it.
function markSel() {
  const paper = $('paper'), tools = $('ptools'), wrap = $('pagewrap');
  for (const el of paper.querySelectorAll('.psel')) el.classList.remove('psel');
  const info = editor.selInfo();
  const el = info && paper.querySelector('[data-id="' + info.id + '"]');
  if (!el) { tools.hidden = true; return; }
  el.classList.add('psel');
  const q = (k) => tools.querySelector('[data-pt="' + k + '"]');
  q('hl').hidden = !info.hasHl; q('hl').setAttribute('aria-pressed', String(info.always));
  q('up').hidden = q('down').hidden = !info.canMove;
  q('up').setAttribute('aria-disabled', String(!info.canUp)); q('down').setAttribute('aria-disabled', String(!info.canDown));
  tools.hidden = false;
  if (document.getElementById('ws').dataset.view !== 'page') return;
  const r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
  let top = r.top - w.top + wrap.scrollTop - tools.offsetHeight - 8;
  if (top < wrap.scrollTop + 4) top = r.bottom - w.top + wrap.scrollTop + 8;
  const left = Math.max(8, Math.min(r.right - w.left + wrap.scrollLeft - tools.offsetWidth, wrap.clientWidth - tools.offsetWidth - 8));
  tools.style.top = top + 'px'; tools.style.left = left + 'px';
}
$('ptools').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pt]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
  editor.act(b.dataset.pt);
  if (b.dataset.pt !== 'edit' && !$('ptools').hidden) { const again = $('ptools').querySelector('[data-pt="' + b.dataset.pt + '"]'); if (again && !again.hidden) again.focus(); }
});
window.addEventListener('resize', () => markSel());

/* ---------------------------------------------------------------- saving */
let saveTimer = null, saving = false, again = false, dirty = false;
function scheduleSave() {
  dirty = true; status('Edited');
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 1500);
}
async function save(force) {
  clearTimeout(saveTimer);
  if (saving) { again = true; return; }
  saving = true; again = false; status('Saving…');
  try {
    await storage.save(forSave(cv), force === true);
    dirty = false; status('Saved', 'ok');
  } catch (e) {
    if (e.conflict) {
      status('Not saved', 'bad');
      if (confirm(e.message + '\n\nOK: keep your version here (overwrite that one).\nCancel: reload the version in Drive (your recent changes here are lost).')) {
        saving = false; return save(true);
      }
      saving = false; dirty = false; return start();
    }
    status('Not saved: ' + e.message, 'bad');
  }
  saving = false;
  if (again) save();
}
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------------------------------------------------------------- changes */
function change(kind) {
  if (kind === 'typing') { clearTimeout(typingTimer); typingTimer = setTimeout(pushUndo, 800); }
  else { pushUndo(); if (kind) toast(kind + '.', 6000, true); }
  clearTimeout(previewTimer); previewTimer = setTimeout(preview, kind === 'typing' ? 250 : 0);
  scheduleSave();
  if (!$('hlpop').hidden) hlFill();
}
function announce(t) { $('sr').textContent = ''; setTimeout(() => { $('sr').textContent = t; }, 30); }
const editor = makeEditor($('ws'), { getCv: () => cv, change, announce, onSelect: () => requestAnimationFrame(markSel) });

// ⌘Z in a field you've typed in undoes the typing (the browser's own undo); elsewhere it
// undoes the last change to the CV.
const typedIn = new WeakSet();
document.addEventListener('input', (e) => { if (e.target.matches('input, textarea')) typedIn.add(e.target); }, true);
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
  const t = e.target;
  if (t.matches('input:not([type=checkbox]), textarea') && (typedIn.has(t) || !t.closest('#ws') || t.id === 'filter')) return;
  e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo);
});
$('undo').onclick = () => step(undo, redo);
$('redo').onclick = () => step(redo, undo);

/* ---------------------------------------------------------------- view */
// List: the chosen section's entries. Page: the CV itself, click any line to edit it.
function setView(v) {
  const ws = $('ws');
  ws.dataset.view = v;
  if (ws.dataset.pane === 'side') ws.dataset.pane = 'main';
  for (const b of document.querySelectorAll('#view button')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
  if (v === 'page') requestAnimationFrame(markSel);
}
$('view').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b) return; if (styling()) closeStyle(); setView(b.dataset.view); });
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'p' || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input, textarea, select, [contenteditable]')) return;
  e.preventDefault();
  if (styling()) { closeStyle(); return; }
  setView($('ws').dataset.view === 'page' ? 'list' : 'page');
});

/* ---------------------------------------------------------------- style */
// The Style panel takes the place of the sections and the entry list, beside the page.
const styling = () => $('ws').classList.contains('styling');
let viewBefore = 'list';
function openStyle() {
  if (!cv || styling()) return;
  viewBefore = $('ws').dataset.view;
  editor.deselect();
  $('ws').classList.add('styling'); $('stylep').hidden = false;
  $('styleBtn').setAttribute('aria-pressed', 'true');
  setView('page'); stylePanel.render(true); stylePanel.focus();
}
function closeStyle() {
  if (!styling()) return;
  $('ws').classList.remove('styling'); $('stylep').hidden = true;
  $('styleBtn').setAttribute('aria-pressed', 'false');
  setView(viewBefore); $('styleBtn').focus();
}
const stylePanel = makeStylePanel($('stylep'), { getCv: () => cv, change, onClose: closeStyle });
$('styleBtn').onclick = () => (styling() ? closeStyle() : openStyle());

/* ---------------------------------------------------------------- versions */
// Tabs along the top, one per version; the open one has a menu (▾). + adds one.
const escH = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const CHEV = '<svg class="ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
let renaming = false;
function renderTabs() {
  const el = $('vtablist');
  if (!cv) { el.innerHTML = ''; $('vtabs').hidden = true; return; }
  $('vtabs').hidden = false;
  el.innerHTML = cv.versions.map((v) => {
    const on = v.id === cv.current;
    if (on && renaming) return '<span class="vt on edit"><input type="text" id="vrename" value="' + escH(v.name) + '" aria-label="Name of this version"></span>';
    return '<span class="vt' + (on ? ' on' : '') + '"><button type="button" class="vtb" data-vgo="' + escH(v.id) + '" aria-pressed="' + on + '">' + escH(v.name) + '</button>' +
      (on ? '<button type="button" class="vmore" id="vmoreBtn" aria-label="Menu for ' + escH(v.name) + '" aria-expanded="false" aria-controls="vmenu">' + CHEV + '</button>' : '') + '</span>';
  }).join('');
}
function openVersion(id) {
  if (!cv || id === cv.current) return;
  syncIn(cv, id); change(); editor.render(); renderTabs();
  if (styling()) stylePanel.render(true);
  announce('Opened ' + currentVersion(cv).name);
}
function vmenuFill() {
  const v = currentVersion(cv), more = cv.versions.length > 1;
  $('vmenu').innerHTML =
    '<div class="vgo-list">' + cv.versions.map((x) => '<button type="button" class="vgo" data-vgo="' + escH(x.id) + '"' + (x.id === v.id ? ' aria-current="true"' : '') + '>' + escH(x.name) + '</button>').join('') + '<hr></div>' +
    '<button type="button" data-vdo="rename">Rename…</button>' +
    '<button type="button" data-vdo="dup">Duplicate</button>' +
    '<button type="button" data-vdo="new">New version…</button><hr>' +
    '<div class="mh" id="vmodeH">New entries</div><div role="group" aria-labelledby="vmodeH">' +
    '<button type="button" class="vmode" data-vmode="all" aria-pressed="' + (v.mode !== 'picked') + '">Come into this version</button>' +
    '<button type="button" class="vmode" data-vmode="picked" aria-pressed="' + (v.mode === 'picked') + '">Stay out until I put them in</button></div>' +
    (more ? '<hr><button type="button" class="danger" data-vdo="del">Delete “' + escH(v.name) + '”</button>' : '');
}
function vnewFill() {
  $('vnThis').textContent = 'This version (' + currentVersion(cv).name + ')';
  $('vnName').value = ''; setTimeout(() => $('vnName').focus(), 0);
}
function uniqueName(name) {
  let n = name, i = 2; while (cv.versions.some((v) => v.name === n)) n = name + ' ' + i++;
  return n;
}
$('vtabs').addEventListener('click', (e) => {
  const go = e.target.closest('[data-vgo]');
  if (go) { closePops(); openVersion(go.dataset.vgo); const t = $('vtablist').querySelector('[data-vgo="' + CSS.escape(cv.current) + '"]'); if (t) t.focus(); return; }
  if (e.target.closest('#vmoreBtn')) { togglePop($('vmenu'), $('vmoreBtn')); return; }
  if (e.target.closest('#vaddBtn')) { togglePop($('vnew'), $('vaddBtn')); return; }
  if (e.target.closest('#vnCancel')) { closePops(); $('vaddBtn').focus(); return; }
  if (e.target.closest('#vnAdd')) {
    const name = $('vnName').value.trim();
    if (!name) { $('vnName').focus(); announce('Type a name for the version first.'); return; }
    const from = document.querySelector('input[name="vnFrom"]:checked').value;
    closePops(); addVersion(cv, uniqueName(name), from); change('Added the version “' + currentVersion(cv).name + '”');
    editor.render(); renderTabs(); if (styling()) stylePanel.render(true);
    $('vtablist').querySelector('[aria-pressed="true"]').focus();
    return;
  }
  const m = e.target.closest('[data-vmode]');
  if (m) { setMode(cv, m.dataset.vmode); change(m.dataset.vmode === 'picked' ? 'New entries stay out of ' + currentVersion(cv).name : 'New entries come into ' + currentVersion(cv).name); vmenuFill(); return; }
  const d = e.target.closest('[data-vdo]'); if (!d) return;
  closePops();
  const v = currentVersion(cv);
  switch (d.dataset.vdo) {
    case 'rename': renaming = true; renderTabs(); { const i = $('vrename'); i.focus(); i.select(); } break;
    case 'dup': addVersion(cv, uniqueName(v.name + ' copy'), 'this'); change('Duplicated “' + v.name + '”'); editor.render(); renderTabs(); break;
    case 'new': togglePop($('vnew'), $('vaddBtn')); break;
    case 'del': removeVersion(cv, v.id); change('Deleted the version “' + v.name + '”'); editor.render(); renderTabs(); if (styling()) stylePanel.render(true);
      $('vtablist').querySelector('[aria-pressed="true"]').focus(); break;
  }
});
function endRename(keep) {
  if (!renaming) return;
  const i = $('vrename'), v = currentVersion(cv), name = i ? i.value.trim() : '';
  renaming = false;
  if (keep && name && name !== v.name) { const was = v.name; v.name = uniqueName(name); change('Renamed “' + was + '”'); editor.render(); }
  renderTabs(); const t = $('vtablist').querySelector('[aria-pressed="true"]'); if (t) t.focus();
}
$('vtablist').addEventListener('keydown', (e) => {
  if (e.target.id === 'vrename') { if (e.key === 'Enter') { e.preventDefault(); endRename(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(false); } return; }
  // ← → move between the tabs
  if (!e.target.matches('.vtb') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const tabs = [...$('vtablist').querySelectorAll('.vtb')], i = tabs.indexOf(e.target);
  const t = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; if (t) { e.preventDefault(); t.focus(); }
});
$('vtablist').addEventListener('focusout', (e) => { if (e.target.id === 'vrename') endRename(true); });
$('vtablist').addEventListener('dblclick', (e) => { const b = e.target.closest('.vtb[aria-pressed="true"]'); if (b) { renaming = true; renderTabs(); const i = $('vrename'); i.focus(); i.select(); } });
$('vnName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('vnAdd').click(); } });
// Files saved to Drive: one per version ("Curriculum Vitae (Vita).tex", "… (Vita, Job market).tex").
const driveName = (base) => (isFirst(cv) ? base : base.replace('(Vita)', '(Vita, ' + currentVersion(cv).name.replace(/[\\/:*?"<>|]/g, '-') + ')'));

/* ---------------------------------------------------------------- export menu */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const POPS = () => [[$('more'), $('moreBtn')], [$('hlpop'), $('hlBtn')], [$('vmenu'), $('vmoreBtn') || $('vaddBtn')], [$('vnew'), $('vaddBtn')]];
// Close the popovers; returns the button of the one that was open.
function closePops() {
  let was = null;
  for (const [p, b] of POPS()) { if (!p.hidden) was = b; p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
  return was;
}
// Keep a popover on screen: it hangs from the button's right edge unless that runs off the left.
function placePop(pop) {
  pop.style.left = ''; pop.style.right = '';
  if (pop.closest('.vtabs')) {
    const btn = pop === $('vmenu') ? $('vmoreBtn') : $('vaddBtn'), host = pop.parentElement.getBoundingClientRect();
    const b = btn ? btn.getBoundingClientRect() : host;
    pop.style.right = 'auto';
    pop.style.left = Math.max(8 - host.left, Math.min(b.left - host.left - 8, innerWidth - 8 - pop.offsetWidth - host.left)) + 'px';
    return;
  }
  const r = pop.getBoundingClientRect();
  if (r.left < 8) { pop.style.right = 'auto'; pop.style.left = (8 - pop.parentElement.getBoundingClientRect().left) + 'px'; }
}
function togglePop(pop, btn) {
  const open = pop.hidden;
  closePops();
  if (open) { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); if (pop === $('hlpop')) hlFill(); if (pop === $('vmenu')) vmenuFill(); if (pop === $('vnew')) vnewFill(); placePop(pop); }
}
$('moreBtn').onclick = () => togglePop($('more'), $('moreBtn'));
$('hlBtn').onclick = () => togglePop($('hlpop'), $('hlBtn'));
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closePops(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.target.matches('[data-newsec-name]')) return;
  const b = closePops(); if (b) b.focus();
});
window.addEventListener('resize', () => { for (const [p] of POPS()) if (!p.hidden) placePop(p); });

/* ---------------------------------------------------------------- highlight */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function hlState() {
  if (!cv.highlight) { const p = rangePresets()[2]; cv.highlight = { on: false, from: p.from, to: p.to, mode: 'started', saved: [] }; }
  if (!cv.highlight.saved) cv.highlight.saved = [];
  return cv.highlight;
}
function countLit() {
  let n = 0;
  for (const s of cv.sections) {
    if (s.hidden) continue;
    if (s.kind === 'talks') for (const t of s.items) for (const e of t.events || []) { if (!e.hidden && isLit(e, 'talks', cv.highlight)) n++; }
    else for (const it of s.items) if (!it.hidden && isLit(it, s.kind, cv.highlight)) n++;
  }
  return n;
}
function hlFill() {
  if (!cv) return;
  const h = hlState();
  const y = new Date().getFullYear();
  const years = []; for (let i = y + 1; i >= 1990; i--) years.push(i);
  const fillSel = (sel, opts, v) => { sel.innerHTML = opts.map(([val, lab]) => '<option value="' + val + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + lab + '</option>').join(''); };
  const [fy, fm] = h.from.split('-'), [ty, tm] = h.to.split('-');
  fillSel($('hlFromM'), MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]), fm);
  fillSel($('hlToM'), MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]), tm);
  fillSel($('hlFromY'), years.map((v) => [v, v]), fy);
  fillSel($('hlToY'), years.map((v) => [v, v]), ty);
  $('hlOn').checked = !!h.on;
  $('hlMode').value = h.mode || 'started';
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  $('hlPresets').innerHTML = rangePresets().map((p, i) => '<button type="button" data-preset="' + i + '">' + p.name + '</button>').join('');
  $('hlSaved').innerHTML = h.saved.length ? '<span class="lbl">Saved</span>' + h.saved.map((p, i) =>
    '<span class="saved"><button type="button" data-saved="' + i + '">' + esc(p.name) + '</button><button type="button" class="x" data-unsave="' + i + '" aria-label="Forget ' + esc(p.name) + '">×</button></span>').join('') : '';
  $('hlCount').textContent = h.on ? countLit() + ' entries highlighted.' : 'Off.';
}
function hlChanged(msg) { editor.render(); change(msg); hlFill(); }
$('hlpop').addEventListener('change', (e) => {
  const h = hlState();
  if (e.target.id === 'hlOn') h.on = e.target.checked;
  else if (e.target.id === 'hlMode') { h.mode = e.target.value; h.on = true; }
  else if (e.target.id === 'hlName') return;
  else {
    h.from = $('hlFromY').value + '-' + $('hlFromM').value;
    h.to = $('hlToY').value + '-' + $('hlToM').value;
    if (h.from > h.to) [h.from, h.to] = [h.to, h.from];
    h.on = true;
  }
  hlChanged();
});
$('hlpop').addEventListener('click', (e) => {
  const h = hlState(); const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.preset) { const p = rangePresets()[+b.dataset.preset]; Object.assign(h, { from: p.from, to: p.to, on: true }); hlChanged(); }
  else if (b.dataset.saved) { const p = h.saved[+b.dataset.saved]; Object.assign(h, { from: p.from, to: p.to, mode: p.mode, on: true }); hlChanged(); }
  else if (b.dataset.unsave) { h.saved.splice(+b.dataset.unsave, 1); hlChanged(); }
  else if (b.id === 'hlSave') {
    const name = $('hlName').value.trim();
    if (!name) { $('hlName').focus(); announce('Type a name for the range first.'); return; }
    h.saved = h.saved.filter((p) => p.name !== name); h.saved.push({ name, from: h.from, to: h.to, mode: h.mode });
    $('hlName').value = ''; hlChanged('Saved “' + name + '”');
  }
});
$('more').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'); if (!b || !cv) return;
  $('more').hidden = true;
  switch (b.dataset.do) {
    case 'print': {
      const was = $('ws').dataset.view, title = document.title;
      setView('page'); document.title = exportName(cv);
      setTimeout(() => { window.print(); setView(was); document.title = title; }, 50);
      break;
    }
    case 'tex': download(exportName(cv) + '.tex', toTexFile(cv), 'application/x-tex'); break;
    case 'json': download('cv.json', JSON.stringify(forSave(cv), null, 1), 'application/json'); break;
    case 'docx': download(exportName(cv) + '.docx', toDocx(cv), DOCX); break;
    case 'texDrive': case 'docxDrive': {
      const tex = b.dataset.do === 'texDrive';
      status('Saving to Drive…');
      try { toast('Saved to ' + await storage.saveOut(driveName(tex ? TEX_OUT : DOCX_OUT), tex ? toTexFile(cv) : toDocx(cv), tex ? 'application/x-tex' : DOCX), 5000); }
      catch (err) { toast(err.message, 6000); }
      status(dirty ? 'Edited' : 'Saved', dirty ? '' : 'ok');
      break;
    }
    case 'importDrive': {
      const got = await fromDrive(); if (!got) break;
      const next = readCv(got.name, got.bytes); if (!next) break;
      if (!confirm('Replace the CV with ' + got.name + '? (Undo brings the current one back.)')) break;
      pushUndo(); cv = ensureVersions(upgrade(next)); change('Imported ' + got.name); editor.render(); renderTabs();
      break;
    }
    case 'signout':
      if (dirty) await save();
      if (auth) auth.signOut();
      store.set('cvId', null);
      location.reload();
      break;
  }
});
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
// A .tex or .json (bytes) as a CV, or null after saying why not.
function readCv(name, bytes) {
  let next;
  try { next = /\.tex$/i.test(name) ? importTex(decode(bytes)).cv : JSON.parse(decode(bytes)); } catch (err) { toast('Couldn’t read ' + name + ': ' + err.message, 6000); return null; }
  if (!next || !Array.isArray(next.sections)) { toast(name + ' isn’t a Vita CV (a .tex or Vita’s .json).', 6000); return null; }
  return next;
}
// A file chosen in Google's picker: { name, bytes }, or null if none.
async function fromDrive() {
  try {
    const doc = await storage.pick('cv'); if (!doc) return null;
    if (!/\.(tex|json)$/i.test(doc.name)) { toast(doc.name + ' isn’t a .tex or .json.', 6000); return null; }
    status('Reading ' + doc.name + '…');
    const got = await storage.readPicked(doc);
    if (cv) status(dirty ? 'Edited' : 'Saved', dirty ? '' : 'ok'); else status('Not set up yet');
    return got;
  } catch (err) { toast(err.message, 7000); status('Couldn’t read it', 'bad'); return null; }
}
$('open').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const next = readCv(f.name, new Uint8Array(await f.arrayBuffer()));
  if (!next) return;
  if (cv === null) { firstCv(next, f.name); return; }
  if (!confirm('Replace the CV with ' + f.name + '? (Undo brings the current one back.)')) return;
  pushUndo(); cv = ensureVersions(upgrade(next)); change('Imported ' + f.name); editor.render(); renderTabs();
});

/* ---------------------------------------------------------------- start */
function show(next, where) {
  cv = ensureVersions(upgrade(next)); snapshot(); undo.length = redo.length = 0; buttons(); renderTabs();
  $('ws').classList.remove('setting-up');
  editor.render(); preview();
  $('status').title = 'Kept in ' + where;
}
function blankCv() {
  const sec = (id, title, kind, more) => ({ id, title, kind, items: [], ...more });
  return {
    version: 2, person: { name: '', citeName: '', address: [], email: '', website: '' }, style: defaultStyle(),
    sections: [sec('employment', 'Employment', 'entries'), sec('education', 'Education', 'entries'),
      sec('publications', 'Publications', 'publications'), sec('talks', 'Talks', 'talks', { order: 'date' })],
  };
}
// First run: nothing found. Choose where cv.json goes and what it starts from.
let setupFolder = null;   // {id, name} chosen in the picker; null: a new "Vita" folder
function showSetup() {
  status('Not set up yet');
  $('ws').classList.add('setting-up');
  $('side').innerHTML = ''; $('insp').innerHTML = '';
  $('list').innerHTML = '<section class="setup" aria-labelledby="setupH">' +
    '<h2 id="setupH">Set up your CV</h2>' +
    (local ? '<p>This is a test copy kept in this browser only.</p>' :
      '<p>Vita keeps your CV as <b>cv.json</b> in a folder in your Google Drive. It can see only the files it makes and the ones you choose in Google’s picker; the rest of your Drive stays out of its reach.</p>' +
      '<fieldset><legend>Keep it in</legend>' +
      '<label><input type="radio" name="sfold" value="new" checked> A new folder in My Drive called <b>Vita</b></label>' +
      '<label><input type="radio" name="sfold" value="pick"> A folder I choose in Google Drive… <span id="sfName" class="muted"></span></label>' +
      '</fieldset>') +
    '<fieldset><legend>Start from</legend><div class="starts">' +
    (local ? '' : '<button type="button" class="b pri" data-start="drive">My CV in Google Drive (.tex or .json)…</button>') +
    '<button type="button" class="b' + (local ? ' pri' : '') + '" data-start="file">A .tex or .json on this computer…</button>' +
    '<button type="button" class="b ghost" data-start="blank">A blank CV</button>' +
    '</div></fieldset></section>';
}
async function firstCv(next, from) {
  status('Setting up…');
  try {
    const where = await storage.setup(setupFolder, forSave(ensureVersions(upgrade(next))));
    show(next, where); status(local ? 'Local test copy' : 'Saved', local ? '' : 'ok');
    toast((from ? 'Made your CV from ' + from + '. ' : '') + 'It’s kept in ' + where + '.', 7000);
    const first = document.querySelector('#side [data-act="pick"], #side button'); if (first) first.focus();
  } catch (e) { status('Couldn’t set up: ' + e.message, 'bad'); }
}
$('list').addEventListener('change', async (e) => {
  if (e.target.name !== 'sfold') return;
  if (e.target.value === 'new') { setupFolder = null; $('sfName').textContent = ''; return; }
  try {
    const f = await storage.pick('folder');
    if (f) { setupFolder = f; $('sfName').textContent = '(' + f.name + ')'; announce('Chosen: ' + f.name); return; }
  } catch (err) { toast(err.message, 7000); }
  setupFolder = null; $('sfName').textContent = '';
  document.querySelector('input[name="sfold"][value="new"]').checked = true;
});
$('list').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-start]'); if (!b || cv) return;
  if (b.dataset.start === 'file') { $('open').click(); return; }
  if (b.dataset.start === 'blank') { firstCv(blankCv(), null); return; }
  const got = await fromDrive(); if (!got) return;
  const next = readCv(got.name, got.bytes); if (next) firstCv(next, got.name);
});

function need(t) {
  const el = $('need');
  if (!t) { el.hidden = true; return; }
  el.textContent = t; el.hidden = false;
}
async function start() {
  status(local ? 'Local test copy' : 'Opening…');
  try {
    const r = await storage.open();
    if (!r.cv) { showSetup(); return; }
    show(r.cv, r.where);
    status(local ? 'Local test copy' : 'Saved', local ? '' : 'ok');
  } catch (e) {
    status('Couldn’t open: ' + e.message, 'bad');
  }
}

// (?local&fresh: an empty test copy, to try the first run.)
if (local) storage = makeLocalStorage(new URLSearchParams(location.search).has('fresh') ? null : undefined);
else {
  auth = makeAuth({ clientId: window.VITA_CONFIG.clientId, onNeed: need });
  storage = makeDriveStorage(makeDrive(auth), store);
}
if (local) for (const b of document.querySelectorAll('[data-drive]')) b.hidden = true;
$('hlName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('hlSave').click(); } });
buttons();
start();
