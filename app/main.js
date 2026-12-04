// Vita: open the CV (Drive, or ?local for a test copy in this browser), edit it,
// preview it, save it, and export it.
import { renderCv, printCss } from './render.js';
import { toTexFile } from './tex.js';
import { importTex } from './importtex.js';
import { today, upgrade, rangePresets, isLit } from './model.js';
import { makeAuth, makeDrive } from './google.js';
import { makeDriveStorage, makeLocalStorage } from './storage.js';
import { makeEditor } from './editor.js';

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
  editor.render(); preview(); scheduleSave(); buttons();
}

/* ---------------------------------------------------------------- preview */
let previewTimer;
function preview() {
  const date = today();
  $('paper').innerHTML = renderCv(cv, { date });
  for (const el of $('paper').querySelectorAll('[data-id]')) { el.tabIndex = 0; el.title = 'Edit this entry'; }
  $('printcss').textContent = printCss(cv, date);
}
$('paper').addEventListener('click', (e) => {
  const el = e.target.closest('[data-id]'); if (!el) return;
  e.preventDefault();
  setView('edit'); editor.reveal(el.dataset.id);
});
// Entries in the preview can be reached with Tab and opened with Enter.
$('paper').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-id]')) { e.preventDefault(); setView('edit'); editor.reveal(e.target.dataset.id); }
});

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
    await storage.save(cv, force === true);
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
const editor = makeEditor($('editor'), { getCv: () => cv, change, announce });

// ⌘Z in a field you've typed in undoes the typing (the browser's own undo); elsewhere it
// undoes the last change to the CV.
const typedIn = new WeakSet();
document.addEventListener('input', (e) => { if (e.target.matches('input, textarea')) typedIn.add(e.target); }, true);
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
  const t = e.target;
  if (t.matches('input:not([type=checkbox]), textarea') && (typedIn.has(t) || !t.closest('#editor') || t.id === 'filter')) return;
  e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo);
});
$('undo').onclick = () => step(undo, redo);
$('redo').onclick = () => step(redo, undo);

/* ---------------------------------------------------------------- view */
function setView(v) {
  document.querySelector('.split').dataset.view = v;
  for (const b of document.querySelectorAll('#view button')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
}
$('view').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });

/* ---------------------------------------------------------------- export menu */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const POPS = () => [[$('more'), $('moreBtn')], [$('hlpop'), $('hlBtn')]];
// Close the popovers; returns the button of the one that was open.
function closePops() {
  let was = null;
  for (const [p, b] of POPS()) { if (!p.hidden) was = b; p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
  return was;
}
// Keep a popover on screen: it hangs from the button's right edge unless that runs off the left.
function placePop(pop) {
  pop.style.left = ''; pop.style.right = '';
  const r = pop.getBoundingClientRect();
  if (r.left < 8) { pop.style.right = 'auto'; pop.style.left = (8 - pop.parentElement.getBoundingClientRect().left) + 'px'; }
}
function togglePop(pop, btn) {
  const open = pop.hidden;
  closePops();
  if (open) { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); if (pop === $('hlpop')) hlFill(); placePop(pop); }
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
      const was = document.querySelector('.split').dataset.view;
      setView('preview');
      setTimeout(() => { window.print(); setView(was); }, 50);
      break;
    }
    case 'tex': download('Curriculum Vitae.tex', toTexFile(cv), 'application/x-tex'); break;
    case 'json': download('cv.json', JSON.stringify(cv, null, 1), 'application/json'); break;
    case 'texDrive':
      try { toast('Saved to ' + await storage.saveTex(toTexFile(cv))); } catch (err) { toast(err.message, 6000); }
      break;
    case 'signout':
      if (dirty) await save();
      if (auth) auth.signOut();
      location.reload();
      break;
  }
});
$('open').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const buf = new Uint8Array(await f.arrayBuffer());
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) text = new TextDecoder('latin1').decode(buf);
  let next;
  try { next = /\.tex$/i.test(f.name) ? importTex(text).cv : JSON.parse(text); } catch (err) { toast('Couldn’t read ' + f.name + ': ' + err.message, 6000); return; }
  if (!next || !Array.isArray(next.sections)) { toast(f.name + ' isn’t a Vita CV.'); return; }
  if (!confirm('Replace the CV with ' + f.name + '? (Undo brings the current one back.)')) return;
  pushUndo(); cv = upgrade(next); change('Imported ' + f.name); editor.render();
});

/* ---------------------------------------------------------------- start */
function need(t) {
  const el = $('need');
  if (!t) { el.hidden = true; return; }
  el.textContent = t; el.hidden = false;
}
async function start() {
  status(local ? 'Local test copy' : 'Opening…');
  try {
    const r = await storage.open();
    if (!r.cv) {
      $('editor').innerHTML = '<div class="empty"><p>No CV found in ' + r.where + '.</p><p>Put your LaTeX CV there as <b>Curriculum Vitae.tex</b> and reload, or use <b>Export ▾ → Import</b>.</p></div>';
      status('No CV yet'); return;
    }
    cv = upgrade(r.cv); snapshot(); undo.length = redo.length = 0; buttons();
    editor.render(); preview();
    if (r.fresh) {
      status('Imported, not saved yet');
      toast('Made your CV data from ' + r.from + '. It will be saved as cv.json beside it.', 7000);
      scheduleSave();
    } else status(local ? 'Local test copy' : 'Saved', local ? '' : 'ok');
    $('status').title = 'Kept in ' + r.where;
    if (r.report && r.report.length) console.warn('Import notes:', r.report);
  } catch (e) {
    status('Couldn’t open: ' + e.message, 'bad');
  }
}

if (local) storage = makeLocalStorage();
else {
  auth = makeAuth({ clientId: window.VITA_CONFIG.clientId, onNeed: need });
  storage = makeDriveStorage(makeDrive(auth));
}
if (local) for (const b of document.querySelectorAll('[data-drive]')) b.hidden = true;
$('hlName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('hlSave').click(); } });
buttons();
start();
