// The published web page with a sidebar: the CV's sections listed beside it, the one being read
// marked, and on a phone a Sections menu in a bar at the top. The CV itself is as in the plain page
// (publish.js pageHtml). The links work without scripts; the script marks the section and closes the menu.

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const words = (html) => html.replace(/<[^>]*>/g, '').trim();
// "Fellowships, Grants, &amp; Awards" -> "fellowships-grants-and-awards" (letters of any alphabet)
const slug = (t) => t.replace(/&amp;/g, ' and ').replace(/&[a-z#0-9]+;/gi, ' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

// The rendered CV with an id on each section: { html, secs: [{ id, title }] } (titles as HTML text).
export function withIds(html) {
  const used = new Set(['cv', 'menu']), secs = [];
  const out = html.replace(/<section class="(sec k-[^"]*)"([^>]*)><h2><span class="tt">([\s\S]*?)<\/span>(?=<span class="note">|<\/h2>)/g, (m, cls, attrs, tt) => {
    const title = words(tt), base = slug(title) || 'section'; let id = base;
    for (let i = 2; used.has(id); i++) id = base + '-' + i;
    used.add(id); secs.push({ id, title: title || 'Untitled' });
    return m.replace('<section ', '<section id="' + id + '" ');
  });
  return { html: out, secs };
}

const ic = (d) => '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const DOWN = 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14', LIST = 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01';

// name: the person's; title: what the CV calls itself, under it ('' for nothing); site: { url, label } of their website, if the CV shows it; pdf: its address.
export function sideBody({ html, name, title = 'Curriculum Vitae', date, pdf, site }) {
  const under = title ? '<span>' + esc(title) + '</span>' : '';
  const { html: cv, secs } = withIds(html);
  const items = secs.map((s) => '<li><a href="#' + esc(s.id) + '">' + s.title + '</a></li>').join('');
  return '<a class="skip" href="#cv">Skip to the CV</a>\n' +
    '<header class="topbar"><a class="who" href="#cv">' + esc(name) + under + '</a>' +
    (items ? '<details id="menu"><summary>' + ic(LIST) + ' Sections</summary><nav aria-label="Sections"><ol>' + items + '</ol></nav></details>' : '') +
    (pdf ? '<a class="pdf" href="' + esc(pdf) + '">PDF</a>' : '') + '</header>\n' +
    '<div class="site"><aside class="toc" aria-label="About this CV"><a class="who" href="#cv">' + esc(name) + under + '</a>' +
    (items ? '<nav aria-label="Sections"><ol>' + items + '</ol></nav>' : '') +
    (pdf ? '<a class="pdf" href="' + esc(pdf) + '">' + ic(DOWN) + ' PDF</a>' : '') +
    '<p class="upd">Updated ' + esc(date) + (site ? '<br><a href="' + esc(site.url) + '">' + esc(site.label) + '</a>' : '') + '</p></aside>\n' +
    '<main class="paper" id="cv" tabindex="-1">' + cv + '</main></div>\n' +
    '<p class="meta"><span>Updated ' + esc(date) + '</span>' + (site ? '<a href="' + esc(site.url) + '">' + esc(site.label) + '</a>' : '') + '</p>\n' +
    '<script>' + SCRIPT + '</script>';
}

const SCRIPT = `
(function () {
  var secs = [].slice.call(document.querySelectorAll('.paper .sec[id]')), links = [].slice.call(document.querySelectorAll('.toc nav a, #menu nav a')), menu = document.getElementById('menu'), cur = null;
  function mark(id) {
    if (id === cur) return; cur = id;
    links.forEach(function (a) { if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    var a = document.querySelector('.toc nav a[aria-current]'), t = document.querySelector('.toc');
    if (a && t && t.scrollHeight > t.clientHeight) { var r = a.getBoundingClientRect(), b = t.getBoundingClientRect(); if (r.top < b.top + 20) t.scrollTop -= b.top + 20 - r.top; else if (r.bottom > b.bottom - 20) t.scrollTop += r.bottom - b.bottom + 20; }
  }
  // The section being read: the last one begun above a quarter of the way down (at the foot, the last one;
  // one just picked stays marked until the page is scrolled by hand).
  var picked = null;
  function spy() {
    if (!secs.length) return;
    if (picked) { mark(picked); return; }
    var best = secs[0], y = innerHeight * 0.25;
    secs.forEach(function (s) { if (s.getBoundingClientRect().top <= y) best = s; });
    if (scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 4) best = secs[secs.length - 1];
    mark(best.id);
  }
  links.forEach(function (a) { a.addEventListener('click', function () { picked = a.getAttribute('href').slice(1); mark(picked); if (menu) menu.open = false; }); });
  ['wheel', 'touchmove', 'keydown', 'mousedown'].forEach(function (k) { addEventListener(k, function (e) { if (!(e.target.closest && e.target.closest('nav'))) picked = null; }, { passive: true }); });
  if (menu) {
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
    document.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  }
  addEventListener('scroll', spy, { passive: true }); addEventListener('resize', spy); spy();
})();
`;

export const SIDE_CSS = `
html { scroll-behavior: smooth; scroll-padding-top: 20px; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
.skip { position: absolute; left: -9999px; top: 8px; z-index: 10; background: #fff; color: #2a2433; padding: 12px 14px; border-radius: 6px; }
.skip:focus { left: 12px; }
.site { display: grid; grid-template-columns: 240px minmax(0, 8.5in); gap: 32px; justify-content: center; padding: 0 24px; }
.site .paper { width: 100%; max-width: none; margin: 32px 0 48px; }
.paper:focus { outline: none; }
.who { display: block; font: 600 19px/1.25 "Iowan Old Style", Georgia, serif; color: #2a2433; text-decoration: none; }
.who span { display: block; font: italic 400 14px/1.4 "Iowan Old Style", Georgia, serif; color: #615a6e; }
.toc { position: sticky; top: 0; align-self: start; max-height: 100vh; overflow-y: auto; padding: 32px 3px 24px; box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 18px; }
.toc > * { flex: none; }
.toc nav { width: 100%; }
nav ol { list-style: none; margin: 0; padding: 0; }
.toc nav a { display: flex; align-items: center; min-height: 32px; box-sizing: border-box; padding: 4px 10px 4px 12px; border-left: 3px solid #d6d0e0; color: #4b4458; text-decoration: none; font-size: 13.5px; line-height: 1.3; }
.toc nav a:hover { color: #2a2433; background: #e9e5f0; }
.toc nav a[aria-current] { border-left-color: #6a5a82; color: #2a2433; font-weight: 600; background: #e9e5f0; }
.pdf { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 14px; border-radius: 8px; background: #6a5a82; color: #fff; text-decoration: none; font-size: 13px; font-weight: 500; }
.toc .upd { color: #615a6e; font-size: 12.5px; line-height: 1.7; margin: 0; } .toc .upd a { color: #4b3e60; }
.site ~ .meta, .topbar { display: none; }
:is(.toc, .topbar, .skip) a:focus-visible, .skip:focus-visible, .topbar summary:focus-visible { outline: 2px solid #6a5a82; outline-offset: 2px; }
@media (max-width: 1000px) {
  html { scroll-padding-top: 72px; }
  .site { display: block; padding: 0; } .toc { display: none; }
  .site .paper { max-width: 8.5in; margin: 24px auto; }
  .site ~ .meta { display: flex; }
  .topbar { display: flex; align-items: center; gap: 10px; position: sticky; top: 0; z-index: 5; padding: 6px 12px 6px 18px; background: #f3f1f6; border-bottom: 1px solid #d6d0e0; }
  .topbar .who { flex: 1; min-width: 0; padding: 4px 0; font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .topbar .who span { font-size: 12.5px; }
  .topbar summary { list-style: none; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; box-sizing: border-box; padding: 0 14px; border-radius: 8px; border: 1px solid #8a8595; background: #fff; color: #2a2433; font-size: 14px; font-weight: 500; cursor: pointer; }
  .topbar summary::-webkit-details-marker { display: none; }
  .topbar .pdf { min-height: 44px; font-size: 14px; }
  .topbar nav { position: absolute; left: 0; right: 0; top: 100%; max-height: calc(100vh - 80px); overflow-y: auto; background: #fff; border-bottom: 1px solid #d6d0e0; box-shadow: 0 12px 24px rgba(40,30,60,.14); }
  .topbar ol { padding: 6px 10px 10px; }
  .topbar nav a { display: flex; align-items: center; min-height: 44px; padding: 0 10px; border-radius: 6px; color: #2a2433; text-decoration: none; font-size: 15px; }
  .topbar nav a[aria-current] { background: #e9e5f0; font-weight: 600; }
}
@media (max-width: 700px) { .site .paper { margin: 0; } }
@media print { .toc, .topbar, .skip, .site ~ .meta { display: none !important; } .site { display: block; padding: 0; } .site .paper { margin: 0; } }
`;
