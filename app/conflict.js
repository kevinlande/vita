// When saving finds the CV changed elsewhere (another device or tab): a sheet that says what
// differs and offers Keep mine, Use the copy in Drive, or Keep both (mine as a CV of its own).

import { stylesOf } from './versions.js?v=2026-12-23.06';
import { say } from './place.js?v=2026-12-23.06';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Entries by id, with their text (the details, ordering and showing aside).
function entries(cv) {
  const m = new Map();
  for (const s of (cv && cv.sections) || []) for (const it of s.items || []) {
    const { hidden, added, about, via, ...rest } = it;
    if (rest.events) rest.events = rest.events.map(({ added: a, about: b, via: v, ...e }) => e);
    m.set(it.id, { title: String(it.title || it.text || it.what || '').replace(/[*_]/g, '').slice(0, 70), body: JSON.stringify(rest) });
  }
  return m;
}
// What differs, from here: { onlyHere, onlyThere, changed: [titles], details, style }.
export function diffCvs(mine, theirs) {
  const a = entries(mine), b = entries(theirs), out = { onlyHere: [], onlyThere: [], changed: [] };
  for (const [id, x] of a) { if (!b.has(id)) out.onlyHere.push(x.title); else if (b.get(id).body !== x.body) out.changed.push(x.title); }
  for (const [id, x] of b) if (!a.has(id)) out.onlyThere.push(x.title);
  out.details = JSON.stringify(mine.person || {}) !== JSON.stringify(theirs.person || {});
  out.style = JSON.stringify(stylesOf(mine)) !== JSON.stringify(stylesOf(theirs));
  out.versions = JSON.stringify((mine.versions || []).map((v) => v.name)) !== JSON.stringify((theirs.versions || []).map((v) => v.name));
  return out;
}
const list = (a) => a.slice(0, 3).map((t) => '“' + esc(t || 'an untitled entry') + '”').join(', ') + (a.length > 3 ? ' and ' + (a.length - 3) + ' more' : '');
export function diffLines(d) {
  const n = (k, one, many) => (k === 1 ? one : k + ' ' + many);
  const out = [];
  if (d.onlyHere.length) out.push(n(d.onlyHere.length, 'An entry', 'entries') + ' only here: ' + list(d.onlyHere));
  if (d.onlyThere.length) out.push(n(d.onlyThere.length, 'An entry', 'entries') + say(' only in Drive: ') + list(d.onlyThere));
  if (d.changed.length) out.push(n(d.changed.length, 'An entry', 'entries') + ' different: ' + list(d.changed));
  if (d.details) out.push('Your details differ');
  if (d.style) out.push('The style differs');
  if (d.versions) out.push('The versions differ');
  return out.length ? out : ['The entries are the same; only the order, what shows, or highlighting differ'];
}

// root: a .scrim. -> Promise of 'mine' | 'theirs' | 'both'.
export function askConflict(root, { when, mine, theirs }) {
  const back = document.activeElement;
  const at = when ? new Date(when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'just now';
  const lines = theirs ? diffLines(diffCvs(mine, theirs)) : [say('Vita couldn’t read the copy in Drive to compare.')];
  root.innerHTML = '<div class="sheet cfs" role="alertdialog" aria-modal="true" aria-labelledby="cfH" aria-describedby="cfD">' +
    '<div class="shd"><h2 id="cfH">Your CV was changed somewhere else</h2></div><div class="sbody">' +
    '<p id="cfD">The copy in ' + say('Google Drive') + ' was saved at ' + esc(at) + ', perhaps on another device, while you were editing here. Your changes aren’t saved yet.</p>' +
    '<ul class="cfl">' + lines.map((l) => '<li>' + l + '</li>').join('') + '</ul>' +
    '<div class="cfch">' +
    '<button type="button" class="b cfb" data-c="mine"><b>Keep mine</b><span>Save this one over the copy in ' + say('Drive') + '. (Vita’s daily backup keeps an earlier copy.)</span></button>' +
    '<button type="button" class="b cfb" data-c="theirs"><b>Use the copy in ' + say('Drive') + '</b><span>Open it here. Your changes here since your last save are lost.</span></button>' +
    '<button type="button" class="b cfb" data-c="both"><b>Keep both</b><span>Save this one as a CV of its own, then open the copy in ' + say('Drive') + '.</span></button>' +
    '</div></div></div>';
  root.hidden = false;
  root.querySelector('[data-c="mine"]').focus();
  return new Promise((done) => {
    const finish = (c) => { root.hidden = true; root.innerHTML = ''; root.onclick = root.onkeydown = null; if (back && back.isConnected) back.focus(); done(c); };
    root.onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) finish(b.dataset.c); };
    // (Esc: nothing chosen yet; the choice stays open, as nothing is saved until one is made.)
    root.onkeydown = (e) => {
      if (e.key === 'Tab') { const f = [...root.querySelectorAll('button')], i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    };
  });
}
