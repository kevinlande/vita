// Vita: open the CV (Drive, or ?local for a test copy in this browser), edit it,
// preview it, save it, and export it.
import { renderCv, printCss } from './render.js?v=2026-12-23.06';
import { layPages, clearPages } from './pages.js?v=2026-12-23.06';
import { toTexFile } from './tex.js?v=2026-12-23.06';
import { importTex } from './importtex.js?v=2026-12-23.06';
import { today, upgrade, citeForm, rangePresets, isLit, HL_COLORS, hlHex } from './model.js?v=2026-12-23.06';
import { store } from './store.js?v=2026-12-23.06';
import { placeNow, setPlace, placeName, say, dropboxOffered } from './place.js?v=2026-12-23.06';
import { makeAuth, makeDrive } from './google.js?v=2026-12-23.06';
import { makeDropboxAuth, makeDropbox, makeChooser } from './dropbox.js?v=2026-12-23.06';
import { makeDropboxStorage } from './storage-dropbox.js?v=2026-12-23.06';
import { makeDriveStorage, makeLocalStorage, decode, FIRST_TITLE } from './storage.js?v=2026-12-23.06';
import { toDocx } from './docx.js?v=2026-12-23.06';
import { defaultStyle } from './importtex.js?v=2026-12-23.06';
import { makeEditor } from './editor.js?v=2026-12-23.06';
import { makeAddMenu } from './addmenu.js?v=2026-12-23.06';
import { makeStylePanel } from './stylepanel.js?v=2026-12-23.06';
import { resolveStyle, metrics, styleUpdate, updateStyle } from './cvstyle.js?v=2026-12-23.06';
import { makeTimeline } from './timeline.js?v=2026-12-23.06';
import { record, begin, backfill, takeBackfill } from './history.js?v=2026-12-23.06';
import { ensureVersions, syncIn, currentVersion, isFirst, addVersion, removeVersion, setMode, forSave, exportName, versionFromSnapshot, snapshotOf, ownStyle, setOwnStyle, addWebsite, printVersions, webVersions } from './versions.js?v=2026-12-23.06';
import { icon } from './icons.js?v=2026-12-23.06';
import { docxLines } from './importdocx.js?v=2026-12-23.06';
import { pdfLines } from './importpdf.js?v=2026-12-23.06';
import { checkOrcid, suggestOrcid, orcidOk } from './orcid.js?v=2026-12-23.06';
import { makeOrcidSheet } from './orcidsheet.js?v=2026-12-23.06';
import { makeTidySheet, things } from './tidysheet.js?v=2026-12-23.06';
import { makeYearSheet } from './yearsheet.js?v=2026-12-23.06';
import { makeSnapside } from './snapside.js?v=2026-12-23.06';
import { putBack } from './putback.js?v=2026-12-23.06';
import { makeHelp } from './tour.js?v=2026-12-23.06';
import { makeRail } from './rail.js?v=2026-12-23.06';
import { makeSettings } from './settings.js?v=2026-12-23.06';
import { makeSplash, remember, recent } from './splash.js?v=2026-12-23.06';
import { texLines, isVitaTex } from './importtexlines.js?v=2026-12-23.06';
import { makeReview } from './importreview.js?v=2026-12-23.06';
import { mergeInto } from './importfind.js?v=2026-12-23.06';
import { publishVersion, cvCss, isPublished, isLive, ownPage, contentKey, pageAddress, pdfLink, pageHtml, versionCv, pagePdf, splitWebsite, ghToken } from './publish.js?v=2026-12-23.06';
import { makeWebPane } from './webpane.js?v=2026-12-23.06';
import { makePublishSheet } from './publishsheet.js?v=2026-12-23.06';
import { askConflict } from './conflict.js?v=2026-12-23.06';
import { makeFitSheet, fitSummary, noYear, noYearSays, PURPOSES, yearOptions, limitOptions, fitTo } from './fitsheet.js?v=2026-12-23.06';

const $ = (id) => document.getElementById(id);
// ?local: a test copy in this browser; ?sample: the made-up sample CV, kept in this browser apart from it.
const sample = new URLSearchParams(location.search).has('sample');
const local = sample || new URLSearchParams(location.search).has('local');
const LOCAL_NAME = sample ? 'Sample CV' : 'Local test copy';
let cv = null, storage = null, auth = null;

/* ---------------------------------------------------------------- toast/status */
let toastTimer, toastUndoFn = null;
// withUndo: true (Undo undoes the last change to the CV) or a function of its own.
function toast(t, ms = 3500, withUndo = false, label = 'Undo', go = null) {
  $('toastGo').hidden = !go; $('toastGo').onclick = go && (() => { $('toast').hidden = true; go(); });
  const el = $('toast'); $('toastText').textContent = t; $('toastUndo').hidden = !withUndo; $('toastUndo').textContent = label; el.hidden = false;
  toastUndoFn = typeof withUndo === 'function' ? withUndo : null;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
$('toastUndo').onclick = () => {
  $('toast').hidden = true;
  if (toastUndoFn) { const f = toastUndoFn; toastUndoFn = null; f(); return; }
  step(undo, redo); ($('undo').disabled ? $('redo') : $('undo')).focus();
};
// The status line isn't read aloud on every save; only failures are announced.
let statusRun = 0;
function status(t, cls = '') { statusRun++; const el = $('status'); el.textContent = t; el.title = t; el.className = 'status ' + cls; if (cls === 'bad') announce(t); }
// Work under way (a spinner by the words), then done (a tick for a few seconds), then back to
// whether the CV is saved. (quiet: a toast says it already.)
const restStatus = () => status(dirty ? 'Edited' : (local ? LOCAL_NAME : 'Saved'), dirty || local ? '' : 'ok');
const working = (t) => status(t, 'busy');
function finished(t, quiet) { status(t, 'ok done'); if (!quiet) announce(t); const run = statusRun; setTimeout(() => { if (run === statusRun) restStatus(); }, 3500); }

/* ---------------------------------------------------------------- undo */
const undo = [], redo = [];
let lastSnap = null, typingTimer = null;
function snapshot() { lastSnap = JSON.stringify(cv); }
function pushUndo() {
  if (lastSnap && lastSnap !== JSON.stringify(cv)) { undo.push(lastSnap); if (undo.length > 100) undo.shift(); redo.length = 0; }
  snapshot(); buttons();
}
function buttons() { hlMark(); $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; document.querySelector('#more [data-do="redo"]').disabled = !redo.length; }
// Highlight recent shows when it's on: a dot of its colour on the button (and "on" for screen readers);
// the same colour marks highlighted entries in the lists (--hlc).
function hlMark() {
  const h = cv && cv.highlight, on = !!(h && h.on);
  $('hlBtn').classList.toggle('hl-on', on);
  $('hlOnSr').textContent = on ? ' (on)' : '';
  $('hlBtn').title = on ? 'Highlighting is on: entries from a period are shaded on the CV' : 'Shade work from a period, e.g. since your last review';
  document.documentElement.style.setProperty('--hlc', '#' + hlHex(h));
}
function step(from, to) {
  if (!from.length) return;
  if (!toastUndoFn && !$('toastUndo').hidden) $('toast').hidden = true;   // its Undo is spent
  if (viewing && viewing.timeline) closeSnap(true);
  clearTimeout(typingTimer); pushUndo(); // fold in any typing first
  to.push(JSON.stringify(cv)); cv = JSON.parse(from.pop()); snapshot();
  editor.render(); preview(); renderTabs(); scheduleSave(); buttons();
  if (viewing) snapInfo(true);
}

/* ---------------------------------------------------------------- preview */
// A CV as Vita keeps it: brought up to date, with its versions, and its Website one of its own.
const readied = (x) => splitWebsite(ensureVersions(upgrade(x)));
let previewTimer, pageOf = null;   // what markPages lays the pages out with
// The page is drawn afresh as you type, and its pages laid out again: what you're looking at (the
// entry being edited, if it's in view, or the first line in view) is held where it is meanwhile.
function held() {
  const wrap = $('pagewrap'), w = wrap.getBoundingClientRect(); if (!w.height || !wrap.offsetParent) return () => {};
  const all = [...$('paper').querySelectorAll('.cv [data-id]')], sel = editor.selInfo(), at = (el) => el.getBoundingClientRect();
  const seen = (el) => { const r = at(el); return r.height > 0 && r.bottom > w.top && r.top < w.bottom; };
  let el = !viewing && sel && all.find((x) => x.dataset.id === sel.id); if (el && !seen(el)) el = null;
  if (!el && wrap.scrollTop > 0) el = all.find((x) => seen(x) && at(x).top >= w.top) || null;
  if (!el) return () => {};
  const id = el.dataset.id, y = at(el).top;
  return () => { const now = [...$('paper').querySelectorAll('.cv [data-id]')].find((x) => x.dataset.id === id); if (now && now.offsetHeight) wrap.scrollTop += at(now).top - y; };
}
function preview() {
  const hold = held();
  const date = viewing ? viewing.snapshot.date : today(), shown = viewing ? viewing.cv : cv;
  $('paper').innerHTML = renderCv(shown, { date });
  if (!viewing) for (const el of $('paper').querySelectorAll('[data-id]')) { el.tabIndex = 0; el.setAttribute('role', 'button'); el.title = 'Select to edit'; }
  $('printcss').textContent = printCss(shown, date);
  const o = resolveStyle(shown.style || {}), m = metrics(o), pp = $('paper').style;
  $('paper').classList.toggle('a4', o.paper === 'a4');
  // The sheet on screen: the paper's width and the CV's margins, as it prints.
  pp.setProperty('--pw', m.page.w + 'pt'); pp.setProperty('--pad', m.margins.top + 'pt ' + m.margins.right + 'pt ' + m.margins.bottom + 'pt ' + m.margins.left + 'pt');
  const pv = shown.versions && currentVersion(shown);
  pageOf = { cv: shown, o, m, date, limit: (pv && pv.pageLimit) || 0 };
  markWeb(); markPages(); hold(); markSel();
  if (styling()) stylePanel.render(); else if ($('ws').dataset.view !== 'list') showFresh();
}
// An entry just added is brought into view on the page and glows, once: as it's written in Page or
// Both, on going to the page after, or by “See it on the page”.
let fresh = null;
function showFresh(focus) {
  if (onWeb()) { const id = fresh; if (id) setTimeout(() => { if (webPane.reveal(id)) fresh = null; }, 300); return !!id; }
  const el = fresh && !viewing && [...$('paper').querySelectorAll('.cv [data-id]')].find((x) => x.dataset.id === fresh);
  if (!el || !el.textContent.trim()) return false;
  // (At once, not gliding: the page is drawn again at the next key.)
  fresh = null; { const r = el.getBoundingClientRect(), w = $('pagewrap').getBoundingClientRect(); if (r.top < w.top + 40 || r.bottom > w.bottom - 40) el.scrollIntoView({ block: 'center' }); }
  el.classList.add('tlnew');
  if (focus) el.focus({ preventScroll: true });
  return true;
}
function seeOnPage(id) {
  clearTimeout(previewTimer); preview();
  fresh = null; setView('page');
  requestAnimationFrame(() => { fresh = id; if (!showFresh(true)) { fresh = null; toast('It’s left out of ' + ((editor.selInfo() || {}).where || 'the CV') + ', so it isn’t on the page.', 5000); } });
}
function markPages() {
  const paper = $('paper'), count = $('pcount');
  if ($('ws').dataset.view === 'list') { clearPages(paper); count.hidden = true; return; }
  fitPage();
  const n = layPages(paper, pageOf);
  count.hidden = !n; if (!n) return;
  const size = paper.classList.contains('a4') ? ', A4' : ', Letter', lim = pageOf.limit;
  // With a page limit: how it stands against it, in words and colour (amber when over).
  count.textContent = n + (n === 1 ? ' page' : ' pages') + (lim ? ' (limit ' + lim + ')' : '') + size + (lim && n > lim ? ': ' + (n - lim) + ' over' : '');
  count.classList.toggle('over', !!lim && n > lim);
  count.title = lim ? 'About how many pages it will print on; this version should fit on ' + lim : 'About how many pages it will print on';
}
if (document.fonts) document.fonts.ready.then(() => { markPages(); markSel(); });
// The window grown or shrunk past a phone's width: one long sheet or the pages again.
{ let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if ($('ws').dataset.view !== 'list') { markPages(); markSel(); } }, 200); }); }
// Click to edit: a click on the page selects that entry (its fields open on the right) and
// shows a small toolbar over it. Enter or Space does the same from the keyboard.
$('paper').addEventListener('click', (e) => {
  const el = e.target.closest('[data-id]');
  if (e.target.closest('a')) e.preventDefault();
  if (styling() || viewing) return;
  if (!el) { editor.deselect(); return; }
  editor.select(el.dataset.id);
});
$('paper').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-id]')) {
    e.preventDefault(); editor.select(e.target.dataset.id);
    const b = $('ptools').querySelector('button:not([hidden])'); if (!$('ptools').hidden && b) b.focus();
  }
});
// A click outside the details closes them: on empty space in the list, the page, the sidebar or the
// bar, or on a section in the sidebar. A button does its own work and leaves them open, another entry
// takes their place, and a drag, selected words or a click that closes a menu doesn't count.
// (Judged as the pointer goes down: leaving a field may redraw the list before the click arrives.)
let outside = null;
document.addEventListener('pointerdown', (e) => {
  const t = e.target; outside = null;
  if (e.button || !$('ws').classList.contains('has-sel') || styling() || viewing || document.querySelector('.pop:not([hidden])')) return;
  if (!t.closest('.bar, #side, .main') || t.closest('.ptools, .snapbar')) return;
  if (t.closest('a, button, input, select, textarea, label, summary, [role="button"], [data-id]') && !t.closest('#side [data-act="pick"]')) return;
  // (A scrollbar isn't empty space.)
  if (t.clientWidth && (e.clientX - t.getBoundingClientRect().left > t.clientWidth + t.clientLeft) && t.scrollHeight > t.clientHeight) return;
  outside = { x: e.clientX, y: e.clientY };
}, true);
document.addEventListener('click', (e) => {
  const o = outside; outside = null;
  if (!o || Math.hypot(e.clientX - o.x, e.clientY - o.y) > 6 || String(getSelection()) || !$('ws').classList.contains('has-sel')) return;
  editor.deselect();
});
// In Both, the selected row is kept above the details panel that rose under it.
function aboveSheet(id) {
  const row = $('list').querySelector('[data-id="' + CSS.escape(id) + '"]'); if (!row) return;
  const r = row.getBoundingClientRect(), l = $('list').getBoundingClientRect(), top = $('insp').getBoundingClientRect().top - 8;
  if (r.bottom > top) $('list').scrollTop += r.bottom - top + 24;
  else if (r.top < l.top) $('list').scrollTop -= l.top - r.top + 8;
}
// Outline the selected entry on the page and put the toolbar above it.
let lastSelId = null;
function markSel() {
  const paper = $('paper'), tools = $('ptools'), wrap = $('pagewrap');
  for (const el of paper.querySelectorAll('.psel')) el.classList.remove('psel');
  const info = viewing ? null : editor.selInfo();
  const el = info && paper.querySelector('[data-id="' + info.id + '"]');
  if (!el) { tools.hidden = true; lastSelId = null; return; }
  el.classList.add('psel');
  const q = (k) => tools.querySelector('[data-pt="' + k + '"]');
  q('hl').hidden = !info.hasHl; q('hl').setAttribute('aria-pressed', String(info.lit));
  { const t = info.lit ? 'Remove this entry’s highlight' : 'Highlight this entry'; q('hl').title = t; q('hl').querySelector('.sr-only').textContent = t; }
  // (The eye says what it does in this version, as the list's eyes do.)
  { const t = (info.hidden ? 'Put it back in ' : 'Leave out of ') + (info.where || 'the CV');
    q('hide').title = t; q('hide').querySelector('.sr-only').textContent = t; q('hide').setAttribute('aria-pressed', String(info.hidden)); }
  q('up').hidden = q('down').hidden = !info.canMove;
  // With the details column open beside the page, Edit would only move focus there; hide it.
  q('edit').hidden = (innerWidth > 1180 && inspOpen) || $('ws').dataset.view === 'both';
  q('up').setAttribute('aria-disabled', String(!info.canUp)); q('down').setAttribute('aria-disabled', String(!info.canDown));
  tools.hidden = false;
  if (document.getElementById('ws').dataset.view === 'list') { lastSelId = null; return; }
  // (In Both, an entry picked in the list is brought into view on the page, once.)
  if ($('ws').dataset.view === 'both' && info.id !== lastSelId) el.scrollIntoView({ block: 'nearest' });
  lastSelId = info.id;
  const r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
  // Beside the page, level with the entry, when there's room; otherwise above it (below at the top), so it covers as little as it can.
  const pr = paper.getBoundingClientRect();
  let top, left;
  tools.classList.remove('vert');
  const room = pr.right - r.right;   // the page's right margin, beside the entry
  // (In Both the page fills its column: the toolbar stands upright in the page's right margin,
  // beside the entry, so it covers no line; above the entry only when the margin is too narrow.)
  const both = $('ws').dataset.view === 'both';
  if ((both || w.right - pr.right < tools.offsetWidth + 16) && room >= 44) {
    tools.classList.add('vert');
    top = r.top - w.top + wrap.scrollTop - 4; left = r.right - w.left + wrap.scrollLeft + (room - tools.offsetWidth) / 2;
  } else if (!both && w.right - pr.right >= tools.offsetWidth + 16) {
    top = r.top - w.top + wrap.scrollTop; left = pr.right - w.left + wrap.scrollLeft + 8;
  } else {
    top = r.top - w.top + wrap.scrollTop - tools.offsetHeight - 8;
    if (top < wrap.scrollTop + 4) top = r.bottom - w.top + wrap.scrollTop + 8;
    left = Math.max(8, Math.min(r.right - w.left + wrap.scrollLeft - tools.offsetWidth, wrap.clientWidth - tools.offsetWidth - 8));
  }
  tools.style.top = top + 'px'; tools.style.left = left + 'px';
}
$('ptools').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pt]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
  editor.act(b.dataset.pt);
  if (b.dataset.pt !== 'edit' && !$('ptools').hidden) { const again = $('ptools').querySelector('[data-pt="' + b.dataset.pt + '"]'); if (again && !again.hidden) again.focus(); }
});
window.addEventListener('resize', () => markSel());

/* ---------------------------------------------------------------- saving */
// The CV as last saved (or opened): what each save is compared with, to date what's new and log
// what changed (history.js). Not a step to undo.
let base = null, showRun = 0;
function quietly(f) {
  const clean = lastSnap === JSON.stringify(cv);   // (typing not yet an undo step stays one)
  f(); if (clean) snapshot();
}
// Once for a CV from before dates were kept: look back through its backups and snapshots.
async function lookBack() {
  const run = showRun; if (!cv || !base || (cv.history && cv.history.filled)) return;
  const then = JSON.parse(JSON.stringify(base)), read = async (list, get) => {
    const out = [];
    for (let i = 0; i < list.length; i += 5) {
      if (run !== showRun) return [];
      const got = await Promise.all(list.slice(i, i + 5).map(async (x) => { try { return { date: x.date, cv: await get(x.id) }; } catch (e) { return null; } }));
      out.push(...got.filter(Boolean));
    }
    return out;
  };
  let found;
  try {
    const backups = storage.backups ? await read(await storage.backups(), storage.readCv) : [];
    const shots = storage.snapshots ? await read(await storage.snapshots(), async (id) => (await storage.readSnapshot(id)).cv) : [];
    found = backfill(then, backups, shots, today());
  } catch (e) { console.warn('Dates of entries:', e.message); return; }   // (tried again next time)
  while (saving && run === showRun) await new Promise((r) => setTimeout(r, 200));
  if (run !== showRun || !cv) return;
  takeBackfill(base, found); quietly(() => takeBackfill(cv, found));
  if (storage.kind !== 'local') scheduleSave(true);
}
let saveTimer = null, saving = false, again = false, dirty = false, loud = false;
// (quiet: bookkeeping, like what was published, saved without "Edited" and "Saving…" over what's shown)
function scheduleSave(quiet) {
  dirty = true; if (!quiet) { loud = true; status('Edited'); }
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 1500);
}
async function save(force) {
  clearTimeout(saveTimer);
  if (saving) { again = true; return; }
  saving = true; again = false; const show = loud; loud = false; if (show) working('Saving…');
  try {
    quietly(() => record(base, cv, today()));
    const body = forSave(cv);
    await storage.save(body, force === true);
    // (Deleted in Dropbox meanwhile: saved as a new file.)
    if (storage.currentId && storage.currentId() !== cvId) { cvId = storage.currentId(); loadCvs(); loadSnaps(); }
    base = body; dirty = false; if (show) status('Saved', 'ok'); checkStale(); publishSoon();
  } catch (e) {
    if (e.conflict) {
      // Changed elsewhere: say what differs, and let them choose (finding 24).
      status('Not saved', 'bad');
      let theirs = null; try { theirs = await storage.readCv(e.fileId); } catch { /* compared without it */ }
      const mine = forSave(cv), c = await askConflict($('conflict'), { when: e.when, mine, theirs });
      if (c === 'mine') { if (theirs) base = readied(theirs); saving = false; return save(true); }
      if (c === 'both') {
        const title = titleOf() + ' (kept from ' + today() + ')';
        try { const r = await storage.createCv(title, { ...mine, title }); toast('Yours is kept as “' + r.title + '”, in your CVs.', 7000); }
        catch (err) { status('Not saved', 'bad'); toast('Couldn’t keep yours as a CV of its own: ' + err.message, 9000); saving = false; return; }
      }
      saving = false; dirty = false; await start(); loadCvs(); return;
    }
    status('Not saved: ' + e.message, 'bad');
  }
  saving = false;
  if (again) save();
}
window.addEventListener('beforeunload', (e) => { if (dirty || editor.unfinished()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------------------------------------------------------------- changes */
function change(kind) {
  if (kind === 'typing') { clearTimeout(typingTimer); typingTimer = setTimeout(pushUndo, 800); }
  else { pushUndo(); if (kind) toast(kind + '.', 6000, true); }
  clearTimeout(previewTimer); previewTimer = setTimeout(preview, kind === 'typing' ? 250 : 0);
  scheduleSave();
  if (!$('hlpop').hidden) hlFill();
}
function announce(t) { $('sr').textContent = ''; setTimeout(() => { $('sr').textContent = t; }, 30); }
const rail = makeRail($('ws'), $('side'));
const editor = makeEditor($('ws'), { getCv: () => cv, change, announce, cvId: () => (storage && storage.currentId ? storage.currentId() || '' : ''), onNew: (id) => { fresh = id; },
  onAdded: (id, name, undoable) => { if ($('ws').dataset.view === 'list') toast('Added “' + name + '”.', 8000, !!undoable, 'Undo', () => seeOnPage(id)); }, onSelect: (id, next) => { if (next && !inspOpen) setInsp(true); requestAnimationFrame(markSel); if (id && onWeb() && !fromWeb) webPane.reveal(id); if (id && $('ws').dataset.view === 'both') setTimeout(() => aboveSheet(id), 220); }, sideExtra: () => snapsHtml() + help.footHtml(), sideTop: () => rail.btnHtml() + cvsHtml(),
  hlStart: () => { const h = hlState(); h.on = true; h.mode = 'picked'; },
  orcid: { check: (from) => orcidSheet.open({ from }), find: () => suggestOrcid(cv) } });
// Features and the tour (app/tour.js), from the foot of the sidebar.
const help = makeHelp($('feats'), { getView: () => $('ws').dataset.view, setView, closePops: () => { closePops(); if (styling()) closeStyle(); } });
// Publish online: the sheet, publishing a version, and again a few seconds after each save.
const publishSheet = makePublishSheet($('publish'), { getCv: () => cv, change: () => { change(); renderTabs(); }, announce, toast: (t, ms) => toast(t, ms),
  getDrive: () => (storage && storage.publishPdf ? storage : null), publishNow: (vid, force) => publishOne(vid, force), openWeb: () => openWeb(), working, finished, restStatus,
  forget: (vid) => localStorage.removeItem(pubKey(vid)) });
// Fit to a form: the open version's date filter and page limit (app/fitsheet.js).
const tidySheet = makeTidySheet($('tidy'), { getCv: () => cv, change: () => change(), undo: () => step(undo, redo), render: () => editor.render(), announce,
  open: (id) => { if ($('ws').dataset.view === 'page') setView('list'); editor.select(id, { focus: true }); } });
// Your year: a year's entries, to copy into a report (app/yearsheet.js).
const yearSheet = makeYearSheet($('year'), { getCv: () => cv, announce, saveWord: (c, label) => download(safe(cvBase() + ', ' + label) + '.docx', toDocx(c), DOCX) });
const fitSheet = makeFitSheet($('fit'), { getCv: () => cv, change: (k) => { change(k); editor.render(); }, announce });
// The Website, open in Page or Both: the web page itself, beside its settings (app/webpane.js).
let fromWeb = false;   // (an entry picked on the web page itself: it needn't be brought into view)
const onWeb = () => !!(cv && !viewing && (currentVersion(cv) || {}).web);
const webPane = makeWebPane($('webpane'), { getCv: () => cv, css: () => cvCss(), date: today, change: (k) => { change(k); renderTabs(); }, announce, toast: (t, ms) => toast(t, ms),
  canPdf: () => !!(storage && storage.pdfOf), behind: (id) => stale.has(id), download: (n, x, t) => download(n, x, t), publishNow: (vid, force, replace) => publishOne(vid, force, false, replace), openTab: previewPage,
  forget: (vid) => localStorage.removeItem(pubKey(vid)), working, finished, restStatus,
  onEntries: () => { setView(wideMQ.matches ? 'both' : 'list'); if (narrowMQ.matches) $('ws').dataset.pane = 'main'; $('list').focus(); },
  onEntry: (id) => { if (styling()) return; fromWeb = true; if (id) editor.select(id); else editor.deselect(); fromWeb = false; }, onStyle: () => openStyle() });
function markWeb() {
  const on = onWeb(); $('ws').classList.toggle('web', on);
  const show = on && $('ws').dataset.view !== 'list'; $('webpane').hidden = !show;
  if (show) webPane.update();
}
function openWeb(id) {
  if (!cv) return;
  const w = webVersions(cv).find((x) => x.id === id) || webVersions(cv)[0];
  if (!w) { togglePop($('vnew'), $('waddBtn')); const r = document.querySelector('input[name="vnFor"][value="web"]'); r.checked = true; vnPick('web'); return; }
  openVersion(w.id); preview(); if ($('ws').dataset.view !== 'page') setView('page'); webPane.focus();
}
// The web page as it would go up, in a tab of its own (nothing is published).
function previewPage(vid) {
  const p = (cv.versions.find((x) => x.id === vid) || {}).publish || {}, gh = p.gh || {};
  let pdf = pagePdf(cv, cv.versions.find((x) => x.id === vid)); if (pdf === 'cv.pdf') pdf = gh.repo ? pageAddress(gh) + 'cv.pdf' : '#cv';
  const url = URL.createObjectURL(new Blob([pageHtml(versionCv(cv, vid), { css: cvCss(), date: today(), pdf, side: !!gh.side })], { type: 'text/html' }));
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
let pubTimer = null, publishing = false;
const pubKey = (vid) => 'vita.pub.' + (cvId || 'local') + '.' + vid;
// (auto: after a save; nothing said when there's nothing new.)
async function publishOne(vid, force, auto, replace) {
  const name = (cv.versions.find((x) => x.id === vid) || {}).name || '';
  working('Publishing “' + name + '”…');
  let out;
  try { out = await publishVersion(cv, vid, { storage, toDocx, css: cvCss(), date: today(), token: ghToken(), force, replace, lastHash: localStorage.getItem(pubKey(vid)) }); }
  catch (e) { status('Not published', 'bad'); throw e; }
  if (out.same) { if (auto) restStatus(); else finished('“' + name + '” is up to date online'); }
  else finished(out.pageUrl ? 'Sent “' + name + '” to GitHub' : 'Published “' + name + '”', auto);
  if (out.same) { const v = cv.versions.find((x) => x.id === vid); if (v.publish.key !== contentKey(cv, vid)) { v.publish.key = contentKey(cv, vid); scheduleSave(true); } checkStale(); return out; }
  localStorage.setItem(pubKey(vid), out.key);
  const v = cv.versions.find((x) => x.id === vid);
  if (out.pdfId) { v.publish.pdf = { ...v.publish.pdf, id: out.pdfId, url: out.pdfAt }; if (!out.pdfAt) delete v.publish.pdf.url; }
  if (out.pageUrl) { v.publish.gh.live = true; v.publish.gh.at = out.pageAt; if (out.embedUp) v.publish.gh.embedUp = true; else delete v.publish.gh.embedUp; if (out.pdfUp) v.publish.gh.pdfUp = true; else delete v.publish.gh.pdfUp; }   // (so they can be taken down)
  v.publish.last = Date.now(); v.publish.key = contentKey(cv, vid);
  scheduleSave(true);   // (the PDF's file, the time and what went up, kept with the version; no undo step)
  checkStale(); publishSheet.refresh();
  return out;
}
// Share… (the device's share sheet): a PDF of the open version, made by Google Drive (a few
// seconds), then Share PDF opens the sheet (it has to come straight from a click); its online link
// too if it's published. Without Drive (a copy in this browser), its Word file.
if (navigator.share) $('shareItem').hidden = false;
let shareFile = null, shareRun = 0;
function shareNow() {
  const v = currentVersion(cv), p = (v && v.publish) || {}, title = shownName(), el = $('share');
  const url = p.gh && p.gh.on && ownPage(p.gh) && p.gh.repo ? pageAddress(p.gh)
    : p.pdf && p.pdf.on && p.pdf.id ? pdfLink(p.pdf) : null;
  const pdf = storage.pdfOf ? true : false, back = document.activeElement;
  shareFile = pdf ? null : new File([toDocx(shownCv())], title + '.docx', { type: DOCX });
  const close = () => { el.hidden = true; el.innerHTML = ''; shareFile = null; shareRun++; if (back && back.isConnected) back.focus(); };
  el.innerHTML = '<div class="sheet shs" role="dialog" aria-modal="true" aria-labelledby="shH"><div class="shd">' +
    '<button type="button" class="b icon ghost" data-s="close" aria-label="Close">' + icon('x') + '</button><h2 id="shH">Share “' + escH(title) + '”</h2></div>' +
    '<div class="sbody"><p class="hint' + (pdf ? ' busy' : '') + '" id="shStat" role="status">' + (pdf ? 'Making the PDF…' : 'A PDF needs Google sign-in: this shares the Word file.') + '</p>' +
    '<div class="acts end">' + (url ? '<button type="button" class="b ghost" data-s="link">Share the link</button>' : '') +
    '<button type="button" class="b pri" data-s="file"' + (pdf ? ' disabled' : '') + '>' + (pdf ? 'Share PDF' : 'Share Word file') + '</button></div></div></div>';
  el.hidden = false; el.querySelector(pdf ? '[data-s="close"]' : '[data-s="file"]').focus();
  el.onclick = (e) => {
    const b = e.target.closest('[data-s]'); if (!b && e.target !== el) return;
    if (!b || b.dataset.s === 'close') { close(); return; }
    const data = b.dataset.s === 'link' ? { title, url } : { title, files: [shareFile] };
    if (data.files && !(navigator.canShare && navigator.canShare(data))) { toast('This browser can’t share files. Use Export › Print or save as PDF.', 7000); return; }
    navigator.share(data).then(close, (err) => { if (err.name !== 'AbortError') toast('Couldn’t share: ' + err.message, 6000); });
  };
  el.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  if (!pdf) return;
  const run = ++shareRun;   // (closed, or opened again, meanwhile: this PDF is for nothing)
  storage.pdfOf(toDocx(shownCv())).then((bytes) => {
    if (el.hidden || run !== shareRun) return;
    shareFile = new File([bytes], title + '.pdf', { type: 'application/pdf' });
    $('shStat').textContent = 'The PDF is ready.'; $('shStat').classList.remove('busy');
    const b = el.querySelector('[data-s="file"]'); b.disabled = false; b.focus();
  }, (err) => { if (!el.hidden) { $('shStat').textContent = 'Couldn’t make the PDF: ' + err.message; $('shStat').classList.remove('busy'); } });
}
// Published versions with changes not yet online: a dot on the tab's globe, and Publish changes
// in the toolbar while one is open. (Worked out after saves, publishing and opening a CV.)
let stale = new Set();
function checkStale() {
  stale = new Set(cv && !viewing ? cv.versions.filter((v) => isLive(v) && v.publish.key && v.publish.key !== contentKey(cv, v.id)).map((v) => v.id) : []);
  renderTabs(); if (onWeb() && !$('webpane').hidden) webPane.status();
}
$('pubBtn').addEventListener('click', async () => {
  const b = $('pubBtn'), v = currentVersion(cv); if (publishing || !v) return;
  publishing = true; b.disabled = true; b.querySelector('span').textContent = 'Publishing…';
  b.setAttribute('aria-busy', 'true');
  try { await publishOne(v.id); }
  catch (e) { if (e.there) { openWeb(v.id); webPane.askReplace(e.there); } else toast('Couldn’t publish “' + v.name + '”: ' + e.message, 8000); }
  publishing = false; b.disabled = false; b.removeAttribute('aria-busy'); b.querySelector('span').innerHTML = 'Publish<i> changes</i>'; checkStale();
});
// (Publishing again after each save: only when asked for, in the sheet.)
const autoVersions = () => (cv && !viewing ? cv.versions.filter((v) => isPublished(v) && v.publish.auto === true) : []);
function publishSoon() { if (autoVersions().length) { clearTimeout(pubTimer); pubTimer = setTimeout(publishAuto, 8000); } }
async function publishAuto() {
  if (publishing || dirty || saving) { publishSoon(); return; }
  publishing = true;
  for (const v of autoVersions()) {
    try { const r = await publishOne(v.id, false, true); if (!r.same) toast('Published “' + v.name + '” online.', 3000); }
    catch (e) { toast('Couldn’t publish “' + v.name + '”: ' + e.message, 8000); }
  }
  publishing = false;
}
const orcidSheet = makeOrcidSheet($('orcid'), { getCv: () => cv, change, announce, render: () => editor.render(), toDetails: () => { setView('list'); editor.details('#pOrcid'); } });
// Once a day per CV (on this device), quietly: if ORCID has something new, say so.
// (now: from Refresh, whatever the day; says so when there's nothing new.)
async function orcidDaily(now) {
  if (!cv || viewing || !orcidOk(cv.person.orcid)) return;
  const key = 'vita.orcid.' + (cvId || 'local'), was = cv;
  if (!now && localStorage.getItem(key) === today()) return;
  localStorage.setItem(key, today());
  try {
    const r = await checkOrcid(cv);
    if (cv !== was) return;
    if (!(r.added.length + r.changed.length)) { if (now) toast('Your publications are up to date with ORCID and Crossref.', 4000); return; }
    const what = [r.added.length && r.added.length + ' new publication' + (r.added.length === 1 ? '' : 's'), r.changed.length && r.changed.length + ' update' + (r.changed.length === 1 ? '' : 's')].filter(Boolean).join(' and ');
    toast('ORCID and Crossref have ' + what + ' for your CV.', 15000, () => orcidSheet.open({ result: r, from: $('moreBtn') }), 'Review');
  } catch { if (!now) localStorage.removeItem(key); /* offline or ORCID down: try again next time */ }
}

// ⌘Z in a field you've typed in undoes the typing (the browser's own undo); elsewhere it
// undoes the last change to the CV.
const typedIn = new WeakSet();
document.addEventListener('input', (e) => { if (e.target.matches('input, textarea')) typedIn.add(e.target); }, true);
// Settings (the sidebar's foot, the menu, ⌘,): choices about Vita itself, kept in this browser.
let keptIn = '';
const settings = makeSettings($('settings'), { announce,
  account: () => (local ? { place: sample ? 'A sample CV, kept in this browser' : 'A test copy, kept in this browser' }
    : { place: placeName(), who: auth && auth.email, where: keptIn, signOut } ) });
document.addEventListener('keydown', (e) => {
  if (e.key !== ',' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || document.querySelector('.scrim:not([hidden]), #tour')) return;
  e.preventDefault(); closePops(); settings.open(document.activeElement);
});
// A sheet (New CV, the import review) is open: the workspace's keys wait.
const sheetOpen = () => !!document.querySelector('.scrim:not([hidden]), #tour');
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || sheetOpen()) return;
  const t = e.target;
  if (t.matches('input:not([type=checkbox]), textarea') && (typedIn.has(t) || !t.closest('#ws') || t.id === 'filter')) return;
  e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo);
});
$('undo').onclick = () => step(undo, redo);
$('redo').onclick = () => step(redo, undo);

/* ---------------------------------------------------------------- the details column */
// On wide windows the details column can be hidden (the toolbar button, or ⌥⌘D) to give the
// page more room, and resized by dragging its edge (or with the arrow keys on the edge).
// Picking an entry to edit shows it again. Both are remembered in this browser.
const INSP_W = 340, INSP_MIN = 280, INSP_MAX = 600;
let inspOpen = localStorage.getItem('vita.inspOpen') !== '0';
function setInsp(open) {
  inspOpen = open; localStorage.setItem('vita.inspOpen', open ? '1' : '0');
  $('ws').classList.toggle('insp-closed', !open);
  $('inspBtn').setAttribute('aria-pressed', String(open));
  requestAnimationFrame(() => { markSel(); });
}
function inspMax() { const w = $('ws').clientWidth, side = $('side').offsetWidth; return Math.max(INSP_MIN, Math.min(INSP_MAX, w - side - 420)); }
function setInspW(px, save = true) {
  const w = Math.round(Math.max(INSP_MIN, Math.min(inspMax(), px)));
  $('ws').style.setProperty('--inspw', w + 'px');
  const g = $('inspGrip'); g.setAttribute('aria-valuenow', String(w)); g.setAttribute('aria-valuemax', String(inspMax()));
  if (save) localStorage.setItem('vita.inspW', String(w));
  return w;
}
setInspW(+localStorage.getItem('vita.inspW') || INSP_W, false);
setInsp(inspOpen);
$('inspBtn').onclick = () => { setInsp(!inspOpen); if (!inspOpen) announce('Details column hidden'); };
document.addEventListener('keydown', (e) => {
  if (e.altKey && (e.metaKey || e.ctrlKey) && e.code === 'KeyD') { e.preventDefault(); setInsp(!inspOpen); }
});
{
  // (In Both the same edge sets the page column's width.)
  const g = $('inspGrip'), both = () => $('ws').dataset.view === 'both';
  g.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId); document.body.classList.add('resizing');
    const right = $('ws').getBoundingClientRect().right, wide = both();
    const move = (ev) => (wide ? setPageW(right - ev.clientX, false) : setInspW(right - ev.clientX, false));
    const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      document.body.classList.remove('resizing');
      if (wide) { setPageW(parseFloat(getComputedStyle($('ws')).getPropertyValue('--pagew')) || PAGE_W); markPages(); }
      else setInspW(parseFloat(getComputedStyle($('ws')).getPropertyValue('--inspw')) || INSP_W);
      markSel(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
  g.addEventListener('dblclick', () => { if (both()) { setPageW(PAGE_W); markPages(); } else setInspW(INSP_W); markSel(); });
  g.addEventListener('keydown', (e) => {
    const now = +g.getAttribute('aria-valuenow');
    const to = both() ? { ArrowLeft: now + 20, ArrowRight: now - 20, Home: pageMax(), End: PAGE_MIN }[e.key] : { ArrowLeft: now + 20, ArrowRight: now - 20, Home: INSP_MAX, End: INSP_MIN }[e.key];
    if (to == null) return;
    e.preventDefault(); if (both()) { setPageW(to); markPages(); } else setInspW(to); markSel();
  });
}

/* ---------------------------------------------------------------- Both */
// On wide screens (1400 px and up), Both shows the entries and the page side by side; the
// details rise from the bottom of the entries' column. The page column's width (its edge) and
// the panel's height (its grip) are remembered in this browser, and so is choosing Both.
const wideMQ = matchMedia('(min-width: 1400px)');
const PAGE_W = 700, PAGE_MIN = 420;
const pageMax = () => Math.max(PAGE_MIN, $('ws').clientWidth - $('side').offsetWidth - 460);
function setPageW(px, save = true) {
  const w = Math.round(Math.max(PAGE_MIN, Math.min(pageMax(), px)));
  $('ws').style.setProperty('--pagew', w + 'px');
  const g = $('inspGrip'); g.setAttribute('aria-valuenow', String(w)); g.setAttribute('aria-valuemax', String(pageMax()));
  if (save) localStorage.setItem('vita.pageW', String(w));
  fitPage();
  return w;
}
// The page fitted to its column's width (never larger than printed).
function fitPage() {
  const ws = $('ws'), wrap = $('pagewrap');
  if ((ws.classList.contains('tlview') || ws.classList.contains('sninfo')) && pageOf && !narrowMQ.matches) {
    ws.style.setProperty('--pz', String(Math.min(1, Math.max(.4, (wrap.clientWidth - 48) / (pageOf.m.page.w * 4 / 3))).toFixed(3))); return;
  }
  if (ws.dataset.view !== 'both' || !pageOf) { ws.style.removeProperty('--pz'); return; }
  const w = pageOf.m.page.w * 4 / 3, room = (parseFloat(getComputedStyle(ws).getPropertyValue('--pagew')) || wrap.clientWidth) - 48;
  ws.style.setProperty('--pz', String(Math.min(1, Math.max(.4, room / w)).toFixed(3)));
}
// The panel's height: dragged (px, remembered), or raised all the way (double-click).
function setSheetH(px, save = true) {
  const ws = $('ws'), max = ws.clientHeight * .9, h = Math.round(Math.max(120, Math.min(max, px)));
  ws.classList.remove('sheet-up', 'is-new'); ws.style.setProperty('--sheetpx', h + 'px');
  const g = $('sheetGrip'); g.setAttribute('aria-valuenow', String(h)); g.setAttribute('aria-valuemax', String(Math.round(max)));
  if (save) localStorage.setItem('vita.sheetH', String(h));
}
{
  const g = $('sheetGrip');
  g.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId); document.body.classList.add('resizing');
    const bottom = $('ws').getBoundingClientRect().bottom;
    const move = (ev) => setSheetH(bottom - ev.clientY, false);
    const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      document.body.classList.remove('resizing'); setSheetH($('insp').offsetHeight); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
  g.addEventListener('dblclick', () => { const ws = $('ws'), up = !ws.classList.contains('sheet-up'); ws.classList.toggle('sheet-up', up); announce(up ? 'Details raised' : 'Details lowered'); });
  g.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); editor.deselect(); return; }
    const now = $('insp').offsetHeight, max = $('ws').clientHeight * .9;
    const to = { ArrowUp: now + 40, ArrowDown: now - 40, Home: max, End: 120 }[e.key];
    if (to == null) return;
    e.preventDefault(); setSheetH(to);
  });
}
setPageW(+localStorage.getItem('vita.pageW') || PAGE_W, false);
if (+localStorage.getItem('vita.sheetH')) setSheetH(+localStorage.getItem('vita.sheetH'), false);
// Too narrow for Both: Edit instead (and Both again when there's room, if it was chosen).
wideMQ.addEventListener('change', () => {
  const v = $('ws').dataset.view;
  if (!wideMQ.matches && v === 'both') setView('list', true);
  else if (wideMQ.matches && v === 'list' && localStorage.getItem('vita.both') === '1' && !styling() && !viewing) setView('both', true);
});

/* ---------------------------------------------------------------- view */
// List: the chosen section's entries. Page: the CV itself, click any line to edit it. Both: side by side.
// The view switch's thumb sliding from one view to the next, as Linden's Reader | Library: drawn inside
// the switch, over its track and under its words (not with less motion asked for).
const LESS_MOTION = matchMedia('(prefers-reduced-motion: reduce)');
function slideView(from, to) {
  const sw = $('view');
  if (!from || !to || from === to || LESS_MOTION.matches || !sw.animate || !from.offsetParent || !to.offsetParent) return;
  sw.querySelector('.sw-slide')?.remove();
  const box = sw.getBoundingClientRect(), at = (el) => { const r = el.getBoundingClientRect(); return { left: r.left - box.left, top: r.top - box.top, width: r.width, height: r.height }; };
  const a = at(from), b = at(to), hl = document.createElement('span');
  hl.className = 'sw-slide';
  Object.assign(hl.style, { top: a.top + 'px', height: a.height + 'px', left: a.left + 'px', width: a.width + 'px' });
  sw.classList.add('sliding'); sw.prepend(hl);
  // (Eased in and out, so it's seen to travel, not jump.)
  const an = hl.animate({ left: [a.left + 'px', b.left + 'px'], width: [a.width + 'px', b.width + 'px'] }, { duration: 240, easing: 'cubic-bezier(.45, 0, .25, 1)', fill: 'forwards' });
  const end = () => { if (!hl.isConnected) return; hl.remove(); if (!sw.querySelector('.sw-slide')) sw.classList.remove('sliding'); };
  an.finished.then(end, end); setTimeout(end, 600);
}
const narrowMQ = matchMedia('(max-width: 899px)');
function setView(v, quiet) {
  const ws = $('ws');
  if (v === 'both' && !wideMQ.matches) v = 'list';
  const was = ws.dataset.view;
  ws.dataset.view = v; webBack = null;
  if ((was === 'both') !== (v === 'both') && cv) editor.render();
  if (ws.dataset.pane === 'side' || ws.dataset.pane === 'insp') ws.dataset.pane = 'main';   // (on a phone: the view itself, not the details over it)
  const prev = document.querySelector('#view [aria-pressed="true"]');
  for (const b of document.querySelectorAll('#view button')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
  if (!quiet && was !== v) slideView(prev, document.querySelector('#view [data-view="' + v + '"]'));
  $('inspGrip').setAttribute('aria-label', v === 'both' ? 'Width of the page' : 'Width of the details column');
  { const g = $('inspGrip'), w = v === 'both' ? parseFloat(getComputedStyle(ws).getPropertyValue('--pagew')) : parseFloat(getComputedStyle(ws).getPropertyValue('--inspw'));
    if (w) g.setAttribute('aria-valuenow', String(Math.round(w))); }
  if (!quiet) lastSelId = null;
  markWeb(); fitPage();
  if (v !== 'list') requestAnimationFrame(() => { markPages(); markSel(); if (!styling()) showFresh(); });
}
$('view').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]'); if (!b) return;
  if (styling()) closeStyle(); if (viewing && b.dataset.view !== 'page') closeSnap();
  localStorage.setItem('vita.both', b.dataset.view === 'both' ? '1' : '0');
  setView(b.dataset.view);
});
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'p' || e.metaKey || e.ctrlKey || e.altKey || sheetOpen() || e.target.matches('input, textarea, select, [contenteditable]')) return;
  e.preventDefault();
  if (styling()) { closeStyle(); return; }
  if (viewing) { closeSnap(); return; }
  // Back from the page to the view you came from: Both when that's what you use.
  setView($('ws').dataset.view !== 'page' ? 'page' : wideMQ.matches && localStorage.getItem('vita.both') === '1' ? 'both' : 'list');
});

/* ---------------------------------------------------------------- style */
// The Style panel takes the place of the sections and the entry list, beside the page.
const styling = () => $('ws').classList.contains('styling');
let viewBefore = 'list';
function openStyle() {
  if (!cv || styling()) return;
  if (viewing) closeSnap(true);
  viewBefore = $('ws').dataset.view;
  editor.deselect();
  $('ws').classList.add('styling'); $('stylep').hidden = false;
  $('styleBtn').setAttribute('aria-pressed', 'true');
  setView('page'); stylePanel.render(true); stylePanel.focus();
}
// Phones: the panel fills the screen, so Preview shows the page until "Back to style".
function peek(on) {
  $('ws').classList.toggle('peek', on);
  if (on) $('peekBack').focus(); else { const b = $('stylep').querySelector('[data-peek]'); if (b) b.focus(); }
}
$('peekBack').onclick = () => peek(false);
function closeStyle() {
  if (!styling()) return;
  $('ws').classList.remove('styling', 'peek'); $('stylep').hidden = true;
  $('styleBtn').setAttribute('aria-pressed', 'false');
  setView(viewBefore); $('styleBtn').focus();
}
const stylePanel = makeStylePanel($('stylep'), { getCv: () => cv, change, onClose: closeStyle, onPeek: () => peek(true) });
$('styleBtn').onclick = () => (styling() ? closeStyle() : openStyle());

/* ---------------------------------------------------------------- versions */
// Tabs along the top, one per version; the open one has a menu (▾). + adds one.
const escH = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const CHEV = '<svg class="ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
let renaming = false;
const GLOBE = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/></svg>';
function renderTabs() {
  const el = $('vtablist');
  if (!cv) { el.innerHTML = ''; $('vtabs').hidden = true; return; }
  $('vtabs').hidden = false;
  // (One version: no tab on a wide screen, only "+ Version"; a phone keeps it, for its menu.)
  $('vtabs').classList.toggle('single', cv.versions.length < 2 && !isLive(cv.versions[0]));   // (shown when published, for its globe)
  $('vtabs').classList.toggle('hasweb', webVersions(cv).length > 0);
  el.innerHTML = [...printVersions(cv), ...webVersions(cv)].map((v) => {
    const on = v.id === cv.current;
    if (on && renaming) return '<span class="vt on edit"><input type="text" id="vrename" value="' + escH(v.name) + '" aria-label="Name of this version"></span>';
    // (Published online: a small globe after the name, and said with it.)
    const old = stale.has(v.id);   // (changes not yet online: a dot on it)
    // (The Website has its globe before its name, always, with the same dot.)
    const globe = v.web ? '<span class="vweb' + (old ? ' stale' : '') + '">' + GLOBE + '</span>' : '';
    const pub = isLive(v) ? v.web ? '<span class="sr-only">, published online' + (old ? '; changes not yet online' : '') + '</span>' : '<span class="vpub' + (old ? ' stale' : '') + '" title="' + (old ? 'Published online; changes not yet online' : 'Published online') + '">' + GLOBE + '</span><span class="sr-only">, published online' + (old ? '; changes not yet online' : '') + '</span>' : '';
    return '<span class="vt' + (on ? ' on' : '') + (v.web ? ' web' : '') + '"><button type="button" class="vtb" data-vgo="' + escH(v.id) + '" aria-pressed="' + on + '">' + globe + escH(v.name) + pub + '</button>' +
      (on ? '<button type="button" class="vmore" id="vmoreBtn" aria-label="Menu for ' + escH(v.name) + '" aria-expanded="false" aria-controls="vmenu">' + CHEV + '</button>' : '') + '</span>';
  }).join('');
  $('pubBtn').hidden = !stale.has(cv.current);
  { const t = el.querySelector('.vt.on'); if (t && el.scrollWidth > el.clientWidth) el.scrollLeft = t.offsetLeft - el.offsetLeft - 20; }
}
let webBack = null;
function openVersion(id) {
  if (viewing) closeSnap(true);
  if (!cv || id === cv.current) return;
  const from = $('ws').dataset.view, back = webBack;
  syncIn(cv, id); change(); editor.render(); renderTabs();
  if (styling()) stylePanel.render(true);
  // The Website opens on its page, with its settings; the next version opened takes you back to the view you came from.
  else if (currentVersion(cv).web) { editor.deselect(); setView('page'); if (!back && from !== 'page') webBack = from; }
  else if (back) setView(back);
  announce('Opened ' + currentVersion(cv).name);
}
function vmenuFill() {
  const v = currentVersion(cv), more = cv.versions.length > 1, del = v.web || printVersions(cv).length > 1;
  $('vmenu').innerHTML =
    '<div class="vgo-list">' + cv.versions.map((x) => '<button type="button" class="vgo" data-vgo="' + escH(x.id) + '"' + (x.id === v.id ? ' aria-current="true"' : '') + '>' + escH(x.name) + '</button>').join('') + '<hr></div>' +
    '<button type="button" data-vdo="rename">Rename</button>' +
    '<button type="button" class="phonly" data-vdo="new">New version…</button><hr>' +
    (v.web ? '<button type="button" data-vdo="web">Page and publishing…</button>' :
    // (Recent work only, a page limit: for grant and job forms.)
    '<button type="button" data-vdo="fit">Fit to a form…' + (fitSummary(cv) ? '<span class="vsum">' + escH(fitSummary(cv)) + '</span>' : '<span class="vsum">Recent work, page limit</span>') + '</button>') +
    (more ? '<button type="button" data-vdo="style">Style…<span class="vsum">' + (ownStyle(v) ? 'Its own' : 'Shared') + '</span></button>' : '') + '<hr>' +
    '<div class="mh" id="vmodeH">Entries you add later</div><div role="group" aria-labelledby="vmodeH">' +
    '<button type="button" class="vmode" data-vmode="all" aria-pressed="' + (v.mode !== 'picked') + '">Include</button>' +
    '<button type="button" class="vmode" data-vmode="picked" aria-pressed="' + (v.mode === 'picked') + '">Don’t include</button></div>' +
    (del ? '<hr><button type="button" class="danger" data-vdo="del">Delete “' + escH(v.name) + '”</button>' : '');
}
function vnewFill() {
  $('vnThis').textContent = 'This version (' + currentVersion(cv).name + ')';
  $('vnFromSet').hidden = cv.versions.length < 2 && !JSON.stringify(cv.sections).includes('"hidden":true');   // (else they're the same)
  document.querySelector('input[name="vnFrom"][value="this"]').checked = true;
  $('vnFor').innerHTML = Object.entries(PURPOSES).map(([k, p]) => '<label><input type="radio" name="vnFor" value="' + k + '"' + (k === 'other' ? ' checked' : '') + '><span>' + p.label + '</span></label>').join('');
  $('vnYear').innerHTML = yearOptions(cv.since && cv.since.from); $('vnLimit').innerHTML = limitOptions(currentVersion(cv).pageLimit);
  $('vnName').value = ''; vnPick('other'); setTimeout(() => { const r = document.querySelector('input[name="vnFor"]:checked'); if (r) r.focus(); }, 0);
}
function vnHint() {
  const y = $('vnYear').value, n = $('vnLimit').value, web = (document.querySelector('input[name="vnFor"]:checked') || {}).value === 'web';
  $('vnFitHint').textContent = [y && 'Older publications, talks and the like are left out; posts, degrees and ongoing work stay.', n && 'The page count says when it runs over; nothing is cut.',
    y || n ? 'Change either later in the version’s menu › Fit to a form.' : web ? 'A web page with its own entries, order and style. Nothing goes online until you publish it.' : ''].filter(Boolean).join(' ');
}
// A purpose fills in the name (unless one's been typed) and what such forms usually ask for.
$('vnew').addEventListener('change', (e) => {
  if (e.target.name === 'vnFor') vnPick(e.target.value); else vnHint();
});
function vnPick(k) {
  const p = PURPOSES[k], was = $('vnName').value.trim();
  if (!was || Object.values(PURPOSES).some((x) => x.name === was)) $('vnName').value = p.name;
  $('vnYear').value = p.years ? String(new Date().getFullYear() - p.years) : ''; $('vnLimit').value = p.limit ? String(p.limit) : '';
  $('vnFit').hidden = k === 'web'; $('vnAdd').textContent = k === 'web' ? 'Make the Website' : 'Add version';
  vnHint();
}
function uniqueName(name) {
  let n = name, i = 2; while (cv.versions.some((v) => v.name === n)) n = name + ' ' + i++;
  return n;
}
$('vtabs').addEventListener('click', (e) => {
  const go = e.target.closest('[data-vgo]');
  // (On a narrow screen only the open version's tab shows: tapping it opens its menu, with the others.)
  if (go && go.closest('#vtablist') && go.getAttribute('aria-pressed') === 'true' && narrowMQ.matches && $('vmoreBtn')) { togglePop($('vmenu'), $('vmoreBtn')); return; }
  if (go) { closePops(); if (go.dataset.vgo === cv.current && onWeb() && !styling()) { editor.deselect(); setView('page'); } openVersion(go.dataset.vgo); const t = $('vtablist').querySelector('[data-vgo="' + CSS.escape(cv.current) + '"]'); if (t) t.focus(); return; }
  if (e.target.closest('#vmoreBtn')) { togglePop($('vmenu'), $('vmoreBtn')); return; }
  if (e.target.closest('#vaddBtn')) { togglePop($('vnew'), $('vaddBtn')); return; }
  if (e.target.closest('#waddBtn')) { const was = !$('vnew').hidden; closePops(); if (!was) openWeb(); return; }
  if (e.target.closest('#vnCancel')) { const b = vnBtn(); closePops(); b.focus(); return; }
  if (e.target.closest('#vnAdd')) {
    const name = $('vnName').value.trim();
    if (!name) { $('vnName').focus(); announce('Type a name for the version first.'); return; }
    const from = document.querySelector('input[name="vnFrom"]:checked').value;
    closePops();
    if (document.querySelector('input[name="vnFor"]:checked').value === 'web') {
      const w = addWebsite(cv, uniqueName(name), from === 'this' ? cv.current : ''), pdf = storage && storage.pdfOf ? printVersions(cv)[0].id : null;
      w.publish = { gh: { on: true, folder: 'cv', side: true, ...(pdf ? { pdfFrom: pdf, withPdf: true } : {}) } };
      syncIn(cv, w.id); setOwnStyle(cv, true); change('Made “' + w.name + '”'); editor.deselect(); editor.render(); renderTabs(); if (styling()) stylePanel.render(true);
      preview(); setView('page'); webPane.focus(); return;
    }
    addVersion(cv, uniqueName(name), from);
    const out = fitTo(cv, +$('vnYear').value, +$('vnLimit').value), fit = fitSummary(cv);
    change('Added the version “' + currentVersion(cv).name + '”' + (fit ? ': ' + fit.replace('Since', 'since') + (out ? ', ' + out + (out === 1 ? ' older entry' : ' older entries') + ' left out' : '') + (noYear(cv, cv.since) ? '. ' + noYearSays(noYear(cv, cv.since)) : '') : ''));
    editor.render(); renderTabs(); if (styling()) stylePanel.render(true);
    $('vtablist').querySelector('[aria-pressed="true"]').focus();
    return;
  }
  const m = e.target.closest('[data-vmode]');
  if (m) { setMode(cv, m.dataset.vmode); change(m.dataset.vmode === 'picked' ? 'Entries you add later won’t be included in ' + currentVersion(cv).name : 'Entries you add later will be included in ' + currentVersion(cv).name); vmenuFill(); return; }
  const d = e.target.closest('[data-vdo]'); if (!d) return;
  closePops();
  const v = currentVersion(cv);
  switch (d.dataset.vdo) {
    case 'rename': renaming = true; renderTabs(); { const i = $('vrename'); i.focus(); i.select(); } break;
    case 'new': togglePop($('vnew'), $('vaddBtn')); break;
    case 'style': openStyle(); break;
    case 'web': setView('page'); webPane.focus(); break;
    case 'fit': fitSheet.open($('vmoreBtn')); break;
    case 'del':
      if (isLive(v) && !confirm('“' + v.name + '” is online, and deleting it here leaves it there. To remove it from the web, cancel, and first ' + (v.web ? 'choose Take the page down, in Page view.' : 'delete the PDF, in Export › Publish online.') + '\n\nDelete “' + v.name + '” anyway?')) break;
      removeVersion(cv, v.id); change('Deleted the version “' + v.name + '”'); editor.render(); renderTabs(); if (styling()) stylePanel.render(true);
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
const safe = (t) => t.replace(/[\\/:*?"<>|]/g, '-');
// "Curriculum Vitae (Vita).tex", "… (Vita, Job market).tex", "… (Vita, Sent to Toronto).tex"
const cvBase = () => safe(cv.title || FIRST_TITLE);
const driveName = (ext) => cvBase() + ' (Vita' + (viewing ? ', ' + safe(viewing.snapshot.name) : isFirst(cv) ? '' : ', ' + safe(currentVersion(cv).name)) + ').' + ext;
// What the page shows: the CV's open version, or a snapshot.
const shownCv = () => (viewing ? viewing.cv : cv);
const shownName = () => (viewing ? cvBase() + ' (' + safe(viewing.snapshot.name) + ')' : exportName(cv, cvBase()));

/* ---------------------------------------------------------------- snapshots */
// Frozen copies of the CV (as sent, as of a date): listed in the sidebar, opened read-only.
let snaps = [], snapsAll = false, viewing = null, snapFrom = null;
const fmtDate = (d) => { const [y, m, dd] = d.split('-'); return new Date(+y, +m - 1, +dd).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
async function loadSnaps() {
  try { snaps = storage.snapshots ? await storage.snapshots() : []; } catch (e) { console.warn('Snapshots:', e.message); snaps = []; }
  editor.render();
}
// The check-up (app/tidysheet.js), with how many things there are.
function tidyHtml() {
  const k = cv ? tidySheet.count(cv) : 0;
  return '<button type="button" class="nv tidynav" data-tidy title="' + (k ? things(k) : 'Nothing to tidy') + '">' + icon('tidy') + '<span class="t">Check-up</span>' + (k ? '<span class="cnt" aria-label="' + things(k) + '">' + k + '</span>' : '') + '</button>';
}
function snapsHtml() {
  // The tools, in a card under a heading of their own (not to be taken for more sections).
  const tools = '<div class="tools" role="group" aria-labelledby="toolsH"><div class="sidelbl"><span id="toolsH">Tools</span></div><div class="toolrow"><button type="button" class="nv tlnav" data-timeline' + (viewing && viewing.timeline ? ' aria-current="true"' : '') + ' title="Play back how your CV grew, year by year">' + icon('clock') + '<span class="t">Timeline</span></button>' +
    '<button type="button" class="nv yrnav" data-year title="What you did in a year, to copy into an annual report">' + icon('calendar') + '<span class="t">Your year</span></button>' + tidyHtml() + '</div></div>';
  if (!snaps.length) return tools;
  const shown = snapsAll || snaps.length <= 4 ? snaps : snaps.slice(0, 3);
  return tools + '<div class="sidelbl"><span>Snapshots <span class="vcount">' + snaps.length + '</span></span></div><ul class="secs snaps">' +
    shown.map((x) => '<li><button type="button" class="nv snap" data-snap="' + escH(x.id) + '"' + (viewing && viewing.id === x.id ? ' aria-current="true"' : '') + ' title="' + escH(x.name + ', ' + fmtDate(x.date)) + '">' +
      icon('camera') + '<span class="t">' + escH(x.name) + '</span><span class="cnt">' + escH(fmtDate(x.date).replace(/,? \d{4}$/, (y) => (x.date.slice(0, 4) === today().slice(0, 4) ? '' : y))) + '</span></button></li>').join('') +
    (shown.length < snaps.length ? '<li><button type="button" class="nv snapmore" data-snapmore><span class="t">' + (snaps.length - shown.length) + ' more</span></button></li>' : '') + '</ul>';
}
function snapFill() {
  const v = currentVersion(cv);
  $('snName').value = '';
  $('snHint').textContent = 'A copy of ' + (cv.versions.length > 1 ? '“' + v.name + '”' : 'the CV') + ' as it is today, to look back at or send again. It can’t be edited; a version can be made from it.';
  setTimeout(() => $('snName').focus(), 0);
}
async function saveSnap() {
  const name = $('snName').value.trim();
  if (!name) { $('snName').focus(); announce('Type a name for the snapshot first.'); return; }
  closePops();
  working('Saving the snapshot…');
  try {
    const r = await storage.saveSnapshot(name, today(), snapshotOf(cv, name, today()));
    snaps = [{ id: r.id, name: r.name, date: r.date }, ...snaps];
    editor.render(); toast('Snapshot “' + name + '” saved' + (r.where ? ' (' + r.where + ')' : '') + '.', 6000);
    finished('Snapshot saved', true);
  } catch (e) { toast('Couldn’t save the snapshot: ' + e.message, 7000); restStatus(); }
  if (snapFrom) snapFrom.focus();
}
$('snSave').onclick = saveSnap;
$('snCancel').onclick = () => { closePops(); if (snapFrom) snapFrom.focus(); };
$('snName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveSnap(); } });

async function openSnap(id) {
  const meta = snaps.find((x) => x.id === id); if (!meta) return;
  working('Opening the snapshot…');
  let body;
  try { body = await storage.readSnapshot(id); } catch (e) { toast('Couldn’t open it: ' + e.message, 7000); status('Couldn’t open it', 'bad'); return; }
  status(dirty ? 'Edited' : (local ? LOCAL_NAME : 'Saved'), dirty || local ? '' : 'ok');
  if (styling()) closeStyle();
  if (viewing) closeSnap(true);
  editor.deselect();
  viewing = { id, snapshot: { ...body.snapshot, name: body.snapshot.name || meta.name, date: body.snapshot.date || meta.date }, cv: ensureVersions(upgrade(body.cv)) };
  $('ws').classList.add('snapview');
  snapShow = !narrowMQ.matches && snapWant;
  setView('page'); renderSnapbar(); snapInfo(); preview(); editor.render();
  $('snapH').focus();
}
// The panel beside it (app/snapside.js): what's changed since, and what it holds. Open from the
// start where there's room; on a phone its button opens it under the page.
let snapShow = true, snapWant = true;
const snapside = makeSnapside($('snside'), { announce, goTo: (id) => showOnPaper(id), putBack: putRowsBack });
// Things put back from it, on the CV: one step to undo. The snapshot stays open.
function putRowsBack(rows) {
  clearTimeout(typingTimer); pushUndo();
  const shared = rows[0].k === 'style' && cv.versions.length > 1 && !ownStyle(cv.versions.find((v) => v.id === viewing.snapshot.versionId) || currentVersion(cv));
  const k = putBack(cv, viewing.cv, viewing.snapshot, rows); if (!k) return 0;
  const l = rows[0].name || rows[0].was || rows[0].line || '', cut = l.length > 60 ? l.slice(0, 60).replace(/\s+\S*$/, '') + '…' : l.replace(/[.\s]+$/, '');
  const OTHER = { person: 'your details', title: 'the section’s title', note: 'the note', order: 'the order of the sections', style: 'the style' + (shared ? ', in every version that shares it' : ''), since: 'the years it shows' };
  change('Put back ' + (k > 1 ? k + ' entries' : rows[0].key === 'other' ? OTHER[rows[0].k] : '“' + cut + '”'));
  announce($('toastText').textContent);
  editor.render(); renderTabs(); snapInfo(true);
  return k;
}
function snapInfo(again) {
  if (viewing.timeline) return;
  let k = 0;
  try { k = snapside[again ? 'refresh' : 'set'](viewing.cv, cv, viewing.snapshot); }
  catch (e) { console.warn('Comparing the snapshot:', e); snapShow = false; $('snapbar').querySelector('[data-sn="info"]').hidden = true; }
  $('snapbar').querySelector('[data-sn="info"] .cnt').textContent = k || '';
  snapToggle();
}
function snapToggle() {
  $('snside').hidden = !snapShow; $('ws').classList.toggle('sninfo', snapShow);
  $('snapbar').querySelector('[data-sn="info"]').setAttribute('aria-expanded', String(snapShow));
}
function showOnPaper(id) {
  const el = [...$('paper').querySelectorAll('.cv [data-id]')].find((x) => x.dataset.id === id); if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: LESS_MOTION.matches ? 'auto' : 'smooth' });
  el.classList.remove('tlnew'); void el.offsetWidth; el.classList.add('tlnew');
}
function closeSnap(quiet) {
  if (!viewing) return;
  const id = viewing.id, tl = viewing.timeline; viewing = null;
  if (tl) { endTimeline(); preview(); editor.render(); if (!quiet) { setView(tl.back); const b = document.querySelector('#side [data-timeline]'); if (b) b.focus(); } return; }
  $('ws').classList.remove('snapview', 'sninfo'); $('snapbar').hidden = true; $('snside').hidden = true;
  preview(); editor.render();
  if (!quiet) { setView('page'); const b = document.querySelector('#side [data-snap="' + CSS.escape(id) + '"]'); if (b) b.focus(); }
}
function renderSnapbar() {
  const s = viewing.snapshot;
  $('snapbar').innerHTML = '<span class="snaptag">' + icon('camera') + 'Snapshot</span>' +
    '<h2 id="snapH" tabindex="-1"><b>' + escH(s.name) + '</b> <span>· ' + (s.version && viewing.cv.versions.length > 1 ? escH(s.version) + ' · ' : '') + escH(fmtDate(s.date)) + ' · read-only</span></h2>' +
    '<span class="sp"></span>' +
    '<button type="button" class="b" data-sn="info" aria-controls="snside" aria-expanded="false" title="What’s changed since, and what’s in it">' + icon('clock') + '<span>What’s changed</span><b class="cnt"></b></button>' +
    '<button type="button" class="b" data-sn="print">' + icon('download') + '<span>PDF</span></button>' +
    '<button type="button" class="b" data-sn="docx">' + icon('page') + '<span>Word</span></button>' +
    '<button type="button" class="b" data-sn="version">' + icon('plus') + '<span>Make a version from it</span></button>' +
    '<button type="button" class="b ghost" data-sn="del" aria-label="Delete this snapshot" title="Delete this snapshot">' + icon('trash') + '</button>' +
    '<button type="button" class="b icon ghost" data-sn="close" aria-label="Close the snapshot" title="Close">' + icon('x') + '</button>';
  $('snapbar').hidden = false;
}
$('snapbar').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-sn]'); if (!b || !viewing) return;
  const s = viewing.snapshot;
  switch (b.dataset.sn) {
    case 'close': closeSnap(); break;
    case 'info': snapShow = !snapShow; if (!narrowMQ.matches) snapWant = snapShow; snapToggle(); preview(); if (snapShow && narrowMQ.matches) { $('snside').scrollTop = 0; $('snsH').focus({ preventScroll: true }); } break;
    case 'print': { const title = document.title; document.title = shownName(); setTimeout(() => { window.print(); document.title = title; }, 50); break; }
    case 'docx': download(shownName() + '.docx', toDocx(viewing.cv), DOCX); break;
    case 'version': {
      const name = uniqueName(s.name);
      versionFromSnapshot(cv, viewing.cv, name);
      closeSnap(true); change('Made the version “' + name + '” from the snapshot');
      editor.render(); renderTabs(); preview(); setView('list');
      $('vtablist').querySelector('[aria-pressed="true"]').focus();
      break;
    }
    case 'del': {
      const id = viewing.id, body = { snapshot: s, cv: forSave(viewing.cv) };
      try { await storage.trashSnapshot(id); } catch (err) { toast('Couldn’t delete it: ' + err.message, 7000); return; }
      snaps = snaps.filter((x) => x.id !== id); closeSnap(true); setView('page');
      toast('Deleted the snapshot “' + s.name + '”' + (local ? '' : say(' (in Drive’s trash)')) + '.', 8000, async () => {
        try { const r = await storage.saveSnapshot(s.name, s.date, body); snaps = [{ id: r.id, name: r.name, date: r.date }, ...snaps].sort((a, b2) => (a.date < b2.date ? 1 : -1)); editor.render(); toast('Snapshot back.', 3000); }
        catch (err) { toast('Couldn’t bring it back: ' + err.message, 7000); }
      });
      $('undo').focus();
      break;
    }
  }
});
$('side').addEventListener('click', (e) => {
  const b = e.target.closest('[data-snap]');
  if (b) { if (viewing && viewing.id === b.dataset.snap) return; openSnap(b.dataset.snap); return; }
  if (e.target.closest('[data-snapmore]')) { snapsAll = true; editor.render(); const l = [...document.querySelectorAll('#side [data-snap]')]; if (l[3]) l[3].focus(); }
});
/* ---------------------------------------------------------------- the Timeline */
// The CV played back year by year (timeline.js), on the page as a snapshot is: read-only, and
// Export gives the CV as of the year shown.
const timeline = makeTimeline({ bar: $('snapbar'), foot: $('tlfoot'), side: $('tlside'), announce, onClose: () => closeSnap(),
  show: (name, then, y, now) => { viewing.cv = then; viewing.snapshot = { name, date: now ? today() : y + '-12-31' }; preview(); },
  mark: (ids) => { const on = new Set(ids); for (const el of $('paper').querySelectorAll('.cv [data-id]')) if (on.has(el.dataset.id)) el.classList.add('tlnew'); },
  goTo: showOnPaper });
function openTimeline() {
  if (!cv || (viewing && viewing.timeline)) return;
  if (viewing) closeSnap(true);
  if (styling()) closeStyle();
  editor.deselect();
  viewing = { id: 'timeline', timeline: { back: $('ws').dataset.view }, snapshot: { name: 'today', date: today() }, cv };
  $('ws').classList.add('snapview', 'tlview'); setView('page');
  if (!timeline.open(cv, cv.versions.length > 1 ? currentVersion(cv).name : '')) { closeSnap(); toast('The Timeline plays your CV back by the dates on its entries: it needs dated entries from two years or more.', 7000); return; }
  editor.render(); $('pagewrap').scrollTop = 0; $('tlfoot').querySelector('[data-tl="play"]').focus();
}
function endTimeline() { timeline.close(); $('ws').classList.remove('snapview', 'tlview'); }
$('side').addEventListener('click', (e) => { if (e.target.closest('[data-timeline]')) openTimeline(); });
$('side').addEventListener('click', (e) => { const b = e.target.closest('[data-tidy]'); if (b) { if (viewing) closeSnap(); editor.deselect(); tidySheet.open(b); } });
$('side').addEventListener('click', (e) => { const b = e.target.closest('[data-year]'); if (b && cv) { if (viewing) closeSnap(); editor.deselect(); yearSheet.open(b); } });
// Escape closes the snapshot (after any open menu). Runs before the menus' own handler.
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && viewing && !sheetOpen() && !document.querySelector('.pop:not([hidden])') && !e.target.matches('input, textarea, select')) closeSnap(); }, true);

/* ---------------------------------------------------------------- export menu */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const POPS = () => [[$('addpop'), $('addBtn')], [$('cvmenu'), document.querySelector('[data-cvmore][aria-expanded="true"]') || $('moreBtn')], [$('more'), $('moreBtn')], [$('hlpop'), $('hlBtn')], [$('vmenu'), $('vmoreBtn') || $('vaddBtn')], [$('vnew'), vnBtn()], [$('snapnew'), snapFrom || $('moreBtn')]];
// Close the popovers; returns the button of the one that was open.
function closePops() {
  let was = null;
  for (const [p, b] of POPS()) { if (!p.hidden) was = b; p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
  return was;
}
// Keep a popover on screen: it hangs from the button's right edge unless that runs off the left.
// (New version opens from + Version, or from Website.)
function vnBtn() { return $('waddBtn').getAttribute('aria-expanded') === 'true' ? $('waddBtn') : $('vaddBtn'); }
function placePop(pop) {
  pop.style.left = ''; pop.style.right = '';
  if (pop.closest('.vtabs')) {
    const btn = pop === $('vnew') ? vnBtn() : $('vmoreBtn'), host = pop.parentElement.getBoundingClientRect();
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
  if (open) { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); if (pop === $('hlpop')) hlFill(); if (pop === $('addpop')) addMenu.fill(); if (pop === $('vmenu')) vmenuFill(); if (pop === $('vnew')) vnewFill(); if (pop === $('snapnew')) snapFill(); placePop(pop); }
}
// (Highlighting on: the menu says exports are shaded, with a way to turn it off.)
$('moreBtn').onclick = () => { $('hlNote').hidden = !(cv && !viewing && cv.highlight && cv.highlight.on); togglePop($('more'), $('moreBtn')); };
// + Add: from the page, a snapshot or Style too (an entry goes in the CV itself, so those close first).
const addMenu = makeAddMenu($('addpop'), { sections: () => editor.addable(), pick: (id) => { closePops(); if (styling()) closeStyle(); if (viewing) closeSnap(); editor.addTo(id); } });
$('addBtn').onclick = () => { togglePop($('addpop'), $('addBtn')); if (!$('addpop').hidden) addMenu.focus(); };
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'n' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !cv || $('addBtn').disabled || sheetOpen() || e.target.matches('input, textarea, select, [contenteditable]')) return;
  e.preventDefault(); if ($('addpop').hidden) $('addBtn').click();
});
$('hlBtn').onclick = () => togglePop($('hlpop'), $('hlBtn'));
// A click inside a panel that redrew itself (colours, periods) has a target no longer on the page: not an outside click.
document.addEventListener('click', (e) => { if (e.target.isConnected && !e.target.closest('.menu')) closePops(); });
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
// Entries highlighted (or not) by hand, whatever the range says.
function eachEntry(f) { for (const s of cv.sections) for (const it of s.items) { if (s.kind === 'talks') for (const e of it.events || []) f(e); else f(it); } }
function byHand() { let n = 0; eachEntry((x) => { if (x.hl === true || x.hl === false) n++; }); return n; }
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
  const col = h.color || 'cyan';
  $('hlColors').innerHTML = HL_COLORS.map(([k, name, hex]) => '<button type="button" class="sw" data-hlc="' + k + '" aria-pressed="' + (k === col) + '" aria-label="' + name + '" title="' + name + '" style="--c:#' + hex + '"></button>').join('');
  $('hlMode').value = h.mode || 'started';
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  $('hlPresets').innerHTML = rangePresets().map((p, i) => '<button type="button" data-preset="' + i + '">' + p.name + '</button>').join('');
  $('hlSaved').innerHTML = h.saved.length ? '<span class="lbl">Saved</span>' + h.saved.map((p, i) =>
    '<span class="saved"><button type="button" data-saved="' + i + '">' + esc(p.name) + '</button><button type="button" class="x" data-unsave="' + i + '" aria-label="Forget ' + esc(p.name) + '">×</button></span>').join('') : '';
  const hand = byHand();
  $('hlCount').textContent = (h.on ? countLit() + ' entries highlighted' : 'No highlighting') + (hand ? '; you chose for ' + hand + ' by hand.' : '.');
  $('hlReset').hidden = !hand;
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
    h.on = true; if (h.mode === 'picked') h.mode = 'started';
  }
  hlChanged();
});
$('hlpop').addEventListener('click', (e) => {
  const h = hlState(); const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.hlc) { h.color = b.dataset.hlc; h.on = true; hlChanged(); const again = $('hlColors').querySelector('[data-hlc="' + h.color + '"]'); if (again) again.focus(); return; }
  if (b.dataset.preset) { const p = rangePresets()[+b.dataset.preset]; Object.assign(h, { from: p.from, to: p.to, on: true }); if (h.mode === 'picked') h.mode = 'started'; hlChanged(); }
  else if (b.dataset.saved) { const p = h.saved[+b.dataset.saved]; Object.assign(h, { from: p.from, to: p.to, mode: p.mode, on: true }); hlChanged(); }
  else if (b.dataset.unsave) { h.saved.splice(+b.dataset.unsave, 1); hlChanged(); }
  else if (b.id === 'hlReset') { eachEntry((x) => { delete x.hl; }); hlChanged('Entry-by-entry highlight choices cleared'); $('hlMode').focus(); }
  else if (b.id === 'hlSave') {
    const name = $('hlName').value.trim();
    if (!name) { $('hlName').focus(); announce('Type a name for the period first.'); return; }
    h.saved = h.saved.filter((p) => p.name !== name); h.saved.push({ name, from: h.from, to: h.to, mode: h.mode });
    $('hlName').value = ''; hlChanged('Saved “' + name + '”');
  }
});
$('more').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'); if (!b || !cv) return;
  $('more').hidden = true;
  switch (b.dataset.do) {
    case 'redo': closePops(); $('redo').click(); return;
    case 'refresh': closePops(); refresh(); return;
    case 'hloff': closePops(); hlState().on = false; hlChanged('Highlighting off'); announce('Highlighting is off'); return;
    case 'import': closePops(); $('open').click(); return;
    case 'importDrive': { closePops(); const got = await fromDrive(); if (got) importInto(got.name, got.bytes); return; }
    case 'publish': closePops(); if (onWeb()) { setView('page'); webPane.focus(); } else publishSheet.open($('moreBtn')); return;
    case 'share': closePops(); shareNow(); return;
    case 'style': closePops(); $('styleBtn').click(); return;
    case 'hl': togglePop($('hlpop'), $('moreBtn')); $('hlpop').querySelector('select, input, button')?.focus(); return;
    case 'print': {
      const was = $('ws').dataset.view, title = document.title;
      setView('page'); document.title = shownName();
      setTimeout(() => { window.print(); setView(was); document.title = title; }, 50);
      break;
    }
    case 'tex': download(shownName() + '.tex', toTexFile(shownCv()), 'application/x-tex'); break;
    case 'json': download('cv.json', JSON.stringify(forSave(cv), null, 1), 'application/json'); break;
    case 'docx': download(shownName() + '.docx', toDocx(shownCv()), DOCX); break;
    case 'snap': snapFrom = $('moreBtn'); setTimeout(() => togglePop($('snapnew'), snapFrom), 0); break;
    case 'texDrive': case 'docxDrive': {
      const tex = b.dataset.do === 'texDrive';
      working(say('Saving to Drive…'));
      try { toast('Saved to ' + await storage.saveOut(driveName(tex ? 'tex' : 'docx'), tex ? toTexFile(shownCv()) : toDocx(shownCv()), tex ? 'application/x-tex' : DOCX), 5000); finished(say('Saved to Drive'), true); }
      catch (err) { toast(err.message, 6000); restStatus(); }
      break;
    }
  }
});
// Sign out (Settings › Account): save first, forget this browser's CV, back to the sign-in page.
async function signOut() {
  if (dirty) await save();
  if (auth) await auth.signOut();
  store.set('cvId', null); remember(recent().filter((x) => (x.place || 'drive') !== placeNow())); setPlace('drive');
  location.reload();
}
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
// A file (bytes) to import: { cv } when it's read exactly (Vita's .json and .tex), { lines }
// when it goes through the review (Word, other LaTeX CVs), or null after saying why not.
const IMPORTABLE = /\.(tex|json|docx|pdf)$/i;
async function readFile(name, bytes) {
  try {
    if (/\.json$/i.test(name)) {
      const next = JSON.parse(decode(bytes));
      if (!next || !Array.isArray(next.sections)) { toast(name + ' isn’t a Vita .json.', 6000); return null; }
      return { cv: next };
    }
    if (/\.tex$/i.test(name)) {
      const src = decode(bytes);
      if (isVitaTex(src)) return { cv: importTex(src).cv };
      const lines = texLines(src);
      if (!lines.length) { toast('Found nothing to read in ' + name + '.', 6000); return null; }
      return { lines };
    }
    if (/\.docx$/i.test(name)) {
      const lines = await docxLines(bytes);
      if (!lines.length) { toast(name + ' has no text Vita can read.', 6000); return null; }
      return { lines };
    }
    if (/\.pdf$/i.test(name)) {
      const el = $('status'), was = [el.textContent, el.className];
      working('Reading ' + name + '…');
      try { return { lines: await pdfLines(bytes) }; }
      catch (err) { if (!err.scan) throw err; toast(err.message, 10000); return null; }
      finally { [el.textContent, el.className] = was; }
    }
    if (/\.doc$/i.test(name)) { toast('That’s an old Word file (.doc). Save it as .docx in Word, then import that.', 8000); return null; }
    toast(name + ' isn’t a file Vita can import (.docx, .pdf, .tex or .json).', 6000); return null;
  } catch (err) { toast('Couldn’t read ' + name + ': ' + err.message, 7000); return null; }
}
const review = makeReview($('review'), { announce });
const baseName = (n) => n.replace(/\.(tex|json|docx|pdf)$/i, '');
// A file chosen in Google's picker, or Dropbox's: { name, bytes }, or null if none.
async function fromDrive() {
  try {
    const doc = await storage.pick('cv'); if (!doc) return null;
    if (!IMPORTABLE.test(doc.name) && doc.mimeType !== 'application/vnd.google-apps.document') { await readFile(doc.name, null); return null; }
    working('Reading ' + doc.name + '…');
    const got = await storage.readPicked(doc);
    if (cv) status(dirty ? 'Edited' : 'Saved', dirty ? '' : 'ok'); else status('Not set up yet');
    return got;
  } catch (err) { toast(err.message, 7000); status('Couldn’t read it', 'bad'); return null; }
}
$('open').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  importInto(f.name, new Uint8Array(await f.arrayBuffer()));
});
// Import from inside a CV (or at the first run). Vita's own files replace the CV, as before;
// anything else goes through the review, then into a new CV or added to this one.
async function importInto(name, bytes) {
  const got = await readFile(name, bytes); if (!got) return;
  if (cv === null) {
    if (got.cv) { firstCv(got.cv, name); return; }
    review.open({ name, lines: got.lines, button: 'Use this CV', onDone: (next) => firstCv(withStyle(next), name) });
    return;
  }
  if (got.cv) {
    pushUndo(); cv = readied(got.cv); change('Replaced the CV with ' + name); editor.render(); renderTabs();
    return;
  }
  review.open({ name, lines: got.lines, canAdd: true, into: 'new', onDone: async (next, into) => {
    if (into === 'add') {
      pushUndo();
      const r = mergeInto(cv, next);
      change('Imported ' + name); editor.render(); renderTabs();
      toast('Added ' + r.secs + ' section' + (r.secs === 1 ? '' : 's') + ' and ' + r.items + ' entr' + (r.items === 1 ? 'y' : 'ies') + (r.same ? ' (' + r.same + ' already there)' : '') + '.', 6000, true);
      return;
    }
    await makeCv(uniqueTitle(next.person.name ? next.person.name + ' CV' : baseName(name)), withStyle(next));
  } });
}
// A CV from a file starts in the open CV's style (or the default).
const withStyle = (next) => { if (!next.style) next.style = JSON.parse(JSON.stringify((cv && cv.style) || defaultStyle())); return next; };

/* ---------------------------------------------------------------- several CVs */
// The CVs at the top of the sidebar: the open one ticked; ⋯ for rename, duplicate, delete.
let cvList = [], cvId = null, renamingCv = null, cvMenuFor = null;
async function loadCvs() {
  try { cvList = storage.cvs ? await storage.cvs() : []; } catch (e) { console.warn('CVs:', e.message); cvList = []; }
  const me = cvList.find((x) => x.id === cvId);
  // (Remembered for the sign-in page's "Welcome back": names and file ids only, on this device.)
  if (!local && cvList.length) {
    const here = placeNow(), all = recent(), at = here === 'drive' ? {} : { place: here };
    const was = new Map(all.filter((x) => (x.place || 'drive') === here).map((x) => [x.title, x]));
    remember([...cvList.map((x) => x.id === cvId && cv ? { id: x.id, title: titleOf(), versions: cv.versions.map((v) => v.name), opened: today(), ...at } : { ...(was.get(x.title) || { title: x.title }), id: x.id, ...at }),
      ...all.filter((x) => (x.place || 'drive') !== here)]
      .sort((a, b) => String(b.opened || '').localeCompare(String(a.opened || ''))));
  }
  if (me && cv && cv.title !== me.title && !(me.first && !cv.title && me.title === FIRST_TITLE)) cv.title = me.title;
  editor.render();
}
const titleOf = () => (cv && cv.title) || FIRST_TITLE;
function cvsHtml() {
  const list = cvList.length ? cvList : (cv ? [{ id: cvId, title: titleOf(), first: true }] : []);
  return '<div class="sidelbl"><span>CVs</span></div><ul class="secs cvs">' + list.map((x) => {
    const on = x.id === cvId;
    if (renamingCv === x.id) return '<li class="nvrow cvrow edit"><input type="text" id="cvrename" value="' + escH(x.title) + '" aria-label="Name of the CV"></li>';
    return '<li class="nvrow cvrow' + (on ? ' on' : '') + '"><button type="button" class="nv" data-cv="' + escH(x.id) + '"' + (on ? ' aria-current="true"' : '') + '>' +
      icon('page') + '<span class="t">' + escH(x.title) + '</span></button>' +
      '<button type="button" class="cvmore menu" data-cvmore="' + escH(x.id) + '" aria-label="More for ' + escH(x.title) + '" aria-expanded="false" aria-controls="cvmenu">' + icon('more') + '</button></li>';
  }).join('') + '<li><button type="button" class="nv addcv" id="newCvBtn">' + icon('plus') + '<span class="t">New CV</span></button></li></ul>';
}
function uniqueTitle(t) { let n = t, i = 2; while (cvList.some((x) => x.title === n)) n = t + ' ' + i++; return n; }
// Refresh: what's in Drive now (changed on another device), after saving any edits here.
async function refresh() {
  if (!cv || viewing) return;
  if (dirty) await save();
  if (dirty) return;     // not saved: keep what's here
  const btn = $('refreshBtn'); btn.classList.add('spin'); btn.disabled = true;
  working('Checking for updates…');
  try {
    // (a copy in this browser opens as at the start: its first CV may still be the sample, not saved yet)
    const r = cvId && storage.kind !== 'local' ? await storage.openCv(cvId) : await storage.open();
    // (the daily check is marked done, so it doesn't run again on top of this one)
    if (r.cv) { localStorage.setItem('vita.orcid.' + (storage.currentId ? storage.currentId() || 'local' : 'local'), today()); show(r.cv, r.where); }
    finished('Up to date');
    await orcidDaily(true);
  } catch (e) { status('Couldn’t check for updates: ' + e.message, 'bad'); }
  btn.classList.remove('spin'); btn.disabled = false;
}
$('refreshBtn').addEventListener('click', refresh);
async function switchCv(id, quiet) {
  if (!cv || id === cvId) return;
  if (dirty) await save();
  if (dirty) return;     // not saved: stay
  if (styling()) closeStyle();
  closePops(); editor.deselect();
  working('Opening…');
  try {
    const r = await storage.openCv(id);
    show(r.cv, r.where);
    status(local ? LOCAL_NAME : 'Saved', local ? '' : 'ok');
    if (!quiet) announce('Opened ' + titleOf());
    requestAnimationFrame(() => { const b = document.querySelector('#side [data-cv="' + CSS.escape(id) + '"]'); if (b) b.focus(); });
  } catch (e) { status('Couldn’t open it: ' + e.message, 'bad'); }
}
function cvMenuFill(id) {
  const x = cvList.find((c) => c.id === id) || { id, title: titleOf(), first: true };
  // (The open CV's menu also brings in a file: added to it, or a new CV, as the review offers.)
  const here = id === cvId || (!cvId && x.first);
  $('cvmenu').innerHTML = '<button type="button" data-cvdo="rename">Rename</button><button type="button" data-cvdo="dup">Duplicate</button>' +
    (here ? '<button type="button" data-cvdo="timeline">Timeline…</button>' : '') +
    (here ? '<hr><button type="button" data-cvdo="import">Import a file (PDF, Word, .tex)…</button>' + (!storage.pick ? '' : '<button type="button" data-cvdo="importDrive">' + say('Import from Google Drive…') + '</button>') : '') +
    (!x.first && cvList.length > 1 ? '<hr><button type="button" class="danger" data-cvdo="del">Delete “' + escH(x.title) + '”</button>' : '');
}
function openCvMenu(btn) {
  const id = btn.dataset.cvmore, pop = $('cvmenu');
  if (!pop.hidden && cvMenuFor === id) { closePops(); return; }
  closePops(); cvMenuFor = id; cvMenuFill(id);
  const r = btn.getBoundingClientRect();
  pop.hidden = false; btn.setAttribute('aria-expanded', 'true');
  pop.style.left = Math.min(r.left, innerWidth - pop.offsetWidth - 8) + 'px'; pop.style.top = (r.bottom + 4) + 'px';
}
$('side').addEventListener('click', (e) => {
  const hb = e.target.closest('[data-help]'); if (hb) { if (hb.dataset.help === 'tour') help.startTour(hb); else if (hb.dataset.help === 'settings') settings.open(hb); else help.openFeatures(hb); return; }
  const go = e.target.closest('[data-cv]'); if (go) { switchCv(go.dataset.cv); return; }
  const m = e.target.closest('[data-cvmore]'); if (m) { openCvMenu(m); return; }
  if (e.target.closest('#newCvBtn')) openNewCv();
});
$('side').addEventListener('keydown', (e) => {
  if (e.target.id !== 'cvrename') return;
  if (e.key === 'Enter') { e.preventDefault(); endCvRename(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endCvRename(false); }
});
$('side').addEventListener('focusout', (e) => { if (e.target.id === 'cvrename') endCvRename(true); });
async function endCvRename(keep) {
  if (!renamingCv) return;
  const id = renamingCv, input = $('cvrename'), title = input ? input.value.trim() : '';
  renamingCv = null;
  const x = cvList.find((c) => c.id === id);
  if (keep && title && x && title !== x.title) {
    const t = uniqueTitle(title);
    try { await storage.renameCv(id, t); x.title = t; if (id === cvId) { cv.title = t; change('Renamed the CV'); } else toast('Renamed.', 3000); }
    catch (err) { toast('Couldn’t rename it: ' + err.message, 7000); }
  }
  editor.render();
  const b = document.querySelector('#side [data-cvmore="' + CSS.escape(id) + '"]'); if (b) b.focus();
}
$('cvmenu').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-cvdo]'); if (!b) return;
  const id = cvMenuFor; closePops();
  const x = cvList.find((c) => c.id === id) || { id, title: titleOf(), first: true };
  switch (b.dataset.cvdo) {
    case 'timeline': openTimeline(); break;
    case 'import': $('open').click(); break;
    case 'importDrive': { const got = await fromDrive(); if (got) importInto(got.name, got.bytes); break; }
    case 'rename': renamingCv = id; editor.render(); { const i = $('cvrename'); if (i) { i.focus(); i.select(); } } break;
    case 'dup': {
      try {
        if (dirty) await save();
        const body = id === cvId ? forSave(cv) : ensureVersions(upgrade(await storage.readCv(id)));
        const t = uniqueTitle(x.title + ' copy');
        const r = await storage.createCv(t, { ...body, title: t });
        await loadCvs(); toast('Made “' + t + '”.', 4000); switchCv(r.id, true);
      } catch (err) { toast('Couldn’t duplicate it: ' + err.message, 7000); }
      break;
    }
    case 'del': {
      try {
        if (id === cvId) { const other = cvList.find((c) => c.id !== id); await switchCv(other.id, true); if (cvId === id) return; }
        await storage.trashCv(id); await loadCvs();
        toast('Deleted “' + x.title + '”' + (local ? '' : say(' (in Drive’s trash)')) + '.', 8000, async () => {
          try { await storage.untrashCv(id); await loadCvs(); toast('“' + x.title + '” is back.', 3000); } catch (err) { toast('Couldn’t bring it back: ' + err.message, 7000); }
        });
      } catch (err) { toast('Couldn’t delete it: ' + err.message, 7000); }
      break;
    }
  }
});

// New CV: a sheet (× · New CV · Create CV). Sections ready to fill, a copy, or an import.
const TEMPLATES = {
  faculty: [['Research Interests', 'text'], ['Employment', 'entries'], ['Education', 'entries'], ['Publications', 'publications'],
    ['Talks', 'talks'], ['Grants & Awards', 'entries'], ['Teaching', 'entries'], ['Student Supervision', 'entries'], ['Service', 'entries'], ['Refereeing', 'list'],
    ['Professional Memberships', 'list'], ['References', 'text']],
  // (Philosophy's job market asks for areas of specialization and competence first.)
  philosophy: [['Areas of Specialization', 'text'], ['Areas of Competence', 'text'], ['Employment', 'entries'], ['Education', 'entries'], ['Publications', 'publications'],
    ['Talks', 'talks'], ['Grants & Awards', 'entries'], ['Teaching', 'entries'], ['Service', 'entries'], ['Refereeing', 'list'], ['References', 'text']],
  grad: [['Research Interests', 'text'], ['Education', 'entries'], ['Dissertation', 'text'], ['Publications', 'publications'],
    ['Works in Progress', 'publications'], ['Talks', 'talks'], ['Teaching', 'entries'], ['Awards', 'entries'], ['References', 'text']],
  // A narrative CV, as UK and European funders ask for (UKRI's Résumé for Research and Innovation): prose, with short lists of posts.
  narrative: [['Personal statement', 'text'], ['Employment', 'entries'], ['Education', 'entries'], ['Contributions to knowledge', 'text'],
    ['Development of others', 'text'], ['Contributions to the research community', 'text'], ['Contributions to society', 'text'], ['Additional information', 'text']],
  short: [['Employment', 'entries'], ['Education', 'entries'], ['Selected Publications', 'publications'], ['Grants', 'entries']],
  empty: [],
};
const slugify = (t) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let ncFileCv = null, ncBack = null;
function ncPrev() {
  const t = document.querySelector('input[name="ncTmpl"]:checked').value;
  $('ncPrev').textContent = TEMPLATES[t].length ? TEMPLATES[t].map((x) => x[0]).join(' · ') : 'No sections: add your own.';
}
function ncSync() {
  const from = document.querySelector('input[name="ncFrom"]:checked').value;
  for (const o of document.querySelectorAll('#newcv .opt')) o.classList.toggle('on', o.dataset.opt === from);
  $('ncOtherHint').textContent = $('ncOther').checked ? 'Name, address, e-mail and website start empty.' : from === 'file' ? 'The name and contact details come from the file.' : 'Your name, address, e-mail and website are copied from ' + titleOf() + '.';
}
function openNewCv() {
  if (!cv) return;
  closePops(); ncBack = document.activeElement; ncFileCv = null;
  $('ncName').value = ''; $('ncFileName').textContent = ''; $('ncOther').checked = false;
  $('ncCopyName').textContent = titleOf();
  document.querySelector('input[name="ncFrom"][value="sections"]').checked = true;
  ncPrev(); ncSync();
  $('newcv').hidden = false; $('ncName').focus();
}
function closeNewCv() { $('newcv').hidden = true; if (ncBack && ncBack.isConnected) ncBack.focus(); else { const b = $('newCvBtn'); if (b) b.focus(); } }
$('newcv').addEventListener('change', (e) => {
  if (e.target.name === 'ncTmpl') { document.querySelector('input[name="ncFrom"][value="sections"]').checked = true; ncPrev(); }
  ncSync();
});
$('newcv').addEventListener('click', async (e) => {
  if (e.target === $('newcv') || e.target.closest('#ncClose')) { closeNewCv(); return; }
  const opt = e.target.closest('.opt');
  if (opt && !e.target.closest('input, button, label')) { const r = opt.querySelector('input[name="ncFrom"]'); r.checked = true; ncSync(); }
  if (e.target.closest('#ncPickLocal')) { $('ncFile').click(); return; }
  if (e.target.closest('#ncPickDrive')) {
    const got = await fromDrive(); if (got) ncFile(got.name, got.bytes);
    return;
  }
  if (e.target.closest('#ncCreate')) createNewCv();
});
function ncChosen(next, name) {
  ncFileCv = next; $('ncFileName').textContent = name;
  document.querySelector('input[name="ncFrom"][value="file"]').checked = true; ncSync();
  if (!$('ncName').value.trim()) { $('ncName').value = baseName(name); }
}
// A file chosen in the New CV sheet: Vita's own are taken as they are; others are reviewed
// first, and Create CV in the review makes the CV.
async function ncFile(name, bytes) {
  const got = await readFile(name, bytes); if (!got) return;
  if (got.cv) { ncChosen(got.cv, name); return; }
  $('newcv').hidden = true;
  review.open({ name, lines: got.lines, button: 'Create CV',
    onClose: () => { $('newcv').hidden = false; $('ncPickLocal').focus(); },
    onDone: (next) => { $('newcv').hidden = false; ncChosen(next, name); createNewCv(); } });
}
$('ncFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  ncFile(f.name, new Uint8Array(await f.arrayBuffer()));
});
// Keep Tab inside the sheet; Escape closes it.
$('newcv').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeNewCv(); return; }
  if (e.key === 'Enter' && e.target.id === 'ncName') { e.preventDefault(); createNewCv(); return; }
  if (e.key !== 'Tab') return;
  const f = [...$('newcv').querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent && !(x.type === 'radio' && !x.checked));
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
});
async function createNewCv() {
  const name = $('ncName').value.trim();
  if (!name) { $('ncName').focus(); announce('Type a name for the CV first.'); return; }
  const from = document.querySelector('input[name="ncFrom"]:checked').value, other = $('ncOther').checked;
  const blankPerson = { name: '', citeName: '', address: [], email: '', website: '' };
  let next;
  if (from === 'copy') next = forSave(cv);
  else if (from === 'file') {
    if (!ncFileCv) { $('ncPickLocal').focus(); announce('Choose a file first.'); return; }
    next = JSON.parse(JSON.stringify(ncFileCv)); delete next.versions; delete next.current; delete next.baseStyle;
  } else {
    const t = document.querySelector('input[name="ncTmpl"]:checked').value;
    next = { version: 2, person: JSON.parse(JSON.stringify(cv.person)), style: JSON.parse(JSON.stringify(cv.style || defaultStyle())),
      sections: templateSections(t) };
  }
  if (other) next.person = blankPerson;
  if (from === 'file') withStyle(next);
  $('ncCreate').disabled = true;
  if (await makeCv(uniqueTitle(name), next)) { $('newcv').hidden = true; ncBack = null; if (!cv.person.name) editor.details('[data-p="name"]'); }
  $('ncCreate').disabled = false;
}
// Save next as a new CV called title and open it. -> true when made.
async function makeCv(title, next) {
  next.title = title; begin(ensureVersions(upgrade(next)), today());
  working('Making the CV…');
  try {
    if (dirty) await save();
    const r = await storage.createCv(title, forSave(ensureVersions(upgrade(next))));
    await loadCvs(); await switchCv(r.id, true);
    toast('Made “' + title + '”.', 5000);
    return true;
  } catch (err) { toast('Couldn’t make it: ' + err.message, 7000); status(dirty ? 'Edited' : 'Saved', dirty ? '' : 'ok'); return false; }
}

/* ---------------------------------------------------------------- start */
function show(next, where) {
  if (viewing && viewing.timeline) endTimeline();
  cv = readied(next); viewing = null; $('ws').classList.remove('snapview'); $('snapbar').hidden = true;
  cvId = storage.currentId ? storage.currentId() : null; snapshot(); undo.length = redo.length = 0; buttons(); checkStale();
  base = forSave(cv); showRun++; setTimeout(lookBack, 4000);
  $('ws').classList.remove('setting-up'); cvTools(true);
  if (wideMQ.matches && localStorage.getItem('vita.both') === '1' && $('ws').dataset.view === 'list') setView('both', true);
  editor.render(); preview();
  $('status').title = 'Kept in ' + where; keptIn = where;
  // (The sample opens on the page, beside its entries where there's room.)
  if (sample && localStorage.getItem('vita.both') == null) setView(wideMQ.matches ? 'both' : 'page', true);
  loadSnaps(); loadCvs();
  setTimeout(orcidDaily, 3000);
  setTimeout(styleNews, 1500);
}
// A newer version of the CV's built-in style: offered once per version, never applied unasked.
// (Not now: the toast goes; the Style panel keeps an Update line.)
function styleNews() {
  const u = cv && styleUpdate(cv.style), key = u && 'vita.styleSeen.' + (cvId || 'local') + '.' + u.id + '@' + u.v;
  if (!u || localStorage.getItem(key)) return;
  localStorage.setItem(key, '1');
  toast('A style update for ' + u.name + ' is available' + (u.what ? ': ' + u.what.charAt(0).toLowerCase() + u.what.slice(1) : '.'), 12000, () => {
    cv.style = updateStyle(cv.style); change('Style updated: ' + u.name);
  }, 'Update');
}
// A CV with a template's sections, empty, ready to fill.
const templateSections = (t) => TEMPLATES[t].map(([title, kind]) => ({ id: slugify(title), title, kind, items: [], ...(kind === 'talks' ? { order: 'date' } : {}), ...(kind === 'entries' || kind === 'publications' ? { keepDate: true } : {}) }));
function blankCv(t = 'faculty') {
  return { version: 2, person: { name: '', citeName: '', address: [], email: '', website: '' }, style: defaultStyle(), sections: templateSections(t) };
}
// Until there's a CV, the tools that act on one are greyed out.
function cvTools(on) {
  for (const b of [$('addBtn'), $('styleBtn'), $('hlBtn'), $('moreBtn'), $('vaddBtn'), $('waddBtn'), $('inspBtn'), ...document.querySelectorAll('#view button')]) if (b) b.disabled = !on;
}
// First run: nothing found. Choose where cv.json goes and what it starts from.
let setupFolder = null;   // {id, name} chosen in the picker; null: a new "Vita" folder
function showSetup() {
  status('Not set up yet');
  if ($('ws').dataset.view === 'both') setView('list', true);
  $('ws').classList.add('setting-up');
  $('side').innerHTML = ''; $('insp').innerHTML = '';
  $('list').innerHTML = '<section class="setup" aria-labelledby="setupH">' +
    '<h2 id="setupH">Set up your CV</h2>' +
    (local ? '<p>This is a test copy kept in this browser only.</p>' :
      storage.kind === 'dropbox' ? '<p>Vita keeps your CV as <b>cv.json</b> in a folder of its own in your Dropbox, <b>Apps › ' + escH(window.VITA_CONFIG.dropboxFolder || 'Vita') + '</b>. It can see only that folder and the files you choose; the rest of your Dropbox stays out of its reach.</p>' :
      '<p>Vita keeps your CV as <b>cv.json</b> in a folder in your Google Drive. It can see only the files it makes and the ones you choose in Google’s picker; the rest of your Drive stays out of its reach.</p>' +
      '<fieldset><legend>Keep it in</legend>' +
      '<label><input type="radio" name="sfold" value="new" checked> A new folder in My Drive called <b>Vita</b></label>' +
      '<label><input type="radio" name="sfold" value="pick"> A folder I choose in Google Drive… <span id="sfName" class="muted"></span></label>' +
      '</fieldset>') +
    (!local && dropboxOffered(window.VITA_CONFIG) ? '<p>Is your CV already in Vita, in ' + (placeNow() === 'dropbox' ? 'Google Drive' : 'Dropbox') + '? <button type="button" class="linkish" data-start="elsewhere">Sign in there instead</button></p>' : '') +
    '<fieldset><legend>Start from</legend><div class="starts">' +
    (!storage.pick ? '' : '<button type="button" class="b pri" data-start="drive">' + (storage.kind === 'dropbox' ? 'My CV in Dropbox (PDF, Word, .tex)…' : 'My CV in Google Drive (PDF, Word, Google Doc, .tex)…') + '</button>') +
    '<button type="button" class="b' + (storage.pick ? '' : ' pri') + '" data-start="file">My CV on this computer (PDF, Word, .tex)…</button>' +
    '</div></fieldset>' +
    '<fieldset class="stmpl"><legend>Or start with empty sections, in the usual order for</legend>' +
    '<div class="tmpl" role="radiogroup" aria-label="Sections for">' +
    [['faculty', 'Academic faculty'], ['grad', 'Graduate student'], ['philosophy', 'Philosophy (AOS/AOC)'], ['short', 'Short CV'], ['narrative', 'Narrative CV'], ['empty', 'No sections']].map(([v, l], i) =>
      '<label><input type="radio" name="stTmpl" value="' + v + '"' + (i ? '' : ' checked') + '><span>' + l + '</span></label>').join('') + '</div>' +
    '<p class="secprev" id="stPrev">' + stPrev('faculty') + '</p>' +
    '<label class="fld stname"><span>Your name</span><input type="text" id="stName" autocomplete="name" placeholder="As it should appear at the top"></label>' +
    '<button type="button" class="b" data-start="blank">Start with these sections</button></fieldset></section>';
  cvTools(false);
}
function stPrev(t) { return TEMPLATES[t].length ? TEMPLATES[t].map((x) => x[0]).join(' · ') : 'Add your own sections.'; }
$('list').addEventListener('keydown', (e) => { if (e.target.id === 'stName' && e.key === 'Enter') { e.preventDefault(); document.querySelector('[data-start="blank"]').click(); } });
// (blank, or no name found: Your details come first, ready to fill in.)
async function firstCv(next, from, blank) {
  working('Setting up…');
  try {
    begin(ensureVersions(upgrade(next)), today());
    const where = await storage.setup(setupFolder, forSave(ensureVersions(upgrade(next))));
    show(next, where); status(local ? LOCAL_NAME : 'Saved', local ? '' : 'ok');
    toast((from ? 'Made your CV from ' + from + '. ' : '') + 'It’s kept in ' + where + '.', 7000);
    if (blank || !cv.person.name) { editor.details(cv.person.name ? '[data-p="address"]' : '[data-p="name"]'); return; }
    const first = document.querySelector('#side [data-act="pick"], #side button'); if (first) first.focus();
  } catch (e) { status('Couldn’t set up: ' + e.message, 'bad'); }
}
$('list').addEventListener('change', async (e) => {
  if (e.target.name === 'stTmpl') { $('stPrev').textContent = stPrev(e.target.value); return; }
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
  if (b.dataset.start === 'elsewhere') { signOut(); return; }
  if (b.dataset.start === 'file') { $('open').click(); return; }
  if (b.dataset.start === 'blank') { 
    const next = blankCv(document.querySelector('input[name="stTmpl"]:checked').value), name = $('stName').value.trim();
    if (name) next.person = { ...next.person, name, citeName: citeForm(name) };
    firstCv(next, null, true); return;
  }
  const got = await fromDrive(); if (got) importInto(got.name, got.bytes);
});

// Google needs a tap: before a CV is open, the sign-in page; after, a bar (any tap signs in).
function need(t) {
  const el = $('need');
  if (!t) { el.hidden = true; splash.hide(); return; }
  if (!cv) { splash.show(t); return; }
  // (Dropbox: a button that opens its page in a window of its own, so nothing here is lost.)
  if (auth && auth.kind === 'dropbox') el.innerHTML = '<button type="button" class="needbtn">' + escH(t) + '</button>';
  else el.textContent = t;
  el.hidden = false;
}
const splash = makeSplash($('splash'), { returning: () => !!(auth && auth.email), place: placeNow, offered: () => dropboxOffered(window.VITA_CONFIG, ''),
  // to: 'drive' or 'dropbox', where the button chosen keeps CVs; another: a different account there.
  onSignIn: (to, another) => {
    if (to === 'dropbox') { (auth && auth.kind === 'dropbox' ? auth : dropboxAuth()).ask({ another }); return; }
    if (placeNow() !== 'drive') { setPlace('drive'); useStorage(); start(); }
    if (auth) auth.ask(another);
  } });
async function start() {
  status(local ? LOCAL_NAME : 'Opening…');
  try {
    const r = await storage.open();
    if (!r.cv) { showSetup(); return; }
    show(r.cv, r.where);
    status(local ? LOCAL_NAME : 'Saved', local ? '' : 'ok');
  } catch (e) {
    status('Couldn’t open: ' + e.message, 'bad');
  }
}

// (?local&fresh: an empty test copy, to try the first run.)
let back = null;   // back from Dropbox's sign-in page: { ok, aside, error }
if (sample) storage = makeLocalStorage('app/sample-cv.json', { prefix: 'vita.sample', where: 'this browser (a sample CV)' });
else if (local) storage = makeLocalStorage(new URLSearchParams(location.search).has('fresh') ? null : undefined);
else {
  dropboxOffered(window.VITA_CONFIG, location.search);   // (?dropbox: remembered in this browser)
  back = await dropboxAuth(true).comeBack();
  if (back && back.ok) setPlace('dropbox');
  useStorage();
}
function dropboxAuth(quiet) { return makeDropboxAuth({ appKey: window.VITA_CONFIG.dropboxKey, onNeed: quiet ? () => {} : need }); }
function useStorage() {
  if (placeNow() === 'dropbox') { const chooser = makeChooser(window.VITA_CONFIG.dropboxKey); chooser.load(); auth = Object.assign(dropboxAuth(), { kind: 'dropbox' }); storage = makeDropboxStorage(makeDropbox(auth), { get: (k) => store.get('dbx.' + k), set: (k, v) => store.set('dbx.' + k, v) }, window.VITA_CONFIG.dropboxFolder, chooser); }
  else { auth = makeAuth({ clientId: window.VITA_CONFIG.clientId, onNeed: need }); storage = makeDriveStorage(makeDrive(auth), store); }
  placeWords();
}
// The buttons that name the place.
function placeWords() {
  for (const b of document.querySelectorAll('[data-drive]')) {
    b.hidden = local || (b.dataset.drive === 'pick' && !storage.pick);
    const t = b.querySelector('span') || b.lastChild; if (t) { t.vitaWords = t.vitaWords || t.textContent; t.textContent = say(t.vitaWords); }
  }
  for (const k of ['title', 'aria-label']) { const b = $('refreshBtn'), d = 'data-' + k; if (!b.getAttribute(d)) b.setAttribute(d, b.getAttribute(k)); b.setAttribute(k, say(b.getAttribute(d))); }
}
$('need').addEventListener('click', () => { if (auth && auth.kind === 'dropbox' && cv) auth.ask({ aside: true }); });
if (local) placeWords();
// The sample says what it is, and how to start your own.
if (sample) {
  const el = $('need');
  el.innerHTML = 'A sample CV: try anything, it stays in this browser. <a href="./">Sign in with Google to start your own</a>';
  el.classList.add('samplebar'); el.hidden = false;
}
$('hlName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('hlSave').click(); } });
buttons();
window.vitaReady = true;
// A window opened only to sign in to Dropbox again: the first one has it now.
if (back && back.aside) {
  window.close();
  splash.message(back.ok ? 'You’re signed in' : 'Sign-in didn’t finish', back.ok ? 'Close this tab and go back to your CV.' : back.error + ' Close this tab and try again from your CV.');
} else {
  start();
  if (back && !back.ok) setTimeout(() => { if (!cv) need(back.error); }, 0);
}
