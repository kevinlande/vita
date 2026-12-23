// The Website: a version of its own (v.web), with its own entries, order and style, whose page view is
// the web page as it will be online, beside its settings: what it looks like, which version's PDF it
// offers, where it goes, and publishing it. (Which entries are on it: Edit, as in any version.)
// The settings are the version's: v.publish.gh (publish.js).

import { pageHtml, versionCv, pageFile, filePdf, pagePdf, pdfSource, pdfLink, pagesUrl, pageAddress, embedBase, repoOk, ghSite, takeDownPage, isLive, ghToken, TOKEN } from './publish.js?v=2026-12-23.03';
import { embedSnippet } from './embed.js?v=2026-12-23.03';
import { currentVersion, printVersions, ownStyle } from './versions.js?v=2026-12-23.03';
import { say } from './place.js?v=2026-12-23.03';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WIDE = 1160, PHONE = 390;

// root: #webpane. canPdf(): can this place make PDFs. behind(id): changes not yet online.
export function makeWebPane(root, { getCv, css, date, change, announce, toast, canPdf, behind, download, publishNow, openTab, forget, working, finished, restStatus, onEntries, onEntry, onStyle }) {
  let doing = '', shown = '', drawn = '', device = matchMedia('(max-width: 899px)').matches ? 'phone' : 'desk';
  const v = () => currentVersion(getCv());
  const gh = () => { const x = v(); x.publish = x.publish || {}; return (x.publish.gh = x.publish.gh || { on: true, folder: 'cv', side: true }); };
  const btn = (k, cls, label, now) => '<button type="button" class="b ' + cls + '" data-w="' + k + '"' + (doing === k ? ' aria-busy="true" disabled' : doing ? ' disabled' : '') + '>' + (doing === k ? now : label) + '</button>';

  root.innerHTML = '<div class="wview"><div class="wbar"><span class="waddr"></span>' +
    '<div class="seg" role="group" aria-label="Preview width"><button type="button" data-dev="desk">Desktop</button><button type="button" data-dev="phone">Phone</button></div></div>' +
    '<div class="wstage"><iframe title="Preview of the web page"></iframe></div></div><div class="wset" role="region" aria-label="Website settings"></div>';
  const set = root.querySelector('.wset'), stage = root.querySelector('.wstage');
  let frame = root.querySelector('iframe');

  function html() {
    const cv = getCv(), ver = v(), g = gh(), p = ver.publish, live = isLive(ver), old = live && behind(ver.id), ok = repoOk(g.repo), tok = ghToken();
    const from = pdfSource(cv, ver), link = from && from !== ver && from.publish && from.publish.pdf && from.publish.pdf.on && from.publish.pdf.id;
    return '<h2>' + esc(ver.name) + '</h2>' +
      '<p class="hint">A version of its own: what you leave out or move here' + (ownStyle(ver) ? ', and its style, don’t' : ' doesn’t') + ' change the others. The entries themselves are shared.</p>' +
      '<div class="wrow">' + btn('entries', '', 'Choose entries') + btn('style', '', 'Style…') + '</div>' +
      '<section class="wst' + (old ? ' old' : live ? ' live' : '') + '"><p role="status"><b>' + (live ? (old ? 'Online, with changes not yet published' : 'Online and up to date') : 'Not online yet') + '</b>' +
      (p.last && live ? '<br><small>Last published ' + esc(new Date(p.last).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + '</small>' : '') + '</p>' +
      '<div class="wrow">' + (ok && tok || doing ? btn('now', live && !old ? '' : 'pri', live ? (old ? 'Publish changes' : 'Publish again') : 'Publish', 'Publishing…') : '<button type="button" class="b pri" disabled aria-describedby="wNeeds">Publish</button>') +
      (live ? '<a class="b" href="' + esc(pageAddress(g)) + '" target="_blank" rel="noopener">Open the page</a>' : '') + '</div>' +
      (ok && tok ? '' : '<p class="hint" id="wNeeds">To publish from here, fill in ' + (ok ? 'the access token' : tok ? 'the repository' : 'the repository and access token') + ' below. Or download the page, for any other site.</p>') +
      '<label class="chk"><input type="checkbox" data-w="auto"' + (p.auto === true ? ' checked' : '') + '> Update online automatically</label></section>' +
      '<fieldset class="publay"><legend>Page layout</legend><label class="chk"><input type="radio" name="wlay" data-w="side" value="1"' + (g.side ? ' checked' : '') + '> With a sidebar listing the sections</label>' +
      '<label class="chk"><input type="radio" name="wlay" data-w="side" value=""' + (g.side ? '' : ' checked') + '> Just the CV</label></fieldset>' +
      '<label class="fld"><span>PDF to download from the page</span><select data-w="pdfFrom"' + (canPdf() ? '' : ' disabled') + '><option value="">None</option>' +
      printVersions(cv).map((x) => '<option value="' + esc(x.id) + '"' + (from === x ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') +
      '<option value="' + esc(ver.id) + '"' + (from === ver ? ' selected' : '') + '>' + esc(ver.name) + ' (the same as the page)</option></select></label>' +
      (canPdf() ? '' : '<p class="hint">A PDF needs you to be signed in.</p>') +
      (link ? '<label class="chk"><input type="checkbox" data-w="useLink"' + (g.withPdf ? '' : ' checked') + '> Use “' + esc(from.name) + '”’s own PDF link</label><p class="hint">Otherwise a copy (cv.pdf) goes beside the page, and is brought up to date when the page is.</p>' :
        from ? '<p class="hint">A copy (cv.pdf) goes beside the page, and is brought up to date when the page is.</p>' : '') +
      '<fieldset class="wgh"><legend>On any site</legend><p class="hint">The whole page in one file, to upload to your site or your university’s. After changes, download it again.' +
      (from && !filePdf(cv, ver) ? ' It leaves out the PDF button, unless “' + esc(from.name) + '” has a PDF link (Share).' : '') + '</p>' +
      '<div class="wrow">' + btn('file', '', 'Download the page (.html)', 'Making the page…') + '</div></fieldset>' +
      '<fieldset class="wgh"><legend>Publish with GitHub</legend><p class="hint">Into a folder of a site whose files are on GitHub (GitHub Pages, say).</p>' +
      '<label class="fld"><span>Repository</span><input type="text" data-w="repo" value="' + esc(g.repo || '') + '" placeholder="username/username.github.io" spellcheck="false" autocapitalize="off"></label>' +
      '<label class="fld"><span>Folder</span><input type="text" data-w="folder" value="' + esc(g.folder ?? 'cv') + '" placeholder="cv" spellcheck="false" autocapitalize="off"></label>' +
      '<label class="fld"><span>Access token' + (tok ? ' (saved in this browser)' : '') + '</span><input type="password" data-w="token" value="" placeholder="' + (tok ? '••••••••  (type a new one to replace it)' : 'github_pat_…') + '" autocomplete="off" spellcheck="false"></label>' +
      '<p class="hint">Make a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a> for this repository only, with Contents: Read and write. It stays in this browser, never in your CV or ' + say('Drive') + '.' + (tok ? ' <button type="button" class="linkish" data-w="forget">Forget the token</button>' : '') + '</p>' +
      '<label class="fld"><span>Page address <i>(if not on GitHub Pages)</i></span><input type="url" data-w="url" value="' + esc(g.url || '') + '" placeholder="' + esc(ok ? pagesUrl(g.repo, g.folder ?? 'cv', g.site) : 'https://www.example.com/cv/') + '" spellcheck="false" autocapitalize="off"></label>' +
      '<p class="hint">For a site copied from the repository to another host: where visitors find the page.</p>' +
      '<label class="chk"><input type="checkbox" data-w="embed"' + (g.embed ? ' checked' : '') + '> Also put it inside a page of your site</label>' +
      '<p class="hint">Keeps your site’s own menu and footer around the CV.' + (g.embed ? ' Publish, then paste this into that page once, where the CV should go. It shows the latest CV from then on.' : '') + '</p>' +
      (!g.embed ? '' : !ok ? '<p class="hint">Add the repository above to get the code to paste.</p>' :
        '<div class="pubcode"><textarea readonly rows="4" spellcheck="false" aria-label="Code for your page">' + esc(embedSnippet(embedBase(g))) + '</textarea><button type="button" class="b" data-w="copycode">Copy code</button></div>' +
        (g.url ? '<p class="hint">For a page on the same site as the address above.</p>' : '')) + '</fieldset>' +
      '<div class="wrow">' + btn('tab', 'ghost', 'Preview in a new tab') + (g.live && ok ? btn('down', 'ghost danger', 'Take the page down…', 'Taking it down…') : '') + '</div>';
  }
  // Drawn again only when something in it changed, keeping its place and what's focused.
  function draw(focus) {
    const next = html(); if (next === drawn && !focus) return;
    const a = document.activeElement, k = set.contains(a) && a.dataset.w, top = set.scrollTop, val = k && a.type === 'radio' ? '[value="' + a.value + '"]' : '';
    drawn = next; set.innerHTML = next; set.scrollTop = top;
    const el = focus ? set.querySelector(focus) : k && set.querySelector('[data-w="' + k + '"]' + val);
    if (el && !el.disabled) el.focus({ preventScroll: true });
    else if (focus || k) { const h = set.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  function page() {
    const cv = getCv(), ver = v(), g = gh();
    const next = pageHtml(versionCv(cv, ver.id), { css: css(), date: date(), pdf: pagePdf(cv, ver) ? '#cv' : null, side: !!g.side });
    root.querySelector('.waddr').textContent = repoOk(g.repo) || g.url ? pageAddress(g).replace(/^https?:\/\//, '') : 'Preview';
    if (next === shown) return;
    // (Made in a new frame behind the old one, which goes once it's ready: no flash while typing.)
    const old = frame, y = shown && old.contentWindow ? old.contentWindow.scrollY : 0, f = document.createElement('iframe');
    shown = next; frame = f; f.title = old.title;
    f.onload = () => {
      const d = f.contentDocument; if (!d) return;
      while (f.nextSibling) f.nextSibling.remove();
      if (y) { d.documentElement.style.scrollBehavior = 'auto'; f.contentWindow.scrollTo(0, y); d.documentElement.style.scrollBehavior = ''; }
      const st = d.createElement('style'); st.textContent = '.paper [data-id] { cursor: pointer; } .paper [data-id]:hover { background: rgba(106,90,130,.1); }'; d.head.append(st);
      // Links open in a tab of their own (the page's own jumps stay in it); an entry clicked is opened to edit.
      d.addEventListener('click', (e) => {
        const l = e.target.closest('a[href]');
        if (l) { const to = l.getAttribute('href'); e.preventDefault(); const t = to[0] === '#' && d.getElementById(to.slice(1)); if (t) { t.scrollIntoView(); if (t.tabIndex >= 0 || t.hasAttribute('tabindex')) t.focus({ preventScroll: true }); } else if (/^https?:|^mailto:/i.test(l.href) && to[0] !== '#') window.open(l.href, '_blank', 'noopener'); return; }
        const x = e.target.closest('[data-id]'); onEntry(x ? x.dataset.id : null);
      });
    };
    f.srcdoc = next; stage.prepend(f); fit();
  }
  // The page at a desktop's width (or a phone's), made smaller to fit.
  function fit() {
    const w = stage.clientWidth - 24, h = stage.clientHeight - 24; if (w <= 0 || h <= 0) return;
    const at = device === 'phone' ? PHONE : Math.max(WIDE, Math.min(w, 1400)), z = Math.min(1, w / at);
    Object.assign(frame.style, { width: at + 'px', height: h / z + 'px', transform: 'scale(' + z + ')', marginLeft: Math.max(0, (w - at * z) / 2) + 'px' });
    for (const b of root.querySelectorAll('[data-dev]')) b.setAttribute('aria-pressed', String(b.dataset.dev === device));
  }
  new ResizeObserver(fit).observe(stage);

  root.addEventListener('click', async (e) => {
    const dev = e.target.closest('[data-dev]'); if (dev) { device = dev.dataset.dev; fit(); return; }
    const b = e.target.closest('button[data-w]'); if (!b) return;
    const k = b.dataset.w, ver = v(), g = gh();
    if (k === 'entries') onEntries();
    else if (k === 'style') onStyle();
    else if (k === 'tab') openTab(ver.id);
    else if (k === 'file') {
      doing = 'file'; draw();
      try { download('cv.html', await pageFile(getCv(), ver.id, { css: css(), date: date() }), 'text/html'); announce('Page downloaded as cv.html'); } catch (err) { toast('The page couldn’t be made: ' + err.message, 8000); }
      doing = ''; if (v() === ver) draw('[data-w="file"]');
    }
    else if (k === 'forget') { localStorage.removeItem(TOKEN); draw('[data-w="token"]'); announce('Token forgotten'); }
    else if (k === 'copycode') { const x = set.querySelector('.pubcode textarea'); try { await navigator.clipboard.writeText(x.value); announce('Code copied'); b.textContent = 'Copied'; } catch { x.focus(); x.select(); } }
    else if (k === 'now') {
      doing = 'now'; draw();
      try { await publishNow(ver.id, true); } catch (err) { toast(err.message, 8000); }
      doing = ''; if (v() === ver) draw('[data-w="now"]');
    } else if (k === 'down') {
      if (!confirm('Take the page down? Vita removes index.html, cv.pdf and embed.js from ' + g.repo + (g.folder ? '/' + g.folder : '') + ' (GitHub keeps them in the repository’s history). This version stays here.')) return;
      doing = 'down'; draw(); working('Taking the page down…');
      try { await takeDownPage(g, ghToken()); delete g.live; delete g.pdfUp; delete ver.publish.auto; delete ver.publish.key; forget(ver.id); change(); finished('The page is down'); }
      catch (err) { toast(err.message, 8000); restStatus(); }
      doing = ''; if (v() === ver) draw('[data-w="repo"]');
    }
  });
  set.addEventListener('change', async (e) => {
    const t = e.target, k = t.dataset.w; if (!k) return;
    const ver = v(), g = gh();
    if (k === 'token') { if (t.value.trim()) localStorage.setItem(TOKEN, t.value.trim()); drawn = ''; draw(); return; }
    if (k === 'auto') ver.publish.auto = t.checked;
    else if (k === 'side') { if (t.value) g.side = true; else delete g.side; }
    else if (k === 'embed') { if (t.checked) g.embed = true; else delete g.embed; }
    else if (k === 'pdfFrom') { if (t.value) { g.pdfFrom = t.value; g.withPdf = true; } else { delete g.pdfFrom; delete g.withPdf; } }
    else if (k === 'useLink') g.withPdf = !t.checked;
    else if (k === 'url') g.url = t.value.trim();
    else if (k === 'repo' || k === 'folder') {
      g[k] = t.value.trim(); delete g.site;
      if (k === 'repo' && repoOk(g.repo) && ghToken()) { const repo = g.repo, site = await ghSite(ghToken(), repo); if (site && g.repo === repo) g.site = site; }
    }
    change(); if (v() === ver) { draw(); page(); }
  });

  return {
    update() { draw(); page(); requestAnimationFrame(fit); },
    status() { draw(); },
    // An entry brought into view on the page, and marked for a moment.
    reveal(id) {
      const d = frame.contentDocument, el = d && [...d.querySelectorAll('.paper [data-id]')].find((x) => x.dataset.id === id); if (!el || !el.textContent.trim()) return false;
      el.scrollIntoView({ block: 'nearest' }); el.style.background = 'rgba(106,90,130,.22)'; setTimeout(() => { el.style.background = ''; }, 2000); return true;
    },
    focus() { const h = set.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } },
  };
}
