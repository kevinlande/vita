// The Publish online sheet, for the open version: a PDF link, a GitHub Pages page, publishing
// again after each save, and Publish now. The work is in publish.js; main.js publishes after saves.

import { pdfLink } from './publish.js?v=2026-12-22.12';
import { say, placeNow } from './place.js?v=2026-12-22.12';
import { currentVersion, webVersions } from './versions.js?v=2026-12-22.12';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function makePublishSheet(root, { getCv, change, announce, toast, getDrive, publishNow, openWeb, forget, working, finished, restStatus }) {
  let back = null, doing = '';   // (doing: the button whose work is under way)
  // A button doing its work: a spinner, its words for what's happening, and not pressable again.
  const btn = (k, cls, label, now) => '<button type="button" class="b ' + cls + '" data-p="' + k + '"' + (doing === k ? ' aria-busy="true" disabled' : doing ? ' disabled' : '') + '>' + (doing === k ? now : label) + '</button>';
  const v = () => currentVersion(getCv());
  const pub = () => { const x = v(); x.publish = x.publish || {}; return x.publish; };

  function close() { root.hidden = true; root.innerHTML = ''; if (back && back.isConnected) back.focus(); }

  function html() {
    const drive = getDrive();   // (asked each time: Drive is set up after the sheet is made)
    const ver = v(), p = ver.publish || {}, pdf = p.pdf || {}, last = p.last;
    return '<div class="sheet pubs" role="dialog" aria-modal="true" aria-labelledby="pubH">' +
      '<div class="shd"><button type="button" class="b icon ghost" data-p="close" aria-label="Close"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<h2 id="pubH">Publish “' + esc(ver.name) + '” online</h2></div><div class="sbody">' +
      '<p class="hint">The PDF of this version, kept up to date where others can see it. Each version can have a link of its own.</p>' +
      // The PDF link
      '<div class="pubopt"><label class="chk"><input type="checkbox" data-p="pdf"' + (pdf.on ? ' checked' : '') + (drive ? '' : ' disabled') + '> <b>A link to the latest PDF</b></label>' +
      '<p class="hint">Link to it once from any website: your own, your department’s page, Squarespace, WordPress. Publishing again changes the PDF, not the link. (A PDF in your ' + say('Google Drive') + ' that anyone with the link can see.)' + (drive ? '' : ' Needs Google sign-in.') + '</p>' +
      (pdf.on && pdf.id ? '<div class="publink"><input type="text" readonly value="' + esc(pdfLink(pdf)) + '" aria-label="Link to the PDF"><button type="button" class="b" data-p="copy" data-url="' + esc(pdfLink(pdf)) + '">Copy</button></div>' : '') +
      (pdf.on && !pdf.id ? '<p class="hint">The link appears once it’s published.</p>' : '') +
      (!pdf.on && pdf.id ? '<p class="hint">Private: the PDF is still in your ' + say('Drive') + ', but its link no longer opens it.' + (placeNow() === 'dropbox' ? ' Publishing it again makes a new link.' : '') + '</p>' : '') +
      (pdf.id && drive ? '<div class="pubdown">' + (pdf.on ? btn('private', 'ghost', 'Make private', 'Making it private…') : '') +
        btn('delpdf', 'ghost danger', 'Delete the PDF', 'Deleting…') + '</div>' : '') + '</div>' +
      // The web page: the Website's own settings
      '<div class="pubopt"><b>A web page</b><p class="hint">' + (webVersions(getCv()).length ? 'That’s the Website, a version of its own with its own entries and style.' : 'Make a Website: a version of its own, with its own entries and style, to put on a site kept on GitHub.') + '</p>' +
      '<div class="pubdown"><button type="button" class="b" data-p="web">' + (webVersions(getCv()).length ? 'Open the Website' : 'Make a Website…') + '</button></div></div>' +
      '<label class="chk pubauto"><input type="checkbox" data-p="auto"' + (p.auto === true ? ' checked' : '') + '> Update online automatically</label>' +
      '<p class="hint">Otherwise, click Publish changes when you’re ready.</p>' +
      '<p class="hint pubstat" role="status">' + (last ? 'Last published ' + esc(new Date(last).toLocaleString()) + '.' : 'Not published yet.') + '</p>' +
      '<div class="acts end"><button type="button" class="b ghost" data-p="close">Done</button><button type="button" class="b pri" data-p="now"' + (doing === 'now' ? ' aria-busy="true" disabled' : pdf.on && !doing ? '' : ' disabled') + '>' + (doing === 'now' ? 'Publishing…' : 'Publish now') + '</button></div>' +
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
    if (k === 'copy') { try { await navigator.clipboard.writeText(b.dataset.url); announce('Link copied'); b.textContent = 'Copied'; } catch { root.querySelector('.publink input').select(); } return; }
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
      doing = ''; draw(k === 'private' ? '[data-p="delpdf"]' : '[data-p="pdf"]'); return;
    }
    if (k === 'now') {
      doing = 'now'; draw('[data-p="now"]');
      try { await publishNow(v().id, true); } catch (err) { toast(err.message, 8000); }
      doing = ''; draw('[data-p="now"]');
    }
  });
  root.addEventListener('change', async (e) => {
    const t = e.target, k = t.dataset && t.dataset.p; if (!k) return;
    const p = pub();
    if (k === 'pdf') {
      p.pdf = { ...(p.pdf || {}), on: t.checked };
      // Off: the file stays in Drive but is private again (ticked again, the next publish shares it again).
      if (!t.checked && p.pdf.id && getDrive()) { try { await getDrive().unpublishPdf(p.pdf.id); delete p.pdf.url; toast(say('The PDF is private again (it stays in your Drive).'), 5000); } catch (err) { toast(err.message, 6000); } }
      forget(v().id);
    } else if (k === 'auto') p.auto = t.checked;
    change();
    draw('[data-p="' + k + '"]');
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  return {
    open(from) { back = from || document.activeElement; draw(); },
    refresh() { if (!root.hidden) draw(); },
  };
}
