// Features (everything Vita does, in one list, with a box to find one) and the tour (a
// spotlight on one part of Vita at a time). Both open from the foot of the sidebar.
// Keep FEATURES and TOUR_STEPS up to date as features come and go.

import { icon } from './icons.js?v=2026-12-23.05';
import { say } from './place.js?v=2026-12-23.05';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// [name, what it does, where to find it, icon (icons.js), other words it's found by]
export const FEATURES = [
  { area: 'Getting started', items: [
    ['Your CV as data', 'Each entry is kept once, as data, and printed as you choose: as a PDF, a Word file or LaTeX. The CV is a file (cv.json) in your Google Drive; Vita sees only the files it made and those you pick.', 'Sign in with Google; the first run asks where to keep it', 'page', 'drive google sign in json file'],
    ['Try it first', 'A made-up CV to try everything on, without signing in. It stays in this browser, apart from your own.', 'Try a sample CV, on the sign-in page', 'person', 'sample demo try example without account'],
    ['Start from the CV you have', 'Bring in a Word file, a Google Doc, a PDF or a LaTeX CV. A review shows how each line was read, and what went in which field, before anything is saved: change what it got wrong.', 'The first run; New CV › Import; the open CV’s ⋯ menu in the sidebar › Import a file… (to add to it)', 'download', 'import word docx pdf tex latex google doc review'],
    ['Several CVs', 'A CV for each purpose, or for someone else: start from a copy, from sections for a field, from nothing, or from a file.', 'CVs at the top of the sidebar; + New CV', 'list', 'new cv duplicate rename delete template'],
    ['Saved as you go', 'Each change is saved to Google Drive a moment later, with a copy each day in “Vita backups”. The word by the name says where it stands.', 'Beside Vita’s name, at the top left', 'sync', 'save autosave backup'],
  ] },
  { area: 'Editing', items: [
    ['Sections', 'Your sections in the order they print: drag one by its grip, or press and hold it until it lifts, to move it (or use the arrow keys on the grip). In the list, a section’s header moves it the same way. Add section offers the usual kinds (teaching, supervision, service, media…), each with its fields. Its settings: title, note, kind, two columns.', 'The sidebar; the sliders by a section’s name', 'bullets', 'reorder add section kind settings'],
    ['Add, from anywhere', 'Choose a section and the entry goes in it, from the entries or the page. A new publication starts with a box to paste its citation or DOI into; the fields fill themselves in.', '+ Add at the top (N)', 'plus', 'new entry publication talk paste citation shortcut'],
    ['Sidebar as a rail', 'Fold the sidebar to its icons with the sidebar icon at its top (or ⌘\\), to give the entries more room. Rest the pointer on the rail and it opens over the entries, to pick or reorder sections; it closes when you leave. Click the icon again to keep it open.', 'The icon at the top of the sidebar', 'rail', 'collapse fold hide sidebar icons peek dock'],
    ['Bullet points', 'Say what you did in a job or on a grant: bullets under any entry, on the page, in Word and in LaTeX. Importing keeps the ones your CV has.', 'An entry’s details › Bullet points, or the buttons over its text', 'entry', 'bullet list points duties bold italic format resume'],
    ['Publication types', 'Chapters, books, preprints, reports, datasets and patents get their own fields. Mark refereed work.', 'A publication’s details › Type', 'book', 'type chapter book edited volume conference review refereed peer-reviewed publisher editors preprint patent dataset software report'],
    ['Marks on authors', 'Equal contribution (‡), corresponding author (#) and student co-author (†), each explained under the section.', 'A publication’s details › Mark authors', 'book', 'equal contribution first author corresponding student co-author dagger star science'],
    ['Numbered and shortened publications', 'Number your publications, up or down, set them in Vancouver style, and shorten long author lists to the first few names. You’re always kept.', 'Style › Entries', 'sort', 'vancouver number numbered et al authors medicine science nih long list'],
    ['Group by type', 'Headings in a publications section for journal articles, book chapters, books and so on, with refereed articles apart if you like. Entries go under the right one as their type changes.', 'Add ▾ by a publications section’s name; its settings › Headings', 'group', 'publications headings categories refereed articles chapters books order'],
    ['Entry fields', 'Posts, degrees, grants, courses, supervision, service and media can be written in fields, still printed as one line. Older entries can be split into them.', 'An entry in one of those sections; or a section’s settings', 'sliders', 'fields position institution degree grant funder amount start end dates split structured'],
    ['Fit to a form', 'For grant and job forms: a version can show only work from a chosen year on, and warn when it runs past a page limit.', 'The version’s menu › Fit to a form…', 'sliders', 'grant form recent last 5 years page limit since date filter'],
    ['Keep in date order', 'A section of dated entries or publications can stay newest first: an entry moves to its place once its date is filled in. On for new sections.', 'A section’s settings (the sliders by its name) › Order', 'sort', 'date order sort newest chronological'],
    ['Groups and subgroups', 'Headings over a section’s entries, such as Degrees and Other training under Education, with italic subgroups inside them. Add, by the section’s name, makes one, named where it will sit. Click a heading to rename it; drag or hold it to move it with its entries; its + adds to it. An entry’s In menu moves it to another group.', 'Add, by each section’s name; the headings in the list', 'group', 'group subgroup heading degrees category'],
    ['Entries and their details', 'Select an entry to edit its fields in the details column on the right. Drag its edge to make it wider; ⌥⌘D hides or shows it.', 'The Edit column; the details column', 'pencil', 'edit fields inspector column'],
    ['The page', 'The CV as it will print, page by page. Click any line to edit, highlight, leave out or move it.', 'Edit | Both | Page at the top (P switches to and from Page)', 'page', 'preview print view pages'],
    ['Both, on a wide screen', 'Your entries and the page side by side: select an entry in either and it’s marked in both, with its details rising from the bottom of the entries. Drag the page’s edge to give it more room, and the details’ grip to raise them; Vita remembers both.', 'Edit | Both | Page at the top (1400 px wide or more)', 'page', 'side by side split wide screen preview layout'],
    ['Your details', 'Name, the name to bold in author lists, pronouns, address (and a second), e-mail, phone, website, other links and ORCID iD. Style chooses which show, and in what order.', 'Your details, at the top of the sidebar', 'person', 'name address email website orcid phone pronouns links scholar'],
    ['Publications', 'Authors, year, title, journal, volume and pages, DOI. Paste a citation, or just its DOI, and the fields are filled in from Crossref.', 'A new publication; Paste a citation or DOI', 'book', 'references doi crossref paste journal'],
    ['Talks', 'Each talk with its presentations: date, event, format, co-presenters, peer reviewed. Typing suggests talks and venues you’ve given before. Join two talks, or move a presentation to another. Print by date or by talk.', 'A talks section', 'mic', 'presentations conferences colloquium invited refereed'],
    ['Show and hide', 'The eye on a section or entry takes it out of the printed CV without deleting it; in the Edit column it fades.', 'The eye beside each row', 'eye', 'hide hidden leave out'],
    ['Find', 'Find a section or entry by any words in it, or by its badge: refereed, chapter, keynote.', 'Find, at the top of the sidebar', 'search', 'search filter'],
    ['Check-up', 'Finds what could be tidied: forthcoming papers now out, missing DOIs and dates, chapters and journals in the wrong field, refereed work not marked. Each comes with a suggested fix.', 'Check-up, under Tools in the sidebar', 'tidy', 'tidy clean fix missing doi date refereed crossref suggestions'],
    ['Undo and redo', 'Step back and forward through your changes.', '⌘Z and ⇧⌘Z; the arrows at the top', 'undo', 'redo'],
  ] },
  { area: 'Versions and snapshots', items: [
    ['Versions', 'The same CV cut for one use, such as a two-page CV for a grant. Each chooses its entries, their order and its highlighting, and can have its own style; an edit to an entry shows in every version. Say what it’s for and it starts with the years and pages such forms ask for.', '+ Version at the top; the version’s tab and its menu', 'copy', 'tailored short cv grant job market'],
    ['A section’s title in a version', 'A version can call a section something else: “Selected publications” in a short CV, “Publications” in Full.', 'A section’s settings › Title in the version', 'text', 'rename section heading selected'],
    ['Snapshots', 'A copy of a version as it was on a day (as sent to a committee, say), to look back at or send again. Beside it: what’s new, reworded or gone since, with Put back to undo any of it.', 'Export › Save a snapshot…; listed in the sidebar', 'camera', 'archive copy frozen sent put back restore recover deleted'],
  ] },
  { area: 'Look', items: [
    ['Style', 'Layouts (headings in the margin, ruled, and others), type and sizes, page size and margins, headings, the name block, dates, the running head and foot, and the accent colour. A section can have its own dates and headings. Save a style to a file to use it again or share it. Vita warns if a colour is too faint to read.', 'Style, at the top', 'sliders', 'layout font size margin heading colour accent header footer page'],
    ['Highlight recent work', 'Shade the entries from a period (as for a merit or tenure review): those begun, under way or added then, or ones you choose. Save periods to use again. While it’s on, the button and each highlighted entry in the lists show a dot of its colour.', 'Highlight recent, at the top', 'marker', 'merit review tenure period shade new'],
    ['Your year', 'What your CV has for a calendar or academic year: papers, talks, grants, teaching, and what carried on. Untick what doesn’t belong, then copy it into an annual report or save it for Word.', 'Your year, under Tools in the sidebar', 'calendar', 'annual report year activity summary merit review copy'],
    ['Timeline', 'Plays your CV back year by year, as it read at the end of each, with what was new. Export gives the CV as of the year shown.', 'Timeline, under Tools in the sidebar', 'clock', 'history past play year growth career'],
    ['When it went on your CV', 'Each entry keeps the day you added it. Put it right if it went on earlier; Highlight recent can go by it.', 'At the foot of an entry’s details › Change', 'calendar', 'date added history timeline when'],
    ['Light or dark', 'Settings sets Vita light, dark, or the same as your device; your CV’s page stays white, as it prints. Kept in this browser.', 'Settings, at the foot of the sidebar (⌘,)', 'gear', 'settings preferences dark mode light mode theme appearance night'],
    ['Account and signing out', 'Settings › Account says where your CVs are kept (Google Drive, and this CV’s file), and signs you out.', 'Settings › Account', 'person', 'sign out log out account google drive folder where'],
  ] },
  { area: 'Export and keeping up', items: [
    ['Print or PDF', 'Print the CV, or save it as a PDF, as it shows in the page view.', 'Export › Print or save as PDF', 'page', 'pdf print'],
    ['Word', 'A Word file laid out like the page, with real heading styles, downloaded or saved in Google Drive.', 'Export › Download Word, or Save Word to Drive', 'download', 'docx word microsoft'],
    ['LaTeX', 'A .tex file in the same style, to compile or change yourself.', 'Export › Download LaTeX, or Save LaTeX to Drive', 'download', 'tex latex pdflatex'],
    ['Website', 'Your CV as a web page: a version of its own, with its own entries and style, previewed as it will look. Publish it with GitHub, show it inside any website, or download it as a file.', 'Website, beside the version tabs', 'sync', 'web page online github pages publish sidebar navigation preview embed frame iframe menu footer wordpress squarespace google sites wix'],
    ['Publish a PDF', 'A link to the latest PDF of a version, which never changes; each version can have one of its own.', 'Export › Publish online', 'sync', 'publish online link share drive'],
    ['Share', 'A PDF of the open version in the share sheet (Mail, Messages, AirDrop), or its online link.', 'Export › Share…', 'sync', 'send airdrop mail message'],
    ['Your data', 'The whole CV as a .json file, to keep or to open in Vita elsewhere.', 'Export › Download data', 'download', 'json backup'],
    ['ORCID', 'With your ORCID iD, Vita checks once a day for new publications and changes to yours (a new DOI, a year, published at last). You choose what goes in.', 'The ORCID button on Publications, once you’ve added your iD; Your details', 'sync', 'orcid publications update crossref'],
  ] },
];

// Each step: a part of Vita (sel) and what it's for; view: the view it needs; pane: the
// pane it's in on a phone. A step whose part isn't on the screen is passed over.
export const TOUR_STEPS = [
  { title: 'Welcome to Vita', text: 'A quick look round. Next and Back (or the arrow keys) go through it; Esc ends it. Nothing is changed.' },
  { sel: '#side', pane: 'side', title: 'Your CVs and sections', text: 'Your CVs at the top, then Your details and the sections in the order they print. Drag a section by its grip, or press and hold it until it lifts, to move it; the eye leaves it out. Snapshots are listed below them. The icon at its top folds it to icons, which open again when you rest the pointer on them.' },
  { sel: '#list', view: 'list', pane: 'main', title: 'Your entries', text: 'Every section and its entries. Select one to edit it; drag it by its grip, or hold it until it lifts, to reorder. Add, by a section’s name, adds an entry, a group or a subgroup; the sliders open its settings, where Sort newest first is.' },
  { sel: '#insp', view: 'list', pane: 'insp', title: 'The details', text: 'The selected entry’s fields. Publications fill in from a pasted citation or DOI. Drag the column’s edge to widen it; ⌥⌘D hides it.' },
  { sel: '#view', title: 'Edit and Page', text: 'Page shows the CV as it will print, page by page. Click any line on it to edit, highlight, leave out or move it. P switches. On a wide screen, Both puts your entries and the page side by side, with the details rising from the bottom.' },
  { sel: '#vtabs', title: 'Versions', text: 'The same CV cut for one use, such as two pages for a grant. Each version has its own entries, order, highlighting and section titles; an edit to an entry shows in all of them.' },
  { sel: '#styleBtn', title: 'Style', text: 'The layout, type, page, headings, name block, running head and foot, and colour; a section can have its own. Save a style to a file to use again.' },
  { sel: '#hlBtn', title: 'Highlight recent work', text: 'Shade the work from a period, as for a merit or tenure review, so a reader sees what’s new.' },
  { sel: '#moreBtn', title: 'Export', text: 'Print or save a PDF; download Word or LaTeX, or save them to Google Drive; download the data. Save a snapshot of this version, too.' },
  { title: 'That’s the tour', text: 'Everything Vita does is in Features, at the foot of the sidebar, with a box to find one. The tour is there too, and Settings, for light or dark.' },
];

// The Features sheet and the tour. root: the sheet's .scrim; hooks: getView/setView, the
// phone's pane, and closePops.
export function makeHelp(root, { getView, setView, closePops }) {
  let back = null;
  const phone = () => matchMedia('(max-width: 899px)').matches;
  const ws = () => document.getElementById('ws');

  /* ---------------------------------------------------------- features */
  function openFeatures(from) {
    back = from || document.activeElement;
    const n = FEATURES.reduce((k, a) => k + a.items.length, 0);
    root.innerHTML = '<div class="sheet feats" role="dialog" aria-modal="true" aria-labelledby="featH">' +
      '<div class="shd"><button type="button" class="b icon ghost" data-f="close" aria-label="Close">' + icon('x') + '</button>' +
      '<h2 id="featH">Features</h2><button type="button" class="b pri" data-f="tour">Take the tour</button></div>' +
      '<div class="sbody"><input type="search" class="featfind" id="featFind" placeholder="Find a feature (' + n + ')" aria-label="Find a feature" autocomplete="off">' +
      FEATURES.map((a) => '<section class="featarea"><h3>' + esc(a.area) + '</h3><ul>' + a.items.map(([name, what, where, ic, words]) =>
        '<li data-words="' + esc(words || '') + '"><span class="featic">' + icon(ic) + '</span><div><b>' + esc(name) + '</b> <span class="featwhat">' + esc(say(what)) + '</span>' +
        (where ? '<span class="featwhere">' + esc(say(where)) + '</span>' : '') + '</div></li>').join('') + '</ul></section>').join('') +
      '<p class="featnone" hidden>No feature matches.</p><p class="sr-only" id="featCount" role="status"></p></div></div>';
    root.hidden = false;
    root.querySelector('#featFind').focus();
  }
  function closeFeatures(focusBack = true) {
    root.hidden = true; root.innerHTML = '';
    if (focusBack && back && back.isConnected) back.focus();
  }
  root.addEventListener('input', (e) => {
    if (e.target.id !== 'featFind') return;
    const words = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    root.querySelectorAll('.featarea').forEach((sec) => {
      let k = 0;
      sec.querySelectorAll('li').forEach((li) => { const hay = (li.textContent + ' ' + li.dataset.words).toLowerCase(), ok = words.every((w) => hay.includes(w)); li.hidden = !ok; if (ok) k++; });
      sec.hidden = !k; shown += k;
    });
    root.querySelector('.featnone').hidden = shown > 0;
    root.querySelector('#featCount').textContent = words.length ? (shown ? shown + ' feature' + (shown === 1 ? '' : 's') : 'No feature matches.') : '';
  });
  root.addEventListener('click', (e) => {
    if (e.target === root) { closeFeatures(); return; }
    const b = e.target.closest('[data-f]'); if (!b) return;
    if (b.dataset.f === 'close') closeFeatures();
    else { const from = back; closeFeatures(false); startTour(from); }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFeatures(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button, input')].filter((x) => x.offsetParent);
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  /* -------------------------------------------------------------- tour */
  const T = { on: false, i: 0, el: null, target: null, passed: new Set(), was: null, follow: 0, from: null };
  function startTour(from) {
    if (T.on) return;
    closePops();
    Object.assign(T, { on: true, i: 0, passed: new Set(), was: { view: getView(), pane: ws().dataset.pane }, from: from || document.activeElement });
    const el = document.createElement('div');
    el.className = 'tour'; el.id = 'tour';
    el.innerHTML = '<div class="tourdim"></div><div class="tourspot"></div>' +
      '<div class="tourcard" role="dialog" aria-modal="true" aria-labelledby="tourT" aria-describedby="tourX">' +
      '<p class="tourcount" aria-hidden="true"></p><h2 class="tourtitle" id="tourT"></h2><p class="tourtext" id="tourX"></p>' +
      '<div class="touracts"><button type="button" class="b ghost" data-t="back">Back</button><span class="sp"></span><button type="button" class="b pri" data-t="next">Next</button></div>' +
      '<button type="button" class="b icon ghost tourx" data-t="end" aria-label="End the tour" title="End the tour (Esc)">' + icon('x') + '</button></div>';
    document.body.appendChild(el);
    T.el = el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      const a = b.dataset.t;
      if (a === 'next') go(T.i + 1, 1); else if (a === 'back') go(T.i - 1, -1); else endTour();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endTour(); return; }
      if (e.key === 'ArrowRight' && !e.target.matches('input')) { e.preventDefault(); go(T.i + 1, 1); return; }
      if (e.key === 'ArrowLeft' && !e.target.matches('input')) { e.preventDefault(); go(T.i - 1, -1); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll('button')].filter((x) => !x.disabled);
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    // (Steps for parts not on this screen at all, as Style on a phone, are left out of the count from the start.)
    TOUR_STEPS.forEach((s, i) => { if (s.sel && !s.view && !s.pane) { const x = document.querySelector(s.sel); if (!x || !x.getClientRects().length) T.passed.add(i); } });
    T.follow = setInterval(place, 250);
    addEventListener('resize', place);
    go(0, 1);
  }
  function endTour() {
    if (!T.on) return;
    T.on = false;
    clearInterval(T.follow); removeEventListener('resize', place);
    T.el.remove(); T.el = null; T.target = null;
    if (getView() !== T.was.view) setView(T.was.view);
    ws().dataset.pane = T.was.pane;
    const f = T.from && T.from.isConnected && T.from.offsetParent ? T.from : document.querySelector('[data-help="tour"]');
    if (f) f.focus();
  }
  // On the screen, and not covered by something else.
  function shown(el) {
    if (!el || el.closest('[hidden]')) return false;
    const b = el.getBoundingClientRect();
    if (!(b.width > 4 && b.height > 4 && b.bottom > 0 && b.right > 0 && b.top < innerHeight && b.left < innerWidth)) return false;
    const x = Math.min(innerWidth - 2, Math.max(1, b.left + Math.min(b.width / 2, 40))), y = Math.min(innerHeight - 2, Math.max(1, b.top + Math.min(b.height / 2, 30)));
    T.el.style.visibility = 'hidden';
    const hit = document.elementFromPoint(x, y);
    T.el.style.visibility = '';
    return !!hit && (el.contains(hit) || hit.contains(el));
  }
  function go(i, dir) {
    if (!T.on) return;
    if (i < 0) i = 0;
    if (i >= TOUR_STEPS.length) { endTour(); return; }
    T.i = i;
    const s = TOUR_STEPS[i];
    if (s.view && getView() !== s.view) setView(s.view);
    if (phone()) ws().dataset.pane = s.pane || 'main';
    const target = s.sel ? document.querySelector(s.sel) : null;
    if (s.sel && !shown(target)) { T.passed.add(i); go(i + dir, dir); return; }
    T.passed.delete(i);
    T.target = target;
    const card = T.el.querySelector('.tourcard');
    const before = [...T.passed].filter((x) => x < i).length;
    card.querySelector('.tourcount').textContent = (i + 1 - before) + ' of ' + (TOUR_STEPS.length - T.passed.size);
    card.querySelector('.tourtitle').textContent = s.title;
    card.querySelector('.tourtext').textContent = say(s.text);
    card.querySelector('[data-t="back"]').disabled = i === 0;
    const next = card.querySelector('[data-t="next"]');
    next.textContent = i === TOUR_STEPS.length - 1 ? 'Done' : 'Next';
    place();
    next.focus();
  }
  function place() {
    if (!T.on) return;
    const spot = T.el.querySelector('.tourspot'), card = T.el.querySelector('.tourcard');
    if (T.target && !T.target.isConnected) { const s = TOUR_STEPS[T.i]; T.target = (s.sel && document.querySelector(s.sel)) || null; }
    const t = T.target;
    const W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight, gap = 12;
    spot.hidden = !t; T.el.classList.toggle('centred', !t);
    if (!t) {
      Object.assign(card.style, { left: Math.max(8, (W - cw) / 2) + 'px', top: Math.max(8, (H - ch) / 2) + 'px' });
      return;
    }
    const b = t.getBoundingClientRect(), pad = 4;
    const r = { left: Math.max(2, b.left - pad), top: Math.max(2, b.top - pad), right: Math.min(W - 2, b.right + pad), bottom: Math.min(H - 2, b.bottom + pad) };
    Object.assign(spot.style, { left: r.left + 'px', top: r.top + 'px', width: (r.right - r.left) + 'px', height: (r.bottom - r.top) + 'px' });
    // The card below the spotlight, or above, beside, or else over its lower part; never off the screen.
    let x, y;
    if (H - r.bottom >= ch + gap * 2) { y = r.bottom + gap; x = b.left + b.width / 2 - cw / 2; }
    else if (r.top >= ch + gap * 2) { y = r.top - ch - gap; x = b.left + b.width / 2 - cw / 2; }
    else if (W - r.right >= cw + gap * 2) { x = r.right + gap; y = b.top + b.height / 2 - ch / 2; }
    else if (r.left >= cw + gap * 2) { x = r.left - cw - gap; y = b.top + b.height / 2 - ch / 2; }
    else { x = (W - cw) / 2; y = H - ch - 24; }
    Object.assign(card.style, { left: Math.max(8, Math.min(W - cw - 8, x)) + 'px', top: Math.max(8, Math.min(H - ch - 8, y)) + 'px' });
  }

  // The sidebar's foot: Features, the tour and Settings.
  const footHtml = () => '<div class="helpfoot"><button type="button" class="nv" data-help="features">' + icon('list') + '<span class="t">Features</span></button>' +
    '<button type="button" class="nv" data-help="tour">' + icon('chevR') + '<span class="t">Take the tour</span></button>' +
    '<button type="button" class="nv" data-help="settings">' + icon('gear') + '<span class="t">Settings</span></button></div>';
  return { openFeatures, startTour, endTour, footHtml, touring: () => T.on };
}
