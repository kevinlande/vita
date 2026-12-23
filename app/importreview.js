// The import review: a sheet shown before anything is saved. On the left, the file as read,
// each line marked with what it became; on the right, the sections found, each with its kind
// and first entries, and the lines that weren't placed. Changes go into `fix` and the finder
// (importfind.js) runs again, so the two sides always agree.

import { findCv, respace } from './importfind.js?v=2026-12-23.05';
import { KINDS, splitVenue, talkTitle } from './model.js?v=2026-12-23.05';
import { formatPubStyled, resolveStyle } from './cvstyle.js?v=2026-12-23.05';
import { crossrefFind, toRef } from './orcid.js?v=2026-12-23.05';
import { toHtml } from './text.js?v=2026-12-23.05';
import { FIELDSETS, MORE, fieldsetOf, partsOf, splitSection } from './parts.js?v=2026-12-23.05';
import { linksOf } from './details.js?v=2026-12-23.05';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const AS = { name: 'Name', contact: 'Contact', title: 'Title', heading: 'Heading', dated: 'Dated', entry: 'Entry', ref: 'Reference',
  talk: 'Talk', group: 'Group', joined: 'Joined', unplaced: 'Not placed', dropped: 'Dropped' };
const X = '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export function makeReview(root, { announce }) {
  let st = null;   // { name, lines, fix, res, sel, into, canAdd, onDone, back, tab }

  function open({ name, lines, canAdd, into = 'new', onDone, onClose, button }) {
    st = { name, lines, fix: { head: {}, drop: {}, join: {}, put: {}, kind: {}, out: {}, title: {}, ref: {} }, found: {}, sel: null, whole: {}, into, canAdd, onDone, onClose, button, back: document.activeElement, tab: 'secs' };
    run();
    root.hidden = false;
    root.querySelector('#rvDone').focus();
  }
  function close(done) {
    root.hidden = true;
    const s = st; st = null;
    if (!done && s.onClose) s.onClose();
    if (!done && s.back && s.back.isConnected) s.back.focus();
  }
  function run() { st.res = findCv(st.lines, st.fix);
    // Entries whose section has fields are split into them (they print the same), unless turned off.
    st.split = {};
    for (const s of st.res.cv.sections) { const n = splitSection(s, st.whole[s._key]); if (n) st.split[s._key] = n; }
    draw(); }

  function draw() {
    const { res, lines, sel } = st;
    const c = res.counts;
    const leftKey = '<div class="rvkey" aria-hidden="true"><span><i class="k-h"></i>Heading</span><span><i class="k-d"></i>Date</span><span><i class="k-j">↳</i>Joined to the line above</span><span><i class="k-u"></i>Not placed</span><span><i class="k-x"></i>Dropped</span></div>';
    const tools = sel == null ? '<p class="rvhint">Choose a line to change how it’s read.</p>' : lineTools(sel);
    const left = '<div class="rvl" role="region" aria-label="The file as read">' + leftKey +
      '<div class="rvtools" id="rvTools">' + tools + '</div>' +
      '<ol class="rvlines">' + lines.map((l, i) => lineHtml(l, i, res.lines[i], sel === i)).join('') + '</ol></div>';
    const secs = res.sections.map((s) => secHtml(s)).join('') || '<p class="rvhint">No sections found. Choose a line on the left and make it a heading.</p>';
    const un = res.unplaced.length ? '<div class="fs warnb"><div class="fh"><h3>' + res.unplaced.length + ' line' + (res.unplaced.length > 1 ? 's' : '') + ' not placed</h3></div>' +
      res.unplaced.map((i) => '<div class="unpl"><span>' + esc(plainLine(lines[i])) + '</span>' +
        '<label class="sr-only" for="rvPut' + i + '">Put line ' + (i + 1) + ' in a section</label><select id="rvPut' + i + '" data-put="' + i + '"><option value="">Put in…</option>' +
        res.sections.map((s) => '<option value="' + esc(s.key) + '">' + esc(s.title) + '</option>').join('') + '</select>' +
        '<button type="button" class="b ghost" data-drop="' + i + '">Drop</button></div>').join('') + '</div>' : '';
    const right = '<div class="rvr" role="region" aria-label="Sections found">' + detailsHtml(res.cv.person) + unreadHtml() + secs + un + '</div>';
    const intoSel = st.canAdd ? '<label class="rvinto"><span class="sr-only">Import into</span><select id="rvInto"><option value="new"' + (st.into === 'new' ? ' selected' : '') + '>Make a new CV</option><option value="add"' + (st.into === 'add' ? ' selected' : '') + '>Add to this CV</option></select></label>' : '';
    const sum = c.sections + ' section' + (c.sections === 1 ? '' : 's') + ' · ' + c.entries + ' entr' + (c.entries === 1 ? 'y' : 'ies') + (c.unplaced ? ' · <b class="warn">' + c.unplaced + ' not placed</b>' : '') + (res.unread.length ? ' · <b class="warn">' + res.unread.length + ' not read</b>' : '');
    const label = st.into === 'add' ? 'Add to CV' : (st.button || 'Create CV');
    const scrollU = root.querySelector('.unlist')?.scrollTop, scrollL = root.querySelector('.rvl')?.scrollTop, scrollR = root.querySelector('.rvr')?.scrollTop;
    root.innerHTML = '<div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="rvH">' +
      '<div class="shd"><button type="button" class="b icon ghost" id="rvClose" aria-label="Close">' + X + '</button>' +
      '<h2 id="rvH">Import “' + esc(st.name) + '”</h2><span class="rvsum" id="rvSum">' + sum + '</span>' + intoSel +
      '<button type="button" class="b pri" id="rvDone"' + (c.sections ? '' : ' disabled') + '>' + label + '</button></div>' +
      '<div class="seg rvtabs" role="tablist" aria-label="Show"><button type="button" role="tab" data-tab="secs" aria-selected="' + (st.tab === 'secs') + '">Sections</button><button type="button" role="tab" data-tab="file" aria-selected="' + (st.tab === 'file') + '">The file</button></div>' +
      '<div class="rv" data-tab="' + st.tab + '">' + left + right + '</div></div>';
    if (scrollU && root.querySelector('.unlist')) root.querySelector('.unlist').scrollTop = scrollU;
    if (scrollL != null) root.querySelector('.rvl').scrollTop = scrollL;
    if (scrollR != null) root.querySelector('.rvr').scrollTop = scrollR;
  }

  // Your details as read, each with the field it goes in.
  function detailsHtml(p) {
    const rows = [['Name', p.name], ['Pronouns', p.pronouns], ['Address', (p.address || []).join(', ')], ['E-mail', p.email], ['Phone', p.phone], ['Website', p.website], ['ORCID iD', p.orcid], ['Links', linksOf(p).map((l) => l.label).join(', ')]].filter(([, v]) => v);
    if (!rows.length) return '';
    return '<div class="fs"><div class="fh"><h3>Your details</h3></div>' + (st.into === 'add' ? '<p class="rvhint rvdn">Only what this CV doesn’t have yet is added; your name and address stay.</p>' : '') +
      '<dl class="fb rvd">' + rows.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></div>';
  }
  const cite = (it) => formatPubStyled(it, st.res.cv.person.citeName, resolveStyle(st.res.cv.style || {}));
  // References that couldn't be read, first: what that means, and Crossref's record of each when asked.
  function unreadHtml() {
    const un = st.res.unread; if (!un.length) return '';
    const n = un.length, left = un.filter((i) => st.found[i] === undefined).length, got = un.filter((i) => st.found[i] && typeof st.found[i] === 'object').length;
    return '<div class="fs warnb" id="rvUnread"><div class="fh"><h3>' + n + ' publication' + (n > 1 ? 's' : '') + ' couldn’t be read</h3>' +
      (left ? '<button type="button" class="b" data-look="all">Look ' + (left > 1 ? 'them' : 'it') + ' up</button>' : '') + (got > 1 ? '<button type="button" class="b" data-use="all">Use all ' + got + '</button>' : '') + '</div>' +
      '<p class="rvhint rvdn">' + (n > 1 ? 'Each comes in whole, as a title with no authors: it prints, but the citation style can’t set it, and with no year a “recent work only” version keeps it.' : 'It comes in whole, as a title with no authors: it prints, but the citation style can’t set it, and with no year a “recent work only” version keeps it.') +
      ' Looking up sends the reference to Crossref, the publishers’ index.</p><div class="unlist"' + (n > 6 ? ' tabindex="0" role="group" aria-label="Publications that couldn’t be read"' : '') + '>' +
      un.map((i) => {
        const f = st.found[i];
        return '<div class="unpl unrd"><span>' + esc(plainLine({ text: st.res.lines[i].whole })) +
          (f === 'wait' ? '<em>Asking Crossref…</em>' : f === null ? '<em>Not found on Crossref. You can fill its fields in after importing.</em>' : f === 'err' ? '<em>Couldn’t reach Crossref.</em>' : f ? '<em class="hit">Found: ' + toHtml(cite(f)) + '</em>' : '') + '</span>' +
          (f && typeof f === 'object' ? '<button type="button" class="b" data-use="' + i + '" aria-label="Use what was found for line ' + (i + 1) + '">Use it</button>' : f === 'err' ? '<button type="button" class="b ghost" data-look="' + i + '">Try again</button>' : '') + '</div>';
      }).join('') + '</div></div>';
  }
  async function look(ids) {
    const me = st, texts = ids.map((i) => plainLine({ text: st.res.lines[i].whole }));
    for (const i of ids) st.found[i] = 'wait'; draw(); announce('Asking Crossref…');
    await Promise.all([0, 1, 2].map(async (k) => {   // (three at a time)
      for (let j = k; j < ids.length; j += 3) {
        if (st !== me) return;
        try { const m = await crossrefFind(texts[j]); me.found[ids[j]] = m ? splitVenue(toRef({ doi: m.doi, title: m.title, year: m.year }, m)) : null; } catch { me.found[ids[j]] = 'err'; }
        if (st === me) { const a = root.contains(document.activeElement) && document.activeElement, q = a && a.id ? '#' + a.id : a && a.dataset.ln ? '[data-ln="' + a.dataset.ln + '"]' : ''; draw(); if (q) focusAfter(q); }
      }
    }));
    if (st !== me) return;
    const n = ids.filter((i) => me.found[i] && typeof me.found[i] === 'object').length;
    announce(n + ' of ' + ids.length + ' found on Crossref.'); if (!root.contains(document.activeElement)) focusAfter(n ? '#rvUnread [data-use]' : '#rvDone');
  }
  // The switch for a section's fields, and what landed where in the entries shown.
  function fieldsHtml(s, sec) {
    const n = sec && st.split[s.key]; if (!n || s.out) return '';
    const set = fieldsetOf(sec), on = !st.whole[s.key], left = sec.items.length - n;
    return '<label class="chk rvf"><input type="checkbox" data-fields="' + esc(s.key) + '"' + (on ? ' checked' : '') + '><span>Split into fields: ' + FIELDSETS[set].label.toLowerCase() + '. ' +
      (left ? n + ' of ' + sec.items.length + ' entries fit; the rest stay one line. ' : '') + 'They print the same.</span></label>';
  }
  function partsHtml(it, sec) {
    if (!it.parts) return '';
    const got = [...partsOf(fieldsetOf(sec), sec), MORE].filter(([k]) => it.parts[k]);
    return got.length ? '<div class="pts">' + got.map(([k, label]) => '<span><b>' + label + '</b> ' + toHtml(it.parts[k]) + '</span>').join('') + '</div>' : '';
  }

  const plainLine = (l) => (l.cols ? l.cols.join('  ') : l.text).replace(/\\([*\\])/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*+/g, '');
  function lineHtml(l, i, info, on) {
    const cls = { heading: 'h', dated: 'd', talk: 'd', ref: 'd', unplaced: 'u', dropped: 'x', name: 'n', title: 'x', joined: 'j' }[info.as] || '';
    let t = esc(info.as === 'heading' ? respace(plainLine(l).trim()) : plainLine(l));
    if (info.date && cls === 'd') { const d = esc(info.raw || info.date); let at = t.indexOf(d), len = d.length; if (at < 0) { at = t.indexOf(d.slice(0, 4)); len = 4; } if (at >= 0) t = t.slice(0, at) + '<span class="dt">' + t.slice(at, at + len) + '</span>' + t.slice(at + len); }
    return '<li class="ln ' + cls + (on ? ' sel' : '') + '"><button type="button" data-ln="' + i + '" aria-pressed="' + on + '"><span class="no">' + (i + 1) + '</span><span class="tx">' + (cls === 'j' ? '<span class="jn" aria-hidden="true">↳ </span>' : '') + t + '</span><span class="as">' + (AS[info.as] || '') + '</span></button></li>';
  }
  function lineTools(i) {
    const info = st.res.lines[i], f = st.fix;
    const head = info.as === 'heading';
    const b = (attr, label, pressed) => '<button type="button" class="b" ' + attr + (pressed != null ? ' aria-pressed="' + pressed + '"' : '') + '>' + label + '</button>';
    return '<span class="rvsel">Line ' + (i + 1) + ' · ' + (AS[info.as] || 'Line') + '</span>' +
      (info.as === 'dropped' ? b('data-act="keep"', 'Keep it') : (head ? b('data-act="nohead"', 'Not a heading') : b('data-act="head"', 'Make it a heading')) +
        (head || info.as === 'name' ? '' : info.as === 'joined' ? b('data-act="unjoin"', 'Its own entry') : b('data-act="join"', 'Join to the line above')) +
        b('data-act="drop"', 'Drop')) +
      (f.head[i] != null || f.drop[i] != null || f.join[i] != null ? b('data-act="auto"', 'As read') : '');
  }
  function secHtml(s) {
    const kinds = Object.entries(KINDS).map(([k, v]) => '<option value="' + k + '"' + (k === s.kind ? ' selected' : '') + '>' + v.label + '</option>').join('');
    const sec = st.res.cv.sections.find((x) => x._key === s.key), items = (sec || {}).items;
    const first = s.out ? '' : sample(s, items, sec);
    const n = s.n + (s.kind === 'talks' ? ' presentation' + (s.n === 1 ? '' : 's') : s.n === 1 ? ' entry' : ' entries');
    const id = 'rvK' + String(s.key).replace(/\W/g, '');
    return '<div class="fs' + (s.out ? ' out' : '') + (st.selKey === s.key ? ' on' : '') + '" data-key="' + esc(s.key) + '">' +
      '<div class="fh"><h3><button type="button" class="lnk" data-goto="' + esc(s.key) + '" title="Show in the file">' + esc(s.title) + '</button></h3>' +
      '<label class="sr-only" for="' + id + '">Kind of section</label><select id="' + id + '" data-kind="' + esc(s.key) + '"' + (s.out ? ' disabled' : '') + '>' + kinds + '</select>' +
      '<span class="n">' + n + '</span>' +
      (typeof s.key === 'number' && st.res.sections.indexOf(s) > 0 ? '<button type="button" class="b ghost" data-merge="' + s.key + '" title="Merge with the section above">Merge up</button>' : '') +
      '<button type="button" class="b ghost" data-out="' + esc(s.key) + '" aria-pressed="' + s.out + '">' + (s.out ? 'Put back' : 'Leave out') + '</button></div>' +
      (first ? '<div class="fb">' + first + '</div>' : '') + fieldsHtml(s, sec) + '</div>';
  }
  function sample(s, items, sec) {
    if (!items || !items.length) return '<p class="rvhint">Empty.</p>';
    const show = items.slice(0, 3).map((it) => {
      if (s.kind === 'publications') return '<div class="ref">' + toHtml(cite(it)) + '</div>';
      if (s.kind === 'talks') { const e = (it.events || [])[0] || {}; return '<div class="r"><span class="dd">' + esc(e.date) + '</span><span>' + (e.refereed ? '*' : '') + toHtml(talkTitle(it, e)) + (e.venue ? '. ' + toHtml(e.venue) : '') + '</span></div>'; }
      if (s.kind === 'entries') return (it.group && it === items.find((x) => x.group === it.group) ? '<div class="g">' + toHtml(it.group) + '</div>' : '') + '<div class="r"><span class="dd">' + esc(it.date) + '</span><span>' + toHtml(it.text) + partsHtml(it, sec) + '</span></div>';
      return '<div>' + toHtml(it.text) + partsHtml(it, sec) + '</div>';
    }).join('');
    const more = items.length > 3 ? '<div class="more">and ' + (items.length - 3) + ' more' + (s.kind === 'publications' ? ' · ' + items.filter((x) => x.authors).length + ' of ' + items.length + ' split into authors, year, title' : '') + '</div>' : '';
    // The mark a refereed talk carries, said once.
    const ref = s.kind === 'talks' && items.slice(0, 3).some((it) => (it.events || []).some((e) => e.refereed)) ? '<div class="more">* marks a refereed (peer-reviewed) talk.</div>' : '';
    return show + more + ref;
  }

  function focusAfter(sel) { const el = root.querySelector(sel); if (el) el.focus(); }

  root.addEventListener('click', (e) => {
    if (!st) return;
    if (e.target === root || e.target.closest('#rvClose')) { close(); return; }
    const f = st.fix;
    const ln = e.target.closest('[data-ln]');
    if (ln) { const i = +ln.dataset.ln; st.sel = st.sel === i ? null : i; st.selKey = st.res.lines[i].sec; draw(); focusAfter('[data-ln="' + i + '"]'); return; }
    const act = e.target.closest('[data-act]');
    if (act && st.sel != null) {
      const i = st.sel;
      const a = act.dataset.act;
      if (a === 'head') { f.head[i] = true; delete f.drop[i]; }
      if (a === 'nohead') f.head[i] = false;
      if (a === 'join') f.join[i] = true;
      if (a === 'unjoin') f.join[i] = false;
      if (a === 'drop') f.drop[i] = true;
      if (a === 'keep') f.drop[i] = false;
      if (a === 'auto') { delete f.head[i]; delete f.drop[i]; delete f.join[i]; }
      run(); announce('Line ' + (i + 1) + ': ' + (AS[st.res.lines[i].as] || 'changed') + '.');
      focusAfter('#rvTools button'); return;
    }
    const goto = e.target.closest('[data-goto]');
    if (goto) {
      const k = goto.dataset.goto; const i = /^\d+$/.test(k) ? +k : +k.slice(1);
      st.sel = i; st.selKey = st.res.lines[i].sec; st.tab = 'file'; draw();
      const b = root.querySelector('[data-ln="' + i + '"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus(); }
      return;
    }
    const merge = e.target.closest('[data-merge]');
    if (merge) { f.head[+merge.dataset.merge] = false; run(); announce('Merged into the section above.'); focusAfter('#rvDone'); return; }
    const out = e.target.closest('[data-out]');
    if (out) { const k = keyOf(out.dataset.out); f.out[k] = !f.out[k]; run(); focusAfter('[data-out="' + out.dataset.out + '"]'); return; }
    const lk = e.target.closest('[data-look]');
    if (lk) { look(lk.dataset.look === 'all' ? st.res.unread.filter((i) => st.found[i] === undefined) : [+lk.dataset.look]); return; }
    const use = e.target.closest('[data-use]');
    if (use) {
      const ids = use.dataset.use === 'all' ? st.res.unread.filter((i) => st.found[i] && typeof st.found[i] === 'object') : [+use.dataset.use];
      for (const i of ids) f.ref[i] = st.found[i];
      run(); announce(ids.length > 1 ? ids.length + ' filled in from Crossref.' : 'Filled in from Crossref.'); focusAfter(root.querySelector('#rvUnread button') ? '#rvUnread button' : '#rvDone'); return;
    }
    const drop = e.target.closest('[data-drop]');
    if (drop) { f.drop[+drop.dataset.drop] = true; run(); announce('Dropped.'); focusAfter('#rvDone'); return; }
    const tab = e.target.closest('[data-tab]');
    if (tab && tab.closest('.rvtabs')) { st.tab = tab.dataset.tab; draw(); focusAfter('[data-tab="' + st.tab + '"]'); return; }
    if (e.target.closest('#rvDone')) {
      const cv = JSON.parse(JSON.stringify(st.res.cv));
      const { onDone, into } = st;
      close(true);
      onDone(cv, into);
    }
  });
  const keyOf = (k) => (/^\d+$/.test(k) ? +k : k);
  root.addEventListener('change', (e) => {
    if (!st) return;
    if (e.target.dataset.kind != null) { st.fix.kind[keyOf(e.target.dataset.kind)] = e.target.value; run(); focusAfter('[data-kind="' + e.target.dataset.kind + '"]'); announce('Read as ' + KINDS[e.target.value].label + '.'); }
    if (e.target.dataset.fields != null) { const k = keyOf(e.target.dataset.fields); st.whole[k] = !e.target.checked; run(); focusAfter('[data-fields="' + e.target.dataset.fields + '"]'); announce(st.whole[k] ? 'Kept as one line each.' : 'Split into fields.'); return; }
    if (e.target.dataset.put != null) { if (e.target.value === '') return; st.fix.put[+e.target.dataset.put] = keyOf(e.target.value); run(); announce('Placed.'); focusAfter('#rvDone'); }
    if (e.target.id === 'rvInto') { st.into = e.target.value; draw(); focusAfter('#rvInto'); }
  });
  root.addEventListener('keydown', (e) => {
    if (!st) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (st.sel != null) { st.sel = null; draw(); } else close(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.dataset.ln != null) {
      e.preventDefault();
      const i = +e.target.dataset.ln + (e.key === 'ArrowDown' ? 1 : -1);
      const b = root.querySelector('[data-ln="' + i + '"]'); if (b) b.focus();
      return;
    }
    if (e.key !== 'Tab') return;
    const fs = [...root.querySelectorAll('button, select, input')].filter((x) => !x.disabled && x.offsetParent);
    const k = fs.indexOf(document.activeElement);
    if (e.shiftKey && k <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); } else if (!e.shiftKey && k === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
  });

  return { open, close: () => st && close(), isOpen: () => !!st };
}
