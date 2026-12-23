// The Publish online sheet, for the open version: a link to its PDF (made, updated, stopped), and the way
// to the Website. The work is in publish.js; main.js publishes after saves.

import { pdfLink, pdfFrame, frameCode, contentKey } from './publish.js?v=2026-12-23.06';
import { say, placeNow } from './place.js?v=2026-12-23.06';
import { currentVersion, webVersions } from './versions.js?v=2026-12-23.06';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function makePublishSheet(root, { getCv, change, announce, toast, getDrive, publishNow, openWeb, forget, working, finished, restStatus }) {
  let back = null, copied = 0, emb = false, doing = '';   // (doing: the button whose work is under way)
  // A button doing its work: a spinner, its words for what's happening, and not pressable again.
  const btn = (k, cls, label, now) => '<button type="button" class="b ' + cls + '" data-p="' + k + '"' + (doing === k ? ' aria-busy="true" disabled' : doing ? ' disabled' : '') + '>' + (doing === k ? now : label) + '</button>';
  const v = () => currentVersion(getCv());
  const pub = () => { const x = v(); x.publish = x.publish || {}; return x.publish; };

  function close() { root.hidden = true; root.innerHTML = ''; if (back && back.isConnected) back.focus(); }

  function html() {
    const drive = getDrive();   // (asked each time: Drive is set up after the sheet is made)
    const ver = v(), p = ver.publish || {}, pdf = p.pdf || {}, last = p.last, webs = webVersions(getCv()).length;
    const on = pdf.on && pdf.id, old = on && p.key && p.key !== contentKey(getCv(), ver.id);
    return '<div class="sheet pubs" role="dialog" aria-modal="true" aria-labelledby="pubH">' +
      '<div class="shd"><button type="button" class="b icon ghost" data-p="close" aria-label="Close"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<h2 id="pubH">Publish “' + esc(ver.name) + '” online</h2></div><div class="sbody">' +
      // The PDF link
      '<section class="pubopt" aria-labelledby="pubPdf"><h3 id="pubPdf">A link to the PDF</h3>' +
      (on ? '<p class="pubnow" role="status"><b>' + (old ? 'Online, with changes not yet published' : 'Online and up to date') + '</b>' + (last ? '<small>Last published ' + esc(new Date(last).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + '</small>' : '') + '</p>' +
        '<div class="publink"><input type="text" readonly value="' + esc(pdfLink(pdf)) + '" aria-label="Link to the PDF"><button type="button" class="b' + (old ? '' : ' pri') + '" data-p="copy" data-url="' + esc(pdfLink(pdf)) + '">Copy link</button></div>' +
        '<p class="hint">The link stays the same when you update the PDF. Anyone who has it can see the PDF, which is kept in your ' + say('Google Drive') + '.</p>' +
        (pdfFrame(pdf) ? '<details class="pubemb"' + (emb ? ' open' : '') + '><summary>Show it inside a page of your website</summary><p class="hint">Paste this where your site takes HTML or “embed code”: a Custom HTML block in WordPress, a Code block in Squarespace, Insert › Embed in Google Sites. You do this once; it shows the latest PDF from then on. For a taller or shorter box, change 800.</p>' +
          '<div class="pubcode"><textarea readonly rows="3" spellcheck="false" aria-label="Code for your website">' + esc(frameCode(pdfFrame(pdf), 'Curriculum vitae (PDF)')) + '</textarea><button type="button" class="b" data-p="copycode">Copy code</button></div></details>' : '') +
        '<label class="chk pubauto"><input type="checkbox" data-p="auto"' + (p.auto === true ? ' checked' : '') + '> Update the PDF automatically when the CV changes</label>' +
        (drive ? '<div class="pubdown">' + btn('now', old ? 'pri' : '', 'Update the PDF', 'Updating…') + btn('private', 'ghost', 'Stop sharing', 'Making it private…') + btn('delpdf', 'ghost danger', 'Delete the PDF', 'Deleting…') + '</div>' : '<p class="hint">' + say('Sign in with Google') + ' to update it or stop sharing it.</p>')
      : '<p class="hint">For an e-mail signature, your department’s page, or any website. The link stays the same when you update the PDF. Anyone who has the link can see it.</p>' +
        (pdf.id ? '<p class="hint">Not shared now: the PDF is still in your ' + say('Google Drive') + ', but its link doesn’t open it.' + (placeNow() === 'dropbox' ? ' Sharing it again makes a new link.' : '') + '</p>' : '') +
        '<div class="pubdown">' + (drive ? btn('make', 'pri', pdf.id ? 'Share it again' : 'Create the link', pdf.id ? 'Sharing it…' : 'Creating the link…') + (pdf.id ? btn('delpdf', 'ghost danger', 'Delete the PDF', 'Deleting…') : '') : '<button type="button" class="b pri" disabled aria-describedby="pubNeeds">Create the link</button>') + '</div>' +
        (drive ? '' : '<p class="hint" id="pubNeeds">Sign in with Google first: Vita makes the PDF in your Google Drive.</p>')) + '</section>' +
      // The web page: the Website's own settings
      '<section class="pubopt" aria-labelledby="pubWeb"><h3 id="pubWeb">A web page</h3><p class="hint">Your CV as a page people read in a browser: a new site of its own, or part of a site you have. ' +
      (webs ? 'That’s the Website, a version with its own entries and style.' : 'You choose what’s on it, and how it looks.') + '</p>' +
      '<div class="pubdown"><button type="button" class="b" data-p="web">' + (webs ? 'Open the Website' : 'Make the web page…') + '</button></div></section>' +
      '<div class="acts end"><button type="button" class="b ghost" data-p="close">Done</button></div>' +
      '</div></div>';
  }
  // (Drawn again after each change: it stays where it was scrolled to.)
  function draw(focus) {
    const was = root.hidden ? 0 : (root.querySelector('.sbody') || {}).scrollTop || 0;
    root.innerHTML = html(); root.hidden = false;
    const body = root.querySelector('.sbody'); if (body) body.scrollTop = was;
    const el = focus && root.querySelector(focus); (el || root.querySelector('[data-p="close"]')).focus({ preventScroll: true });
    if (el && body) { const r = el.getBoundingClientRect(), b = body.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) el.scrollIntoView({ block: 'nearest' }); }
  }

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const k = b.dataset.p;
    if (k === 'close' && b.tagName === 'BUTTON') { close(); return; }
    if (k === 'copy') { try { await navigator.clipboard.writeText(b.dataset.url); announce('Link copied'); clearTimeout(copied); copied = setTimeout(() => { if (b.isConnected) b.textContent = 'Copy link'; }, 2500); b.textContent = 'Copied'; } catch { root.querySelector('.publink input').select(); } return; }
    if (k === 'copycode') { const x = b.closest('.pubcode').querySelector('textarea'); try { await navigator.clipboard.writeText(x.value); announce('Code copied'); b.textContent = 'Copied'; } catch { x.focus(); x.select(); } return; }
    if (k === 'web') { close(); openWeb(); return; }
    // Taking things down: the PDF private (kept), or to Drive's trash.
    if (k === 'private' || k === 'delpdf') {
      const p = pub(), id = p.pdf.id;
      if (k === 'delpdf' && !confirm(say('Delete the published PDF? It goes to your Google Drive’s trash, and its link stops working.'))) return;
      doing = k; draw('[data-p="' + k + '"]'); working(k === 'private' ? 'Making the PDF private…' : 'Deleting the PDF…');
      try {
        if (k === 'private') await getDrive().unpublishPdf(id); else await getDrive().deletePdf(id);
        p.pdf = { on: false, ...(k === 'private' ? { id } : {}) };
        forget(v().id); change();
        toast(say(k === 'private' ? 'The PDF is private again (it stays in your Drive).' : 'The PDF is in your Drive’s trash.'), 5000);
        finished(k === 'private' ? 'The PDF is private' : 'The PDF is deleted', true);
      } catch (err) { toast(err.message, 7000); restStatus(); }
      doing = ''; draw('[data-p="make"]'); return;
    }
    if (k === 'now' || k === 'make') {
      const ver = v(), p = pub();
      doing = k; draw('[data-p="' + k + '"]');
      // (Create the link does it all: the PDF made, put in Drive and shared.)
      if (k === 'make') p.pdf = { ...(p.pdf || {}), on: true };
      try { await publishNow(ver.id, true); if (k === 'make') announce('The link is ready'); }
      catch (err) { if (k === 'make') { p.pdf.on = false; if (!p.pdf.id) delete p.pdf; } toast(err.message, 8000); }
      doing = ''; if (!root.hidden) draw(k === 'make' && p.pdf && p.pdf.on ? '[data-p="copy"]' : '[data-p="' + k + '"]');
    }
  });
  root.addEventListener('change', (e) => {
    const t = e.target, k = t.dataset && t.dataset.p; if (!k) return;
    if (k === 'auto') pub().auto = t.checked;
    change();
    draw('[data-p="' + k + '"]');
  });
  root.addEventListener('toggle', (e) => { if (e.target.matches('.pubemb')) emb = e.target.open; }, true);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  return {
    open(from) { back = from || document.activeElement; draw(); },
    refresh() { if (!root.hidden) draw(); },
  };
}
