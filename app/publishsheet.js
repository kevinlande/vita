// The Publish online sheet, for the open version: a PDF link, a GitHub Pages page, publishing
// again after each save, and Publish now. The work is in publish.js; main.js publishes after saves.

import { embedSnippet } from './embed.js?v=2026-12-22.08';
import { pdfLink, pagesUrl, pageAddress, embedBase, repoOk, ghSite, takeDownPage } from './publish.js?v=2026-12-22.08';
import { say, placeNow } from './place.js?v=2026-12-22.08';
import { currentVersion } from './versions.js?v=2026-12-22.08';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TOKEN = 'vita.ghToken';
export const ghToken = () => localStorage.getItem(TOKEN) || '';

export function makePublishSheet(root, { getCv, change, announce, toast, getDrive, publishNow, preview, forget, working, finished, restStatus }) {
  let back = null, doing = '';   // (doing: the button whose work is under way)
  // A button doing its work: a spinner, its words for what's happening, and not pressable again.
  const btn = (k, cls, label, now) => '<button type="button" class="b ' + cls + '" data-p="' + k + '"' + (doing === k ? ' aria-busy="true" disabled' : doing ? ' disabled' : '') + '>' + (doing === k ? now : label) + '</button>';
  const v = () => currentVersion(getCv());
  const pub = () => { const x = v(); x.publish = x.publish || {}; return x.publish; };

  function close() { root.hidden = true; root.innerHTML = ''; if (back && back.isConnected) back.focus(); }

  function html() {
    const drive = getDrive();   // (asked each time: Drive is set up after the sheet is made)
    const ver = v(), p = ver.publish || {}, pdf = p.pdf || {}, gh = p.gh || {};
    const tok = ghToken(), last = p.last;
    return '<div class="sheet pubs" role="dialog" aria-modal="true" aria-labelledby="pubH">' +
      '<div class="shd"><button type="button" class="b icon ghost" data-p="close" aria-label="Close"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<h2 id="pubH">Publish “' + esc(ver.name) + '” online</h2></div><div class="sbody">' +
      '<p class="hint">This version, kept up to date where others can see it. Another version (say, “Website”) can choose what shows.</p>' +
      // The PDF link
      '<div class="pubopt"><label class="chk"><input type="checkbox" data-p="pdf"' + (pdf.on ? ' checked' : '') + (drive ? '' : ' disabled') + '> <b>A link to the latest PDF</b></label>' +
      '<p class="hint">Link to it once from any website: your own, your department’s page, Squarespace, WordPress. Publishing again changes the PDF, not the link. (A PDF in your ' + say('Google Drive') + ' that anyone with the link can see.)' + (drive ? '' : ' Needs Google sign-in.') + '</p>' +
      (pdf.on && pdf.id ? '<div class="publink"><input type="text" readonly value="' + esc(pdfLink(pdf)) + '" aria-label="Link to the PDF"><button type="button" class="b" data-p="copy" data-url="' + esc(pdfLink(pdf)) + '">Copy</button></div>' : '') +
      (pdf.on && !pdf.id ? '<p class="hint">The link appears once it’s published.</p>' : '') +
      (!pdf.on && pdf.id ? '<p class="hint">Private: the PDF is still in your ' + say('Drive') + ', but its link no longer opens it.' + (placeNow() === 'dropbox' ? ' Publishing it again makes a new link.' : '') + '</p>' : '') +
      (pdf.id && drive ? '<div class="pubdown">' + (pdf.on ? btn('private', 'ghost', 'Make private', 'Making it private…') : '') +
        btn('delpdf', 'ghost danger', 'Delete the PDF', 'Deleting…') + '</div>' : '') + '</div>' +
      // GitHub Pages
      '<div class="pubopt"><label class="chk"><input type="checkbox" data-p="gh"' + (gh.on ? ' checked' : '') + '> <b>A page on a site kept on GitHub</b></label>' +
      '<p class="hint">If your site’s files are in a GitHub repository (GitHub Pages, say): Vita writes a web page into a folder of it each time.</p>' +
      (gh.on ? '<div class="pubgh">' +
        '<label class="fld"><span>Repository</span><input type="text" data-p="repo" value="' + esc(gh.repo || '') + '" placeholder="username/username.github.io" spellcheck="false" autocapitalize="off"></label>' +
        '<label class="fld"><span>Folder</span><input type="text" data-p="folder" value="' + esc(gh.folder ?? 'cv') + '" placeholder="cv" spellcheck="false" autocapitalize="off"></label>' +
        '<label class="fld"><span>Access token' + (tok ? ' (saved in this browser)' : '') + '</span><input type="password" data-p="token" value="" placeholder="' + (tok ? '••••••••  (type a new one to replace it)' : 'github_pat_…') + '" autocomplete="off" spellcheck="false"></label>' +
        '<p class="hint">Make a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a> for this repository only, with Contents: Read and write. It stays in this browser, never in your CV or ' + say('Drive') + '.' + (tok ? ' <button type="button" class="linkish" data-p="forget">Forget the token</button>' : '') + '</p>' +
        '<label class="chk"><input type="checkbox" data-p="withPdf"' + (gh.withPdf ? ' checked' : '') + (drive ? '' : ' disabled') + '> Put the PDF beside the page (cv.pdf)</label>' +
        '<label class="fld"><span>Page address <i>(if not on GitHub Pages)</i></span><input type="url" data-p="url" value="' + esc(gh.url || '') + '" placeholder="' + esc(repoOk(gh.repo) ? pagesUrl(gh.repo, gh.folder ?? 'cv', gh.site) : 'https://www.example.com/cv/') + '" spellcheck="false" autocapitalize="off"></label>' +
        '<p class="hint">For a site built from the repository, or copied from it to another host: where visitors will find the page.</p>' +
        '<fieldset class="publay"><legend>Page layout</legend><label class="chk"><input type="radio" name="publay" data-p="side" value="1"' + (gh.side ? ' checked' : '') + '> With a sidebar listing the sections</label>' +
        '<label class="chk"><input type="radio" name="publay" data-p="side" value=""' + (gh.side ? '' : ' checked') + '> Just the CV</label>' +
        '<button type="button" class="b" data-p="preview">Preview</button></fieldset>' +
        '<label class="chk"><input type="checkbox" data-p="embed"' + (gh.embed ? ' checked' : '') + '> Also put it inside a page of your site</label>' +
        '<p class="hint">Keeps your site’s own menu and footer around the CV.' + (gh.embed ? ' Publish, then paste this into that page once, where the CV should go. It shows the latest CV from then on.' : '') + '</p>' +
        (!gh.embed ? '' : !repoOk(gh.repo) ? '<p class="hint">Add the repository above to get the code to paste.</p>' :
          '<div class="pubcode"><textarea readonly rows="4" spellcheck="false" aria-label="Code for your page">' + esc(embedSnippet(embedBase(gh))) + '</textarea><button type="button" class="b" data-p="copycode">Copy code</button></div>' +
          (gh.url ? '<p class="hint">For a page on the same site as the address above.</p>' : '')) +
        (repoOk(gh.repo) ? '<p class="hint">The page: <a href="' + esc(pageAddress(gh)) + '" target="_blank" rel="noopener">' + esc(pageAddress(gh)) + '</a></p>' : '') +
        '</div>' : '') +
      (gh.live && repoOk(gh.repo) ? '<div class="pubdown">' + btn('takedown', 'ghost danger', 'Take the page down', 'Taking it down…') + '</div>' : '') + '</div>' +
      '<label class="chk pubauto"><input type="checkbox" data-p="auto"' + (p.auto === true ? ' checked' : '') + '> Update online automatically</label>' +
      '<p class="hint">Otherwise, click Publish changes when you’re ready.</p>' +
      '<p class="hint pubstat" role="status">' + (last ? 'Last published ' + esc(new Date(last).toLocaleString()) + '.' : 'Not published yet.') + '</p>' +
      '<div class="acts end"><button type="button" class="b ghost" data-p="close">Done</button><button type="button" class="b pri" data-p="now"' + (doing === 'now' ? ' aria-busy="true" disabled' : (pdf.on || gh.on) && !doing ? '' : ' disabled') + '>' + (doing === 'now' ? 'Publishing…' : 'Publish now') + '</button></div>' +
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
    if (k === 'copycode') { const x = root.querySelector('.pubcode textarea'); try { await navigator.clipboard.writeText(x.value); announce('Code copied'); b.textContent = 'Copied'; } catch { x.focus(); x.select(); } return; }
    if (k === 'preview') { preview(v().id); return; }
    if (k === 'forget') { localStorage.removeItem(TOKEN); draw('[data-p="token"]'); announce('Token forgotten'); return; }
    // Taking things down: the PDF private (kept), or to Drive's trash; the page out of the repository.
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
    if (k === 'takedown') {
      const p = pub();
      if (!confirm('Take the page down? Vita removes index.html, cv.pdf and embed.js from ' + p.gh.repo + (p.gh.folder ? '/' + p.gh.folder : '') + ' (GitHub keeps them in the repository’s history).')) return;
      doing = k; draw('[data-p="takedown"]'); working('Taking the page down…');
      try { await takeDownPage(p.gh, ghToken()); p.gh = { ...p.gh, on: false, live: false }; forget(v().id); change(); finished('The page is down'); }
      catch (err) { toast(err.message, 8000); restStatus(); }
      doing = ''; draw('[data-p="gh"]'); return;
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
    } else if (k === 'gh') { p.gh = { folder: 'cv', ...(p.gh || { side: true }), on: t.checked };   // (a new page starts with the sidebar)
      forget(v().id); }
    else if (k === 'withPdf') p.gh.withPdf = t.checked;
    else if (k === 'embed') { if (t.checked) p.gh.embed = true; else delete p.gh.embed; }
    else if (k === 'side') { if (t.value) p.gh.side = true; else delete p.gh.side; }
    else if (k === 'auto') p.auto = t.checked;
    else if (k === 'url') p.gh.url = t.value.trim();
    else if (k === 'repo' || k === 'folder') {
      p.gh[k] = t.value.trim(); delete p.gh.site;
      if (k === 'repo' && repoOk(p.gh.repo) && ghToken()) { const site = await ghSite(ghToken(), p.gh.repo); if (site) p.gh.site = site; }
    } else if (k === 'token') { if (t.value.trim()) localStorage.setItem(TOKEN, t.value.trim()); t.value = ''; }
    if (k !== 'token') change();
    draw('[data-p="' + k + '"]' + (k === 'side' ? ':checked' : ''));
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  return {
    open(from) { back = from || document.activeElement; draw(); },
    refresh() { if (!root.hidden) draw(); },
  };
}
