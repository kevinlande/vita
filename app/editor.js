// The editor: your details, then each section with its entries. Sections, entries and
// talks have a drag handle (arrow keys move them too) and an eye (show or hide in the
// printed CV). Typing updates the preview and saves after a short pause.

import { KINDS, formatPub, blankItem, newId, slug, sortNewestFirst, isLit, talkTitle, lastKey, today } from './model.js';
import { toPlain } from './text.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (n) => '<i class="ti ti-' + n + '" aria-hidden="true"></i>';
const ICONS = { grip: '⋮⋮', eye: '◉', eyeOff: '○', down: '▾', right: '▸', gear: '⚙' };

const LABELS = {
  date: 'Date', text: 'Text', authors: 'Authors', year: 'Year', title: 'Title', venue: 'Venue (journal, volume, pages)',
  doi: 'DOI', note: 'Note [in brackets]', status: 'Status (e.g. Under review at *Mind*)',
  group: 'Heading (bold)', subgroup: 'Subheading (italic)',
};
const LONG = new Set(['text', 'venue', 'title', 'authors']);
const FORMATS = ['', 'Poster', 'Keynote', 'Plenary', 'Panel', 'Workshop', 'Invited'];
const thisYM = () => today().slice(0, 7);

export function summary(it, kind, cv) {
  let main;
  if (kind === 'publications') main = toPlain(formatPub(it, cv.person.citeName));
  else main = toPlain(it.text);
  return { date: toPlain(it.date || (kind === 'publications' ? it.year : '') || ''), main: main || '(empty)' };
}

function field(name, value, label) {
  const tag = LONG.has(name)
    ? '<textarea data-f="' + name + '" rows="' + (name === 'text' ? 3 : 2) + '">' + esc(value) + '</textarea>'
    : '<input type="text" data-f="' + name + '" value="' + esc(value) + '">';
  return '<label class="fld f-' + name + '"><span>' + (label || LABELS[name] || name) + '</span>' + tag + '</label>';
}

function hlSelect(it) {
  const v = it.hl === true ? 'on' : it.hl === false ? 'off' : '';
  return '<label class="chk">Highlight <select data-f="hl"><option value="">By date</option><option value="on"' + (v === 'on' ? ' selected' : '') +
    '>Always</option><option value="off"' + (v === 'off' ? ' selected' : '') + '>Never</option></select></label>';
}

function eyeBtn(hidden, what) {
  return '<button type="button" class="eye" data-act="eye" aria-pressed="' + (!hidden) + '" aria-label="Show ' + esc(what) + ' in print" title="' +
    (hidden ? 'Hidden from the printed CV. Show it' : 'Shown in the printed CV. Hide it') + '">' + (hidden ? ICONS.eyeOff : ICONS.eye) + '</button>';
}
const hidTag = (hidden) => hidden ? '<span class="bd hidtag">Hidden</span>' : '';
const short = (t, n = 60) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// The words a search looks in: what you see, not field names or ids.
function matchText(it, kind) {
  const txt = (o, keys) => keys.map((k) => toPlain(String(o[k] ?? ''))).join(' ');
  if (kind === 'talks') return (toPlain(it.title || '') + ' ' + (it.events || []).map((e) => txt(e, ['date', 'venue', 'with', 'title', 'format'])).join(' ')).toLowerCase();
  return txt(it, [...KINDS[kind].fields, 'group', 'subgroup']).toLowerCase();
}
const isBlank = (it, kind) => KINDS[kind].fields.every((f) => !String(it[f] ?? '').trim());

function grip(what, can) {
  return can ? '<button type="button" class="grip" data-drag aria-label="Move ' + esc(what) + ' (arrow keys)" title="Drag to move, or use the arrow keys">' + ICONS.grip + '</button>' : '<span class="grip-sp"></span>';
}

export function makeEditor(root, { getCv, change, announce }) {
  const openIds = new Set(), openSecs = new Set(), openSettings = new Set(), adding = new Set();
  const shut = new Set(); // sections closed by hand while a search is on
  let filter = '', newSec = false;
  let refocus = null;

  const hlOn = () => !!(getCv().highlight && getCv().highlight.on);
  const litCount = (s, cv) => {
    if (!hlOn()) return 0;
    if (s.kind === 'talks') return s.items.reduce((a, t) => a + (t.events || []).filter((e) => isLit(e, 'talks', cv.highlight)).length, 0);
    return s.items.filter((it) => isLit(it, s.kind, cv.highlight)).length;
  };

  /* ------------------------------------------------------------ rendering */
  function itemForm(it, s) {
    const fields = KINDS[s.kind].fields.map((f) => field(f, it[f])).join('');
    const groupFields = s.kind === 'text' ? '' : '<div class="two">' + field('group', it.group || '') + field('subgroup', it.subgroup || '') + '</div>';
    return '<div class="form">' + fields + groupFields +
      '<div class="acts">' + hlSelect(it) + '<span class="sp"></span>' +
      '<button type="button" data-act="dup">Duplicate</button><button type="button" class="danger" data-act="del">Delete</button>' +
      '<button type="button" data-act="close">Done</button></div></div>';
  }

  function itemRow(it, s, cv, canDrag) {
    const open = openIds.has(it.id);
    const sm = summary(it, s.kind, cv);
    const lit = hlOn() && isLit(it, s.kind, cv.highlight);
    return '<li class="item' + (open ? ' open' : '') + (it.hidden ? ' hid' : '') + (lit ? ' lit' : '') + '" data-key="' + it.id + '" data-id="' + it.id + '">' +
      '<div class="line">' + grip(sm.main.slice(0, 40), canDrag) +
      '<button type="button" class="sum" data-act="toggle" aria-expanded="' + open + '"><span class="d">' + esc(sm.date) + '</span><span class="m">' + esc(sm.main) + '</span>' + hidTag(it.hidden) + '</button>' +
      eyeBtn(it.hidden, short(sm.main)) + '</div>' + (open ? itemForm(it, s) : '') + '</li>';
  }

  function eventRow(ev, talk, cv) {
    const open = openIds.has(ev.id);
    const lit = hlOn() && isLit(ev, 'talks', cv.highlight);
    const badges = (ev.refereed ? '<span class="bd ok">Refereed</span>' : '') + (ev.format ? '<span class="bd">' + esc(ev.format) + '</span>' : '') +
      (ev.title && ev.title !== talk.title ? '<span class="bd" title="' + esc(ev.title) + '">Other title</span>' : '');
    let html = '<li class="item ev' + (open ? ' open' : '') + (ev.hidden ? ' hid' : '') + (lit ? ' lit' : '') + '" data-id="' + ev.id + '" data-ev="' + ev.id + '">' +
      '<div class="line"><span class="grip-sp"></span><button type="button" class="sum" data-act="toggle" aria-expanded="' + open + '"><span class="d">' + esc(ev.date) +
      '</span><span class="m">' + esc(toPlain(ev.venue) || '(no venue)') + ' ' + badges + '</span>' + hidTag(ev.hidden) + '</button>' + eyeBtn(ev.hidden, 'the presentation at ' + short(toPlain(ev.venue) || ev.date || 'this event')) + '</div>';
    if (open) {
      const fmts = FORMATS.map((f) => '<option value="' + f + '"' + ((ev.format || '') === f ? ' selected' : '') + '>' + (f || '—') + '</option>').join('');
      html += '<div class="form">' +
        '<div class="fld"><label for="mv-' + ev.id + '">Talk (pick another and press Move to move this presentation there)</label><div class="mvrow"><input type="text" id="mv-' + ev.id + '" data-ev-move list="vita-talks" value="' + esc(talk.title) + '"><button type="button" data-act="ev-move">Move</button></div></div>' +
        '<div class="two"><label class="fld"><span>Date</span><input type="text" data-e="date" value="' + esc(ev.date) + '" placeholder="e.g. Mar 2027"></label>' +
        '<label class="fld"><span>Format</span><select data-e="format">' + fmts + '</select></label></div>' +
        '<label class="fld"><span>Event / place</span><input type="text" data-e="venue" list="vita-venues" value="' + esc(ev.venue) + '"></label>' +
        '<div class="two"><label class="fld"><span>With (co-presenters)</span><input type="text" data-e="with" value="' + esc(ev.with || '') + '"></label>' +
        '<label class="fld"><span>Title given here, if different</span><input type="text" data-e="title" value="' + esc(ev.title || '') + '"></label></div>' +
        '<div class="acts"><label class="chk"><input type="checkbox" data-e="refereed"' + (ev.refereed ? ' checked' : '') + '> Peer reviewed</label>' + hlSelect(ev) +
        '<span class="sp"></span><button type="button" class="danger" data-act="ev-del">Delete</button><button type="button" data-act="close">Done</button></div></div>';
    }
    return html + '</li>';
  }

  function talkRow(t, s, cv, canDrag) {
    const open = openIds.has(t.id);
    const evs = t.events || [];
    const allHidden = evs.length > 0 && evs.every((e) => e.hidden) || t.hidden;
    const n = evs.length;
    const lit = hlOn() ? evs.filter((e) => isLit(e, 'talks', cv.highlight)).length : 0;
    let html = '<li class="item talkrow' + (open ? ' open' : '') + (allHidden ? ' hid' : '') + (lit ? ' lit' : '') + '" data-key="' + t.id + '" data-id="' + t.id + '" data-talk="' + t.id + '">' +
      '<div class="line">' + grip(t.title, canDrag) +
      '<button type="button" class="sum talksum" data-act="toggle" aria-expanded="' + open + '"><span class="chev">' + (open ? ICONS.down : ICONS.right) + '</span><span class="m">' + esc(toPlain(t.title) || '(untitled)') +
      '</span>' + hidTag(allHidden) + '<span class="n">' + n + (lit ? ' · ' + lit + ' new' : '') + '</span></button>' + eyeBtn(allHidden, 'the talk “' + short(toPlain(t.title)) + '”') + '</div>';
    if (open) {
      const others = s.items.filter((x) => x !== t).map((x) => '<option value="' + x.id + '">' + esc(toPlain(x.title)) + '</option>').join('');
      html += '<div class="form">' +
        '<label class="fld"><span>Talk title</span><input type="text" data-t="title" value="' + esc(t.title) + '"></label>' +
        '<div class="acts"><label class="chk merge">Merge into <select data-merge><option value="">choose a talk…</option>' + others + '</select></label><button type="button" data-act="merge">Merge</button>' +
        '<span class="sp"></span><button type="button" data-act="add-ev">+ Add a presentation</button><button type="button" class="danger" data-act="talk-del">Delete talk</button></div></div>' +
        '<ul class="items evs">' + sortNewestFirst(evs).map((e) => eventRow(e, t, cv)).join('') + '</ul>';
    }
    return html + '</li>';
  }

  function addForm(s) {
    const fmts = FORMATS.map((f) => '<option value="' + f + '">' + (f || '—') + '</option>').join('');
    return '<div class="form addform" data-addform>' +
      '<label class="fld"><span>Talk: start typing to pick one you’ve given before</span><input type="text" data-a="title" list="vita-talks" autocomplete="off"></label>' +
      '<p class="hint" data-a-hint></p>' +
      '<div class="two"><label class="fld"><span>Date</span><input type="text" data-a="date" placeholder="e.g. Mar 2027"></label>' +
      '<label class="fld"><span>Format</span><select data-a="format">' + fmts + '</select></label></div>' +
      '<label class="fld"><span>Event / place</span><input type="text" data-a="venue" list="vita-venues" autocomplete="off"></label>' +
      '<div class="two"><label class="fld"><span>With (co-presenters)</span><input type="text" data-a="with"></label>' +
      '<label class="chk" style="align-self:end"><input type="checkbox" data-a="refereed"> Peer reviewed</label></div>' +
      '<div class="acts"><span class="sp"></span><button type="button" data-act="add-cancel">Cancel</button><button type="button" class="primary" data-act="add-save">Add</button></div></div>';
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

  function sectionSettings(s) {
    const kinds = Object.entries(KINDS).map(([k, v]) => '<option value="' + k + '"' + (k === s.kind ? ' selected' : '') + '>' + v.label + '</option>').join('');
    return '<div class="form settings">' +
      '<div class="two"><label class="fld"><span>Title</span><input type="text" data-s="title" value="' + esc(s.title) + '"></label>' +
      '<label class="fld"><span>Note under the title</span><input type="text" data-s="note" value="' + esc(s.note || '') + '"></label></div>' +
      '<div class="two"><label class="fld"><span>Kind</span><select data-s="kind"' + (s.kind === 'talks' ? ' disabled' : '') + '>' + kinds + '</select></label>' +
      '<label class="fld"><span>Date column</span><select data-s="dateWidth"><option value="">Narrow</option><option value="60"' + (s.dateWidth === 60 ? ' selected' : '') + '>Wide, indented</option></select></label></div>' +
      '<div class="acts"><label class="chk"><input type="checkbox" data-s="columns"' + (s.columns ? ' checked' : '') + '> Two columns</label><span class="sp"></span>' +
      '<button type="button" class="danger" data-act="sec-del">Delete section</button></div></div>';
  }

  function sectionBody(s, cv, f) {
    let html = '<div class="sectools">';
    if (s.kind === 'talks') {
      html += '<button type="button" class="add" data-act="add-open">+ Add a presentation</button>' +
        '<span class="seg2" role="group" aria-label="Print talks"><span class="lbl">Print</span>' +
        '<button type="button" data-act="order" data-order="date" aria-pressed="' + (s.order !== 'talk') + '">By date</button>' +
        '<button type="button" data-act="order" data-order="talk" aria-pressed="' + (s.order === 'talk') + '">By talk</button></span>' +
        '<button type="button" data-act="sort" title="Order talks by their latest presentation">Sort</button>';
    } else {
      html += '<button type="button" class="add" data-act="add">+ Add entry</button>';
      if (s.kind !== 'text') html += '<button type="button" data-act="sort">Sort newest first</button>';
    }
    html += '<button type="button" class="gear" data-act="settings" aria-expanded="' + openSettings.has(s.id) + '" aria-label="Section settings" title="Section settings">' + ICONS.gear + '</button></div>';
    if (openSettings.has(s.id)) html += sectionSettings(s);
    if (s.kind === 'talks') {
      if (adding.has(s.id)) html += addForm(s);
      const talks = f && !secHit(s, f) ? s.items.filter((t) => matchText(t, 'talks').includes(f)) : s.items;
      html += '<ul class="items" data-list="talks:' + s.id + '">' + talks.map((t) => talkRow(t, s, cv, !f)).join('') + '</ul>';
    } else {
      const items = f && !secHit(s, f) ? s.items.filter((it) => matchText(it, s.kind).includes(f)) : s.items;
      html += '<ul class="items" data-list="items:' + s.id + '">' + items.map((it) => itemRow(it, s, cv, !f)).join('') + '</ul>';
    }
    return html;
  }

  const secHit = (s, f) => toPlain(s.title).toLowerCase().includes(f);

  // Where focus should go back to after the editor is redrawn: the same control in the same
  // row if it is still there, else that row's (or its section's) toggle.
  function focusPlan() {
    const a = document.activeElement;
    if (!a || a === root || !root.contains(a)) return null;
    const hostSel = (h) => h.dataset.ev ? '[data-ev="' + h.dataset.ev + '"]' : h.dataset.key ? '[data-key="' + h.dataset.key + '"]' : '[data-sec="' + h.dataset.sec + '"]';
    const hosts = [];
    for (let h = a.closest('[data-ev],[data-key],[data-sec]'); h; h = h.parentElement && h.parentElement.closest('[data-ev],[data-key],[data-sec]')) hosts.push(h);
    const sels = [];
    if (a.id) sels.push('#' + CSS.escape(a.id));
    else if (hosts[0]) {
      const attrs = Object.keys(a.dataset).map((k) => '[data-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + (a.dataset[k] ? '="' + CSS.escape(a.dataset[k]) + '"' : '') + ']').join('');
      if (attrs) sels.push(hostSel(hosts[0]) + ' ' + attrs);
    }
    for (const h of hosts) sels.push(hostSel(h) + ' :is([data-act="toggle"], [data-act="sec-toggle"])');
    sels.push('#filter');
    const sel = /^(text|search|email|textarea)$/.test(a.type || '') ? [a.selectionStart, a.selectionEnd] : null;
    return { sels, sel };
  }
  function restoreFocus(plan) {
    if (!plan) return;
    for (const q of plan.sels) {
      const el = root.querySelector(q);
      if (el) { el.focus({ preventScroll: true }); if (plan.sel && el.setSelectionRange) try { el.setSelectionRange(...plan.sel); } catch (e) { /* not a text field */ } return; }
    }
  }

  function render() {
    const cv = getCv();
    const plan = refocus ? null : focusPlan();
    if (!cv) { root.innerHTML = ''; return; }
    const p = cv.person;
    const f = filter.toLowerCase();
    const anyHidden = cv.sections.some((s) => s.hidden);
    let html = '<div class="search"><input type="search" id="filter" aria-label="Find an entry" placeholder="Find an entry" value="' + esc(filter) + '">' +
      (anyHidden ? '<button type="button" data-act="show-all">Show all</button>' : '') + '</div>';
    html += '<div class="sec person' + (openSecs.has('_person') ? ' open' : '') + '" data-sec="_person"><div class="srow"><span class="grip-sp"></span>' +
      '<button type="button" class="stoggle" data-act="sec-toggle" aria-expanded="' + openSecs.has('_person') + '"><span class="chev">' + (openSecs.has('_person') ? ICONS.down : ICONS.right) + '</span><span class="t">Your details</span></button></div>' +
      (openSecs.has('_person') ? '<div class="form pform">' +
        '<div class="two"><label class="fld"><span>Name</span><input type="text" data-p="name" value="' + esc(p.name) + '"></label>' +
        '<label class="fld"><span>Name in author lists (bolded)</span><input type="text" data-p="citeName" value="' + esc(p.citeName) + '"></label></div>' +
        '<label class="fld"><span>Address (one line each)</span><textarea data-p="address" rows="4">' + esc(p.address.join('\n')) + '</textarea></label>' +
        '<div class="two"><label class="fld"><span>E-mail</span><input type="email" data-p="email" value="' + esc(p.email) + '"></label>' +
        '<label class="fld"><span>Website</span><input type="text" data-p="website" value="' + esc(p.website) + '"></label></div></div>' : '') + '</div>';
    html += '<ul class="secs" data-list="sections">';
    for (const s of cv.sections) {
      if (f && !secHit(s, f) && !s.items.some((it) => matchText(it, s.kind).includes(f))) continue;
      const open = f ? !shut.has(s.id) : openSecs.has(s.id);
      const n = s.kind === 'talks' ? s.items.reduce((a, t) => a + (t.events || []).length, 0) : s.items.length;
      const lit = litCount(s, cv);
      html += '<li class="sec' + (s.hidden ? ' hid' : '') + (open ? ' open' : '') + '" data-key="' + esc(s.id) + '" data-sec="' + esc(s.id) + '">' +
        '<div class="srow">' + grip(toPlain(s.title), !f) +
        '<button type="button" class="stoggle" data-act="sec-toggle" aria-expanded="' + open + '"><span class="chev">' + (open ? ICONS.down : ICONS.right) + '</span><span class="t">' + esc(toPlain(s.title)) + '</span>' + hidTag(s.hidden) +
        '<span class="n">' + n + (lit ? ' · <b class="newc">' + lit + ' new</b>' : '') + '</span></button>' + eyeBtn(s.hidden, toPlain(s.title)) + '</div>' +
        (open ? sectionBody(s, cv, f) : '') + '</li>';
    }
    html += '</ul>';
    if (!f && newSec) html += '<div class="form newsec" data-newsec><label class="fld"><span>Name of the new section</span><input type="text" data-newsec-name></label>' +
      '<div class="acts"><span class="sp"></span><button type="button" data-act="sec-add-cancel">Cancel</button><button type="button" class="primary" data-act="sec-add-save">Add section</button></div></div>';
    else if (!f) html += '<button type="button" class="add sec-add" data-act="sec-add">+ Add section</button>';
    html += datalists(cv);
    const y = root.scrollTop;
    root.innerHTML = html;
    root.scrollTop = y;
    if (refocus) { const el = root.querySelector(refocus); refocus = null; if (el) el.focus(); }
    else restoreFocus(plan);
  }

  /* ------------------------------------------------------------ lookups */
  const secOf = (el) => { const d = el.closest('[data-sec]'); return d && getCv().sections.find((s) => s.id === d.dataset.sec); };
  const itemOf = (el, s) => { const li = el.closest('.item:not(.ev):not(.talkrow)'); return li && s && s.items.find((i) => i.id === li.dataset.id); };
  const talkOf = (el, s) => { const li = el.closest('[data-talk]'); return li && s && s.items.find((t) => t.id === li.dataset.talk); };
  const eventOf = (el, t) => { const li = el.closest('[data-ev]'); return li && t && t.events.find((e) => e.id === li.dataset.ev); };
  const findTalk = (s, title) => s.items.find((t) => t.title.trim().toLowerCase() === String(title).trim().toLowerCase());

  /* ------------------------------------------------------------ typing */
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'filter') { filter = t.value; shut.clear(); render(); return; }
    const cv = getCv();
    if (t.dataset.p) {
      cv.person[t.dataset.p] = t.dataset.p === 'address' ? t.value.split('\n').map((x) => x.trim()).filter(Boolean) : t.value;
      change('typing'); return;
    }
    const s = secOf(t); if (!s) return;
    if (t.dataset.a === 'title') { addHint(t, s); return; }
    if (t.dataset.a) return;
    if (t.dataset.s) {
      if (t.dataset.s === 'title') { s.title = t.value; const el = t.closest('.sec').querySelector('.srow .t'); if (el) el.textContent = toPlain(t.value); }
      else if (t.dataset.s === 'note') { if (t.value) s.note = t.value; else delete s.note; }
      else return;
      change('typing'); return;
    }
    if (t.dataset.t === 'title') { const tk = talkOf(t, s); tk.title = t.value; t.closest('.talkrow').querySelector('.talksum .m').textContent = t.value; change('typing'); return; }
    if (t.dataset.e && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
      const ev = eventOf(t, talkOf(t, s));
      if (t.value) ev[t.dataset.e] = t.value; else if (t.dataset.e !== 'date' && t.dataset.e !== 'venue') delete ev[t.dataset.e]; else ev[t.dataset.e] = '';
      const li = t.closest('.ev');
      if (t.dataset.e === 'date') li.querySelector('.sum .d').textContent = t.value;
      change('typing'); return;
    }
    const it = itemOf(t, s); if (!it || !t.dataset.f || t.tagName === 'SELECT') return;
    const v = t.value, k = t.dataset.f;
    if (v === '' && ['group', 'subgroup', 'doi', 'note', 'status'].includes(k)) delete it[k]; else it[k] = v;
    if (s.kind === 'publications' && (k === 'status' || k === 'year')) it.statusAt = thisYM();
    const sm = summary(it, s.kind, cv);
    const li = t.closest('.item');
    li.querySelector('.sum .d').textContent = sm.date;
    li.querySelector('.sum .m').textContent = sm.main;
    change('typing');
  });

  function addHint(input, s) {
    const hint = input.closest('[data-addform]').querySelector('[data-a-hint]');
    const v = input.value.trim();
    const t = v && findTalk(s, v);
    if (!v) hint.textContent = '';
    else if (t) {
      hint.textContent = 'Adds a presentation of “' + toPlain(t.title) + '” (given ' + t.events.length + ' time' + (t.events.length === 1 ? '' : 's') + ').';
      const last = sortNewestFirst(t.events)[0];
      const w = input.closest('[data-addform]').querySelector('[data-a="with"]');
      if (last && last.with && !w.value) w.value = last.with;
    } else hint.textContent = 'A new talk.';
  }

  /* ------------------------------------------------------------ changes (selects, checkboxes) */
  root.addEventListener('change', (e) => {
    const t = e.target; const s = secOf(t); if (!s) return;
    if (t.dataset.s === 'kind') { convertKind(s, t.value); change(); render(); return; }
    if (t.dataset.s === 'dateWidth') { if (t.value) s.dateWidth = 60; else delete s.dateWidth; change(); return; }
    if (t.dataset.s === 'columns') { if (t.checked) s.columns = 2; else delete s.columns; change(); return; }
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
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const cv = getCv(); const act = b.dataset.act;
    if (act === 'sec-add') { newSec = true; render(); const el = root.querySelector('[data-newsec-name]'); if (el) el.focus(); return; }
    if (act === 'sec-add-cancel') { newSec = false; refocus = '[data-act="sec-add"]'; render(); return; }
    if (act === 'sec-add-save') {
      const input = root.querySelector('[data-newsec-name]'); const title = input.value.trim();
      if (!title) { input.focus(); announce('Type a name for the section first.'); return; }
      let id = slug(title) || 'section'; while (cv.sections.some((x) => x.id === id)) id += '-2';
      cv.sections.push({ id, title, kind: 'entries', items: [] });
      newSec = false; openSecs.add(id); change('Added “' + title + '”');
      refocus = '[data-key="' + id + '"] [data-act="sec-toggle"]'; render(); return;
    }
    if (act === 'show-all') { for (const s of cv.sections) delete s.hidden; change('Every section shown'); render(); return; }
    const s = secOf(b);
    if (act === 'sec-toggle') {
      const id = b.closest('[data-sec]').dataset.sec; const set = filter && id !== '_person' ? shut : openSecs;
      if (set.has(id)) set.delete(id); else set.add(id); render(); return;
    }
    if (!s) return;
    const idx = cv.sections.indexOf(s);
    if (act === 'eye') {
      const evEl = b.closest('[data-ev]'), talkEl = b.closest('[data-talk]'), itEl = b.closest('.item');
      if (evEl) { const ev = eventOf(b, talkOf(b, s)); ev.hidden = !ev.hidden; if (!ev.hidden) delete ev.hidden; }
      else if (talkEl) {
        const t = talkOf(b, s);
        const hide = !(t.events.length && t.events.every((x) => x.hidden));
        for (const ev of t.events) { if (hide) ev.hidden = true; else delete ev.hidden; }
      } else if (itEl) { const it = itemOf(b, s); if (it.hidden) delete it.hidden; else it.hidden = true; }
      else { if (s.hidden) delete s.hidden; else s.hidden = true; }
      { const host = b.closest('[data-ev], [data-key]'); refocus = host ? '[' + (host.dataset.ev ? 'data-ev="' + host.dataset.ev : 'data-key="' + host.dataset.key) + '"] .eye' : null; }
      change(); render(); return;
    }
    switch (act) {
      case 'settings': if (openSettings.has(s.id)) openSettings.delete(s.id); else openSettings.add(s.id); render(); return;
      case 'toggle': {
        const li = b.closest('[data-id]'); const id = li.dataset.id;
        if (openIds.has(id)) openIds.delete(id); else openIds.add(id);
        render(); if (openIds.has(id)) focusFirst(id); return;
      }
      case 'close': {
        const id = b.closest('[data-id]').dataset.id; openIds.delete(id);
        const it = !b.closest('[data-ev]') && itemOf(b, s);
        if (it && isBlank(it, s.kind)) { s.items.splice(s.items.indexOf(it), 1); change(); announce('Removed the empty entry.'); }
        render(); return;
      }
      case 'merge': {
        const sel = b.closest('.acts').querySelector('[data-merge]');
        const from = talkOf(b, s), into = s.items.find((x) => x.id === sel.value);
        if (!into) { sel.focus(); announce('Choose the talk to merge into first.'); return; }
        if (!confirm('Move all ' + from.events.length + ' presentations of “' + toPlain(from.title) + '” into “' + toPlain(into.title) + '”?')) return;
        for (const ev of from.events) { if (!ev.title && from.title !== into.title) ev.title = from.title; into.events.push(ev); }
        s.items.splice(s.items.indexOf(from), 1);
        openIds.delete(from.id); openIds.add(into.id);
        change('Merged'); refocus = '[data-key="' + into.id + '"] [data-act="toggle"]'; render(); return;
      }
      case 'ev-move': {
        const input = b.closest('.mvrow').querySelector('[data-ev-move]');
        const from = talkOf(b, s), ev = eventOf(b, from);
        const name = input.value.trim(); if (!name || name === from.title) { input.focus(); announce('Type or pick another talk first.'); return; }
        let into = findTalk(s, name);
        if (!into) {
          if (!confirm('Make “' + name + '” a new talk and move this presentation to it?')) return;
          into = { id: newId('t'), title: name, events: [] };
          s.items.splice(s.items.indexOf(from), 0, into);
        }
        from.events.splice(from.events.indexOf(ev), 1);
        if (ev.title === into.title) delete ev.title;
        into.events.push(ev);
        if (!from.events.length) s.items.splice(s.items.indexOf(from), 1);
        openIds.add(into.id);
        change('Moved to “' + toPlain(into.title) + '”'); refocus = '[data-ev="' + ev.id + '"] [data-act="toggle"]'; render(); return;
      }
      case 'add': {
        const n = blankItem(s.kind, s.items[0]);
        s.items.unshift(n); openIds.add(n.id); change(); render(); focusFirst(n.id); return;
      }
      case 'dup': { const it = itemOf(b, s); const c = { ...JSON.parse(JSON.stringify(it)), id: newId(), added: today() }; s.items.splice(s.items.indexOf(it) + 1, 0, c); openIds.add(c.id); change(); render(); return; }
      case 'del': { const it = itemOf(b, s); s.items.splice(s.items.indexOf(it), 1); change('Deleted an entry'); render(); return; }
      case 'sort':
        if (s.kind === 'talks') s.items.sort((a, c) => lastKey(c) - lastKey(a));
        else s.items = sortNewestFirst(s.items);
        change('Sorted'); render(); return;
      case 'order': s.order = b.dataset.order; change(); render(); return;
      case 'add-open': adding.add(s.id); render(); { const el = root.querySelector('[data-sec="' + s.id + '"] [data-a="title"]'); if (el) el.focus(); } return;
      case 'add-cancel': adding.delete(s.id); refocus = '[data-key="' + s.id + '"] [data-act="add-open"]'; render(); return;
      case 'add-ev': { adding.add(s.id); const t = talkOf(b, s); render(); const f = root.querySelector('[data-sec="' + s.id + '"] [data-addform]'); f.querySelector('[data-a="title"]').value = t.title; addHint(f.querySelector('[data-a="title"]'), s); f.querySelector('[data-a="date"]').focus(); f.scrollIntoView({ block: 'nearest' }); return; }
      case 'add-save': {
        const f = b.closest('[data-addform]');
        const v = (k) => f.querySelector('[data-a="' + k + '"]');
        const title = v('title').value.trim();
        const hint = f.querySelector('[data-a-hint]');
        if (!title) { v('title').focus(); hint.textContent = 'Enter the talk’s title first.'; announce(hint.textContent); return; }
        if (!v('date').value.trim()) { v('date').focus(); hint.textContent = 'Add the date it was given (e.g. Mar 2027).'; announce(hint.textContent); return; }
        let t = findTalk(s, title);
        if (!t) { t = { id: newId('t'), title, events: [] }; s.items.unshift(t); }
        const ev = { id: newId('e'), date: v('date').value.trim(), venue: v('venue').value.trim(), refereed: v('refereed').checked, added: today() };
        if (v('format').value) ev.format = v('format').value;
        if (v('with').value.trim()) ev.with = v('with').value.trim();
        t.events.push(ev);
        adding.delete(s.id); openIds.add(t.id);
        change('Added to “' + toPlain(t.title) + '”'); refocus = '[data-key="' + t.id + '"] [data-act="toggle"]'; render(); return;
      }
      case 'ev-del': { const t = talkOf(b, s); const ev = eventOf(b, t); t.events.splice(t.events.indexOf(ev), 1); if (!t.events.length) s.items.splice(s.items.indexOf(t), 1); change('Deleted a presentation'); render(); return; }
      case 'talk-del': {
        const t = talkOf(b, s);
        if (t.events.length && !confirm('Delete “' + toPlain(t.title) + '” and its ' + t.events.length + ' presentations? (Undo brings them back.)')) return;
        s.items.splice(s.items.indexOf(t), 1); change('Deleted a talk'); render(); return;
      }
      case 'sec-del':
        if (!confirm('Delete the section “' + toPlain(s.title) + '” and its ' + s.items.length + ' entries? (Undo brings it back.)')) return;
        cv.sections.splice(idx, 1); change('Deleted a section'); render(); return;
    }
  });

  root.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key === 'Escape' && t.matches('[data-newsec-name]')) { newSec = false; refocus = '[data-act="sec-add"]'; render(); return; }
    if (e.key !== 'Enter') return;
    if (t.matches('[data-addform] input')) { e.preventDefault(); t.closest('[data-addform]').querySelector('[data-act="add-save"]').click(); }
    else if (t.matches('[data-ev-move]')) { e.preventDefault(); t.closest('.mvrow').querySelector('[data-act="ev-move"]').click(); }
    else if (t.matches('[data-newsec-name]')) { e.preventDefault(); root.querySelector('[data-act="sec-add-save"]').click(); }
  });

  /* ------------------------------------------------------------ moving: drag handles and arrow keys */
  function listArray(key) {
    const cv = getCv();
    if (key === 'sections') return cv.sections;
    const [kind, id] = key.split(':');
    const s = cv.sections.find((x) => x.id === id);
    return s ? s.items : null;
  }
  function keySelector(el) {
    const li = el.closest('[data-key]');
    return li ? '[data-key="' + li.dataset.key + '"]' : '';
  }
  function moveIn(key, from, to, li) {
    const arr = listArray(key); if (!arr || to < 0 || to >= arr.length || from === to) return false;
    arr.splice(to, 0, arr.splice(from, 1)[0]);
    const name = li.querySelector('.t, .m');
    announce('Moved ' + (name ? name.textContent : 'it') + ' to position ' + (to + 1) + ' of ' + arr.length);
    change(); refocus = '[data-key="' + li.dataset.key + '"] > .srow .grip, [data-key="' + li.dataset.key + '"] > .line .grip'; render();
    return true;
  }

  root.addEventListener('keydown', (e) => {
    const h = e.target.closest('[data-drag]'); if (!h) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const li = h.closest('[data-key]'), list = li.parentElement;
    const sibs = [...list.children].filter((x) => x.dataset.key);
    const i = sibs.indexOf(li);
    moveIn(list.dataset.list, i, i + (e.key === 'ArrowUp' ? -1 : 1), li);
  });

  root.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-drag]'); if (!h || e.button > 0) return;
    e.preventDefault();
    const li = h.closest('[data-key]'), list = li.parentElement;
    const sibs = [...list.children].filter((x) => x.dataset.key);
    const from = sibs.indexOf(li);
    let to = from, timer = null, lastY = e.clientY;
    const line = document.createElement('div'); line.className = 'dropline';
    li.classList.add('dragging'); document.body.classList.add('moving');
    try { h.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    const place = (y) => {
      lastY = y;
      let idx = sibs.length;
      for (let i = 0; i < sibs.length; i++) { const r = sibs[i].getBoundingClientRect(); if (y < r.top + r.height / 2) { idx = i; break; } }
      to = idx;
      if (idx < sibs.length) list.insertBefore(line, sibs[idx]); else list.appendChild(line);
    };
    const scroll = () => {
      const r = root.getBoundingClientRect();
      const d = lastY < r.top + 40 ? -12 : lastY > r.bottom - 40 ? 12 : 0;
      if (d) { root.scrollTop += d; place(lastY); }
      timer = requestAnimationFrame(scroll);
    };
    timer = requestAnimationFrame(scroll);
    const move = (ev) => place(ev.clientY);
    const end = (ev) => {
      cancelAnimationFrame(timer);
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', end); h.removeEventListener('pointercancel', end);
      line.remove(); li.classList.remove('dragging'); document.body.classList.remove('moving');
      if (ev.type === 'pointercancel') return;
      const dest = to > from ? to - 1 : to;
      if (dest !== from) moveIn(list.dataset.list, from, dest, li);
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  });

  function focusFirst(id) {
    const el = root.querySelector('[data-id="' + id + '"] > .form [data-f], [data-id="' + id + '"] > .form input, [data-id="' + id + '"] > .form textarea');
    if (el) { el.focus(); el.closest('[data-id]').scrollIntoView({ block: 'nearest' }); }
  }

  // Open an entry (or a presentation) from the preview.
  function reveal(id) {
    const cv = getCv();
    for (const s of cv.sections) {
      for (const it of s.items) {
        const ev = (it.events || []).find((x) => x.id === id);
        if (it.id === id || ev) {
          filter = ''; openSecs.add(s.id); openIds.add(it.id); if (ev) openIds.add(ev.id);
          render();
          const li = root.querySelector('[data-id="' + id + '"]');
          if (li) { li.scrollIntoView({ block: 'center' }); focusFirst(id); }
          return;
        }
      }
    }
  }

  return { render, reveal };
}

// Changing a section's kind keeps what it can: text <-> title, date <-> year.
function convertKind(s, kind) {
  const from = s.kind; s.kind = kind;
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
