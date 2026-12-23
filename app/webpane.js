// The Website: a version of its own (v.web), with its own entries, order and style, whose page view is
// the web page as it will be online, beside its settings: what it looks like, which version's PDF it
// offers, where it goes, and publishing it. (Which entries are on it: Edit, as in any version.)
// The settings are the version's: v.publish.gh (publish.js).

import { pageHtml, versionCv, pageFile, filePdf, pagePdf, pdfSource, pdfLink, pagesUrl, pageAddress, embedBase, frameCode, repoOk, repoFrom, placeOf, ownPage, ghSite, takeDownPage, isLive, ghToken, TOKEN } from './publish.js?v=2026-12-23.05';
import { embedSnippet } from './embed.js?v=2026-12-23.05';
import { currentVersion, printVersions, ownStyle } from './versions.js?v=2026-12-23.05';
import { say } from './place.js?v=2026-12-23.05';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WIDE = 1160, PHONE = 390, SETTLE = 10 * 60000;   // (GitHub: up to ten minutes until a change shows)

// root: #webpane. canPdf(): can this place make PDFs. behind(id): changes not yet online.
export function makeWebPane(root, { getCv, css, date, change, announce, toast, canPdf, behind, download, publishNow, openTab, forget, working, finished, restStatus, onEntries, onEntry, onStyle }) {
  let doing = '', shown = '', drawn = '', there = null, setupOpen = null, openId = '', later = 0, device = matchMedia('(max-width: 899px)').matches ? 'phone' : 'desk';
  const v = () => currentVersion(getCv());
  const gh = () => { const x = v(); x.publish = x.publish || {}; return (x.publish.gh = x.publish.gh || { on: true, folder: 'cv', side: true }); };
  // Where the page goes: 'new' (a free site made for it), 'mine' (a site kept on GitHub) or 'file' (uploaded by hand).
  const whereOf = (g) => g.where || (g.repo ? 'mine' : '');
  const btn = (k, cls, label, now) => '<button type="button" class="b ' + cls + '" data-w="' + k + '"' + (doing === k ? ' aria-busy="true" disabled' : doing ? ' disabled' : '') + '>' + (doing === k ? now : label) + '</button>';

  root.innerHTML = '<div class="wview"><div class="wbar"><span class="waddr"></span>' +
    '<div class="seg" role="group" aria-label="Preview width"><button type="button" data-dev="desk">Desktop</button><button type="button" data-dev="phone">Phone</button></div></div>' +
    '<div class="wstage"><iframe title="Preview of the web page"></iframe></div></div><div class="wset" role="region" aria-label="Website settings"></div>';
  const set = root.querySelector('.wset'), stage = root.querySelector('.wstage');
  let frame = root.querySelector('iframe');

  function html() {
    const cv = getCv(), ver = v(), g = gh(), p = ver.publish, live = isLive(ver), old = live && (behind(ver.id) || !ownPage(g)), ok = repoOk(g.repo), tok = ghToken(), where = whereOf(g), own = ownPage(g);
    const file = where === 'file' && !live, fresh = own && !old && p.last && Date.now() - p.last < SETTLE, needs = !where ? 'Choose where it will go, below.' : ok && tok ? '' : 'First fill in ' + (ok ? 'the access token' : tok ? 'the repository' : 'the repository and access token') + ', below.';
    const from = pdfSource(cv, ver), link = from && from !== ver && from.publish && from.publish.pdf && from.publish.pdf.on && from.publish.pdf.id;
    const anew = where === 'new' || where === 'frame', git = anew || where === 'mine', full = where === 'mine' || (git && (g.url || g.embed)), ioName = anew && ok && /\/[\w-]+\.github\.io$/i.test(g.repo) ? g.repo.split('/')[1] : '';
    const asName = anew && (!ok || ioName);   // (the username is enough, unless it's a repository of another name)
    const tokenLink = '<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Make an access token</a>';
    const tokenHow = 'Under Repository access choose Only select repositories, and pick your site’s. Under Permissions add Contents, and set it to Read and write. It expires on the date shown there; make a new one then.';
    return '<h2>' + esc(ver.name) + '</h2>' +
      '<p class="hint">A version of its own: what you leave out or move here' + (ownStyle(ver) ? ', and its style, don’t' : ' doesn’t') + ' change the others. The entries themselves are shared.</p>' +
      '<div class="wrow">' + btn('entries', '', 'Choose entries') + btn('style', '', 'Style…') + '</div>' +
      '<section class="wst' + (old || there ? ' old' : live ? ' live' : '') + '">' +
      (there ? '<div role="alert"><p><b>There’s already ' + (there.some((x) => /index\.html$/.test(x)) ? 'a page' : 'a file') + ' there that Vita didn’t make</b></p><p class="hint">Publishing would replace ' + there.map((x) => '<code>' + esc(x) + '</code>').join(' and ') + ' in ' + esc(g.repo) + '. Nothing has been published yet.</p></div>' +
        '<div class="wrow">' + btn('elsewhere', 'pri', 'Use another folder') + btn('replace', 'danger', 'Replace it', 'Publishing…') + '</div>'
      : '<p role="status"><b>' + (file ? 'Ready to download' : !live ? 'Not online yet' : old ? 'Online, with changes not yet published' : fresh ? 'Sent to GitHub' : 'Online and up to date') + '</b>' +
        (p.last && live ? '<br><small>Last published ' + esc(new Date(p.last).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + '</small>' : '') + '</p>' +
        (fresh ? '<p class="hint">It can take up to 10 minutes to show. Still missing then? ' + (g.url ? 'Check that your site has been updated from the repository.' : 'On GitHub, open the repository’s Settings › Pages, and check that it’s on.') + '</p>' : '') +
        (live && !own ? '<p class="hint">The page you published before is still online, in <code>' + esc(String(g.at).replace(/:$/, '').replace(':', '/')) + '</code>. To take it down, put that repository and folder back first.</p>' : '') +
        '<div class="wrow">' + (file ? btn('file', 'pri', 'Download the page (.html)', 'Making the page…') : needs ? '<button type="button" class="b pri" disabled aria-describedby="wNeeds">Publish</button>' : btn('now', live && !old ? '' : 'pri', live ? (old ? 'Publish changes' : 'Publish again') : 'Publish', 'Publishing…')) +
        (own ? '<a class="b" href="' + esc(pageAddress(g)) + '" target="_blank" rel="noopener">Open the page</a>' : '') + '</div>' +
        (needs && !file ? '<p class="hint" id="wNeeds">' + needs + '</p>' : '') +
        (file ? '' : '<label class="chk"><input type="checkbox" data-w="auto"' + (p.auto === true ? ' checked' : '') + '> Update the page automatically when the CV changes</label>')) + '</section>' +
      '<fieldset class="publay"><legend>Page layout</legend><label class="chk"><input type="radio" name="wlay" data-w="side" value="1"' + (g.side ? ' checked' : '') + '> With a sidebar listing the sections</label>' +
      '<label class="chk"><input type="radio" name="wlay" data-w="side" value=""' + (g.side ? '' : ' checked') + '> Just the CV</label></fieldset>' +
      '<label class="fld"><span>PDF to download from the page</span><select data-w="pdfFrom"' + (canPdf() ? '' : ' disabled') + '><option value="">None</option>' +
      printVersions(cv).map((x) => '<option value="' + esc(x.id) + '"' + (from === x ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') +
      '<option value="' + esc(ver.id) + '"' + (from === ver ? ' selected' : '') + '>' + esc(ver.name) + ' (the same as the page)</option></select></label>' +
      (canPdf() ? '' : '<p class="hint">A PDF needs you to be signed in.</p>') +
      (link ? '<label class="chk"><input type="checkbox" data-w="useLink"' + (g.withPdf ? '' : ' checked') + '> Use “' + esc(from.name) + '”’s own PDF link</label><p class="hint">Otherwise a copy (cv.pdf) goes beside the page, and is brought up to date when the page is.</p>' :
        from ? '<p class="hint">A copy (cv.pdf) goes beside the page, and is brought up to date when the page is.</p>' : '') +
      '<fieldset class="wgh wgo"><legend>Where will it go?</legend><p class="hint">Once it’s online, anyone can see it, and search engines can find it.</p>' +
      [['new', 'A new free site', 'Made with GitHub. Setting it up takes five steps, once.'], ['mine', 'My site, kept on GitHub', 'As a page of it, or inside a page you already have.'], ['frame', 'Inside any other website', 'WordPress, Squarespace, Google Sites, your university’s: paste a line of code once, and it stays up to date.'], ['file', 'A file to upload', 'For a site that takes HTML files. Upload it again after changes.']]
        .map(([k, name, say1]) => '<label class="chk"><input type="radio" name="wgo" data-w="where" value="' + k + '"' + (where === k ? ' checked' : '') + '><span><b>' + name + '</b><small>' + say1 + '</small></span></label>').join('') + '</fieldset>' +
      (where === 'file' ? '<div class="wgh"><ol class="wsteps"><li>Download the page. It’s one file, cv.html, with everything in it.</li><li>Upload it to your site, and link to it from your menu or home page.</li><li>After changes, download it again and upload it over the old one. Vita can’t tell whether the one on your site is up to date.</li></ol>' +
        '<p class="hint">If your site doesn’t take HTML files (WordPress and Squarespace often don’t), choose Inside any other website.</p>' +
        (from && !filePdf(cv, ver) ? '<p class="hint">The file leaves out the PDF button, unless “' + esc(from.name) + '” has a PDF link of its own.</p>' : '') + (live ? '<div class="wrow">' + btn('file', '', 'Download the page (.html)', 'Making the page…') + '</div>' : '') + '</div>' : '') +
      (anew ? '<div class="wgh">' + (where === 'frame' ? '<p class="hint">Vita keeps the page on a free GitHub site, and your website shows it in a frame: a box on one of its pages. Rather not use GitHub? Embed the PDF instead, which needs only Google: open another version, then Export › Publish online.</p>' : '') + '<details class="wsetup"' + (setupOpen ?? !(ok && tok) ? ' open' : '') + '><summary>Setting it up</summary><ol class="wsteps">' +
        '<li>Make a free account at <a href="https://github.com/signup" target="_blank" rel="noopener">github.com</a>. Your username becomes your site’s address: <i>username</i>.github.io.</li>' +
        '<li><a href="https://github.com/new" target="_blank" rel="noopener">Make a repository</a>, the folder your site’s files are kept in. Name it <b>' + esc(ioName || 'username.github.io') + '</b>' + (ioName ? '' : ', with your own username') + '. Choose Public, and turn on Add README.</li>' +
        '<li>In the repository, open Settings › Pages. Under Branch, choose main, then Save. (If it already says main, leave it.)</li>' +
        '<li>' + tokenLink + ', a password that lets Vita change this site and nothing else. ' + tokenHow + '</li>' +
        '<li>Fill in the boxes below, then Publish.</li></ol></details>' : '') +
      (git ? (where === 'mine' ? '<div class="wgh">' : '') +
        '<label class="fld"><span>' + (asName ? 'Your GitHub username' : 'Repository') + '</span><input type="text" data-w="repo" value="' + esc(ioName ? g.repo.split('/')[0] : g.repo || '') + '" placeholder="' + (asName ? 'username' : 'username/username.github.io') + '" spellcheck="false" autocapitalize="off"' + (g.repo && !ok ? ' aria-invalid="true"' : '') + ' aria-describedby="wRepo"></label>' +
        '<p class="hint' + (g.repo && !ok ? ' bad" role="alert' : '') + '" id="wRepo">' + (g.repo && !ok ? (asName ? 'That isn’t a GitHub username. It’s the name you sign in to GitHub with, in letters, numbers and hyphens.' : 'This should look like username/repository: the end of the address when you look at your site’s files on github.com, not your site’s own address.')
          : anew ? (ok ? 'The repository is ' + esc(g.repo) + '.' : 'Vita works out the repository from it.') : 'Where your site’s files are kept. Paste its address from github.com, or type username/repository.') + '</p>' +
        '<label class="fld"><span>Folder</span><input type="text" data-w="folder" value="' + esc(g.folder ?? 'cv') + '" placeholder="cv" spellcheck="false" autocapitalize="off" aria-describedby="wFold"></label>' +
        '<p class="hint" id="wFold">' + (ok ? 'The page will be at <b class="wat">' + esc(pageAddress(g).replace(/^https?:\/\//, '')) + '</b>.' : 'The last part of the page’s address: cv makes it …/cv/.') + ' Vita makes the folder' + (String(g.folder ?? 'cv').trim() ? '.' : '. Left empty, the CV is your home page.') + '</p>' +
        '<label class="fld"><span>Access token' + (tok ? ' (saved in this browser)' : '') + '</span><input type="password" data-w="token" value="" placeholder="' + (tok ? '••••••••  (type a new one to replace it)' : 'github_pat_…') + '" autocomplete="off" spellcheck="false" aria-describedby="wTok"></label>' +
        '<p class="hint" id="wTok">' + (where === 'mine' ? tokenLink + ', a password that lets Vita change this site and nothing else. ' + tokenHow + ' ' : '') + 'It stays in this browser, never in your CV or ' + say('Drive') + '.' + (tok ? ' <button type="button" class="linkish" data-w="forget">Forget the token</button>' : '') + '</p>' +
        (full ? '<label class="fld"><span>The page’s address, if your site has its own domain</span><input type="url" data-w="url" value="' + esc(g.url || '') + '" placeholder="https://www.example.com/cv/" spellcheck="false" autocapitalize="off" aria-describedby="wUrl"></label>' +
          '<p class="hint" id="wUrl">Your domain, then the folder, as visitors see it. It doesn’t matter where you bought the domain. Leave it empty if your site is at username.github.io.</p>' +
          '<div class="publay" role="radiogroup" aria-labelledby="wAs"><span class="lbl" id="wAs">How will it show?</span><label class="chk"><input type="radio" name="wemb" data-w="embed" value=""' + (g.embed ? '' : ' checked') + '> As a page of its own</label>' +
          '<label class="chk"><input type="radio" name="wemb" data-w="embed" value="1"' + (g.embed ? ' checked' : '') + '> Inside a page I already have, with my site’s menu and footer</label></div>' +
          (!g.embed ? '' : !ok ? '<p class="hint">Fill in the repository to get the code for that page.</p>' :
            '<ol class="wsteps"><li>Publish.</li><li>Open that page’s HTML file, and paste this where the CV should go. You do this once: it shows the latest CV from then on.</li></ol>' +
            '<div class="pubcode"><textarea readonly rows="4" spellcheck="false" aria-label="Code for your page">' + esc(embedSnippet(embedBase(g))) + '</textarea><button type="button" class="b" data-w="copycode">Copy code</button></div>' +
            (g.url ? '<p class="hint">For a page on the same site as the address above.</p>' : '')) : '') +
        (where !== 'frame' ? '' : '<div class="wframe"><h3>Put it in your website</h3>' + (!ok ? '<p class="hint">Fill in your GitHub username to get the code.</p>' :
          '<ol class="wsteps"><li>' + (own && !old ? 'Published. Give GitHub up to 10 minutes the first time.' : '<b>Publish</b> first, or the frame will be empty.') + '</li><li>Copy this code.<div class="pubcode"><textarea readonly rows="4" spellcheck="false" data-code aria-label="Code for your website">' + esc(frameCode(pageAddress(g) + 'frame.html', 'Curriculum vitae')) + '</textarea><button type="button" class="b" data-w="copycode">Copy code</button></div></li>' +
          '<li>Paste it into a page of your website:<ul><li><b>WordPress:</b> a Custom HTML block</li><li><b>Squarespace:</b> a Code block</li><li><b>Google Sites:</b> Insert › Embed › Embed code</li><li><b>Wix:</b> Embed Code › Embed HTML</li><li><b>Others:</b> wherever it takes HTML or “embed code”</li></ul></li></ol>' +
          '<p class="hint">You do this once: after that, publishing updates it. For a taller or shorter box, change 800. If the code disappears when you save, your site doesn’t allow it (some university sites and cheaper plans don’t): link to the page instead.</p>') + '</div>') +
        (needs || there || live ? '' : '<div class="wrow">' + btn('now', 'pri', 'Publish', 'Publishing…') + '</div>') + '</div>' : '') +
      '<div class="wrow">' + btn('tab', 'ghost', 'Preview in a new tab') + (own && ok ? btn('down', 'ghost danger', 'Take the page down…', 'Taking it down…') : '') + '</div>';
  }
  // Drawn again only when something in it changed, keeping its place and what's focused.
  function draw(focus) {
    if (!(v() || {}).web) return;   // (another version is open by now)
    clearTimeout(later); { const p = v().publish || {}, left = (p.last || 0) + SETTLE - Date.now(); if (left > 0) later = setTimeout(() => { if (!root.hidden) draw(); }, left + 500); }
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
    else if (k === 'copycode') { const x = b.closest('.pubcode').querySelector('textarea'); try { await navigator.clipboard.writeText(x.value); announce('Code copied'); b.textContent = 'Copied'; } catch { x.focus(); x.select(); } }
    else if (k === 'elsewhere') { there = null; draw('[data-w="folder"]'); const f = set.querySelector('[data-w="folder"]'); if (f) { f.scrollIntoView({ block: 'center' }); f.select(); } }
    else if (k === 'now' || k === 'replace') {
      doing = k; draw(); let stop = null;
      try { await publishNow(ver.id, true, k === 'replace'); } catch (err) { stop = err.there || null; if (!stop) toast(err.message, 8000); }
      doing = ''; if (v() === ver) { there = stop; if (stop) showThere(); else draw('[data-w="now"]'); }
    } else if (k === 'down') {
      if (!confirm('Take the page down? Vita removes ' + ['index.html', g.pdfUp && 'cv.pdf', g.embed && 'embed.js', g.frame && 'frame.html'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' from ' + g.repo + (g.folder ? '/' + g.folder : '') + ' (GitHub keeps them in the repository’s history). This version stays here.')) return;
      doing = 'down'; draw(); working('Taking the page down…');
      try { await takeDownPage(g, ghToken()); delete g.live; delete g.at; delete g.pdfUp; delete ver.publish.auto; delete ver.publish.key; forget(ver.id); change(); finished('The page is down'); }
      catch (err) { toast(err.message, 8000); restStatus(); }
      doing = ''; if (v() === ver) draw('[data-w="repo"]');
    }
  });
  set.addEventListener('change', async (e) => {
    const t = e.target, k = t.dataset.w; if (!k) return;
    const ver = v(), g = gh();
    if (k === 'token') {
      if (t.value.trim()) localStorage.setItem(TOKEN, t.value.trim()); drawn = ''; draw();
      // (The site's own domain can be asked for now; not for a page already online, which it would seem to change.)
      if (ghToken() && repoOk(g.repo) && !g.site && !g.live) { const repo = g.repo, site = await ghSite(ghToken(), repo); if (site && g.repo === repo) { g.site = site; change(); if (v() === ver) { draw(); page(); } } }
      return;
    }
    there = null;
    if (k === 'auto') ver.publish.auto = t.checked;
    else if (k === 'side') { if (t.value) g.side = true; else delete g.side; }
    else if (k === 'where') { g.where = t.value; if (t.value === 'frame') g.frame = true; if (!g.live) { if (t.value !== 'frame') delete g.frame; if (t.value === 'new' || t.value === 'frame') { delete g.url; delete g.embed; } } }
    else if (k === 'embed') { if (t.value) g.embed = true; else delete g.embed; }
    else if (k === 'pdfFrom') { if (t.value) { g.pdfFrom = t.value; g.withPdf = true; } else { delete g.pdfFrom; delete g.withPdf; } }
    else if (k === 'useLink') g.withPdf = !t.checked;
    else if (k === 'url') {
      // (The domain alone: the folder is added, there to see and change.)
      const u = t.value.trim(), f = String(g.folder ?? 'cv').trim().replace(/^\/+|\/+$/g, '').split('/').pop();
      g.url = f && /^(https?:\/\/)?[a-z\d-]+(\.[a-z\d-]+)+$/i.test(u) ? u + '/' + f + '/' : u;
    }
    else if (k === 'repo' || k === 'folder') {
      if (g.live && !g.at) g.at = placeOf(g);   // (what's online stays where it is until the next Publish)
      g[k] = k === 'repo' ? repoFrom(t.value, whereOf(g) === 'new' || whereOf(g) === 'frame') : t.value.trim(); if (k === 'repo') delete g.site;
      if (k === 'repo' && repoOk(g.repo) && ghToken()) { const repo = g.repo, site = await ghSite(ghToken(), repo); if (site && g.repo === repo) g.site = site; }
    }
    change(); if (v() === ver) { draw(); page(); }
  });

  // What's in the way, brought into view and read out.
  function showThere() { draw(); const b = set.querySelector('[data-w="elsewhere"]'); if (b) { b.closest('.wst').scrollIntoView({ block: 'nearest' }); b.focus({ preventScroll: true }); } }
  set.addEventListener('toggle', (e) => { if (e.target.matches('.wsetup')) { const was = setupOpen; setupOpen = e.target.open; if (was !== setupOpen) drawn = ''; } }, true);
  return {
    askReplace(files) { openId = v().id; there = files; showThere(); },
    update() { if (v().id !== openId) { openId = v().id; there = null; setupOpen = null; } draw(); page(); requestAnimationFrame(fit); },
    status() { draw(); },
    // An entry brought into view on the page, and marked for a moment.
    reveal(id) {
      const d = frame.contentDocument, el = d && [...d.querySelectorAll('.paper [data-id]')].find((x) => x.dataset.id === id); if (!el || !el.textContent.trim()) return false;
      el.scrollIntoView({ block: 'nearest' }); el.style.background = 'rgba(106,90,130,.22)'; setTimeout(() => { el.style.background = ''; }, 2000); return true;
    },
    focus() { const h = set.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } },
  };
}
