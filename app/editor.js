// The editor, as a three-pane workspace:
//   sidebar   - your details and the sections (drag to reorder, eye to show or hide in print)
//   list      - every section's entries in the CV's order, each under its heading (talks with
//               their presentations); picking a section in the sidebar scrolls to it
//   inspector - the fields of whatever is selected, or a form (add a presentation, settings)
// The same selection drives click-to-edit on the page view (main.js).

import { citeForm, splitVenue, dashDate, KINDS, formatPub, blankItem, newId, slug, sortNewestFirst, sortInGroups, eventsByDate, sinceOut, isLit, lastKey, today, inlineSep, splitInlineSection, secTitle } from './model.js?v=2026-12-23.03';
import { toPlain, toBlockHtml, hasBullets, blocks } from './text.js?v=2026-12-23.03';
import { parseRef, keepMarks } from './importfind.js?v=2026-12-23.03';
import { cleanOrcid, crossrefWork, crossrefFind, toRef, normDoi, authorList } from './orcid.js?v=2026-12-23.03';
import { knownKind } from './importfind.js?v=2026-12-23.03';
import { icon, KIND_ICON } from './icons.js?v=2026-12-23.03';
import { currentVersion, inVersion, setIn, talkIn, counts, isFirst } from './versions.js?v=2026-12-23.03';
import { runAt, places, moveTo, stepItem, stepRun, drop } from './groups.js?v=2026-12-23.03';
import { headMode, setHeads, placeByType, placeByStage, typeFromHead, headRenamed } from './bytype.js?v=2026-12-23.03';
import { FIELDSETS, MORE, SECTION_TYPES, typeOfName, partsOf, guessFields, fieldsetOf, applyParts, splitEntry } from './parts.js?v=2026-12-23.03';
import { notShown } from './details.js?v=2026-12-23.03';
import { addedText, setAdded } from './history.js?v=2026-12-23.03';
import { pubLine, matchText, countOf, eventsFound, foundIn, marked, badgesHtml } from './rows.js?v=2026-12-23.03';
import { MARKS, PUB_TYPES, inBook, isBook, isWork, authorMatches, formatPubStyled, CONTACT, resolveStyle, metrics, setStyleValue } from './cvstyle.js?v=2026-12-23.03';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LABELS = {
  date: 'Date', text: 'Text', authors: 'Authors', year: 'Year', title: 'Title', journal: 'Journal or book', venue: 'Volume, issue, pages',
  doi: 'DOI', note: 'Note (printed in [brackets])', editors: 'Editors', book: 'Book title', pages: 'Pages', publisher: 'Publisher', status: 'Status (e.g. Under review at *Mind*)',
  group: 'Group (e.g. Degrees), printed bold', subgroup: 'Subgroup, printed italic',
};
// The text field named for what it holds in each kind.
const TEXT_LABEL = { entries: 'Entry', list: 'Item', text: 'Paragraph' };
const LONG = new Set(['text', 'venue', 'title', 'authors']);
// Fields whose *italics*, **bold** and [links](…) are shown as they print, under the field.
const PREVIEW = new Set(['text', 'venue', 'title', 'note', 'status']);
const hasMd = (v) => /\*|\]\(/.test(String(v || '')) || hasBullets(v);
const words = (v) => { const n = (toPlain(v).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length; return n + (n === 1 ? ' word' : ' words'); };
const mdPreview = (v) => toBlockHtml(v).replace(/<a [^>]*>/g, '<u>').replace(/<\/a>/g, '</u>');
const FORMATS = ['', 'Poster', 'Keynote', 'Plenary', 'Panel', 'Workshop', 'Invited'];
const thisYM = () => today().slice(0, 7);
const short = (t, n = 60) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
// Where the eye puts things: "print", or the open version when there are several.
let where = null;
const hidTag = (hidden) => hidden ? '<span class="bd hidtag">Left out</span>' : '';
// Left out by the version's date filter (still in it, and back when the filter changes).
const sinceTag = (out, cv) => out ? '<span class="bd hidtag" title="Left out of ' + esc(where || 'the CV') + ' by its date filter">Before ' + cv.since.from + '</span>' : '';
// One wording everywhere: "Leave out of" / "Put back in" the open version, or "the CV" when there's one.
const whereName = () => where || 'the CV';

export function summary(it, kind, cv) {
  const pub = kind === 'publications' ? pubLine(it, cv.person.citeName) : null;   // (by its title; without one, as it prints)
  const main = pub ? pub.title || toPlain(formatPubStyled(it, cv.person.citeName, {})) : toPlain(it.text);
  // (Over several lines: its first line, then the rest, bullets and all, on one line under it.)
  const bs = pub ? [] : blocks(it.text).flatMap((b) => toPlain(b.md).split('\n')).map((x) => x.trim()).filter(Boolean);
  if (bs.length > 1) return { date: toPlain(it.date || ''), main: bs[0], rest: bs.slice(1).join(' · ') };
  return { date: toPlain(it.date || (kind === 'publications' ? it.year : '') || ''), main: main || '(empty)', rest: pub && pub.title ? pub.rest : '' };
}

// What the entries of a new section of this type have.
function typeHint(k) {
  const [, , , kind, set] = SECTION_TYPES.find(([x]) => x === k);
  return set && set !== 'none' ? 'Fields for ' + FIELDSETS[set].label.toLowerCase() + ', and dates.' : { publications: 'References, laid out by the citation style.', talks: 'Talks, each with the places you gave it.', entries: 'Each entry is a date and a line of text.', list: 'Each entry is a line of text.', text: 'A paragraph or two of text.' }[kind];
}
const isBlank = (it, kind) => KINDS[kind].fields.every((f) => !String(it[f] ?? '').trim());

// Hints under publication fields: the form the CV expects.
const HINTS = {
  authors: 'As “Last, F.M., & Last, F.”. Your name is bolded, given in full or by initials.',
  venue: (it) => ({ preprint: '', patent: 'As “US Patent 11,234,567”.', dataset: 'As “Version 2.1”.', report: 'As “Report No. 5”.' }[it && it.type] ?? 'As “133(4), 1–20”.'),
  editors: 'As “B. Jones & C. Wu”.',
  pages: 'As “12–34”.',
  status: '*Asterisks* make italics.',
};
// The buttons over a box of text: bold, italic, and bullets under the entry (mdKey and mdPress below).
const mdBar = (id, only) => '<span class="mdbar" role="group" aria-label="Formatting">' + [['b', 'Bold (⌘B)', '<b>B</b>'], ['i', 'Italic (⌘I)', '<i>I</i>'], ['ul', 'Bullet points', icon('entry')]]
  .filter(([k]) => !only || k !== 'ul').map(([k, l, x]) => '<button type="button" class="b icon ghost" data-md="' + k + '" data-for="' + id + '" aria-label="' + l + '" title="' + l + '">' + x + '</button>').join('') + '</span>';
function field(name, value, label, kind, of) {
  const h0 = kind === 'publications' && HINTS[name], hint = typeof h0 === 'function' ? h0(of) : h0, hid = hint ? ' aria-describedby="h-' + name + '"' : '';
  const tag = LONG.has(name)
    ? '<textarea data-f="' + name + '" rows="' + (name === 'text' ? 4 : 2) + '"' + hid + '>' + esc(value) + '</textarea>'
    : '<input type="text" data-f="' + name + '" value="' + esc(value) + '"' + hid + '>';
  if (kind === 'publications' && name === 'doi') {
    return '<div class="fld f-doi"><label for="f-doi">' + LABELS.doi + '</label><div class="mvrow"><input type="text" id="f-doi" data-f="doi" value="' + esc(value) + '" placeholder="10.1093/mind/…">' +
      btn('doi-fill', 'Fill from DOI') + '</div><p class="hint" id="h-doi" aria-live="polite">Fills the empty fields from Crossref.</p></div>';
  }
  const prev = PREVIEW.has(name) ? '<span class="hint mdprev" data-prev="' + name + '"' + (hasMd(value) ? '' : ' hidden') + '>Prints as: <span>' + (hasMd(value) ? mdPreview(value) : '') + '</span></span>' : '';
  const wc = name === 'text' ? '<span class="hint wc" data-words>' + words(value) + '</span>' : '';
  if (name === 'text') return '<div class="fld f-text"><div class="mdhead"><label for="f-text">' + (TEXT_LABEL[kind] || LABELS.text) + '</label>' + mdBar('f-text') + '</div>' + tag.replace('<textarea ', '<textarea id="f-text" ') + prev + wc + '</div>';
  return '<label class="fld f-' + name + '"><span>' + (label || (name === 'text' && TEXT_LABEL[kind]) || LABELS[name] || name) + '</span>' + tag + (hint ? '<span class="hint" id="h-' + name + '">' + hint + '</span>' : '') + prev + wc + '</label>';
}
const MORE_EG = { position: 'with a reduced teaching load', degree: 'with distinction', course: 'two sections', supervision: 'now at the University of Toronto', service: 'elected' };
// An entry in parts (parts.js): dates from/to, the set's fields, "more"; what it prints as.
function partsForm(it, set, s) {
  const p = it.parts || {}, inp = (k, label, extra) => '<label class="fld f-pt-' + k + '"><span>' + label + '</span><input type="text" data-pt="' + k + '" value="' + esc(p[k] || '') + '"' + (extra || '') + '></label>';
  const list = s.kind === 'list', ph = (x) => (x ? ' placeholder="' + esc(x) + '"' : '');
  return (list ? '' : '<div class="two dates">' + inp('from', 'From', ' placeholder="2019 or Sep 2019"') +
    inp('to', 'To', (p.now ? ' disabled' : '') + ' placeholder="' + (p.now ? 'present' : 'Leave empty for one date') + '"') + '</div>' +
    '<label class="chk"><input type="checkbox" data-pt="now"' + (p.now ? ' checked' : '') + '> Ongoing (prints “present”)</label>') +
    partsOf(set, s).map(([k, label, eg]) => inp(k, label, ph(eg))).join('') +
    '<label class="fld f-pt-more"><span>' + MORE[1] + '</span><textarea data-pt="more" rows="2" aria-describedby="h-ptmore">' + esc(p.more || '') + '</textarea><span class="hint" id="h-ptmore">Printed after the rest' + (MORE_EG[set] ? ', such as “' + MORE_EG[set] + '”' : '') + '.</span></label>' +
    '<div class="fld f-pt-points"><div class="mdhead"><label for="f-points">Bullet points</label>' + mdBar('f-points', true) + '</div><textarea id="f-points" data-pt="points" rows="2" aria-describedby="h-points">' + esc(p.points || '') + '</textarea><span class="hint" id="h-points">One to a line, printed under the entry.</span></div>' +
    '<p class="hint ptprev">Prints as: <span data-ptprev>' + (it.date ? esc(it.date) + ' · ' : '') + (mdPreview(it.text || '') || '…') + '</span></p>' +
    '<div class="acts">' + btn('parts-off', 'Write it as one line instead', 'text', 'ghost') + '</div>';
}
// Section settings: which fields its entries have, and splitting the one-line ones.
function fieldsSetting(s) {
  const cur = fieldsetOf(s) || 'none', left = cur === 'none' ? 0 : s.items.filter((it) => !it.parts && String(it.text || '').trim()).length;
  return '<div class="fld"><label for="f-fields-' + esc(s.id) + '">Entries are written</label><select id="f-fields-' + esc(s.id) + '" data-s="fields" aria-describedby="h-fields">' +
    '<option value="none"' + (cur === 'none' ? ' selected' : '') + '>As one line</option>' +
    Object.entries(FIELDSETS).filter(([, f]) => s.kind === 'entries' || f.list).map(([k, f]) => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>In fields: ' + f.label.toLowerCase() + '</option>').join('') + '</select>' +
    '<p class="hint" id="h-fields">' + (cur === 'none' ? (s.kind === 'list' ? 'Each entry is a line of text.' : 'Each entry is a date and a line of text.') : 'New entries have a field for each part' + (s.kind === 'list' ? '' : ', and dates from and to') + '; they still print as one line.' +
      (left ? ' ' + left + (left === 1 ? ' entry is' : ' entries are') + ' still one line.' : '')) + '</p>' +
    (left ? '<div class="acts">' + btn('parts-split-all', 'Split ' + (left === 1 ? 'it' : 'them all') + ' into fields', 'sliders', 'ghost') + '</div>' : '') + '</div>';
}
// A publication's fields follow its type (cvstyle.js PUB_TYPES): a chapter is in a book with
// editors and pages, a book has a publisher, a patent its number. Then refereed, and the authors' marks.
const marksOpen = new Set();   // entries whose author marks were opened
function pubFields(it, cv) {
  const t = it.type || '', f = (k, label) => field(k, it[k], label, 'publications', it);
  const typeSel = '<label class="fld"><span>Type</span><select data-f="type">' + PUB_TYPES.map(([k, l]) => '<option value="' + k + '"' + (k === t ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>';
  // Title and authors first, then the short ones side by side.
  const row = (...x) => '<div class="prow">' + x.join('') + '</div>', two = (...x) => '<div class="prow even">' + x.join('') + '</div>';
  const ref = '<label class="chk"><input type="checkbox" data-f="refereed"' + (it.refereed ? ' checked' : '') + '> Refereed (peer-reviewed)</label>';
  let rest;
  if (inBook(it)) rest = f('title', 'Chapter title') + f('authors') + row(f('year'), typeSel, f('book', t === 'conference' ? 'Proceedings or book title' : 'Book title')) + two(f('editors'), f('pages')) + two(f('publisher'), ref);
  else if (isBook(it)) rest = f('title', 'Book title') + f('authors', t === 'edited' ? 'Editors' : 'Authors') + row(f('year'), typeSel, f('publisher')) + ref;
  else if (isWork(it)) {
    const [who, num, by] = { patent: ['Inventors', 'Patent number', 'Patent office or owner'], dataset: ['Authors', 'Version', 'Where it’s kept (Zenodo, GitHub…)'], report: ['Authors', 'Report number', 'Institution'] }[t];
    rest = f('title') + f('authors', who) + row(f('year'), typeSel, f('publisher', by)) + (t === 'report' || it.refereed ? two(f('venue', num), ref) : f('venue', num));
  } else if (t === 'preprint') rest = f('title') + f('authors') + row(f('year'), typeSel, f('journal', 'Server (bioRxiv, PsyArXiv…)')) + two(f('venue', 'Number or version'), ref);
  else rest = f('title') + f('authors') + row(f('year'), typeSel, f('journal', t === 'review' || t === 'other' ? 'Journal or venue' : 'Journal')) + two(f('venue'), ref);
  // What an author's mark says: ‡ equal contribution, # corresponding, † student. A row each, folded until used.
  const me = cv.person.citeName, all = authorMatches(it.authors), any = all.some((m) => m[3]);
  const mine = (m) => !!me && toPlain(m[0]).startsWith(me.split(',')[0] + ',');
  const cols = [['Equal', 'equal contribution'], ['Corresponding', 'corresponding author'], ['Student', 'student co-author']];
  const stu = !String(it.authors || '').trim() ? '' : all.length
    ? foldBox('Mark authors: equal contribution, corresponding, student', any || marksOpen.has(it.id), '<div class="amarks" data-marks="' + esc(it.id) + '"><table><thead><tr><th scope="col">Author</th>' + cols.map(([l], k) => '<th scope="col">' + l + ' <span aria-hidden="true">' + MARKS[k][0] + '</span></th>').join('') + '</tr></thead><tbody>' +
      all.map((m, i) => { const name = m[1] + ', ' + m[2].trim(); return '<tr><th scope="row">' + esc(name) + '</th>' + MARKS.map(([c], k) => '<td>' + (c === '†' && mine(m) && !(m[3] || '').includes(c) ? '' : '<label class="chk"><input type="checkbox" data-mark="' + i + '" data-c="' + c + '"' + ((m[3] || '').includes(c) ? ' checked' : '') + ' aria-label="' + esc(name) + ': ' + cols[k][1] + '"></label>') + '</td>').join('') + '</tr>'; }).join('') +
      '</tbody></table></div><p class="hint">Each mark is explained under the section’s title. (A plain * means refereed, so equal contribution has ‡.)</p>')
    : '<p class="hint">To mark an author, put ‡ (equal contribution), # (corresponding) or † (student) after the name, as “Smith, A.†”.</p>';
  const who = me ? '' : '<p class="hint">Your name isn’t bolded yet: Vita needs to know it. <button type="button" class="linkish" data-act="my-name">Add your name</button></p>';
  return rest + who + stu;
}
// What's used now and then, folded under the rest: open when any of it is set, or once it's been opened.
function foldBox(name, open, body) { return '<details class="morebox"' + (open ? ' open' : '') + '><summary>' + name + '</summary><div class="morein">' + body + '</div></details>'; }
// One line: a pasted reference fills the empty fields at once; typed, Enter or Fill does.
function pasteBox() {
  return '<div class="fld pasteln"><label for="f-paste">Paste a citation or DOI</label><div class="mvrow"><input type="text" id="f-paste" data-paste autocomplete="off" aria-describedby="h-paste" placeholder="Last, F. (2024). Title. Journal, 12(3), 1–20.">' +
    btn('paste-fill', 'Fill') + '</div><p class="hint" id="h-paste" aria-live="polite">Fills the empty fields; nothing you typed is replaced.</p></div>';
}
// The heading over an entry's details: a publication's title alone (its fields hold the rest).
const headOf = (it, kind, cv) => (kind === 'publications' && toPlain(it.title || '').trim()) || summary(it, kind, cv).main;
function hlSelect(it) {
  const v = it.hl === true ? 'on' : it.hl === false ? 'off' : '';
  return '<label class="fld"><span>Highlight on the CV</span><select data-f="hl"><option value="">If it’s in the highlighted period</option><option value="on"' + (v === 'on' ? ' selected' : '') +
    '>Always highlight it</option><option value="off"' + (v === 'off' ? ' selected' : '') + '>Never highlight it</option></select></label>';
}
function eyeBtn(hidden, what) {
  // (Says what a press does now; data-on: shown.)
  const t = hidden ? 'Put ' + what + ' back in ' + whereName() : 'Leave ' + what + ' out of ' + whereName();
  return '<button type="button" class="eye" data-act="eye" data-on="' + (!hidden) + '" aria-label="' + esc(t) + '" title="' + esc(hidden ? 'Left out of ' + whereName() + '. Put it back in' : 'Leave it out of ' + whereName()) + '">' + icon(hidden ? 'eyeOff' : 'eye') + '</button>';
}
function grip(what, can) {
  return can ? '<button type="button" class="grip" data-drag aria-label="Move ' + esc(what) + ' (arrow keys)" title="Drag to move, or use the arrow keys">' + icon('grip') + '</button>' : '<span class="grip-sp"></span>';
}
// Highlighted entries: a dot in the highlight's colour (main.js sets --hlc), said in words to screen readers.
const hlDot = (n) => '<span class="hld" title="' + (n > 1 ? n + ' highlighted' : 'Highlighted') + '"><span class="sr-only">' + (n > 1 ? n + ' highlighted' : 'highlighted') + '</span></span>';
const btn = (act, label, ic, cls = '', extra = '') => '<button type="button" class="b' + (cls ? ' ' + cls : '') + '" data-act="' + act + '"' + extra + '>' + (ic ? icon(ic) : '') + (label ? '<span>' + label + '</span>' : '') + '</button>';

export function makeEditor(ws, { getCv, change, announce, onSelect, sideExtra, sideTop, hlStart, orcid, cvId, onNew, onAdded }) {
  const side = ws.querySelector('#side'), list = ws.querySelector('#list'), insp = ws.querySelector('#insp');
  const expanded = new Set();
  // Sections folded in the editor (only there: the page and the files print them whole). Kept in this browser.
  const folded = new Set((() => { try { return JSON.parse(localStorage.getItem('vita.folded')) || []; } catch { return []; } })());
  const keepFolded = () => localStorage.setItem('vita.folded', JSON.stringify([...folded]));
  let cur = null;   // the section picked in the sidebar (the list shows them all)
  let sel = null;   // { t: 'person' | 'item' | 'talk' | 'event' | 'add' | 'settings', sec, id, title }
  let dating = null, filter = '', newSec = false, refocus = null, listTimer = null, findTimer = null;
  // The Add menu that's open ({ sec, from: 'sec' | 'g', first }), a group or subgroup being named
  // ({ sec, lvl, group, before | after | retag }), and a heading being renamed ({ sec, lvl, first }).
  let addMenu = null, naming = null, renaming = null;
  // Presentations begun and not yet added, kept until they're added or cancelled:
  // CV, section and talk (empty for a new one) -> the form's fields.
  const drafts = new Map();
  const newIds = new Set();   // entries added and still being filled in
  let findFrom = null;   // where the list was before Find
  const draftKey = (sec, title) => [cvId ? cvId() : '', sec, title || ''].join('\u0001');
  function keepDraft(form) {
    const d = {}, pre = (sel && sel.title) || '', k = draftKey(form.dataset.sec, pre);
    for (const el of form.querySelectorAll('[data-a]')) { const v = el.type === 'checkbox' ? el.checked : el.value; if (v && !(el.dataset.a === 'title' && v === pre)) d[el.dataset.a] = v; }
    if (Object.keys(d).length) drafts.set(k, { ...d, title: d.title || pre }); else drafts.delete(k);
  }

  const S = () => getCv().sections;
  const secById = (id) => S().find((s) => s.id === id);
  const hlOn = () => !!(getCv().highlight && getCv().highlight.on);
  const litCount = (s, cv) => {
    if (!hlOn()) return 0;
    if (s.kind === 'talks') return s.items.reduce((a, t) => a + (t.events || []).filter((e) => isLit(e, 'talks', cv.highlight)).length, 0);
    return s.items.filter((it) => isLit(it, s.kind, cv.highlight)).length;
  };
  const secHit = (s, f) => (toPlain(s.title) + ' ' + toPlain(s.vtitle || '')).toLowerCase().includes(f);
  const secMatches = (s, f) => secHit(s, f) || s.items.some((it) => matchText(it, s.kind).includes(f));
  function curSec() {
    let s = secById(cur);
    const f = filter.toLowerCase();
    if (s && f && !secMatches(s, f)) s = null;
    if (!s) { s = f ? S().find((x) => secMatches(x, f)) : S()[0]; cur = s ? s.id : null; }
    return s;
  }
  // What the selection points at now (presentations can move between talks).
  function resolve(at = sel) {
    if (!at || at.t === 'person') return {};
    const s = secById(at.sec); if (!s) return {};
    if (at.t === 'item') return { s, item: s.items.find((i) => i.id === at.id) };
    if (at.t === 'talk') return { s, talk: s.items.find((i) => i.id === at.id) };
    if (at.t === 'event') { for (const t of s.items) { const ev = (t.events || []).find((e) => e.id === at.id); if (ev) return { s, talk: t, ev }; } }
    return { s };
  }
  function setSel(next) {
    const r = resolve(); dating = null;
    if (sel && sel.t === 'item' && r.item && isBlank(r.item, r.s.kind) && !(next && next.t === 'item' && next.id === sel.id)) {
      r.s.items.splice(r.s.items.indexOf(r.item), 1); change(); announce('Removed the empty entry.');
    }
    else if (sel && sel.t === 'item' && newIds.has(sel.id) && !(next && next.t === 'item' && next.id === sel.id)) {
      newIds.delete(sel.id);
      if (r.item && onAdded) onAdded(sel.id, short(summary(r.item, r.s.kind, getCv()).main, 50));
    }
    if (sel && sel.t === 'add' && drafts.has(draftKey(sel.sec, sel.title)) && !(next && next.t === 'add' && next.sec === sel.sec && (next.title || '') === (sel.title || ''))) announce('Your unfinished presentation is kept in the list.');
    sel = next;
    if (next && next.sec) { cur = next.sec; if (folded.delete(next.sec)) keepFolded(); }   // (a folded section opens to show what's picked)
    if (next && next.t === 'event') { const r2 = resolve(); if (r2.talk) expanded.add(r2.talk.id); }
    if (next) ws.dataset.pane = 'insp'; else if (ws.dataset.pane === 'insp') ws.dataset.pane = 'main';
    if (onSelect) onSelect(next && ['item', 'talk', 'event'].includes(next.t) ? next.id : null, next);
  }

  /* ------------------------------------------------------------ sidebar */
  function renderSide(cv, f) {
    const anyHidden = cv.sections.some((s) => s.hidden);
    let h = (sideTop ? sideTop() : '') + '<div class="search">' + icon('search') + '<input type="search" id="filter" aria-label="Find an entry" placeholder="Find" value="' + esc(filter) + '"></div>';
    h += '<button type="button" class="nv person"' + (sel && sel.t === 'person' ? ' aria-current="true"' : '') + ' data-act="person">' + icon('person') + '<span class="t">Your details</span></button>';
    const n = where ? counts(cv) : null;
    h += '<div class="sidelbl"><span>Sections' + (n ? ' <span class="vcount" title="In ' + esc(where) + '">' + n.secs + ' of ' + n.allSecs + '</span>' : '') + '</span>' + (anyHidden ? '<button type="button" class="link" data-act="show-all">Show all</button>' : '') + '</div>';
    h += '<ul class="secs" data-list="sections">';
    for (const s of cv.sections) {
      if (f && !secMatches(s, f)) continue;
      const on = s.id === cur && !(sel && sel.t === 'person'), lit = litCount(s, cv), t = toPlain(secTitle(s));
      h += '<li class="nvrow' + (on ? ' on' : '') + (s.hidden ? ' hid' : '') + '" data-key="' + esc(s.id) + '" data-sec="' + esc(s.id) + '">' + grip(t, !f) +
        '<button type="button" class="nv" data-act="pick"' + (on ? ' aria-current="true"' : '') + '>' + icon(KIND_ICON[s.kind] || 'text') +
        '<span class="t">' + esc(t) + '</span><span class="cnt">' + (lit ? hlDot(lit) + ' ' : '') + (f && !secHit(s, f) ? foundIn(s, f) : countOf(s)) + '</span></button>' +
        eyeBtn(s.hidden, t) + '</li>';
    }
    h += '</ul>';
    if (f) return h;
    if (newSec) {
      h += '<div class="newsec" data-key="newsec"><input type="text" data-newsec-name aria-label="Name of the new section" placeholder="Section name">' +
        '<label class="fld"><span>Kind</span><select data-newsec-kind>' + SECTION_TYPES.map(([k, label]) => '<option value="' + k + '"' + (k === 'entries' ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>' +
        '<p class="hint" data-newsec-hint>' + typeHint('entries') + '</p><div class="acts">' + btn('sec-add-cancel', 'Cancel', '', 'ghost') + btn('sec-add-save', 'Add', '', 'pri') + '</div></div>';
    } else h += '<button type="button" class="nv addsec" data-act="sec-add">' + icon('plus') + '<span class="t">Add section</span></button>';
    if (sideExtra) h += sideExtra();
    return h;
  }

  /* ------------------------------------------------------------ list */
  // A section none of whose entries has a date gets no date column in the list.
  const undated = (s) => s.kind === 'text' || !s.items.some((it) => String(it.date || (s.kind === 'publications' ? it.year : '') || '').trim());
  function itemRow(it, s, cv, canDrag, f = '') {
    const on = sel && sel.t === 'item' && sel.id === it.id;
    const sm = summary(it, s.kind, cv);
    const lit = hlOn() && isLit(it, s.kind, cv.highlight), old = !it.hidden && sinceOut(cv, s, it);
    return '<li class="item' + (on ? ' sel' : '') + (it.hidden || old ? ' hid' : '') + '" data-key="' + it.id + '" data-item="' + it.id + '" data-id="' + it.id + '"><div class="line">' +
      grip(short(sm.main, 40), canDrag) + '<button type="button" class="sum" data-act="select"' + (on ? ' aria-current="true"' : '') + '>' +
      (undated(s) ? '' : '<span class="d">' + marked(sm.date, f) + '</span>') + '<span class="m' + (s.kind === 'publications' ? ' serif' : '') + '">' + marked(sm.main, f) + (sm.rest ? '<small>' + marked(sm.rest, f) + '</small>' : '') + '</span>' + badgesHtml(it, s.kind, f) +
      (lit ? hlDot(1) : '') + hidTag(it.hidden) + sinceTag(old, cv) + '</button>' + eyeBtn(it.hidden, short(sm.main)) + '</div></li>';
  }
  function eventRow(ev, talk, cv, s, f = '') {
    const on = sel && sel.t === 'event' && sel.id === ev.id, old = !ev.hidden && !!s && sinceOut(cv, s, ev);
    const lit = hlOn() && isLit(ev, 'talks', cv.highlight);
    const badges = badgesHtml(ev, 'talks', f) +
      (ev.title && ev.title !== talk.title ? '<span class="bd" title="' + esc(ev.title) + '">Other title</span>' : '');
    return '<li class="item ev' + (on ? ' sel' : '') + (ev.hidden || old ? ' hid' : '') + '" data-ev="' + ev.id + '" data-id="' + ev.id + '"><div class="line"><span class="grip-sp"></span>' +
      '<button type="button" class="sum" data-act="select"' + (on ? ' aria-current="true"' : '') + '><span class="d">' + marked(ev.date, f) + '</span><span class="m">' +
      marked(toPlain(ev.venue) || '(no venue)', f) + '</span>' + badges + (lit ? hlDot(1) : '') + hidTag(ev.hidden) + sinceTag(old, cv) + '</button>' +
      eyeBtn(ev.hidden, 'the presentation at ' + short(toPlain(ev.venue) || ev.date || 'this event')) + '</div></li>';
  }
  // By date, as they print: a row a presentation, newest first, under the talk's title.
  function datedRow(ev, talk, cv, s, f) {
    const on = sel && sel.t === 'event' && sel.id === ev.id, old = !ev.hidden && sinceOut(cv, s, ev);
    const lit = hlOn() && isLit(ev, 'talks', cv.highlight), title = toPlain(ev.title || talk.title) || '(untitled)';
    return '<li class="item dated' + (on ? ' sel' : '') + (ev.hidden || old ? ' hid' : '') + '" data-talk="' + talk.id + '" data-ev="' + ev.id + '" data-id="' + ev.id + '"><div class="line"><span class="grip-sp"></span>' +
      '<button type="button" class="sum" data-act="select"' + (on ? ' aria-current="true"' : '') + '><span class="d">' + marked(ev.date, f) + '</span><span class="m serif">' + marked(title, f) +
      '<small>' + marked(toPlain(ev.venue) || '(no venue)', f) + '</small></span>' + badgesHtml(ev, 'talks', f) +
      (lit ? hlDot(1) : '') + hidTag(ev.hidden) + sinceTag(old, cv) + '</button>' + eyeBtn(ev.hidden, 'the presentation at ' + short(toPlain(ev.venue) || ev.date || 'this event')) + '</div></li>';
  }
  function talkRow(t, s, cv, canDrag, f) {
    const evs = t.events || [];
    const open = expanded.has(t.id) || (!!f && !secHit(s, f));
    const on = sel && sel.t === 'talk' && sel.id === t.id;
    const allHidden = evs.length > 0 && evs.every((e) => e.hidden || sinceOut(cv, s, e));
    const lit = hlOn() ? evs.filter((e) => isLit(e, 'talks', cv.highlight)).length : 0;
    const title = toPlain(t.title) || '(untitled)';
    return '<li class="item talkrow' + (on ? ' sel' : '') + (allHidden ? ' hid' : '') + '" data-key="' + t.id + '" data-talk="' + t.id + '" data-id="' + t.id + '"><div class="line">' +
      grip(title, canDrag) + '<button type="button" class="chev" data-act="expand" aria-expanded="' + open + '" aria-label="Presentations of ' + esc(short(title)) + '">' + icon(open ? 'chevD' : 'chevR') + '</button>' +
      '<button type="button" class="sum" data-act="select"' + (on ? ' aria-current="true"' : '') + '><span class="m tt serif">' + marked(title, f) + '</span>' +
      (lit ? hlDot(lit) : '') + hidTag(allHidden) + '<span class="cnt">' + evs.length + '</span></button>' +
      eyeBtn(allHidden, 'the talk “' + short(title) + '”') + '</div>' +
      (open ? '<ul class="evs">' + sortNewestFirst(evs).map((e) => eventRow(e, t, cv, s, f)).join('') + '</ul>' : '') + '</li>';
  }
  // The list: every section in the CV's order, each under its own (sticky) heading. Sections
  // left out (hidden) aren't in it, unless one was just picked in the sidebar.
  function renderList(cv, f) {
    curSec();
    // Every section is in the column; one that's hidden (or left out of this version) is faded.
    const shown = cv.sections.filter((s) => (f ? secMatches(s, f) : true));
    // (A CV with no entries yet: a way to bring in the CV they have, besides filling it by hand.)
    const none = !f && !cv.sections.some((s) => s.items.length);
    const offer = none ? '<div class="iempty importoffer"><p>Have a CV already? Bring its entries in, then check them.</p><button type="button" class="b" data-act="import-cv">Import a file (PDF, Word, .tex)…</button></div>' : '';
    if (!shown.length) return offer + '<div class="iempty"><p>' + (f ? 'Nothing matches “' + esc(filter) + '”.' : 'No sections yet.') + '</p></div>';
    return offer + shown.map((s) => listSection(cv, s, f)).join('');
  }
  function listSection(cv, s, f) {
    const lit = litCount(s, cv), talks = s.kind === 'talks', hid = 'lt-' + esc(s.id);
    // (A section's header is grabbed by its grip, or held, to move the whole section, as in the sidebar.)
    const fold = folded.has(s.id) && !f, ttl = esc(toPlain(secTitle(s)));
    let h = '<section class="lsec' + (s.hidden ? ' hid' : '') + (fold ? ' folded' : '') + '" id="ls-' + esc(s.id) + '" data-sec="' + esc(s.id) + '" data-key="' + esc(s.id) + '" aria-labelledby="' + hid + '"><div class="lhead" data-sec="' + esc(s.id) + '" data-key="lh-' + esc(s.id) + '">' +
      grip('the section ' + toPlain(secTitle(s)), !f) +
      (f ? '' : '<button type="button" class="chev sfold" data-act="fold" aria-expanded="' + !fold + '" aria-label="' + (fold ? 'Open ' : 'Fold ') + ttl + '" title="' + (fold ? 'Open' : 'Fold') + ' (⌥-click: every section)">' + icon(fold ? 'chevR' : 'chevD') + '</button>') +
      '<h2 class="ltitle" id="' + hid + '">' + marked(toPlain(secTitle(s)), f) + '</h2>' + hidTag(s.hidden) +
      '<span class="cnt">' + (f && !secHit(s, f) ? foundIn(s, f) + ' of ' : '') + countOf(s) + (lit ? ' · ' + hlDot(lit) + ' ' + lit + ' highlighted' : '') + '</span><span class="sp"></span>';
    if (talks) h += orderSeg(s);
    // (Sorting is in the section's settings; ORCID shows here once there's an iD, else Your details is the way in.)
    if (s.kind === 'publications' && cv.person && cv.person.orcid) h += btn('orcid-check', '', 'sync', 'icon ghost orcb', ' aria-label="Update publications from ORCID" title="Update publications from ORCID"');
    h += eyeBtn(!!s.hidden, 'the section ' + toPlain(secTitle(s))).replace('data-act="eye"', 'data-act="eye" data-scope="sec"');
    h += btn('settings', '', 'sliders', 'icon ghost', ' aria-label="Section settings" title="Section settings" aria-pressed="' + !!(sel && sel.t === 'settings' && sel.sec === s.id) + '"');
    if (talks) h += btn('add-open', 'Presentation', 'plus', 'add');
    // (A paragraph, or a list printed on one line or in columns, has no headings: just Entry.)
    else if (!groupable(s)) h += btn('add', 'Entry', 'plus', 'add');
    else h += '<button type="button" class="b add" data-act="add-menu" aria-haspopup="menu" aria-expanded="' + !!(addMenu && addMenu.sec === s.id && addMenu.from === 'sec') + '">' + icon('plus') + '<span>Add</span>' + icon('chevD') + '</button>';
    h += '</div>';
    if (addMenu && addMenu.sec === s.id && addMenu.from === 'sec') h += '<div class="amwrap">' + addMenuHtml(s) + '</div>';
    if (s.note) h += '<p class="lnote">' + esc(toPlain(s.note)) + '</p>';
    if (talks && !f) for (const [k, d] of drafts) {
      const pre = draftKey(s.id, ''), t = k.startsWith(pre) ? k.slice(pre.length) : null;
      if (t === null || (sel && sel.t === 'add' && sel.sec === s.id && (sel.title || '') === t)) continue;
      h += '<button type="button" class="draftrow" data-act="add-open" data-pre="' + esc(t) + '"><span class="bd">Not added yet</span><span class="m">' + esc(toPlain(d.title || '') || d.venue || 'A presentation') + '</span><span class="go">Continue</span></button>';
    }
    const items = f && !secHit(s, f) ? s.items.filter((it) => matchText(it, s.kind).includes(f)) : s.items;
    h += '<ul class="items" data-list="' + (talks ? 'talks' : 'items') + ':' + esc(s.id) + '" data-sec="' + esc(s.id) + '">';
    const nm = naming && naming.sec === s.id ? naming : null;
    let pg = null, ps = null;
    const byDate = talks && s.order !== 'talk', fe = f && !secHit(s, f) ? f : '';
    if (byDate) h += eventsByDate(items.map((t) => ({ t, events: eventsFound(t, fe) }))).map(({ talk, ev }) => datedRow(ev, talk.t, cv, s, f)).join('');
    items.forEach((it, k) => {
      if (byDate && (it.events || []).length) return;   // (a talk never given has no date: after the rest)
      if (talks) { h += talkRow(it, s, cv, !f, f); return; }
      const G = it.group || '', SG = it.subgroup || '';
      const newG = k === 0 || G !== pg, newS = newG || SG !== ps;
      if (nm && nm.before === it.id && nm.lvl === 'g') h += namingRow();
      if (newG && G && groupable(s)) {
        h += headRow(s, it, 'g', G, !f);
        if (addMenu && addMenu.sec === s.id && addMenu.first === it.id) h += '<li class="amwrap" role="none">' + addMenuHtml(s) + '</li>';
      }
      if (nm && nm.before === it.id && nm.lvl === 's') h += namingRow();
      if (newS && SG && groupable(s)) h += headRow(s, it, 's', SG, !f);
      pg = G; ps = SG;
      h += itemRow(it, s, cv, !f, f);
      if (nm && nm.after === it.id) h += namingRow();
    });
    if (nm && !nm.before && !nm.after) h += namingRow();
    h += '</ul>';
    if (!items.length) h += '<div class="iempty"><p>' + (talks ? 'No talks yet. Add a presentation to start.' : 'No entries yet.') + '</p></div>';
    return h + '</section>';
  }
  // Group and subgroup headings (see groups.js): a row each in the list, renamed by clicking the
  // name, with its own Add (a group: Entry or Subgroup; a subgroup: an entry), moved by its grip.
  function headRow(s, it, lvl, name, canDrag) {
    const key = (lvl === 'g' ? 'gh:' : 'sh:') + it.id, what = (lvl === 'g' ? 'group ' : 'subgroup ') + '“' + short(toPlain(name), 40) + '”';
    // (Hidden when every entry under it is.)
    const [ra, rb] = runAt(s.items, idxOf(s, it.id), lvl), off = s.items.slice(ra, rb).every((x) => x.hidden);
    const head = '<li class="gh' + (lvl === 's' ? ' sub' : '') + (off ? ' hid' : '') + '" data-key="' + key + '" data-head="' + lvl + '" data-first="' + it.id + '">';
    if (renaming && renaming.sec === s.id && renaming.first === it.id && renaming.lvl === lvl) {
      return head + '<span class="grip-sp"></span><input type="text" data-rename value="' + esc(name) + '" aria-label="Rename the ' + esc(what) + '" aria-describedby="rnHint"><span class="sr-only" id="rnHint">Enter to keep, Escape to cancel. Empty removes the heading, not its entries.</span></li>';
    }
    return head + grip(what, canDrag) +
      '<button type="button" class="ght" data-act="head-rename" aria-label="' + esc(toPlain(name)) + ', rename the ' + (lvl === 'g' ? 'group' : 'subgroup') + '" title="Rename">' + esc(toPlain(name)) + '</button>' +
      '<button type="button" class="b icon ghost hadd" data-act="head-add" aria-label="Add to the ' + esc(what) + '"' +
      (lvl === 'g' ? ' aria-haspopup="menu" aria-expanded="' + !!(addMenu && addMenu.first === it.id) + '"' : '') + ' title="' + (lvl === 'g' ? 'Add to this group' : 'Add an entry to this subgroup') + '">' + icon('plus') + '</button>' +
      eyeBtn(off, 'the ' + what).replace('data-act="eye"', 'data-act="eye" data-scope="run"') + '</li>';
  }
  // Sections whose groups print: not paragraphs, talks or publications, nor lists on one line or in columns.
  const groupable = (s) => !['text', 'talks'].includes(s.kind) && !s.inline && !s.columns;   // (publications' groups print since 2026-12-14.09)
  const selIndex = (s) => (sel && sel.t === 'item' && sel.sec === s.id ? s.items.findIndex((x) => x.id === sel.id) : -1);
  const idxOf = (s, id) => s.items.findIndex((x) => x.id === id);
  const mi = (act, ic, name, sub) => '<button type="button" role="menuitem" class="mi" data-act="' + act + '"><span class="sw">' + icon(ic) + '</span><span><b>' + name + '</b><small>' + esc(sub) + '</small></span></button>';
  function addMenuHtml(s) {
    const items = s.items, title = toPlain(secTitle(s));
    if (addMenu.from === 'g') {
      const it = items[idxOf(s, addMenu.first)], g = toPlain((it && it.group) || '');
      return '<div class="addmenu" role="menu" aria-label="Add to ' + esc(g) + '">' + mi('am-entry', 'entry', 'Entry', 'At the end of ' + g) + mi('am-sub', 'subgroup', 'Subgroup', 'An italic heading inside ' + g) + '</div>';
    }
    const si = selIndex(s), it = si >= 0 ? items[si] : null;
    const grp = toPlain((it ? it.group : items.length ? items[items.length - 1].group : '') || '');
    return '<div class="addmenu" role="menu" aria-label="Add to ' + esc(title) + '">' +
      mi('am-entry', 'entry', 'Entry', s.keepDate ? 'In its place by date, once it has one' : it ? 'After the selected entry' : 'At the top of ' + title) + '<div class="amsep" role="separator"></div>' +
      (s.kind === 'publications' && !s.byType && items.length > 1 ? mi('am-type', 'sort', 'Group by type', 'Headings for articles, chapters, books…' + (items.some((x) => x.group) ? ' in place of these' : '')) : '') +
      mi('am-group', 'group', 'Group', 'A bold heading with entries under it, e.g. ' + (s.kind === 'publications' ? 'Translations' : 'Degrees')) +
      mi('am-sub', 'subgroup', 'Subgroup', it ? 'An italic heading over the selected entry' + (grp ? ' in ' + grp : '') : grp ? 'An italic heading at the end of ' + grp : 'An italic heading over entries') + '</div>';
  }
  function namingRow() {
    const g = naming.lvl === 'g', label = g ? 'New group' : 'New subgroup' + (naming.group ? ' in ' + toPlain(naming.group) : '');
    const hint = naming.retag ? 'The selected entry and the ones after it' + (naming.group ? ' in ' + toPlain(naming.group) : '') + ' go under it.' : 'An empty entry is added under it to fill in.';
    return '<li class="newh' + (g ? '' : ' sub') + '" data-naming><label><span>' + esc(label) + '</span><input type="text" data-name-new placeholder="' + (g ? 'e.g. Degrees' : 'e.g. Summer schools') + '" aria-describedby="nmHint"></label>' +
      '<p class="hint" id="nmHint">' + esc(hint) + '</p><div class="acts end">' + btn('nm-cancel', 'Cancel', '', 'ghost') + btn('nm-save', g ? 'Add group' : 'Add subgroup', '', 'pri') + '</div></li>';
  }
  function isNew(n, s) { newIds.add(n.id); if (onNew) onNew(n.id); }
  // + Add in the bar: the sections an entry can go in, and adding one (a paragraph has room for one).
  const addable = () => S().filter((s) => s.kind !== 'text' || !s.items.length).map((s) => ({ id: s.id, title: toPlain(secTitle(s)), kind: s.kind, hidden: !!s.hidden }));
  function addTo(id) {
    const s = secById(id); if (!s) return;
    filter = ''; addMenu = null; naming = null;
    if (s.kind !== 'talks') { addEntryAt(s, 0, s.items[0]); return; }
    setSel({ t: 'add', sec: s.id }); render(); scrollToSec(s.id); focusInsp();
  }
  function addEntryAt(s, at, like) {
    const n = blankItem(s.kind, like);
    s.items.splice(at, 0, n);
    if (s.byType) { if (at) typeFromHead(s, n); else { placeByType(s, n); at = idxOf(s, n.id); } }
    change(); setSel({ t: 'item', sec: s.id, id: n.id }); cur = s.id; isNew(n, s);
    spyOff = true; render();
    { const y = list.scrollTop, el = list.querySelector('#ls-' + CSS.escape(s.id)); showRow(n.id);
      // (First in its section, and not in sight: the section comes to the top.)
      if (at === 0 && el && (list.scrollTop !== y || el.getBoundingClientRect().top < list.getBoundingClientRect().top)) scrollToSec(s.id); }
    requestAnimationFrame(() => { spyOff = false; });
    focusInsp();
  }
  function saveNaming(s) {
    const input = list.querySelector('[data-name-new]'), name = input ? input.value.trim() : '';
    if (!name) { if (input) input.focus(); announce('Type a name first.'); return; }
    const nm = naming; naming = null;
    if (nm.retag) {
      for (const it of s.items) if (nm.retag.includes(it.id)) it.subgroup = name;
      change('Added the subgroup ' + name); refocus = '#list [data-key="sh:' + nm.retag[0] + '"] .ght'; render(); return;
    }
    let at = s.items.length;
    if (nm.before && idxOf(s, nm.before) >= 0) at = idxOf(s, nm.before); else if (nm.after && idxOf(s, nm.after) >= 0) at = idxOf(s, nm.after) + 1;
    const n = blankItem(s.kind);
    if (nm.lvl === 'g') n.group = name; else { if (nm.group) n.group = nm.group; n.subgroup = name; }
    s.items.splice(at, 0, n); change((nm.lvl === 'g' ? 'Added the group ' : 'Added the subgroup ') + name);
    setSel({ t: 'item', sec: s.id, id: n.id }); cur = s.id; isNew(n, s); render(); showRow(n.id); focusInsp();
  }
  // quiet: left by clicking elsewhere, so focus goes where that click put it.
  function saveRename(s, input, quiet) {
    const r = renaming; renaming = null; if (!r || !s) return;
    const name = input.value.trim(), i = idxOf(s, r.first), k = r.lvl === 'g' ? 'group' : 'subgroup';
    if (i >= 0 && name !== (s.items[i][k] || '')) {
      const [a, b] = runAt(s.items, i, r.lvl);
      if (r.lvl === 'g') headRenamed(s, s.items[i].group, name);
      for (let j = a; j < b; j++) { if (name) s.items[j][k] = name; else delete s.items[j][k]; }
      change(name ? 'Renamed to ' + name : 'Removed the heading');
    }
    if (!quiet) refocus = '#list [data-key="' + (r.lvl === 'g' ? 'gh:' : 'sh:') + r.first + '"] .ght';
    render();
  }
  ws.addEventListener('focusout', (e) => {
    const t = e.target; if (!renaming || !t.matches('[data-rename]')) return;
    setTimeout(() => { if (renaming && t.isConnected) saveRename(secOf(t), t, true); }, 0);
  });
  // The Add menu closes on a press anywhere else (without redrawing, so that press still lands).
  document.addEventListener('pointerdown', (e) => {
    if (!addMenu || e.target.closest('.addmenu, [data-act="add-menu"], [data-act="head-add"]')) return;
    addMenu = null; ws.querySelectorAll('.amwrap').forEach((x) => x.remove());
    ws.querySelectorAll('[data-act="add-menu"], .gh [data-act="head-add"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  }, true);
  function menuKey(e) {
    const opts = [...e.target.closest('.addmenu').querySelectorAll('[role="menuitem"]')], i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); opts[e.key === 'Home' ? 0 : opts.length - 1].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault(); e.stopPropagation();
      const m = addMenu; addMenu = null;
      refocus = m && m.from === 'g' ? '#list [data-key="gh:' + m.first + '"] [data-act="head-add"]' : m ? '[data-key="lh-' + CSS.escape(m.sec) + '"] [data-act="add-menu"]' : null;
      render();
    }
  }

  // Scroll the list to a section's heading.
  function scrollToSec(id) {
    const el = list.querySelector('#ls-' + CSS.escape(id)); if (!el) return;
    list.scrollTop = el.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
  }
  // While scrolling, the sidebar marks the section at the top of the list.
  let spyOff = false;
  list.addEventListener('scroll', () => {
    if (spyOff) return;
    const top = list.getBoundingClientRect().top + 8;
    let at = null;
    for (const el of list.querySelectorAll('.lsec')) { if (el.getBoundingClientRect().top <= top) at = el.dataset.sec; else break; }
    if (!at) { const first = list.querySelector('.lsec'); at = first && first.dataset.sec; }
    // While the chosen entry is in view, its section stays the one marked.
    const chosen = sel && sel.sec && list.querySelector('.sum[aria-current="true"]');
    if (chosen) { const a = chosen.getBoundingClientRect(), l = list.getBoundingClientRect(); if (a.bottom > l.top && a.top < l.bottom) at = sel.sec; }
    if (!at || at === cur) return;
    cur = at;
    if (sel && sel.t === 'person') return;   // "Your details" stays the one marked
    for (const row of side.querySelectorAll('[data-list="sections"] > .nvrow')) {
      const on = row.dataset.sec === at; row.classList.toggle('on', on);
      const b = row.querySelector('[data-act="pick"]'); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
  }, { passive: true });

  /* ------------------------------------------------------------ inspector */
  // (Everything here is kept as it's typed, so the button says Done; the one form that waits for its own Add has an x.)
  const ihead = (kind, title, waits) => '<div class="ihead"><button type="button" class="b icon ghost back" data-act="back-main" aria-label="Back to the list">' + icon('back') + '</button>' +
    '<div class="ihwrap"><h2 class="ititle">' + esc(title) + '</h2><span class="ikind">' + esc(kind) + '</span></div>' +
    (waits ? '<button type="button" class="b icon ghost" data-act="deselect" aria-label="Close" title="Close (Esc)">' + icon('x') + '</button>'
      : '<button type="button" class="b pri idone" data-act="deselect" title="Done (Esc). Changes are saved as you type.">' + icon('check') + '<span>Done</span></button>') + '</div>';

  // An entry's: what it is until it has a title, then the title; the section under it.
  const NEW = { publications: 'New publication', list: 'New item', text: 'New paragraph' };
  function headParts(it, s, cv) {
    const h = headOf(it, s.kind, cv), none = h === '(empty)', isNewOne = newIds.has(it.id), sec = toPlain(s.title);
    return [none ? (isNewOne ? NEW[s.kind] || 'New entry' : 'Empty entry') : h, isNewOne && !none ? 'New in ' + sec : sec];
  }
  function setHead(it, s, cv) {
    const h = insp.querySelector('.ititle'), k = insp.querySelector('.ikind'), p = headParts(it, s, cv);
    if (h) h.textContent = p[0]; if (k) k.textContent = p[1];
  }
  function addForm(s, pre) {
    const d = drafts.get(draftKey(s.id, pre)) || { title: pre }, val = (k) => ' value="' + esc(d[k] || '') + '"';
    const fmts = FORMATS.map((f) => '<option value="' + f + '"' + (f && f === d.format ? ' selected' : '') + '>' + (f || '—') + '</option>').join('');
    return '<div class="iform" data-key="insp-add" data-sec="' + esc(s.id) + '" data-addform>' +
      '<label class="fld"><span>Talk: start typing to pick one you’ve given before</span><input type="text" data-a="title" list="vita-talks" autocomplete="off"' + val('title') + '></label>' +
      '<p class="hint" data-a-hint aria-live="polite"></p>' +
      '<div class="two"><label class="fld"><span>Date</span><input type="text" data-a="date"' + val('date') + ' placeholder="e.g. Mar 2027"></label>' +
      '<label class="fld"><span>Format</span><select data-a="format">' + fmts + '</select></label></div>' +
      '<label class="fld"><span>Event / place</span><input type="text" data-a="venue" list="vita-venues" autocomplete="off"' + val('venue') + '></label>' +
      '<label class="fld"><span>With (co-presenters)</span><input type="text" data-a="with"' + val('with') + '></label>' +
      '<label class="chk"><input type="checkbox" data-a="refereed"' + (d.refereed ? ' checked' : '') + '> Refereed</label>' +
      '<div class="acts end">' + btn('add-cancel', 'Cancel', '', 'ghost') + btn('add-save', 'Add presentation', '', 'pri') + '</div></div>';
  }
  const orderSeg = (s) => '<span class="seg" role="group" aria-label="Print talks">' +
    '<button type="button" data-act="order" data-order="date" aria-pressed="' + (s.order !== 'talk') + '">By date</button>' +
    '<button type="button" data-act="order" data-order="talk" aria-pressed="' + (s.order === 'talk') + '">By talk</button></span>';
  // A publications section's headings: by type (bytype.js), by hand, or none.
  function headsSetting(s, cv) {
    const m = headMode(s), opt = (k, l) => '<option value="' + k + '"' + (k === m ? ' selected' : '') + '>' + l + '</option>';
    const by = m === 'type' || m === 'refereed';
    return '<div class="fld"><label for="hd-' + esc(s.id) + '">Headings</label><select id="hd-' + esc(s.id) + '" data-s="byType" aria-describedby="hdh-' + esc(s.id) + '">' + opt('none', 'None') +
      (m === 'none' ? '' : opt('own', by ? 'As they are, not following the type' : 'Your own')) + opt('type', 'By type') + opt('refereed', 'By type, refereed articles apart') + '</select>' +
      '<p class="hint" id="hdh-' + esc(s.id) + '">' + (by ? 'An entry goes under its heading by its Type' + (m === 'refereed' ? ' and Refereed tick' : '') + '. In the list, click a heading to rename it, or drag it to change the order.'
        : m === 'own' ? 'By type would replace the headings you have. Undo brings them back.' : 'By type adds headings such as Journal articles and Book chapters.') +
      (cv.versions.length > 1 ? ' Headings are the same in every version.' : '') + '</p></div>';
  }
  function settingsForm(s) {
    const cv = getCv(), own = where && !isFirst(cv), firstName = () => cv.versions[0].name;
    const kinds = Object.entries(KINDS).map(([k, v]) => '<option value="' + k + '"' + (k === s.kind ? ' selected' : '') + '>' + v.label + '</option>').join('');
    return '<div class="iform" data-key="insp-set-' + esc(s.id) + '" data-sec="' + esc(s.id) + '">' +
      (own ? '<label class="fld"><span>Title in ' + esc(where) + '</span><input type="text" data-s="vtitle" value="' + esc(s.vtitle || '') + '" placeholder="' + esc(s.title) + '" aria-describedby="vt-' + esc(s.id) + '"></label>' +
        '<p class="hint" id="vt-' + esc(s.id) + '">Only this version. Left empty, it’s the same as in ' + esc(firstName()) + '.</p>' +
        '<label class="fld"><span>Title in ' + esc(firstName()) + ' and other versions</span><input type="text" data-s="title" value="' + esc(s.title) + '"></label>'
        : '<label class="fld"><span>Title</span><input type="text" data-s="title" value="' + esc(s.title) + '"></label>') +
      '<label class="fld"><span>Note under the title</span><input type="text" data-s="note" value="' + esc(s.note || '') + '"></label>' +
      '<div class="two"><label class="fld"><span>Kind</span><select data-s="kind"' + (s.kind === 'talks' ? ' disabled' : '') + '>' + kinds + '</select></label>' +
      (s.kind === 'entries' ? '<label class="fld"><span>Date column</span><select data-s="dateWidth"><option value="">Narrow</option><option value="60"' + (s.dateWidth === 60 ? ' selected' : '') + '>Wide, indented</option></select></label>' : '') + '</div>' +
      (s.kind === 'entries' || (s.kind === 'list' && (fieldsetOf(s) || guessFields(s.title) === 'course')) ? fieldsSetting(s) : '') + (s.kind === 'publications' && groupable(s) ? headsSetting(s, cv) : '') +
      '<label class="chk"><input type="checkbox" data-s="columns"' + (s.columns ? ' checked' : '') + '> Two columns</label>' +
      // (Its header has this too, except on a phone.)
      (s.kind === 'talks' ? '<div class="fld"><span>Print talks</span>' + orderSeg(s) + '</div>' : '') +
      // (Entries and publications can stay in date order: an entry moves to its place once its date is typed.)
      (s.kind === 'text' ? '' : '<div class="fld"><span>Order</span>' +
        (s.kind === 'entries' || s.kind === 'publications' ? '<label class="chk"><input type="checkbox" data-s="keepDate"' + (s.keepDate ? ' checked' : '') + '> Keep in date order, newest first</label>' : '') +
        (s.keepDate ? '<p class="hint">An entry moves to its place when its date is filled in. Untick to order them by hand.</p></div>'
          : '<div class="acts">' + btn('sort', s.kind === 'talks' ? 'Order talks by their latest presentation' : 'Sort newest first', 'sort') +
          '</div><p class="hint">Sorts once; drag the entries to change it after.</p></div>')) +
      (s.kind === 'list' ? '<div class="two"><label class="chk"><input type="checkbox" data-s="inline"' + (s.inline ? ' checked' : '') + '> On one line in the CV</label>' +
        '<label class="fld"><span>Between entries</span><select data-s="sep"' + (s.inline ? '' : ' disabled') + '><option value="; "' + (inlineSep(s) === '; ' ? ' selected' : '') + '>Semicolon (A; B)</option>' +
        '<option value=", "' + (inlineSep(s) === ', ' ? ' selected' : '') + '>Comma (A, B)</option></select></label></div>' : '') +
      // (In a version other than the first, leaving the section out is the usual wish, as for entries.)
      '<div class="acts sep">' + btn('sec-leave', (s.hidden ? 'Put it back in ' : 'Leave out of ') + esc(whereName()), s.hidden ? 'eye' : 'eyeOff') + (own ?
        btn('sec-del', 'Delete from all versions', 'trash', 'danger ghost') : btn('sec-del', 'Delete section', 'trash', 'danger ghost')) + '</div></div>';
  }
  let extrasOpen = false;
  insp.addEventListener('click', (e) => { const m = e.target.closest('.morebox > summary'); if (m) extrasOpen = !m.parentElement.open; });
  insp.addEventListener('input', (e) => { if (e.target.closest('.morebox')) extrasOpen = true; }, true);   // (doesn't fold up under your hands)
  function extras(x, kind, more = '') {
    const pub = kind === 'publications', set = x.hl === true || x.hl === false || (pub && (x.note || x.status));
    return foldBox(pub ? 'More details<span class="mwhat">DOI, note, status, highlighting</span>' : more ? 'Highlighting, or move to another talk' : 'Highlighting', set || extrasOpen, (pub ? field('doi', x.doi, null, kind) + field('note', x.note, null, kind) + field('status', x.status, null, kind) : '') + hlSelect(x) + more);
  }
  // Which versions an entry is in, each a toggle; shared text, so said once.
  function vchips(cv, x, isTalk) {
    if (!cv.versions || cv.versions.length < 2) return '';
    const id = 'vin-' + x.id;
    return '<div class="fld"><span id="' + id + '">In versions</span><div class="vchips" role="group" aria-labelledby="' + id + '">' +
      cv.versions.map((v) => { const on = isTalk ? talkIn(cv, v, x) : inVersion(cv, v, x.id);
        return '<button type="button" class="vchip" data-act="vin" data-vid="' + esc(v.id) + '" aria-pressed="' + on + '">' + icon(on ? 'check' : 'plus') + esc(v.name) + '</button>'; }).join('') +
      '</div><p class="hint">The text is shared: an edit here shows in every version.</p></div>';
  }
  // Show or hide it, always beside Delete (on a phone the details are the only place to do it from
  // the page). In a version other than the first, leaving out is the usual wish; deleting removes it everywhere.
  function delActs(cv, hidden, act, label) {
    if (!where || isFirst(cv)) return btn('leave-out', hidden ? 'Put it back in ' + esc(whereName()) : 'Leave out of ' + esc(whereName()), hidden ? 'eye' : 'eyeOff') +
      btn(act, label, 'trash', 'danger ghost');
    return btn('leave-out', hidden ? 'Put it back in ' + esc(where) : 'Leave out of ' + esc(where), hidden ? 'eye' : 'eyeOff') +
      btn(act, label + ' from all versions', 'trash', 'danger ghost');
  }
  // When it went on the CV, with a way to put it right (kept by history.js).
  function addedLine(x) {
    const t = addedText(x);
    if (dating === x.id) return '<div class="fld"><label for="addedOn">Went on your CV on</label><div class="mvrow"><input type="date" id="addedOn" data-added max="' + today() + '" value="' + esc(x.added || '') + '">' + btn('added-done', 'Done') + '</div></div>';
    return t ? '<p class="addedl"><span>' + esc(t) + '</span> ' + '<button type="button" class="linkish" data-act="added-edit" aria-label="Change the date it went on your CV">Change</button></p>' : '';
  }
  let address2 = false;   // (its box open, still empty)
  // Links: a name and an address each.
  function linkRows(p) {
    const rows = p.links || [];
    return '<fieldset class="fld plinks"><legend>Other links</legend>' + rows.map((l, i) => '<div class="plink"><input type="text" data-pl="label" data-i="' + i + '" value="' + esc(l.label || '') + '" list="plNames" placeholder="Name" aria-label="Link ' + (i + 1) + ': name">' +
      '<input type="text" data-pl="url" data-i="' + i + '" value="' + esc(l.url || '') + '" placeholder="Address" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="Link ' + (i + 1) + ': address">' +
      '<button type="button" class="b icon ghost" data-act="link-del" data-i="' + i + '" aria-label="Remove ' + esc(l.label || 'link ' + (i + 1)) + '">' + icon('x') + '</button></div>').join('') +
      '<datalist id="plNames">' + ['Google Scholar', 'PhilPapers', 'LinkedIn', 'GitHub', 'OSF', 'ResearchGate', 'Bluesky', 'Mastodon'].map((n) => '<option value="' + n + '">').join('') + '</datalist>' +
      '<div class="acts">' + btn('link-add', 'Add a link', 'plus', 'ghost') + '</div>' + (rows.length ? '<p class="hint">Printed by name, linked to the address.</p>' : '') + '</fieldset>';
  }
  function detailsOut(cv) {
    const out = notShown(cv.person, metrics(resolveStyle(cv.style)).name);
    for (const el of insp.querySelectorAll('[data-out]')) el.hidden = !out.includes(el.dataset.out);
  }
  function renderInsp(cv) {
    const r = resolve();
    if (sel && sel.t === 'person') {
      const p = cv.person, out = notShown(p, metrics(resolveStyle(cv.style)).name);
      // Filled in, but this version's style leaves it out: said, with a way to show it.
      const leftOut = (k) => '<p class="hint pout" data-out="' + k + '"' + (out.includes(k) ? '' : ' hidden') + '>The style leaves this out of ' + esc(whereName()) + '. <button type="button" class="linkish" data-act="show-detail" data-k="' + k + '">Show it</button></p>';
      return ihead('Your details', p.name) + '<div class="iform" data-key="insp-person">' +
        '<label class="fld"><span>Name</span><input type="text" data-p="name" value="' + esc(p.name) + '"></label>' +
        '<label class="fld"><span>Pronouns</span><input type="text" data-p="pronouns" value="' + esc(p.pronouns || '') + '" placeholder="Optional; printed after your name"></label>' + leftOut('pronouns') +
        '<label class="fld"><span>Name in author lists (bolded)</span><input type="text" data-p="citeName" value="' + esc(p.citeName) + '" placeholder="' + esc(citeForm(p.name) || 'Last, F.M.') + '" aria-describedby="h-cite"><span class="hint" id="h-cite">As “Last, F.M.” or “First Last”: found in full or by initials. Empty: no name is bolded.</span></label>' +
        '<label class="fld"><span>Address (one line each)</span><textarea data-p="address" rows="5">' + esc(p.address.join('\n')) + '</textarea></label>' + leftOut('address') +
        ((p.address2 || []).length || address2 ? '<label class="fld"><span>Second address or affiliation</span><textarea data-p="address2" rows="4">' + esc((p.address2 || []).join('\n')) + '</textarea></label>'
          : '<div class="acts">' + btn('addr2', 'Add a second address', 'plus', 'ghost') + '</div>') +
        '<label class="fld"><span>E-mail</span><input type="email" data-p="email" value="' + esc(p.email) + '"></label>' + leftOut('email') +
        '<label class="fld"><span>Phone</span><input type="tel" data-p="phone" value="' + esc(p.phone || '') + '" autocomplete="off" aria-describedby="h-phone"><span class="hint" id="h-phone">If you publish your CV online, it shows there too.</span></label>' + leftOut('phone') +
        '<label class="fld"><span>Website</span><input type="text" data-p="website" value="' + esc(p.website) + '"></label>' + leftOut('website') + linkRows(p) + leftOut('links') +
        '<div class="fld"><label for="pOrcid">ORCID iD</label><div class="mvrow"><input type="text" id="pOrcid" data-p="orcid" value="' + esc(p.orcid || '') + '" placeholder="0000-0000-0000-0000" aria-describedby="pOrcidHint">' +
        (p.orcid ? btn('orcid-check', 'Check now') : btn('orcid-find', 'Find mine')) + '</div>' +
        '<p class="hint" id="pOrcidHint" aria-live="polite">' + (p.orcid ? 'Vita checks ORCID once a day for publications to add or update; you choose what goes in.' : 'With it, Vita checks ORCID once a day for new publications and updates to yours.') + '</p></div>' + leftOut('orcid') + '</div>';
    }
    const s = r.s;
    if (sel && s && sel.t === 'add') return ihead(toPlain(s.title), 'Add a presentation', true) + addForm(s, sel.title);
    if (sel && s && sel.t === 'settings') return ihead('Section settings', toPlain(secTitle(s))) + settingsForm(s);
    if (r.item) {
      const it = r.item;
      // Entries in a section of posts, degrees, courses and so on: in parts, or one line that can be split.
      const itemFields = (it, s) => {
        if (s.kind === 'publications') return pubFields(it, cv);
        const set = fieldsetOf(s);
        if (set && (it.parts || (!String(it.text || '').trim() && !String(it.date || '').trim()))) return partsForm(it, set, s);
        return KINDS[s.kind].fields.map((f) => field(f, it[f], null, s.kind)).join('') +
          (set ? '<div class="acts">' + btn('parts-split', 'Split into fields', 'sliders', 'ghost') + '</div><p class="hint">' + esc(FIELDSETS[set].label.replace(/^./, (c) => c.toUpperCase())) + (s.kind === 'list' ? ', and the terms' : ', and dates from and to') + ', each in its own field. Check what lands where.</p>' : '');
      };
      // In: the group (and subgroup) it's under; choosing another moves it there.
      const pl = places(s.items), here = (it.group || '') + '\u0001' + (it.subgroup || '');
      const plName = (p) => (p.group ? toPlain(p.group) : 'No group') + (p.subgroup ? ' › ' + toPlain(p.subgroup) : '');
      const groupFields = !groupable(s) ? '' : '<label class="fld"><span>In</span><select data-f="in" aria-describedby="h-in">' +
        '<option value="\u0001"' + (here === '\u0001' ? ' selected' : '') + '>' + (pl.length ? 'No group' : 'No group yet') + '</option>' +
        pl.map((p) => { const v = p.group + '\u0001' + p.subgroup; return '<option value="' + esc(v) + '"' + (v === here ? ' selected' : '') + '>' + esc(plName(p)) + '</option>'; }).join('') +
        '</select><span class="hint" id="h-in">' + (pl.length ? 'Choose another to move the entry there. Add, rename or move groups in the list.' : 'Groups are headings over entries, such as Degrees: Add above the list makes one.') + '</span></label>';
      const pub = s.kind === 'publications', isNewOne = newIds.has(it.id);
      return ihead(...headParts(it, s, cv).reverse()) +
        '<div class="iform" data-key="insp-' + it.id + '" data-sec="' + esc(s.id) + '" data-item="' + it.id + '">' +
        (pub && isNewOne ? pasteBox() : '') + itemFields(it, s) + (pub ? '' : groupFields) + extras(it, s.kind, pub ? groupFields + (isNewOne ? '' : pasteBox()) : '') + vchips(cv, it) + addedLine(it) +
        '<div class="acts sep">' + btn('dup', 'Duplicate', 'copy', 'ghost') + delActs(cv, !!it.hidden, 'del', 'Delete') + '</div></div>';
    }
    if (r.talk && sel.t === 'talk') {
      const t = r.talk;
      const others = s.items.filter((x) => x !== t).map((x) => '<option value="' + x.id + '">' + esc(short(toPlain(x.title), 70)) + '</option>').join('');
      return ihead('Talk', toPlain(t.title)) + '<div class="iform" data-key="insp-' + t.id + '" data-sec="' + esc(s.id) + '" data-talk="' + t.id + '">' +
        '<label class="fld"><span>Talk title</span><textarea data-t="title" rows="2">' + esc(t.title) + '</textarea></label>' +
        '<p class="hint">Given ' + t.events.length + ' time' + (t.events.length === 1 ? '' : 's') + '.' + (s.order === 'talk' ? ' Its presentations are listed under it.' : ' A new title shows on all of them.') + '</p>' +
        '<div class="acts">' + btn('add-ev', 'Add a presentation', 'plus') + '</div>' + vchips(cv, t, true) +
        '<div class="fld"><label for="merge-' + t.id + '">Merge into another talk</label><div class="mvrow"><select id="merge-' + t.id + '" data-merge><option value="">Choose a talk…</option>' + others + '</select>' + btn('merge', 'Merge') + '</div></div>' +
        '<div class="acts sep">' + delActs(cv, t.events.length > 0 && t.events.every((e) => e.hidden), 'talk-del', 'Delete talk') + '</div></div>';
    }
    if (r.ev) {
      const ev = r.ev, talk = r.talk;
      const fmts = FORMATS.map((f) => '<option value="' + f + '"' + ((ev.format || '') === f ? ' selected' : '') + '>' + (f || '—') + '</option>').join('');
      return ihead('Presentation', toPlain(talk.title)) + '<div class="iform" data-key="insp-' + ev.id + '" data-sec="' + esc(s.id) + '" data-talk="' + talk.id + '" data-ev="' + ev.id + '">' +
        '<p class="addedl"><span>' + (talk.events.length > 1 ? 'One of ' + talk.events.length + ' presentations of this talk.' : 'The only presentation of this talk so far.') + '</span> <button type="button" class="linkish" data-act="to-talk">Edit the talk</button></p>' +
        '<div class="two"><label class="fld"><span>Date</span><input type="text" data-e="date" value="' + esc(ev.date) + '" placeholder="e.g. Mar 2027"></label>' +
        '<label class="fld"><span>Format</span><select data-e="format">' + fmts + '</select></label></div>' +
        '<label class="fld"><span>Event / place</span><textarea data-e="venue" rows="3">' + esc(ev.venue) + '</textarea></label>' +
        '<label class="fld"><span>With (co-presenters)</span><input type="text" data-e="with" value="' + esc(ev.with || '') + '"></label>' +
        '<label class="fld"><span>Title given here, if different</span><input type="text" data-e="title" value="' + esc(ev.title || '') + '"></label>' +
        '<label class="chk"><input type="checkbox" data-e="refereed"' + (ev.refereed ? ' checked' : '') + '> Refereed</label>' + extras(ev, 'talks',
          '<div class="fld"><label for="mv-' + ev.id + '">Belongs to the talk (pick another and press Move)</label><div class="mvrow"><input type="text" id="mv-' + ev.id + '" data-ev-move list="vita-talks" value="' + esc(talk.title) + '">' + btn('ev-move', 'Move') + '</div></div>') + vchips(cv, ev) + addedLine(ev) +
        '<div class="acts sep">' + delActs(cv, !!ev.hidden, 'ev-del', 'Delete') + '</div></div>';
    }
    return '<div class="iempty inone" data-key="insp-none">' + icon('pencil') + (ws.dataset.view === 'both' ? '<p>Select an entry, here or on the page, to edit it.</p>' : '<p>Select an entry to edit it.</p><p class="muted">In Page view, click any line of the CV.</p>') + '</div>';
  }

  function datalists(cv) {
    const talks = new Map(), venues = new Map();
    for (const s of cv.sections) if (s.kind === 'talks') for (const t of s.items) {
      const evs = t.events || [];
      const last = sortNewestFirst(evs)[0];
      talks.set(t.title, evs.length + ' given' + (last ? ', last ' + last.date : ''));
      for (const e of evs) if (e.venue) venues.set(e.venue, (venues.get(e.venue) || 0) + 1);
    }
    return '<datalist id="vita-talks">' + [...talks].map(([v, l]) => '<option value="' + esc(v) + '" label="' + esc(l) + '"></option>').join('') + '</datalist>' +
      '<datalist id="vita-venues">' + [...venues].sort((a, b) => b[1] - a[1]).map(([v]) => '<option value="' + esc(v) + '"></option>').join('') + '</datalist>';
  }

  /* ------------------------------------------------------------ focus across redraws */
  // Same control in the same row (or form) if it is still there, else that row,
  // else its section in the sidebar.
  function focusPlan() {
    const a = document.activeElement;
    if (!a || a === ws || !ws.contains(a)) return null;
    const hostSel = (h) => h.dataset.key ? '[data-key="' + CSS.escape(h.dataset.key) + '"]' : h.dataset.ev ? '[data-ev="' + h.dataset.ev + '"]' : '[data-sec="' + CSS.escape(h.dataset.sec) + '"]';
    const hosts = [];
    for (let h = a.closest('[data-ev],[data-key],[data-sec]'); h; h = h.parentElement && h.parentElement.closest('[data-ev],[data-key],[data-sec]')) hosts.push(h);
    const sels = [];
    if (a.id) sels.push('#' + CSS.escape(a.id));
    else if (hosts[0]) {
      const attrs = Object.keys(a.dataset).map((k) => '[data-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + (a.dataset[k] ? '="' + CSS.escape(a.dataset[k]) + '"' : '') + ']').join('');
      if (attrs) sels.push(hostSel(hosts[0]) + ' ' + attrs);
    }
    for (const h of hosts) sels.push(hostSel(h) + ' :is([data-act="select"], [data-act="pick"])');
    if (cur) sels.push('#side [data-key="' + CSS.escape(cur) + '"] [data-act="pick"]');
    const sel = /^(text|search|email|textarea)$/.test(a.type || '') ? [a.selectionStart, a.selectionEnd] : null;
    return { sels, sel };
  }
  function restoreFocus(plan) {
    if (!plan) return;
    for (const q of plan.sels) {
      const el = ws.querySelector(q);
      if (el && el.getClientRects().length) { el.focus({ preventScroll: true }); if (plan.sel && el.setSelectionRange) try { el.setSelectionRange(...plan.sel); } catch (e) { /* not text */ } return; }
    }
  }

  function render() {
    { const cv = getCv(); where = cv && cv.versions && cv.versions.length > 1 ? currentVersion(cv).name : null; }
    const cv = getCv();
    if (!cv) { side.innerHTML = list.innerHTML = insp.innerHTML = ''; return; }
    clearTimeout(listTimer);
    const plan = refocus ? null : focusPlan();
    const f = filter.toLowerCase();
    const ys = [side.scrollTop, list.scrollTop, insp.scrollTop];
    if (!ws.dataset.pane) ws.dataset.pane = 'main';
    const listHtml = renderList(cv, f); // picks the current section first
    side.innerHTML = renderSide(cv, f);
    list.innerHTML = listHtml;
    insp.innerHTML = renderInsp(cv) + datalists(cv);
    ws.classList.toggle('has-sel', !!sel); fitSheet();
    [side.scrollTop, list.scrollTop, insp.scrollTop] = ys;
    if (refocus) { const el = ws.querySelector(refocus); refocus = null; if (el) el.focus(); }
    else restoreFocus(plan);
  }
  // In Both, the details open as tall as the main fields need, leaving some of the list in sight. A height
  // the user dragged to is kept; a new entry gets at least the room it needs, until it's dragged (main.js).
  let sized = null;
  function fitSheet() {
    const id = sel ? sel.t + (sel.id || sel.sec || '') : null, form = sel && ws.dataset.view === 'both' && insp.querySelector('.iform');
    if (id !== sized) { sized = id; ws.classList.toggle('is-new', !!sel && (sel.t === 'add' || newIds.has(sel.id))); }
    if (!form || !form.offsetHeight) return;
    const more = form.querySelector(':scope > .morebox > summary'), top = insp.getBoundingClientRect().top - insp.scrollTop;
    const need = (more ? more.getBoundingClientRect().bottom + 14 : form.getBoundingClientRect().bottom) - top;
    ws.style.setProperty('--sheetauto', Math.round(Math.max(240, Math.min(ws.clientHeight - 230, need))) + 'px');
  }
  // While typing in the inspector, redraw the list and sidebar only (focus stays put).
  function renderSoon() {
    clearTimeout(listTimer);
    listTimer = setTimeout(() => {
      const cv = getCv(), f = filter.toLowerCase(), y = list.scrollTop, ys = side.scrollTop;
      list.innerHTML = renderList(cv, f); list.scrollTop = y;
      if (!side.contains(document.activeElement)) { side.innerHTML = renderSide(cv, f); side.scrollTop = ys; }
    }, 200);
  }
  function focusInsp() {
    // (The first one on screen, not in a closed fold.)
    const seen = (q) => [...insp.querySelectorAll(q)].find((x) => x.getClientRects().length && !x.closest('details:not([open])'));
    const el = seen('.iform input:not([type=checkbox]), .iform textarea') || seen('.iform select');
    if (el) el.focus({ preventScroll: true });
  }
  function showRow(id) {
    const row = list.querySelector('[data-id="' + id + '"]');
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  /* ------------------------------------------------------------ lookups */
  const secOf = (el) => { const d = el.closest('[data-sec]'); return d && secById(d.dataset.sec); };
  const itemOf = (el, s) => { const d = el.closest('[data-item]'); return d && s && s.items.find((i) => i.id === d.dataset.item); };
  const talkOf = (el, s) => { const d = el.closest('[data-talk]'); return d && s && s.items.find((t) => t.id === d.dataset.talk); };
  const eventOf = (el, t) => { const d = el.closest('[data-ev]'); return d && t && t.events.find((e) => e.id === d.dataset.ev); };
  const findTalk = (s, title) => s.items.find((t) => t.title.trim().toLowerCase() === String(title).trim().toLowerCase());

  /* ------------------------------------------------------------ typing */
  // A citation pasted into a new publication's box fills it in at once.
  ws.addEventListener('paste', (e) => {
    if (!e.target.matches('[data-paste]')) return;
    // (A reference copied over several lines goes in as one.)
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (text) { e.preventDefault(); e.target.setRangeText(text.replace(/\s+/g, ' ').trim(), e.target.selectionStart, e.target.selectionEnd, 'end'); }
    setTimeout(() => { const b = insp.querySelector('[data-act="paste-fill"]'); if (b) b.click(); }, 0);
  });
  ws.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.target.matches('[data-paste]')) { e.preventDefault(); insp.querySelector('[data-act="paste-fill"]').click(); }
  });
  // Bold, italic and bullets in a box of text: the buttons over it, ⌘B and ⌘I, and Enter in a list.
  const put = (t, from, to, x, a, b = a) => { t.setRangeText(x, from, to); t.setSelectionRange(a, b); t.dispatchEvent(new Event('input', { bubbles: true })); };
  function wrapSel(t, m) {
    let a = t.selectionStart, b = t.selectionEnd; const v = t.value;
    if (a === b) { while (a > 0 && /[\p{L}\p{N}’'-]/u.test(v[a - 1])) a--; while (b < v.length && /[\p{L}\p{N}’'-]/u.test(v[b])) b++; }   // (the word it's in)
    while (a < b && /\s/.test(v[a])) a++; while (b > a && /\s/.test(v[b - 1])) b--;
    // Already so: the stars around it (or at its ends) go. (Three together are bold and italic.)
    const n = m.length, runL = /\**$/.exec(v.slice(0, a))[0].length, runR = /^\**/.exec(v.slice(b))[0].length, has = (k) => (n === 2 ? k >= 2 : k % 2 === 1);
    if (a < b && has(runL) && has(runR)) return put(t, a - n, b + n, v.slice(a, b), a - n, b - n);
    const s = v.slice(a, b), inL = /^\**/.exec(s)[0].length, inR = /\**$/.exec(s)[0].length;
    if (s.length > 2 * n && has(inL) && has(inR)) return put(t, a, b, s.slice(n, -n), a, b - 2 * n);
    put(t, a, b, m + s + m, a + n, b + n);
  }
  const POINT = /^[ \t]*[-•][ \t]+/;
  function bulletSel(t) {
    const v = t.value, a = t.selectionStart, b = t.selectionEnd, from = v.lastIndexOf('\n', a - 1) + 1; let to = v.indexOf('\n', b); if (to < 0) to = v.length;
    const line = v.slice(from, to);
    // At the end of a line of text: a new bullet under it.
    if (a === b && line.trim() && !POINT.test(line) && a === to) return put(t, a, a, '\n- ', a + 3);
    const ls = line.split('\n'), off = ls.every((l) => !l.trim() || POINT.test(l)) && line.trim();
    const x = ls.map((l) => (off ? l.replace(POINT, '') : POINT.test(l) || (!l.trim() && ls.length > 1) ? l : '- ' + l)).join('\n');
    put(t, from, to, x, a === b ? Math.max(from, a + x.length - line.length) : from, from + x.length - (a === b ? to - b : 0));
  }
  const mdBox = (t) => t.matches && t.matches('textarea[data-f="text"], textarea[data-pt="points"]');
  ws.addEventListener('mousedown', (e) => { if (e.target.closest('[data-md]')) e.preventDefault(); });   // (the box keeps its selection)
  ws.addEventListener('click', (e) => {
    const m = e.target.closest('[data-md]'); if (!m) return;
    const t = insp.querySelector('#' + m.dataset.for); if (!t) return;
    t.focus(); if (m.dataset.md === 'ul') bulletSel(t); else wrapSel(t, m.dataset.md === 'b' ? '**' : '*');
  });
  ws.addEventListener('keydown', (e) => {
    const t = e.target; if (!mdBox(t) || e.isComposing) return;
    const k = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (k === 'b' || k === 'i')) { e.preventDefault(); wrapSel(t, k === 'b' ? '**' : '*'); return; }
    // Enter in a bullet starts the next; in an empty one, it ends the list.
    if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || t.selectionStart !== t.selectionEnd || t.dataset.pt) return;
    const a = t.selectionStart, from = t.value.lastIndexOf('\n', a - 1) + 1, l = t.value.slice(from, a), m = POINT.exec(l) || (/^[ \t]*[-•]$/.test(l) && [l]); if (!m) return;
    e.preventDefault();
    if (l === m[0]) put(t, from, a, '', from); else put(t, a, a, '\n' + m[0], a + 1 + m[0].length);
  });
  ws.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'filter') {
      const was = filter.trim(); filter = t.value;
      if (!was && filter.trim()) findFrom = list.scrollTop;
      if (filter.trim()) cur = null;   // (the first section with a match)
      spyOff = true; render();
      // Finding starts at the first match; clearing goes back to where the list was, or to what was picked.
      if (filter.trim()) list.scrollTop = 0;
      else if (was) { list.scrollTop = findFrom || 0; if (sel && sel.id) showRow(sel.id); findFrom = null; }
      requestAnimationFrame(() => { spyOff = false; });
      // Say how many are found once the typing pauses.
      clearTimeout(findTimer);
      findTimer = setTimeout(() => {
        if (!filter.trim()) { announce('Showing every entry'); return; }
        const n = list.querySelectorAll('.sum').length;
        announce(n ? n + (n === 1 ? ' entry' : ' entries') + ' found' : 'No entries found');
      }, 700);
      return;
    }
    // A new section's kind follows its name ("Publications", "Invited Talks") until it's chosen by hand.
    if (t.matches('[data-newsec-name]')) {
      delete t.dataset.auto;
      const k = side.querySelector('[data-newsec-kind]');
      if (k && !k.dataset.chosen) { k.value = typeOfName(t.value, knownKind(t.value)); side.querySelector('[data-newsec-hint]').textContent = typeHint(k.value); }
      return;
    }
    const cv = getCv();
    if (t.dataset.p) {
      if (t.dataset.p === 'orcid') {
        const v = cleanOrcid(t.value), had = !!cv.person.orcid;
        if (v) cv.person.orcid = v; else delete cv.person.orcid;
        if (v || !t.value.trim() || had) { change('typing'); renderSoon(); }
        // The button and hint follow what's typed now, not when the form opened.
        const b = insp.querySelector('[data-act="orcid-find"], [data-act="orcid-check"]');
        if (b && (b.dataset.act === 'orcid-check') !== !!v) b.outerHTML = v ? btn('orcid-check', 'Check now') : btn('orcid-find', 'Find mine');
        const hint = insp.querySelector('#pOrcidHint');
        if (hint) hint.textContent = v ? 'Vita checks ORCID once a day for publications to add or update; you choose what goes in.'
          : t.value.trim() ? 'Not a whole ORCID iD yet: 16 digits in fours, the last may be X.' : 'With it, Vita checks ORCID once a day for new publications and updates to yours.';
        return;
      }
      const k = t.dataset.p, v = k.startsWith('address') ? t.value.split('\n').map((x) => x.trim()).filter(Boolean) : t.value;
      // The name in author lists follows the name, until it's written some other way.
      if (k === 'name' && (cv.person.citeName || '') === citeForm(cv.person.name)) {
        cv.person.citeName = citeForm(v); const c = insp.querySelector('[data-p="citeName"]'); if (c) c.value = cv.person.citeName;
      }
      if (['pronouns', 'phone', 'address2'].includes(k) && !v.length) delete cv.person[k]; else cv.person[k] = v;
      detailsOut(cv); change('typing'); return;
    }
    if (t.dataset.pl) { cv.person.links[+t.dataset.i][t.dataset.pl] = t.value.trim(); detailsOut(cv); change('typing'); return; }
    const s = secOf(t); if (!s) return;
    if (t.dataset.a) { if (t.dataset.a === 'title') addHint(t, s); keepDraft(t.closest('[data-addform]')); return; }
    if (t.matches('[data-ev-move], [data-newsec-name]')) return;
    if (t.dataset.s) {
      if (t.dataset.s === 'title') s.title = t.value;
      else if (t.dataset.s === 'vtitle') { if (t.value.trim()) s.vtitle = t.value; else delete s.vtitle; }
      else if (t.dataset.s === 'note') { if (t.value) s.note = t.value; else delete s.note; }
      else return;
      change('typing'); renderSoon(); return;
    }
    if (t.dataset.t === 'title') { talkOf(t, s).title = t.value; change('typing'); renderSoon(); return; }
    if (t.dataset.e && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
      const ev = eventOf(t, talkOf(t, s));
      if (t.value) ev[t.dataset.e] = t.value; else if (t.dataset.e !== 'date' && t.dataset.e !== 'venue') delete ev[t.dataset.e]; else ev[t.dataset.e] = '';
      change('typing'); renderSoon(); return;
    }
    if (t.dataset.pt && t.type !== 'checkbox') {
      const it = itemOf(t, s); if (!it) return;
      it.parts = it.parts || {};
      if (t.value.trim()) it.parts[t.dataset.pt] = t.value; else delete it.parts[t.dataset.pt];
      applyParts(it, s); partsPreview(it, s, cv); change('typing'); renderSoon(); return;
    }
    const it = itemOf(t, s); if (!it || !t.dataset.f || t.tagName === 'SELECT') return;
    const v = t.value, k = t.dataset.f;
    if (t.type === 'checkbox') return;
    if (v === '' && ['group', 'subgroup', 'doi', 'note', 'status', 'journal', 'editors', 'book', 'pages', 'publisher'].includes(k)) delete it[k]; else it[k] = v;
    const pv = t.closest('.fld') && t.closest('.fld').querySelector('[data-prev]');
    if (pv) { pv.hidden = !hasMd(v); pv.lastElementChild.innerHTML = hasMd(v) ? mdPreview(v) : ''; }
    const wc = k === 'text' && t.closest('.fld').querySelector('[data-words]'); if (wc) wc.textContent = words(v);
    if (s.kind === 'publications' && (k === 'status' || k === 'year')) it.statusAt = thisYM();
    setHead(it, s, cv);
    change('typing'); renderSoon();
  });

  function partsPreview(it, s, cv) {
    const pv = insp.querySelector('[data-ptprev]'); if (pv) pv.innerHTML = (it.date ? esc(it.date) + ' · ' : '') + (mdPreview(it.text || '') || '…');
    setHead(it, s, cv);
  }
  function addHint(input, s) {
    const form = input.closest('[data-addform]');
    const hint = form.querySelector('[data-a-hint]');
    const v = input.value.trim();
    const t = v && findTalk(s, v);
    if (!v) hint.textContent = '';
    else if (t) {
      hint.textContent = 'Adds a presentation of “' + toPlain(t.title) + '” (given ' + t.events.length + ' time' + (t.events.length === 1 ? '' : 's') + ').';
      const last = sortNewestFirst(t.events)[0];
      const w = form.querySelector('[data-a="with"]');
      if (last && last.with && !w.value) w.value = last.with;
    } else hint.textContent = 'A new talk.';
  }

  /* ------------------------------------------------------------ selects and checkboxes */
  ws.addEventListener('change', (e) => {
    if (e.target.matches('[data-newsec-kind]')) {
      e.target.dataset.chosen = '1';
      side.querySelector('[data-newsec-hint]').textContent = typeHint(e.target.value);
      // No name typed yet: the usual one for that kind, to keep or change.
      const n = side.querySelector('[data-newsec-name]'), name = SECTION_TYPES.find(([k]) => k === e.target.value)[2];
      if (!n.value.trim() || n.dataset.auto) { n.value = name; n.dataset.auto = '1'; }
      return;
    }
    // Date ranges typed with a hyphen get a dash once the field is left.
    if ((e.target.dataset.f === 'date' || e.target.dataset.e === 'date') && dashDate(e.target.value) !== e.target.value) {
      e.target.value = dashDate(e.target.value); e.target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const t = e.target; const s = secOf(t); if (!s) return;
    // A year or status that takes a publication out of (or into) Work in progress.
    if (s.byType && (t.dataset.f === 'year' || t.dataset.f === 'status')) {
      const it = itemOf(t, s), under = it && placeByStage(s, it);
      if (under) { change('Moved under ' + toPlain(under)); render(); showRow(it.id); }
    }
    if (t.matches('[data-added]')) { const r = resolve(), x = r.item || r.ev; if (x && x.added !== t.value && setAdded(x, t.value, today())) change(); return; }   // (no redraw: the date may be half typed)
    if (t.dataset.f === 'in') {
      const it = itemOf(t, s); if (!it) return;
      const [g, sg] = t.value.split('\u0001'); moveTo(s.items, it.id, g, sg);
      change('Moved to ' + ([g, sg].filter(Boolean).map(toPlain).join(' › ') || 'no group')); refocus = '#insp [data-f="in"]'; render(); showRow(it.id); return;
    }
    if (t.dataset.s === 'byType') {
      setHeads(s, t.value); change({ none: 'Took the headings off', own: 'Headings stay as they are', type: 'Grouped by type', refereed: 'Grouped by type' }[t.value]);
      refocus = '#insp [data-s="byType"]'; render(); return;
    }
    if (t.dataset.s === 'kind') { convertKind(s, t.value); change(); render(); return; }
    if (t.dataset.s === 'dateWidth') { if (t.value) s.dateWidth = 60; else delete s.dateWidth; change(); return; }
    // A publication's type, refereed, student co-authors.
    if (t.dataset.f === 'type') {
      const it = itemOf(t, s); if (!it) return;
      const was = it.type;
      if (t.value) it.type = t.value; else delete it.type;
      if (inBook(it) && !it.book && it.journal) { it.book = it.journal; delete it.journal; }   // (the "journal" was the book)
      if (!inBook(it) && !isBook(it) && !isWork(it) && !it.journal && it.book) { it.journal = it.book; delete it.book; }
      // (A patent, dataset or report: the journal's place is who put it out; and back.)
      if (isWork(it) && it.journal && !it.publisher) { it.publisher = it.journal; delete it.journal; }
      if (!inBook(it) && !isBook(it) && !isWork(it) && was && isWork({ type: was }) && it.publisher && !it.journal) { it.journal = it.publisher; delete it.publisher; }
      const under = placeByType(s, it), l = PUB_TYPES.find(([k]) => k === (it.type || ''))[1];
      change(under ? 'Moved under ' + toPlain(under) : l); refocus = '#insp [data-f="type"]'; render(); if (under) showRow(it.id); return;
    }
    if (t.dataset.f === 'refereed') {
      const it = itemOf(t, s); if (!it) return;
      if (t.checked) it.refereed = true; else delete it.refereed;
      const under = s.byType && s.byType.mode === 'refereed' ? placeByType(s, it) : null;
      change((t.checked ? 'Refereed' : 'Not refereed') + (under ? ', moved under ' + toPlain(under) : ''));
      if (under) { refocus = '#insp [data-f="refereed"]'; render(); showRow(it.id); } else renderSoon();
      return;
    }
    if (t.dataset.mark) {
      const it = itemOf(t, s); if (!it) return;
      const m = authorMatches(it.authors)[+t.dataset.mark]; if (!m) return;
      // (The marks go right after the initials, in the order MARKS has them.)
      const c = t.dataset.c, now = m[3] || '', at = m.index + m[0].length - now.length, name = it.authors.slice(0, at).trimEnd();
      const next = MARKS.map(([x]) => x).filter((x) => (x === c ? t.checked : now.includes(x))).join('');
      it.authors = name + next + it.authors.slice(name.length, at) + it.authors.slice(at + now.length); marksOpen.add(it.id);
      const a = insp.querySelector('[data-f="authors"]'); if (a) a.value = it.authors;
      change(m[1] + ': ' + (t.checked ? '' : 'not ') + MARKS.find(([x]) => x === c)[1]); return;
    }
    // A star typed after a name: equal contribution's mark (a star is for refereed, and makes italics).
    if (t.dataset.f === 'authors' && s.kind === 'publications') {
      const it = itemOf(t, s), v = it && String(it.authors || '').replace(/((?:\p{Lu}\.[\s-]?)+)\\?\*(?!\*)(?=\s*(?:[,&]|and\b|$))/gu, '$1‡');
      if (it && v !== it.authors) { it.authors = v; change('* after a name is now ‡, for equal contribution'); refocus = null; render(); return; }
    }
    if (t.dataset.s === 'fields') { s.fields = t.value; change(t.value === 'none' ? 'Entries as one line' : 'Entries in fields'); refocus = '#insp [data-s="fields"]'; render(); return; }
    if (t.dataset.pt === 'now') {
      const it = itemOf(t, s); if (!it) return;
      it.parts = it.parts || {};
      if (t.checked) it.parts.now = true; else delete it.parts.now;
      applyParts(it, s); change(); refocus = '#insp [data-pt="now"]';
      if (s.keepDate) s.items = sortInGroups(s.items);
      render(); showRow(it.id); return;
    }
    // A start or end date changed, in a section kept in date order: the entry moves to its place.
    if ((t.dataset.pt === 'from' || t.dataset.pt === 'to') && s.keepDate) {
      const it = itemOf(t, s), was = s.items.map((x) => x.id).join();
      s.items = sortInGroups(s.items);
      if (it && s.items.map((x) => x.id).join() !== was) { change(); render(); showRow(it.id); announce('Moved to its place by date'); }
      return;
    }
    if (t.dataset.s === 'columns') { if (t.checked) s.columns = 2; else delete s.columns; change(); return; }
    if (t.dataset.s === 'keepDate') {
      if (t.checked) { s.keepDate = true; s.items = sortInGroups(s.items); } else delete s.keepDate;
      change(t.checked ? 'Kept in date order' : 'Ordered by hand'); refocus = '#insp [data-s="keepDate"]'; render(); return;
    }
    // A date filled in, in a section kept in date order: the entry moves to its place.
    if ((t.dataset.f === 'date' || t.dataset.f === 'year') && s.keepDate) {
      const it = itemOf(t, s), was = s.items.map((x) => x.id).join();
      s.items = sortInGroups(s.items);
      if (it && s.items.map((x) => x.id).join() !== was) { change(); render(); showRow(it.id); announce('Moved to its place by date'); }
    }
    if (t.dataset.s === 'inline') { if (t.checked) { s.inline = true; delete s.columns; } else { delete s.inline; delete s.sep; } change(); render(); return; }
    if (t.dataset.s === 'sep') { s.sep = t.value; change(); return; }
    if (t.dataset.e === 'refereed' || t.dataset.e === 'format') {
      const ev = eventOf(t, talkOf(t, s));
      if (t.dataset.e === 'refereed') ev.refereed = t.checked; else if (t.value) ev.format = t.value; else delete ev.format;
      change(); render(); return;
    }
    if (t.dataset.f === 'hl') {
      const target = t.closest('[data-ev]') ? eventOf(t, talkOf(t, s)) : itemOf(t, s);
      if (t.value === 'on') target.hl = true; else if (t.value === 'off') target.hl = false; else delete target.hl;
      change(); render(); return;
    }
  });

  /* ------------------------------------------------------------ clicks */
  function toggleHidden(r) {
    if (r.ev) { if (r.ev.hidden) delete r.ev.hidden; else r.ev.hidden = true; return !!r.ev.hidden; }
    if (r.talk) {
      const hide = !(r.talk.events.length && r.talk.events.every((x) => x.hidden));
      for (const ev of r.talk.events) { if (hide) ev.hidden = true; else delete ev.hidden; }
      return hide;
    }
    if (r.item) { if (r.item.hidden) delete r.item.hidden; else r.item.hidden = true; return !!r.item.hidden; }
    return false;
  }
  const selFromRow = (b, s) => {
    const evEl = b.closest('[data-ev]'), talkEl = b.closest('[data-talk]'), itEl = b.closest('[data-item]');
    if (evEl) return { t: 'event', sec: s.id, id: evEl.dataset.ev };
    if (talkEl) return { t: 'talk', sec: s.id, id: talkEl.dataset.talk };
    if (itEl) return { t: 'item', sec: s.id, id: itEl.dataset.item };
    return null;
  };

  ws.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !ws.contains(b)) return;
    const cv = getCv(); const act = b.dataset.act;
    switch (act) {
      case 'person': setSel({ t: 'person' }); render(); focusInsp(); return;
      case 'orcid-check': orcid.check(b); return;
      case 'paste-look': {
        const box = insp.querySelector('[data-paste]'), hint = insp.querySelector('#h-paste'), it = resolve().item; if (!box || !it) return;
        hint.textContent = 'Asking Crossref…'; box.focus();
        crossrefFind(box.value).then((m) => {
          if (resolve().item !== it) return;
          if (!m) { hint.textContent = 'Crossref doesn’t have it either. Fill in the fields below.'; return; }
          const go = insp.querySelector('[data-act="paste-fill"]'); go.found = splitVenue(toRef({ doi: m.doi, title: m.title, year: m.year }, m)); go.click();
        }).catch(() => { if (hint.isConnected) hint.textContent = 'Couldn’t reach Crossref. Try again in a moment.'; });
        return;
      }
      case 'my-name': details('[data-p="' + (getCv().person.name ? 'citeName' : 'name') + '"]'); return;
      case 'paste-fill': {
        const r = resolve(), it = r.item, hint = insp.querySelector('#h-paste'); if (!it) return;
        const text = insp.querySelector('[data-paste]').value.trim();
        if (!text) { hint.textContent = 'Paste a reference or a DOI first.'; insp.querySelector('[data-paste]').focus(); return; }
        const doiM = /10\.\d{4,}\/[^\s\]\)>"]+/.exec(text), doi = doiM ? doiM[0].replace(/[.,;]+$/, '') : '';
        const found = b.found; b.found = null;
        const ref = found || parseRef(text) || (doi ? parseRef(text.replace(/\s*(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)10\.\S+\s*$/i, '')) : null) || {}, filled = [];
        if (doi && !ref.doi) ref.doi = doi;
        // Stars after two names or more: equal contribution. (After one, there's no telling: left out, and said.)
        const stars = found || !ref.authors ? 0 : keepMarks({ ...ref }, text, { '∗': '‡' });
        const kept = found || !ref.authors ? 0 : keepMarks(ref, text, { '#': '#', '‡': '‡', '†': '†', ...(stars > 1 ? { '∗': '‡' } : {}) });
        // Copied as plain text, with no italics: "Title. Journal, 12(3), 1–20" -> title, journal, volume and pages.
        if (ref.title && !ref.venue) {
          const m = /^(.+?[.?!])\s+([^.]+?),\s*(\d+.*?)\.?$/.exec(ref.title);
          if (m) { ref.title = m[1].replace(/\.$/, ''); ref.journal = m[2].trim(); ref.venue = m[3].trim(); }
        }
        Object.assign(ref, splitVenue(ref)); if (String(it.venue || '').trim()) delete ref.journal;
        // A book or chapter: its type, then the fields that type has.
        if (ref.type && !it.type && !it.journal && !String(it.venue || '').trim()) { it.type = ref.type; filled.push('type'); placeByType(r.s, it); }
        for (const k of ['authors', 'year', 'title', 'journal', 'venue', 'doi', 'note', 'status', ...(ref.type && it.type === ref.type ? ['editors', 'book', 'pages', 'publisher'] : [])]) if (ref[k] && !String(it[k] || '').trim()) { it[k] = ref[k]; filled.push(LABELS[k].split(' (')[0].toLowerCase()); }
        const viaDoi = () => crossrefWork(normDoi(it.doi)).then((m) => {
          const cr = splitVenue(toRef({ doi: it.doi, title: '', year: '' }, m)), more = [];
          if (String(it.venue || '').trim()) delete cr.journal;   // (a venue already there may have the journal in it)
          for (const k of ['authors', 'year', 'title', 'journal', 'venue']) if (cr[k] && !String(it[k] || '').trim()) { it[k] = cr[k]; more.push(LABELS[k].toLowerCase()); }
          if (more.length) { change('Filled ' + more.join(', ') + ' from Crossref'); render(); }
        }).catch(() => {});
        if (!filled.length && !doi) {
          hint.innerHTML = 'Couldn’t read that as a reference. ' + (text.length > 25 ? '<button type="button" class="linkish" data-act="paste-look">Look it up on Crossref</button>, or paste just the DOI.' : 'Paste the whole of it, or just the DOI.'); return;
        }
        if (filled.length) placeByStage(r.s, it);
        const marks = !found && /\p{L}\.?,?\s?(?:\\?\*|#|‡)(?=[,\s&])/u.test(text.split(/\(?(?:19|20)\d\d/)[0]) && ref.authors && !/[*#‡]/.test(ref.authors);
        if (filled.length) { change('Filled ' + filled.join(', ') + (found ? ' from Crossref' : ' from the citation') + (!it.year && !it.doi ? '. No year in it' : '') + (marks ? '. Marks after names (*) were left out' : kept && stars > 1 ? '. Names with * are marked ‡, equal contribution' : '')); refocus = '#insp [data-f="title"]'; render(); }
        if (it.doi && ['authors', 'year', 'title', 'venue'].some((k) => !String(it[k] || '').trim())) { insp.querySelector('#h-paste') && (insp.querySelector('#h-paste').textContent = 'Asking Crossref for the rest…'); viaDoi(); }
        else if (!filled.length) hint.textContent = 'Nothing to fill: those fields aren’t empty.';
        return;
      }
      case 'doi-fill': {
        const r = resolve(), it = r.item, hint = insp.querySelector('#h-doi'); if (!it) return;
        const doi = normDoi(it.doi);
        if (!doi) { hint.textContent = 'Type or paste the DOI first.'; insp.querySelector('#f-doi').focus(); return; }
        hint.textContent = 'Asking Crossref…';
        crossrefWork(doi).then((m) => {
          const ref = splitVenue(toRef({ doi, title: '', year: '' }, m)), filled = [];
          if (String(it.venue || '').trim()) delete ref.journal;
          // A chapter, paper in proceedings or book (and no venue typed yet): its type and fields.
          const kind = /chapter|book-part|reference-entry/.test(m.type) ? 'chapter' : m.type === 'proceedings-article' ? 'conference'
            : /^(book|monograph)$/.test(m.type) ? 'book' : m.type === 'edited-book' ? 'edited' : '';
          if (kind && (!it.type || it.type === kind) && !String(it.venue || '').trim() && !it.journal) {
            if (!it.type) { it.type = kind; filled.push('type'); placeByType(r.s, it); }
            const eds = (m.editors || []).map((x) => (x.given ? x.given.split(/\s+/).map((w) => w[0] + '.').join(' ') + ' ' : '') + x.family);
            const got = { editors: eds.length > 2 ? eds.slice(0, -1).join(', ') + ', & ' + eds[eds.length - 1] : eds.join(' & '), book: inBook(it) ? m.container : '', pages: String(m.page || '').replace(/(\d)\s*[-–—]\s*(\d)/g, '$1–$2'), publisher: m.publisher };
            for (const k of inBook(it) ? ['editors', 'book', 'pages', 'publisher'] : ['publisher']) if (got[k] && !String(it[k] || '').trim()) { it[k] = got[k]; filled.push(LABELS[k].toLowerCase()); }
            if (isBook(it) && m.editors && m.editors.length && !(m.authors || []).length && !String(it.authors || '').trim()) ref.authors = authorList(m.editors);
          }
          for (const k of inBook(it) || isBook(it) || isWork(it) ? ['authors', 'year', 'title'] : ['authors', 'year', 'title', 'journal', 'venue']) if (ref[k] && !String(it[k] || '').trim()) { it[k] = ref[k]; filled.push(LABELS[k].split(' (')[0].toLowerCase()); }
          it.doi = doi;
          if (!filled.length) { hint.textContent = 'Nothing to fill: those fields aren’t empty. (Crossref has: ' + toPlain(ref.venue || ref.title) + '.)'; return; }
          change('Filled ' + filled.join(', ') + ' from the DOI'); refocus = '#insp [data-act="doi-fill"]'; render();
        }).catch(() => { hint.textContent = 'Crossref doesn’t know that DOI.'; });
        return;
      }
      case 'addr2': address2 = true; refocus = '#insp [data-p="address2"]'; render(); return;
      case 'link-add': (cv.person.links = cv.person.links || []).push({ label: '', url: '' }); refocus = '#insp [data-pl="label"][data-i="' + (cv.person.links.length - 1) + '"]'; change(); render(); return;
      case 'link-del': {
        const l = cv.person.links.splice(+b.dataset.i, 1)[0]; if (!cv.person.links.length) delete cv.person.links;
        change(l.url || l.label ? 'Removed the link' + (l.label ? ' ' + l.label : '') : ''); refocus = '#insp [data-act="link-add"]'; render(); return;
      }
      case 'show-detail': {
        const k = b.dataset.k, on = metrics(resolveStyle(cv.style)).name.contact;
        cv.style = k === 'address' || k === 'pronouns' ? setStyleValue(cv.style, 'header.' + k, true)
          : setStyleValue(cv.style, 'header.contact', CONTACT.map(([c]) => c).every((c) => c === k || on.includes(c)) ? CONTACT.map(([c]) => c) : [...on, k]);
        change((k === 'links' ? 'Links' : k === 'pronouns' ? 'Pronouns' : k === 'address' ? 'Address' : Object.fromEntries(CONTACT)[k]) + ' shown on the CV'); refocus = k === 'links' ? '#insp [data-act="link-add"]' : '#insp [data-p="' + k + '"]'; render(); return;
      }
      case 'orcid-find': {
        if (cv.person.orcid) { orcid.check(b); return; }
        const hint = insp.querySelector('#pOrcidHint'); hint.textContent = 'Looking in Crossref for the iD on your DOIs…';
        orcid.find().then((id) => {
          if (!id) { hint.textContent = 'Not found on your DOIs. Copy it from orcid.org (it looks like 0000-0002-1825-0097).'; insp.querySelector('#pOrcid').focus(); return; }
          cv.person.orcid = id; change('ORCID iD ' + id + ' added'); refocus = '#insp [data-act="orcid-check"]'; render();
          insp.querySelector('#pOrcidHint').textContent = 'Found ' + id + ' on your DOIs. If it isn’t yours, change it.';
        });
        return;
      }
      case 'show-all': for (const s of cv.sections) delete s.hidden; change('Every section shown'); render(); return;
      case 'sec-add': newSec = true; render(); { const el = side.querySelector('[data-newsec-name]'); if (el) el.focus(); } return;
      case 'sec-add-cancel': newSec = false; refocus = '[data-act="sec-add"]'; render(); return;
      case 'sec-add-save': {
        const input = side.querySelector('[data-newsec-name]'); const title = input.value.trim();
        if (!title) { input.focus(); announce('Type a name for the section first.'); return; }
        let id = slug(title) || 'section'; while (cv.sections.some((x) => x.id === id)) id += '-2';
        const type = SECTION_TYPES.find(([k]) => k === side.querySelector('[data-newsec-kind]').value) || SECTION_TYPES.find(([k]) => k === 'entries'), kind = type[3];
        // (Its fields are kept only when the name wouldn't give them.)
        const own = type[4] && type[4] !== (guessFields(title) || 'none') && !(kind === 'list' && guessFields(title) !== 'course') ? { fields: type[4] } : {};
        cv.sections.push({ id, title, kind, items: [], ...own, ...(kind === 'talks' ? { order: 'date' } : {}), ...(kind === 'entries' || kind === 'publications' ? { keepDate: true } : {}) });
        newSec = false; setSel(null); cur = id; change('Added “' + title + '”');
        refocus = '#side [data-key="' + id + '"] [data-act="pick"]'; render();
        // (The new, empty section is at the end of the list: brought into view.)
        requestAnimationFrame(() => { const h = list.querySelector('[data-key="lh-' + CSS.escape(id) + '"]'); if (h) h.scrollIntoView({ block: 'start' }); });
        return;
      }
      case 'import-cv': document.getElementById('open').click(); return;
      case 'back-side': ws.dataset.pane = 'side'; render(); return;
      case 'back-main': ws.dataset.pane = 'main'; render(); return;
      case 'deselect': {
        const was = sel; setSel(null);
        refocus = was && was.id ? '#list [data-id="' + was.id + '"] [data-act="select"]' : null; render(); return;
      }
    }
    const s = secOf(b); if (!s) return;
    if (act === 'pick') {
      cur = s.id; if (folded.delete(s.id)) keepFolded();
      if (sel && sel.t === 'person') setSel(null);
      ws.dataset.pane = 'main'; render();
      spyOff = true; scrollToSec(s.id); requestAnimationFrame(() => { spyOff = false; });
      return;
    }
    if (act === 'eye') {
      // A section's header: the whole section. A group or subgroup heading: every entry under it.
      if (b.dataset.scope === 'sec') {
        if (s.hidden) delete s.hidden; else s.hidden = true;
        refocus = '#list [data-key="lh-' + CSS.escape(s.id) + '"] .eye'; change(); render(); return;
      }
      if (b.dataset.scope === 'run') {
        const li = b.closest('[data-head]'), [a, e2] = runAt(s.items, idxOf(s, li.dataset.first), li.dataset.head), run = s.items.slice(a, e2);
        const hide = !run.every((x) => x.hidden);
        for (const it of run) if (hide !== !!it.hidden) toggleHidden({ item: it });
        refocus = '#list [data-key="' + CSS.escape(li.dataset.key) + '"] .eye'; change(); render(); return;
      }
      const r = side.contains(b) ? null : resolve(selFromRow(b, s));
      if (r) toggleHidden(r); else if (s.hidden) delete s.hidden; else s.hidden = true;
      const host = b.closest('[data-ev], [data-key]');
      refocus = host ? (side.contains(b) ? '#side ' : '#list ') + (host.dataset.ev ? '[data-ev="' + host.dataset.ev + '"]' : '[data-key="' + CSS.escape(host.dataset.key) + '"]') + ' .eye' : null;
      change(); render(); return;
    }
    if (act === 'vin') {
      const v = cv.versions.find((x) => x.id === b.dataset.vid), on = b.getAttribute('aria-pressed') !== 'true';
      const r = resolve();
      if (r.ev) setIn(cv, v, r.ev.id, on);
      else if (r.talk) for (const e of r.talk.events) setIn(cv, v, e.id, on);
      else if (r.item) setIn(cv, v, r.item.id, on);
      refocus = '#insp [data-act="vin"][data-vid="' + CSS.escape(v.id) + '"]';
      change((on ? 'Put in ' : 'Left out of ') + v.name); render(); return;
    }
    switch (act) {
      case 'select': { setSel(selFromRow(b, s)); render(); if (sel && sel.id) showRow(sel.id); focusInsp(); return; }   // (Enter too: straight to the fields; Esc goes back)
      // Fold a section, or with ⌥ (Alt) every section: all folded unless all already are.
      case 'fold': {
        if (e.altKey) { const all = cv.sections.every((x) => folded.has(x.id)); for (const x of cv.sections) { if (all) folded.delete(x.id); else folded.add(x.id); } }
        else if (folded.has(s.id)) folded.delete(s.id); else folded.add(s.id);
        keepFolded(); refocus = '#list [data-key="lh-' + CSS.escape(s.id) + '"] [data-act="fold"]'; render();
        announce(e.altKey ? (folded.size ? 'Every section folded' : 'Every section open') : (folded.has(s.id) ? 'Folded ' : 'Opened ') + toPlain(secTitle(s)));
        return;
      }
      case 'expand': { const id = b.closest('[data-talk]').dataset.talk; if (expanded.has(id)) expanded.delete(id); else expanded.add(id); render(); return; }
      case 'settings': setSel(sel && sel.t === 'settings' && sel.sec === s.id ? null : { t: 'settings', sec: s.id }); render(); return;
      case 'add': addEntryAt(s, 0, s.items[0]); return;
      // The Add menu, and what it adds: an entry, or a group or subgroup named in place.
      case 'add-menu':
        addMenu = addMenu && addMenu.sec === s.id && addMenu.from === 'sec' ? null : { sec: s.id, from: 'sec' }; naming = null;
        refocus = addMenu ? '.addmenu [role="menuitem"]' : '[data-key="lh-' + CSS.escape(s.id) + '"] [data-act="add-menu"]'; render(); return;
      case 'head-add': {
        const li = b.closest('[data-head]'), first = li.dataset.first, i = idxOf(s, first);
        if (li.dataset.head === 's') { const [, e2] = runAt(s.items, i, 's'); addEntryAt(s, e2, s.items[e2 - 1]); return; }
        addMenu = addMenu && addMenu.first === first ? null : { sec: s.id, from: 'g', first }; naming = null;
        refocus = addMenu ? '.addmenu [role="menuitem"]' : '#list [data-key="gh:' + first + '"] [data-act="head-add"]'; render(); return;
      }
      case 'am-entry': {
        const m = addMenu; addMenu = null;
        if (m && m.from === 'g') { const [, e2] = runAt(s.items, idxOf(s, m.first), 'g'); addEntryAt(s, e2, s.items[e2 - 1]); return; }
        const si = selIndex(s);
        if (si >= 0) addEntryAt(s, si + 1, s.items[si]); else addEntryAt(s, 0, s.items[0]);
        return;
      }
      case 'am-type': addMenu = null; setHeads(s, 'type'); change('Grouped by type'); setSel({ t: 'settings', sec: s.id }); refocus = '#insp [data-s="byType"]'; render(); scrollToSec(s.id); return;
      case 'am-group': {
        addMenu = null; const si = selIndex(s); let before = null;
        if (si >= 0) { const [, e2] = runAt(s.items, si, 'g'); before = s.items[e2] ? s.items[e2].id : null; }
        naming = { sec: s.id, lvl: 'g', before }; refocus = '[data-name-new]'; render(); return;
      }
      case 'am-sub': {
        const m = addMenu; addMenu = null;
        if (m && m.from === 'g') {
          const i = idxOf(s, m.first), [, e2] = runAt(s.items, i, 'g');
          naming = { sec: s.id, lvl: 's', group: s.items[i].group || '', after: s.items[e2 - 1].id };
        } else {
          const si = selIndex(s);
          if (si >= 0) { const [, e2] = runAt(s.items, si, 's'); naming = { sec: s.id, lvl: 's', group: s.items[si].group || '', before: s.items[si].id, retag: s.items.slice(si, e2).map((x) => x.id) }; }
          else { const last = s.items[s.items.length - 1]; naming = { sec: s.id, lvl: 's', group: last ? last.group || '' : '' }; }
        }
        refocus = '[data-name-new]'; render(); return;
      }
      case 'nm-cancel': naming = null; refocus = '[data-key="lh-' + CSS.escape(s.id) + '"] [data-act="add-menu"]'; render(); return;
      case 'nm-save': saveNaming(s); return;
      case 'head-rename': {
        const li = b.closest('[data-head]'); renaming = { sec: s.id, lvl: li.dataset.head, first: li.dataset.first };
        refocus = '[data-rename]'; render(); { const el = list.querySelector('[data-rename]'); if (el) el.select(); } return;
      }
      case 'add-open': setSel({ t: 'add', sec: s.id, title: b.dataset.pre || '' }); render(); { const el = insp.querySelector('[data-a="title"]'); if (el) el.focus(); } return;
      case 'add-ev': {
        const t = talkOf(b, s); setSel({ t: 'add', sec: s.id, title: t.title }); render();
        const f = insp.querySelector('[data-addform]'); addHint(f.querySelector('[data-a="title"]'), s); f.querySelector('[data-a="date"]').focus(); return;
      }
      case 'to-talk': setSel({ t: 'talk', sec: s.id, id: talkOf(b, s).id }); render(); focusInsp(); return;
      case 'add-cancel': drafts.delete(draftKey(s.id, sel && sel.title)); setSel(null); refocus = '[data-key="lh-' + CSS.escape(s.id) + '"] [data-act="add-open"]'; render(); return;
      case 'add-save': {
        const f = b.closest('[data-addform]');
        const v = (k) => f.querySelector('[data-a="' + k + '"]');
        const title = v('title').value.trim();
        const hint = f.querySelector('[data-a-hint]');
        if (!title) { v('title').focus(); hint.textContent = 'Enter the talk’s title first.'; return; }
        if (!v('date').value.trim()) { v('date').focus(); hint.textContent = 'Add the date it was given (e.g. Mar 2027).'; return; }
        let t = findTalk(s, title);
        if (!t) { t = { id: newId('t'), title, events: [] }; s.items.unshift(t); }
        const ev = { id: newId('e'), date: v('date').value.trim(), venue: v('venue').value.trim(), refereed: v('refereed').checked, added: today() };
        if (v('format').value) ev.format = v('format').value;
        if (v('with').value.trim()) ev.with = v('with').value.trim();
        t.events.push(ev); drafts.delete(draftKey(s.id, sel && sel.title));
        change('Added to “' + toPlain(t.title) + '”');
        if (onNew) onNew(ev.id); if (onAdded) onAdded(ev.id, short(toPlain(t.title), 50), true);
        setSel({ t: 'event', sec: s.id, id: ev.id }); render(); showRow(ev.id); focusInsp(); return;
      }
      case 'sec-leave': {
        if (s.hidden) delete s.hidden; else s.hidden = true;
        refocus = '#insp [data-act="sec-leave"]';
        change((s.hidden ? 'Left “' + toPlain(s.title) + '” out of ' : 'Put “' + toPlain(s.title) + '” back in ') + whereName()); render(); return;
      }
      case 'leave-out': {
        const r = resolve(); if (!r) return;
        const out = toggleHidden(r);
        refocus = '#insp [data-act="leave-out"]';
        change((out ? 'Left out of ' : 'Put back in ') + whereName()); render(); return;
      }
      case 'parts-split': {
        const it = itemOf(b, s); if (!it || !splitEntry(it, s)) return;
        change('Split into fields: check what landed where'); refocus = '#insp [data-pt]'; render(); return;
      }
      case 'parts-off': {
        const it = itemOf(b, s); if (!it) return;
        delete it.parts; change('One line'); refocus = '#insp [data-f="text"]'; render(); return;
      }
      case 'parts-split-all': {
        let n = 0;
        for (const it of s.items) if (!it.parts && String(it.text || '').trim() && splitEntry(it, s)) n++;
        change(n + (n === 1 ? ' entry' : ' entries') + ' split into fields: check them'); refocus = '#insp [data-s="fields"]'; render(); return;
      }
      case 'added-edit': dating = (resolve().item || resolve().ev || {}).id; refocus = '#addedOn'; render(); return;
      case 'added-done': dating = null; refocus = '#insp [data-act="added-edit"]'; render(); return;
      case 'dup': {
        const it = itemOf(b, s); const { about, via, ...rest } = it; const c = { ...JSON.parse(JSON.stringify(rest)), id: newId(), added: today() };
        s.items.splice(s.items.indexOf(it) + 1, 0, c); change('Duplicated');
        setSel({ t: 'item', sec: s.id, id: c.id }); render(); showRow(c.id); focusInsp(); return;
      }
      case 'del': {
        const it = itemOf(b, s); const i = s.items.indexOf(it); s.items.splice(i, 1); sel = null; setSel(null); change('Deleted an entry');
        const next = s.items[Math.min(i, s.items.length - 1)]; refocus = next ? '#list [data-id="' + next.id + '"] [data-act="select"]' : '[data-key="lh-' + CSS.escape(s.id) + '"] [data-act^="add"]';
        render(); return;
      }
      case 'sort':
        if (s.kind === 'talks') s.items.sort((a, c) => lastKey(c) - lastKey(a)); else s.items = sortInGroups(s.items);
        refocus = '#insp [data-act="sort"]'; change('Sorted'); render(); return;
      case 'order': s.order = b.dataset.order; change(); render(); return;
      case 'merge': {
        const sel2 = b.closest('.mvrow').querySelector('[data-merge]');
        const from = talkOf(b, s), into = s.items.find((x) => x.id === sel2.value);
        if (!into) { sel2.focus(); announce('Choose the talk to merge into first.'); return; }
        const n = from.events.length;   // (no "Are you sure?": the toast's Undo puts it back)
        for (const ev of from.events) { if (!ev.title && from.title !== into.title) ev.title = from.title; into.events.push(ev); }
        s.items.splice(s.items.indexOf(from), 1); expanded.add(into.id);
        change('Merged ' + n + ' presentation' + (n === 1 ? '' : 's') + ' into “' + toPlain(into.title) + '”'); setSel({ t: 'talk', sec: s.id, id: into.id }); render(); showRow(into.id); return;
      }
      case 'ev-move': {
        const input = b.closest('.mvrow').querySelector('[data-ev-move]');
        const from = talkOf(b, s), ev = eventOf(b, from);
        const name = input.value.trim(); if (!name || name === from.title) { input.focus(); announce('Type or pick another talk first.'); return; }
        let into = findTalk(s, name);
        if (!into) {
          into = { id: newId('t'), title: name, events: [] };
          s.items.splice(s.items.indexOf(from), 0, into);
        }
        from.events.splice(from.events.indexOf(ev), 1);
        if (ev.title === into.title) delete ev.title;
        into.events.push(ev);
        if (!from.events.length) s.items.splice(s.items.indexOf(from), 1);
        change('Moved to “' + toPlain(into.title) + '”'); setSel({ t: 'event', sec: s.id, id: ev.id }); render(); showRow(ev.id); return;
      }
      case 'ev-del': {
        const t = talkOf(b, s); const ev = eventOf(b, t); t.events.splice(t.events.indexOf(ev), 1);
        if (!t.events.length) s.items.splice(s.items.indexOf(t), 1);
        sel = null; setSel(null); change('Deleted a presentation');
        refocus = s.order === 'talk' && t.events.length ? '#list [data-talk="' + t.id + '"] > .line [data-act="select"]' : '#list [data-key="lh-' + CSS.escape(s.id) + '"] [data-act="add-open"]'; render(); return;
      }
      case 'talk-del': {
        const t = talkOf(b, s);
        const n = t.events.length;
        s.items.splice(s.items.indexOf(t), 1); sel = null; setSel(null); change('Deleted “' + toPlain(t.title) + '”' + (n ? ' (' + n + ' presentation' + (n === 1 ? '' : 's') + ')' : '')); render(); return;
      }
      case 'sec-del': {
        const n = countOf(s);
        cv.sections.splice(cv.sections.indexOf(s), 1); sel = null; setSel(null); cur = null; change('Deleted the section “' + toPlain(s.title) + '” (' + n + ' entr' + (n === 1 ? 'y' : 'ies') + ')'); render(); return;
      }
    }
  });

  ws.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t.closest('.addmenu')) { menuKey(e); return; }
    if (t.matches('[data-rename]')) {
      if (e.key === 'Enter') { e.preventDefault(); saveRename(secOf(t), t); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const r = renaming; renaming = null; refocus = r ? '#list [data-key="' + (r.lvl === 'g' ? 'gh:' : 'sh:') + r.first + '"] .ght' : null; render(); }
      return;
    }
    if (t.matches('[data-name-new]')) {
      if (e.key === 'Enter') { e.preventDefault(); saveNaming(secOf(t)); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const s = secOf(t); naming = null; refocus = s ? '[data-key="lh-' + CSS.escape(s.id) + '"] [data-act="add-menu"]' : null; render(); }
      return;
    }
    if (e.key === 'Escape') {
      if (t.matches('[data-newsec-name]')) { newSec = false; refocus = '[data-act="sec-add"]'; render(); e.stopPropagation(); return; }
      if (insp.contains(t) && sel) { e.stopPropagation(); insp.querySelector('[data-act="deselect"]')?.click(); }
      return;
    }
    if (e.key !== 'Enter') return;
    if (t.matches('[data-addform] input')) { e.preventDefault(); insp.querySelector('[data-act="add-save"]').click(); }
    else if (t.matches('[data-ev-move]')) { e.preventDefault(); t.closest('.mvrow').querySelector('[data-act="ev-move"]').click(); }
    else if (t.matches('[data-newsec-name]')) { e.preventDefault(); side.querySelector('[data-act="sec-add-save"]').click(); }
  });

  /* ------------------------------------------------------------ moving: drag handles and arrow keys */
  function listArray(key) {
    if (key === 'sections') return S();
    const s = secById(key.split(':')[1]);
    return s ? s.items : null;
  }
  function moveIn(key, from, to, li) {
    const arr = listArray(key); if (!arr || to < 0 || to >= arr.length || from === to) return false;
    arr.splice(to, 0, arr.splice(from, 1)[0]);
    const name = li.querySelector('.t, .m');
    announce('Moved ' + (name ? name.textContent : 'it') + ' to position ' + (to + 1) + ' of ' + arr.length);
    change(); refocus = (side.contains(li) ? '#side ' : '#list ') + '[data-key="' + CSS.escape(li.dataset.key) + '"] .grip'; render();
    return true;
  }
  const rowsOf = (ul) => [...ul.children].filter((x) => x.dataset.key);
  // The row a grip moves: a section header's grip moves its whole section.
  const rowOfGrip = (h) => (h.parentElement.classList.contains('lhead') ? h.closest('.lsec') : h.closest('[data-key]'));

  ws.addEventListener('keydown', (e) => {
    const h = e.target.closest('[data-drag]'); if (!h) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const li = rowOfGrip(h), ul = li.parentElement;
    if (ul.dataset.list.startsWith('items:')) { stepInList(ul, li, e.key === 'ArrowUp' ? -1 : 1); return; }
    const sibs = rowsOf(ul), i = sibs.indexOf(li);
    moveIn(ul.dataset.list, i, i + (e.key === 'ArrowUp' ? -1 : 1), li);
  });
  // Entries and headings move within their section's groups (see groups.js).
  function stepInList(ul, li, dir) {
    const s = secById(ul.dataset.sec); if (!s) return;
    if (li.dataset.head) {
      if (!stepRun(s.items, li.dataset.first, li.dataset.head, dir)) { announce(dir < 0 ? 'Already first' : 'Already last'); return; }
      announce('Moved the ' + (li.dataset.head === 'g' ? 'group ' : 'subgroup ') + li.querySelector('.ght').textContent + (dir < 0 ? ' up' : ' down'));
    } else {
      const r = stepItem(s.items, idxOf(s, li.dataset.item), dir); if (!r) return;
      if (r.into) announce('Moved into ' + ([r.into.group, r.into.subgroup].filter(Boolean).map(toPlain).join(' › ') || 'no group'));
      else { const m = li.querySelector('.m'); announce('Moved ' + (m ? m.textContent : 'it') + ' to position ' + (r.to + 1) + ' of ' + s.items.length); }
    }
    change(); refocus = '#list [data-key="' + CSS.escape(li.dataset.key) + '"] .grip'; render();
  }
  function dropInList(ul, li, sibs, to) {
    const s = secById(ul.dataset.sec); if (!s) return;
    // The rows that move: an entry's own, or a heading's and everything under it.
    const i0 = sibs.indexOf(li); let i1 = i0 + 1;
    if (li.dataset.head) while (i1 < sibs.length && !(sibs[i1].dataset.head && (sibs[i1].dataset.head === 'g' || li.dataset.head === 's'))) i1++;
    if (to >= i0 && to <= i1) return;   // (dropped where it was)
    const desc = (r) => (!r ? null : r.dataset.head ? { head: r.dataset.head, first: r.dataset.first } : { item: r.dataset.item });
    const ids = sibs.slice(i0, i1).filter((r) => r.dataset.item).map((r) => r.dataset.item);
    if (!drop(s.items, ids, li.dataset.head || 'item', to > 0 ? desc(sibs[to - 1]) : null, to < sibs.length ? desc(sibs[to]) : null)) return;
    const it = s.items.find((x) => x.id === ids[0]), where = it ? [it.group, it.subgroup].filter(Boolean).map(toPlain).join(' › ') : '';
    announce('Moved' + (where ? ', in ' + where : ''));
    change(); refocus = '#list [data-key="' + CSS.escape(li.dataset.key) + '"] .grip'; render();
  }

  ws.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-drag]'); if (!h || e.button > 0) return;
    e.preventDefault();
    drag(h, rowOfGrip(h), e);
  });

  // A section in the sidebar, or an entry or talk in the list, can be grabbed by holding it as well
  // as by its handle: after a moment's press without moving, the row lifts and follows the pointer.
  // A press that moves first is a scroll (or a click, if let go quickly).
  let held = false;
  const HOLDABLE = '[data-list="sections"] > .nvrow > .nv, .items > li[data-key] > .line > .sum, .items > li[data-head] > .ght, .lsec > .lhead > .ltitle';
  ws.addEventListener('pointerdown', (e) => {
    const b = e.target.closest(HOLDABLE); if (!b || e.button > 0) return;
    const li = b.closest('li[data-key], .lsec');
    if (!li.querySelector(':scope > [data-drag], :scope > .line > [data-drag], :scope > .lhead > [data-drag]')) return;   // (not while finding)
    const x0 = e.clientX, y0 = e.clientY;
    const quit = () => { clearTimeout(t); b.removeEventListener('pointermove', far); b.removeEventListener('pointerup', quit); b.removeEventListener('pointercancel', quit); };
    const far = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) quit(); };
    const t = setTimeout(() => {
      quit(); held = true;
      if (navigator.vibrate) try { navigator.vibrate(10); } catch (err) { /* not allowed */ }
      drag(b, li, e, () => { setTimeout(() => { held = false; }, 0); });
    }, 450);
    b.addEventListener('pointermove', far); b.addEventListener('pointerup', quit); b.addEventListener('pointercancel', quit);
  });
  // Once held, the press is the drag's: no scrolling, no menu, and letting go isn't a click.
  ws.addEventListener('touchmove', (e) => { if (held) e.preventDefault(); }, { passive: false });
  ws.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
  ws.addEventListener('click', (e) => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; } }, true);

  // h: what has the pointer (the handle, or a held row); li: the row that moves.
  function drag(h, li, e, done) {
    const ul = li.parentElement, scroller = side.contains(h) ? side : list;
    const sibs = rowsOf(ul), from = sibs.indexOf(li);
    let to = from, timer = null, lastY = e.clientY;
    const line = document.createElement('li'); line.className = 'dropline'; line.setAttribute('aria-hidden', 'true');
    li.classList.add('dragging'); document.body.classList.add('moving');
    try { h.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    const place = (y) => {
      lastY = y;
      let idx = sibs.length;
      for (let i = 0; i < sibs.length; i++) { const r = sibs[i].getBoundingClientRect(); if (y < r.top + r.height / 2) { idx = i; break; } }
      to = idx;
      if (idx < sibs.length) ul.insertBefore(line, sibs[idx]); else ul.appendChild(line);
    };
    const scroll = () => {
      const r = scroller.getBoundingClientRect();
      const d = lastY < r.top + 40 ? -12 : lastY > r.bottom - 40 ? 12 : 0;
      if (d) { scroller.scrollTop += d; place(lastY); }
      timer = requestAnimationFrame(scroll);
    };
    timer = requestAnimationFrame(scroll);
    const move = (ev) => place(ev.clientY);
    const end = (ev) => {
      cancelAnimationFrame(timer);
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', end); h.removeEventListener('pointercancel', end);
      line.remove(); li.classList.remove('dragging'); document.body.classList.remove('moving');
      if (done) done();
      if (ev.type === 'pointercancel') return;
      if (ul.dataset.list.startsWith('items:')) { dropInList(ul, li, sibs, to); return; }
      const dest = to > from ? to - 1 : to;
      if (dest !== from) moveIn(ul.dataset.list, from, dest, li);
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    place(e.clientY);
  }

  /* ------------------------------------------------------------ the page view */
  // Select an entry, talk or presentation by id (from a click on the page).
  function select(id, { focus = false } = {}) {
    for (const s of S()) for (const it of s.items) {
      const ev = (it.events || []).find((x) => x.id === id);
      if (it.id === id || ev) {
        filter = '';
        setSel(ev ? { t: 'event', sec: s.id, id } : { t: s.kind === 'talks' ? 'talk' : 'item', sec: s.id, id });
        if (s.kind === 'talks' && !ev) expanded.add(it.id);
        render(); showRow(id); if (focus) focusInsp();
        return true;
      }
    }
    return false;
  }
  // What the page toolbar shows for the selection.
  function selInfo() {
    if (!sel || !['item', 'talk', 'event'].includes(sel.t)) return null;
    const r = resolve(); const x = r.ev || r.item || r.talk; if (!x) return null;
    const hidden = r.talk && !r.ev ? r.talk.events.every((e) => e.hidden) : !!x.hidden;
    const arr = r.s.items, i = arr.indexOf(r.item || r.talk);
    const kind = r.ev ? 'talks' : r.s.kind;
    return { id: sel.id, hidden, where, lit: isLit(x, kind, getCv().highlight), canMove: !r.ev, canUp: !r.ev && i > 0, canDown: !r.ev && i < arr.length - 1, hasHl: !r.talk || !!r.ev };
  }
  function act(what) {
    const r = resolve(); const x = r.ev || r.item || r.talk; if (!x) return;
    if (what === 'edit') { ws.dataset.pane = 'insp'; render(); focusInsp(); return; }
    if (what === 'hide') { const h = toggleHidden(r); change((h ? 'Left out of ' : 'Put back in ') + whereName()); render(); return; }
    if (what === 'hl') {
      // Turn this entry's highlight the other way. Back to "by date" when that already gives it.
      const kind = r.ev ? 'talks' : r.s.kind, cv = getCv();
      const want = !isLit(x, kind, cv.highlight);
      if (want && !(cv.highlight && cv.highlight.on)) hlStart();      // highlighting was off: only picked ones
      const { hl, ...plain } = x;
      if (isLit(plain, kind, cv.highlight) === want) delete x.hl; else x.hl = want;
      change(want ? 'Highlighted' : 'Highlight removed'); render(); return;
    }
    if (what === 'up' || what === 'down') {
      const arr = r.s.items, from = arr.indexOf(r.item || r.talk), to = from + (what === 'up' ? -1 : 1);
      if (from < 0 || to < 0 || to >= arr.length) return;
      arr.splice(to, 0, arr.splice(from, 1)[0]); change(); render(); announce('Moved ' + what + ' to position ' + (to + 1) + ' of ' + arr.length);
    }
  }

  // Open Your details with the ORCID iD field ready to type in.
  function details(focus) { ws.dataset.pane = 'insp'; setSel({ t: 'person' }); render(); const el = focus && insp.querySelector(focus); if (el) el.focus(); }
  return { addable, addTo, unfinished: () => drafts.size > 0, render, select, selInfo, act, details, deselect: () => { setSel(null); render(); } };
}

// Changing a section's kind keeps what it can: text <-> title, date <-> year.
function convertKind(s, kind) {
  const from = s.kind;
  // An AOS-like paragraph made a list: one entry each, still on one line.
  if (from === 'text' && kind === 'list') { const t = s.title; s.title = 'AOS'; const done = splitInlineSection(s); s.title = t; if (done) return; }
  if (kind !== 'list') { delete s.inline; delete s.sep; }
  delete s.byType;   // (its headings stay)
  s.kind = kind;
  s.items = s.items.map((it) => {
    const n = blankItem(kind, it); n.id = it.id; delete n.added; if (it.added) n.added = it.added;
    if (it.hidden) n.hidden = true;
    const text = it.text || (from === 'publications' ? formatPub(it, '') : '');
    for (const f of KINDS[kind].fields) {
      if (it[f] != null && it[f] !== '') n[f] = it[f];
      else if (f === 'text') n.text = text;
      else if (f === 'title' && it.text) n.title = it.text;
      else if (f === 'date' && it.year) n.date = it.year;
    }
    return n;
  });
}
