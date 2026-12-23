// The published CV inside a page of any site: files written beside the web page. A page there with the code
// (embedSnippet, publish.js) gets the CV between its own menu and footer, where scripts are allowed; where
// they're taken out, the frame in the code shows instead, and where that goes too, a link.
//   embed.js     what shows the CV. Hosts may have browsers keep it for weeks, so the CV isn't in it.
//   cv-data.js   the CV: a script too, as a page elsewhere may load one but not read a file; asked for with
//                a new address every ten minutes, so publishing again is all it takes to update.
// The CV goes in a shadow root: the site's styles and the CV's (both may have a .cv) stay apart.
// Section links are worked by the script, as an address's #talks doesn't reach into a shadow root.

// (Runs on the site, as text: nothing from outside the function but its arguments.)
/* c8 ignore start */
function place(script, CSS) {
  const host = document.querySelector('[data-vita-cv]');
  if (!host || !script || host.shadowRoot) return;
  const from = new URL('index.html', script.src);
  new Promise((ok, no) => {
    document.addEventListener('vita-cv', (e) => ok(e.detail), { once: true });
    const s = document.createElement('script'); s.onerror = () => no(new Error('no cv-data.js'));
    s.src = new URL('cv-data.js?' + Math.floor(Date.now() / 600000), from).href; document.head.append(s);
  }).then((text) => {
    const page = new DOMParser().parseFromString(text, 'text/html'), cv = page.querySelector('article.cv');
    if (!cv) throw new Error('no CV in the page');
    const css = [...page.querySelectorAll('style')].map((s) => s.textContent).join('\n');
    // Fonts only load from the page's own styles, not a shadow root's.
    const fonts = css.match(/@font-face\s*\{[^}]*\}/g);
    if (fonts) { const st = document.createElement('style'); st.textContent = fonts.join('\n'); document.head.append(st); }
    const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
    const link = (href, words, cls) => { const a = el('a', cls, words); a.href = href; return a; };

    // The site's own type and ink for the list of sections; a sheet of paper only on a dark or coloured page.
    const look = getComputedStyle(host), wrap = el('div', 'vita');
    let bg = null;
    for (let e = host; e; e = e.parentElement) {
      const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.5)) { bg = m.slice(0, 3).map(Number); break; }
    }
    // (A builder's box with no background shows the site through it, which can't be seen from here: white then.)
    const boxed = !bg && window.top !== window; if (boxed) wrap.classList.add('boxed');
    bg = bg || [255, 255, 255];
    if (Math.min(...bg) >= 238) wrap.classList.add('flat');
    wrap.style.setProperty('--page', 'rgb(' + bg.join(',') + ')'); wrap.style.setProperty('--ink', boxed ? '#222' : look.color); wrap.style.setProperty('--face', look.fontFamily);

    const secs = [...cv.querySelectorAll('.sec[id]')], pdf = page.querySelector('a.pdf, .meta a[href$=".pdf"], .meta a[href*="drive.google.com"], .meta a[href*="www.dropbox.com"]');
    const list = () => { const ol = el('ol'); for (const s of secs) ol.append(el('li', '', link('#' + s.id, (s.querySelector('h2 .tt') || s).textContent))); const nav = el('nav', '', ol); nav.setAttribute('aria-label', 'Sections of the CV'); return nav; };
    const pdfLink = () => pdf ? [link(new URL(pdf.getAttribute('href'), from).href, 'PDF', 'get')] : [];
    const upd = page.querySelector('.meta span'), when = () => upd ? [el('p', 'when', upd.textContent)] : [];
    for (const a of cv.querySelectorAll('a[href]')) a.href = new URL(a.getAttribute('href'), from).href;
    const paper = el('div', 'paper', document.importNode(cv, true)); paper.id = 'cv'; paper.tabIndex = -1;
    let menu = null;
    if (secs.length) {
      wrap.classList.add('listed');
      menu = el('details', '', el('summary', '', 'Sections'), list());
      wrap.append(link('#cv', 'Skip to the CV', 'over'), el('div', 'strip', menu, ...pdfLink()), el('div', 'side', list(), ...pdfLink(), ...when()));
    } else if (pdf) wrap.append(el('div', 'strip', ...pdfLink()));
    wrap.append(paper, el('div', 'foot', ...when()));
    // In a site builder's own box (Wix, Google Sites): links out in a new tab, as journals don't load in one.
    if (window.top !== window) for (const a of wrap.querySelectorAll('a[href]')) if (a.getAttribute('href')[0] !== '#') { a.target = '_blank'; a.rel = 'noopener'; }
    const root = host.attachShadow({ mode: 'open' }), st = el('style'); st.textContent = css.replace(/@font-face\s*\{[^}]*\}/g, '') + CSS; root.append(st, wrap);

    // A menu of the site's that stays at the top: keep clear of it.
    const strip = root.querySelector('.strip');
    function clear() {
      let h = 0;
      for (let e = document.elementFromPoint(innerWidth / 2, 1); e; e = e.parentElement) {
        if (e === host) break;
        const p = getComputedStyle(e).position, r = e.getBoundingClientRect();
        if ((p === 'fixed' || p === 'sticky') && r.top <= 1 && r.height < innerHeight / 2) h = Math.max(h, r.bottom);
      }
      wrap.style.setProperty('--top', h + 'px'); return h;
    }
    const links = [...root.querySelectorAll('nav a')], side = root.querySelector('.side');
    const find = (hash) => { let id = hash.slice(1); try { id = decodeURIComponent(id); } catch { /* as it is */ } return id && root.getElementById(id); };
    let picked = null, cur = null;
    function mark(id) {
      if (id === cur) return; cur = id;
      for (const a of links) if (find(a.hash) === root.getElementById(id)) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      const a = side && side.querySelector('[aria-current]');
      if (a && side.scrollHeight > side.clientHeight) { const r = a.getBoundingClientRect(), b = side.getBoundingClientRect(); if (r.top < b.top + 20) side.scrollTop -= b.top + 20 - r.top; else if (r.bottom > b.bottom - 20) side.scrollTop += r.bottom - b.bottom + 20; }
    }
    function spy() {
      clear(); if (!links.length) return;
      if (picked) { mark(picked); return; }
      const all = [...root.querySelectorAll('.sec[id]')], y = innerHeight * 0.25; let best = all[0];
      for (const s of all) if (s.getBoundingClientRect().top <= y) best = s;
      mark(best.id);
    }
    function go(hash, smooth) {
      const t = find(hash); if (!t) return false;
      const off = () => clear() + (strip && strip.offsetHeight || 0) + 16;
      t.tabIndex = -1; t.focus({ preventScroll: true });
      const calm = !smooth || matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: t.getBoundingClientRect().top + scrollY - off(), behavior: calm ? 'instant' : 'smooth' });
      if (t.id !== 'cv') { picked = t.id; mark(picked); } return true;
    }
    root.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); if (menu) menu.open = false;
      try { if (a.hash !== location.hash) history.pushState(null, '', a.hash); } catch { /* a site builder's box: no address of its own */ }
      go(a.hash, true);
    });
    if (menu) {
      root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
      document.addEventListener('click', (e) => { if (menu.open && !e.composedPath().includes(menu)) menu.open = false; });
    }
    for (const k of ['wheel', 'touchmove', 'keydown', 'mousedown']) addEventListener(k, (e) => { const t = e.composedPath()[0]; if (!(t.closest && t.closest('nav'))) picked = null; }, { passive: true });
    addEventListener('scroll', spy, { passive: true }); addEventListener('resize', spy); addEventListener('popstate', () => go(location.hash));
    spy();
    // An address with a section (…/cv.html#talks): once the fonts have settled the lines.
    if (location.hash) { go(location.hash); if (document.fonts) document.fonts.ready.then(() => { if (picked) go(location.hash); }); }
  }).catch((err) => { console.warn('Vita: the CV didn’t load (' + err.message + ').'); });   // (the link in the div stays)
}
/* c8 ignore stop */

// Widths go by the room the CV has in the page (@container), not the window's.
const CSS = `
:host { display: block; container-type: inline-size; }
.vita { all: initial; display: block; color: var(--ink); font: 15px/1.45 var(--face); --link: #33456e; }
.vita .paper { max-width: 8.5in; margin: 0 auto; padding: .7in; outline: none; }
.vita.flat .paper { background: none; box-shadow: none; border-radius: 0; padding: 0; max-width: 7.2in; }
.vita.boxed { background: #fff; padding: 16px; }
.vita .sec:focus { outline: none; }
.vita nav a, .vita summary, .vita .when { color: var(--ink); font-family: var(--face); }
.vita ol { list-style: none; margin: 0; padding: 0; }
.vita nav a { display: flex; align-items: center; box-sizing: border-box; text-decoration: none; line-height: 1.3; }
.vita nav a:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); }
.vita nav a[aria-current] { font-weight: 600; background: color-mix(in srgb, var(--ink) 9%, transparent); }
.vita .get, .vita summary { display: inline-flex; align-items: center; box-sizing: border-box; min-height: 44px; padding: 0 16px; border: 1px solid color-mix(in srgb, var(--ink) 65%, transparent); border-radius: 6px; color: var(--ink); font: 500 14px/1 var(--face); text-decoration: none; cursor: pointer; }
.vita :is(a, summary):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.vita .when { margin: 0; font-size: 13px; }
.vita .side { display: none; }
.vita .over { position: absolute; left: -9999px; } .vita .over:focus { left: auto; z-index: 3; padding: 12px 14px; background: #fff; color: #222; }
.vita .strip { position: sticky; top: var(--top, 0px); z-index: 2; display: flex; gap: 10px; align-items: center; padding: 8px 0; margin-bottom: 14px; background: var(--page); }
.vita summary { list-style: none; background: #fff; color: #222; border-color: #767676; } .vita summary::after { content: "▾"; margin-left: 8px; } .vita summary::-webkit-details-marker { display: none; }
.vita .strip .get { background: #fff; color: #222; border-color: #767676; }
.vita .strip nav { position: absolute; left: 0; top: 100%; width: min(100%, 340px); max-height: calc(100vh - var(--top, 0px) - 90px); overflow-y: auto; background: #fff; border: 1px solid #ccc; border-radius: 8px; box-shadow: 0 12px 28px rgba(0,0,0,.18); }
.vita .strip nav a { min-height: 44px; padding: 0 14px; color: #222; font-size: 15px; } .vita .strip nav a:is(:hover, [aria-current]) { background: #eee; }
.vita .foot { margin-top: 20px; }
@container (min-width: 860px) {
  .vita.listed { display: grid; grid-template-columns: 200px minmax(0, 1fr); column-gap: 40px; }
  .vita.listed .strip, .vita.listed .foot { display: none; }
  .vita.listed .side { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; position: sticky; top: calc(var(--top, 0px) + 16px); align-self: start; max-height: calc(100vh - var(--top, 0px) - 32px); overflow-y: auto; box-sizing: border-box; padding: 3px; }
  .vita.listed .side > * { flex: none; } .vita .side nav { width: 100%; }
  .vita .side nav a { min-height: 32px; padding: 4px 8px 4px 12px; font-size: 14px; border-left: 3px solid color-mix(in srgb, var(--ink) 20%, transparent); }
  .vita .side nav a[aria-current] { border-left-color: var(--ink); }
  .vita .side .get { min-height: 36px; }
  .vita.listed .paper { margin: 0; width: 100%; box-sizing: border-box; }
}
@media print { .vita.listed { display: block; } .vita .strip, .vita.listed .side, .vita .over, .vita .foot { display: none !important; } .vita .paper { padding: 0; max-width: none; } }
`;

// The files.
export const embedFile = () => '// Made by Vita: puts the CV beside this file into a page of a site.\n(' + place.toString() + ')(document.currentScript || document.querySelector(\'script[src$="embed.js"]\'), ' + JSON.stringify(CSS) + ');\n';
export const cvData = (html) => '// Made by Vita: the CV, for embed.js.\ndocument.dispatchEvent(new CustomEvent(\'vita-cv\', { detail: ' + JSON.stringify(html) + ' }));\n';
