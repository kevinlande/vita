// Publish online: a version of the CV kept up to date somewhere others can see it.
//   PDF link: a PDF in Drive that anyone with the link can see; written over each time, so the
//             link stays the same (made from the version's Word file by Google Drive).
//   GitHub Pages: a web page (index.html, and cv.pdf if wanted) in a folder of your site's
//             repository, written with a token kept only in this browser.
// In the file, on the version: v.publish = { pdf: { on, id, url }, auto } on any version but the Website;
// { gh: { on, repo, folder, pdfFrom, withPdf, side, embed }, auto } on the Website (v.web, webpane.js).
//   (pdfFrom: the version whose PDF the page offers: with withPdf a copy beside the page, else that version's own link;
//   side: the page has a sidebar with the CV's sections, webpage.js; without it, just the CV;
//   embed: also for inside a page of any site: embed.js and cv-data.js beside it, and frame.html where scripts aren't
//   allowed; (frame: the same, from when it was a choice of its own)).
// Publishing again only happens when the page would change (a hash kept in this browser).

import { renderCv } from './render.js?v=2026-12-23.06';
import { resolveStyle, metrics } from './cvstyle.js?v=2026-12-23.06';
import { embedFile, cvData } from './embed.js?v=2026-12-23.06';
import { sideBody, SIDE_CSS } from './webpage.js?v=2026-12-23.06';
import { fullUrl } from './text.js?v=2026-12-23.06';
import { syncIn, syncOut, forSave, ensureVersions, addWebsite } from './versions.js?v=2026-12-23.06';

export const TOKEN = 'vita.ghToken';
export const ghToken = () => localStorage.getItem(TOKEN) || '';
const clone = (x) => JSON.parse(JSON.stringify(x));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The CV as version vid shows it (the open CV untouched).
export function versionCv(cv, vid) {
  const c = ensureVersions(clone(forSave(cv)));
  return vid && vid !== c.current ? syncIn(c, vid, true) : c;
}

// The CV's own CSS from the page's style sheet: the rules for .cv, the fonts (at Vita's address,
// so the page can load them from anywhere), and media rules holding either.
export function cvCss(sheets = document.styleSheets) {
  const out = [];
  const keep = (r) => r.selectorText && /\.cv\b/.test(r.selectorText);
  const font = (r) => r.cssText.replace(/url\((["']?)([^"')]+)\1\)/g, (m, q, u) => 'url("' + new URL(u, r.parentStyleSheet.href || location.href).href + '")');
  for (const sh of sheets) {
    let rules; try { rules = sh.cssRules; } catch { continue; }
    for (const r of rules) {
      if (r.type === 5) out.push(font(r));   // @font-face
      else if (keep(r)) out.push(r.cssText);
      else if (r.media && r.cssRules) {
        const inner = [...r.cssRules].filter(keep).map((x) => x.cssText);
        if (inner.length) out.push('@media ' + r.media.mediaText + ' { ' + inner.join(' ') + ' }');
      }
    }
  }
  return out.join('\n');
}

// A page of its own: the CV on a sheet, as in Vita's page view, and narrow screens get the
// sheet's full width. pdf: a link to the PDF beside it. side: with a sidebar (webpage.js).
export function pageHtml(c, { css, date, pdf, title, side }) {
  const name = c.person && c.person.name ? c.person.name : 'Curriculum Vitae';
  const nm = metrics(resolveStyle(c.style)).name;
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + esc(title || name + ' – CV') + '</title><meta name="generator" content="Vita">' +
    '<style>\n' + css + '\n' +
    'html { background: #f3f1f6; } body { margin: 0; font: 14px/1.45 -apple-system, "Segoe UI", system-ui, sans-serif; color: #2a2433; --link: #33456e; }\n' +
    '.paper { background: #fff; color: #000; max-width: 8.5in; margin: 32px auto 24px; padding: 0.9in; box-shadow: 0 1px 3px rgba(0,0,0,.08), 0 10px 30px rgba(40,30,60,.08); border-radius: 3px; box-sizing: border-box; }\n' +
    '.meta { max-width: 8.5in; margin: 0 auto 40px; padding: 0 8px; display: flex; gap: 16px; justify-content: space-between; color: #6b6478; font-size: 12.5px; }\n' +
    '.meta a { color: #4b3e60; }\n' +
    '@media (max-width: 700px) { .paper { margin: 0; padding: 24px 18px; border-radius: 0; box-shadow: none; } .meta { padding: 12px 18px; } }\n' +
    '@media print { html { background: none; } .paper { margin: 0; padding: 0; box-shadow: none; max-width: none; } .meta { display: none; } }\n' +
    (side ? SIDE_CSS + '</style></head><body>\n' + sideBody({ html: renderCv(c, { date }), name, title: nm.titleSet ? nm.title : undefined, date, pdf, site: siteOf(c) }) + '\n</body></html>\n' :
    '</style></head><body>\n<main class="paper">' + renderCv(c, { date }) + '</main>\n' +
    '<p class="meta"><span>Updated ' + esc(date) + '</span>' + (pdf ? '<a href="' + esc(pdf) + '">PDF</a>' : '') + '</p>\n</body></html>\n');
}
// The page for a frame in someone's website: white, with no sheet or shadow of its own, and its links opening
// in a new tab (journals and Drive won't load in a frame). Search engines are sent to the page itself.
const FRAME = 'Vita, for a frame';
export function frameHtml(c, opts) {
  return pageHtml(c, opts).replace('content="Vita">', 'content="' + FRAME + '"><meta name="robots" content="noindex">')
    .replace('</style></head>', 'html, body { background: #fff; } .paper { margin-top: 0; margin-bottom: 0; box-shadow: none; } @media screen and (min-width: 701px) { .paper { padding: 28px 32px; } }\n</style></head>')
    .replace(/<a (?=[^>]*\bhref="[^#"])(?![^>]*\btarget=)/g, '<a target="_blank" rel="noopener" ');
}
// The page's style with its fonts in it, so one file is the whole page on any site: only the fonts the CV
// uses (a font that can't be read keeps its address).
export async function withFonts(css, font, fetchFn = fetch) {
  const parts = css.split(/(@font-face \{[^}]*\})/);
  return (await Promise.all(parts.map(async (r) => {
    if (!r.startsWith('@font-face')) return r;
    if (font !== 'lm' || /Mono/.test(r)) return '';   // (the monospaced face is only in Vita's own page view)
    const u = /url\("([^"]+)"\)/.exec(r); if (!u) return r;
    try { const got = await fetchFn(u[1]); if (!got.ok) return r; return r.replace(u[0], 'url("data:font/otf;base64,' + b64(new Uint8Array(await got.arrayBuffer())) + '")'); } catch { return r; }
  }))).join('');
}
// The Website as one file to put on any site. Its PDF button: only the version's own PDF link, as there's no copy beside it.
export async function pageFile(cv, vid, { css, date }, fetchFn) {
  const c = versionCv(cv, vid), v = cv.versions.find((x) => x.id === vid), g = (v.publish || {}).gh || {}, pdf = filePdf(cv, v);
  return pageHtml(c, { css: await withFonts(css, resolveStyle(c.style).font, fetchFn), date, pdf, side: !!g.side });
}
export function filePdf(cv, v) {
  const from = pdfSource(cv, v) || v, q = (from.publish || {}).pdf;
  return q && q.on && q.id ? pdfLink(q) : null;
}
// The person's website, for the sidebar, when the CV shows it.
function siteOf(c) {
  const w = String((c.person && c.person.website) || '').trim(); if (!w || !resolveContact(c).includes('website')) return null;
  const url = fullUrl(w); return /^https?:\/\//i.test(url) ? { url, label: w.replace(/^https?:\/\//i, '').replace(/\/$/, '') } : null;
}
const resolveContact = (c) => metrics(resolveStyle(c.style)).name.contact;

// A short hash of a string, to know whether a page changed since it was last published.
export function hashOf(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + ':' + s.length;
}

/* ---------------------------------------------------------------- GitHub */
const GH = 'https://api.github.com/repos/';
export const repoOk = (r) => /^[a-z\d-]+\/[\w.-]+$/i.test(String(r || '').trim());
// However a repository is given -> 'owner/name': its address on GitHub, or the site's (ann.github.io, whose
// repository is ann/ann.github.io); own: a username alone will do too. Anything else is left as typed.
export function repoFrom(typed, own) {
  const s = String(typed || '').trim().replace(/^git@github\.com:/i, '').replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^https?:\/\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const io = /^([a-z\d-]+)\.github\.io(?:\/.*)?$/i.exec(s); if (io) return io[1] + '/' + io[1].toLowerCase() + '.github.io';
  if (own && /^[a-z\d](?:-?[a-z\d])*$/i.test(s)) return s + '/' + s.toLowerCase() + '.github.io';
  const m = /^([a-z\d-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob|settings)\b.*)?$/i.exec(s);
  return m ? m[1] + '/' + m[2] : String(typed || '').trim();
}
const cleanFolder = (f) => String(f ?? 'cv').trim().replace(/^\/+|\/+$/g, '');
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const utf8 = (s) => new TextEncoder().encode(s);

// Where GitHub Pages shows a folder: owner.github.io/folder/ for the site's own repository,
// owner.github.io/repo/folder/ otherwise (a custom domain shows up once GitHub says so).
// The page's address: the one typed in the sheet (a site built from the repository, or copied to
// another host, isn't where GitHub Pages would put it), else GitHub Pages's.
export function pageAddress(gh) {
  const u = String(gh.url || '').trim();
  if (u) return (/^https?:\/\//i.test(u) ? u : 'https://' + u).replace(/\/?$/, '/');
  return pagesUrl(gh.repo, gh.folder ?? 'cv', gh.site);
}
export function pagesUrl(repo, folder, base) {
  const [o, r] = String(repo).trim().split('/'), f = cleanFolder(folder);
  const root = base ? base.replace(/\/?$/, '/') : 'https://' + o.toLowerCase() + '.github.io/' + (r.toLowerCase() === o.toLowerCase() + '.github.io' ? '' : r + '/');
  return root + (f ? f + '/' : '');
}

// Where the page is, as one word: a page published there is Vita's own (gh.at, or, from before that was
// kept, wherever it's set to go). After another repository or folder is chosen, it isn't until published.
export const placeOf = (gh) => String(gh.repo || '').trim().toLowerCase() + ':' + cleanFolder(gh.folder);
export const ownPage = (gh) => !!(gh && gh.live && (!gh.at || gh.at === placeOf(gh)));
const ask = (fetchFn, url, o) => Promise.resolve().then(() => fetchFn(url, o)).catch(() => { throw new Error('Couldn’t reach GitHub. Check your connection and try again.'); });
const headers = (token) => ({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
const fileUrl = (repo, path) => GH + repo.trim() + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
// A file's text in the repository, or null if there's none.
async function ghText(token, repo, path, fetchFn) {
  const r = await ask(fetchFn, fileUrl(repo, path), { headers: headers(token), cache: 'no-store' });
  if (r.status === 404) return null; if (!r.ok) throw ghError(r.status);
  try { return atob(String((await r.json()).content || '').replace(/\s/g, '')); } catch { return ''; }
}
const EMBED = ['cv-data.js', 'embed.js', 'frame.html'];
export const inPage = (gh) => !!(gh && (gh.embed || gh.frame));
const OURS = { 'cv-data.js': /'vita-cv'/, 'embed.js': /data-vita-cv/, 'frame.html': new RegExp(FRAME) };   // (files known by what's in them)
const isOurs = (n, text) => !!OURS[n] && OURS[n].test(text || '');
// The files publishing would replace that Vita didn't put there: ['cv/index.html', …].
export async function inTheWay(token, gh, names, fetchFn = fetch) {
  const f = cleanFolder(gh.folder), own = ownPage(gh), out = [];
  for (const n of names) {
    if (own && (n === 'index.html' || (n === 'cv.pdf' && gh.pdfUp))) continue;
    const text = await ghText(token, gh.repo, (f ? f + '/' : '') + n, fetchFn);
    if (text !== null && !isOurs(n, text)) out.push((f ? f + '/' : '') + n);
  }
  return out;
}

// Write one file (bytes) to the repository, unless it's already the same. -> 'same' | 'written'
export async function ghPut(token, repo, path, bytes, message, fetchFn = fetch) {
  const url = fileUrl(repo, path), head = headers(token);
  const got = await ask(fetchFn, url, { headers: head, cache: 'no-store' });
  let sha;
  if (got.ok) { const j = await got.json(); sha = j.sha; if (j.content && j.content.replace(/\s/g, '') === b64(bytes)) return 'same'; }
  else if (got.status !== 404) throw ghError(got.status);
  const put = await ask(fetchFn, url, { method: 'PUT', headers: { ...head, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: b64(bytes), ...(sha ? { sha } : {}) }) });
  if (!put.ok) throw ghError(put.status);
  return 'written';
}
function ghError(status) {
  return new Error(status === 401 ? 'GitHub didn’t accept the token. It may have expired: make a new one, and paste it in the Website’s settings.'
    : status === 403 || status === 404 ? 'GitHub said no. Check the repository’s name, and that the token is for that repository, with Contents set to Read and write.'
    : 'GitHub answered ' + status + '.');
}
// Remove one file from the repository (if it's there). -> 'gone' | 'removed'
export async function ghDelete(token, repo, path, message, fetchFn = fetch) {
  const url = fileUrl(repo, path), head = headers(token);
  const got = await ask(fetchFn, url, { headers: head, cache: 'no-store' });
  if (got.status === 404) return 'gone';
  if (!got.ok) throw ghError(got.status);
  const del = await ask(fetchFn, url, { method: 'DELETE', headers: { ...head, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, sha: (await got.json()).sha }) });
  if (!del.ok) throw ghError(del.status);
  return 'removed';
}
// Take a published page down: the files Vita put there (the rest of the site is left alone).
export async function takeDownPage(gh, token, fetchFn = fetch) {
  if (!token) throw new Error('Add the GitHub token first: Vita needs it to remove the page.');
  const f = cleanFolder(gh.folder), at = (n) => (f ? f + '/' : '') + n;
  const names = ['index.html', ...(gh.pdfUp ? ['cv.pdf'] : [])];
  for (const n of Object.keys(OURS)) if (isOurs(n, await ghText(token, gh.repo, at(n), fetchFn))) names.push(n);
  for (const n of names) await ghDelete(token, gh.repo, at(n), 'Vita: take the CV ' + ({ 'cv.pdf': 'PDF', 'cv-data.js': 'embed data', 'embed.js': 'embed script', 'frame.html': 'frame' }[n] || 'page') + ' down', fetchFn);
}

// The site's address if GitHub knows it (a custom domain), else null. (Reading it from Pages needs more than
// the token may allow; the domain is also in a file of the repository's, CNAME.)
export async function ghSite(token, repo, fetchFn = fetch) {
  try {
    const r = await fetchFn(GH + repo.trim() + '/pages', { headers: headers(token) });
    if (r.ok) { const u = (await r.json()).html_url; if (u) return u; }
    const d = ((await ghText(token, repo, 'CNAME', fetchFn)) || '').trim();
    return /^[a-z\d-]+(\.[a-z\d-]+)+$/i.test(d) ? 'https://' + d + '/' : null;
  } catch { return null; }
}

/* ---------------------------------------------------------------- publishing */
// The version whose PDF v's page offers (null: none), and the PDF's address on the page.
export function pdfSource(cv, v) {
  const g = (v.publish || {}).gh || {}; if (!g.pdfFrom) return g.withPdf ? v : null;
  return cv.versions.find((x) => x.id === g.pdfFrom) || null;
}
export function pagePdf(cv, v) {
  const p = v.publish || {}, own = p.pdf && p.pdf.on && p.pdf.id ? pdfLink(p.pdf) : null; if (!p.gh) return own;
  const from = pdfSource(cv, v); if (!from) return p.gh.pdfFrom ? null : own;
  const q = (from.publish || {}).pdf; return p.gh.withPdf || !q || !q.on || !q.id ? 'cv.pdf' : pdfLink(q);
}
// A page published from an ordinary version (before the Website was one of its own) gets its Website:
// that version itself, or, if it's the first or has a PDF link of its own, a new one that starts the same.
export function splitWebsite(cv) {
  if (!cv.versions.some((v) => !v.web && v.publish && v.publish.gh && (v.publish.gh.on || v.publish.gh.live))) return cv;
  syncOut(cv);
  for (const v of [...cv.versions]) {
    const p = v.publish, g = p && p.gh; if (v.web || !g || !(g.on || g.live)) continue;
    const upToDate = p.key && p.key === contentKey(cv, v.id), hasPdf = p.pdf && p.pdf.on;
    let w = v;
    if (v === cv.versions[0] || hasPdf) {
      let name = 'Website', id = 'web', i = 2;
      while (cv.versions.some((x) => x.name === name)) name = 'Website ' + i++;
      while (cv.versions.some((x) => x.id === id)) id = 'web' + i++;
      w = addWebsite(cv, name, v.id, id);
      w.publish = { gh: g, ...(p.auto ? { auto: true } : {}), ...(p.last ? { last: p.last } : {}) };
      if (g.withPdf || hasPdf) g.pdfFrom = v.id;
      delete p.gh;
      if (hasPdf) { if (upToDate) p.key = contentKey(cv, v.id); } else delete v.publish;
    } else {
      v.web = true; delete p.pdf; if (g.withPdf) g.pdfFrom = v.id;
      cv.versions.push(cv.versions.splice(cv.versions.indexOf(v), 1)[0]);
    }
    if (g.withPdf && g.live) g.pdfUp = true;
    g.on = true;
    if (p.key || w.publish.key) w.publish.key = upToDate ? contentKey(cv, w.id) : 'old';
  }
  return cv;
}
// Publish version vid. deps: { storage, toDocx, css, date, token, fetchFn, force, replace }. (Without replace,
// files in the way that aren't Vita's stop it: an error with .there, their paths.)
// -> { did: [...], pdfUrl, pageUrl, pdfId, pdfAt, same } ; pdfId: a new file to remember, and pdfAt its
// link when that can't be told from the id (Dropbox).
export async function publishVersion(cv, vid, deps) {
  const v = cv.versions.find((x) => x.id === vid), p = (v && v.publish) || {};
  const c = versionCv(cv, vid), out = { did: [] };
  const pdfUrl = v ? pagePdf(cv, v) : null, copyOf = p.gh && p.gh.on && pdfUrl === 'cv.pdf' ? pdfSource(cv, v) : null;
  const html = pageHtml(c, { css: deps.css, date: deps.date, pdf: pdfUrl, side: !!(p.gh && p.gh.side) });
  const { last, key: _k, ...pk } = p;   // (when it was last published isn't part of what's published, nor whether it's live)
  if (pk.gh) pk.gh = { ...pk.gh, live: undefined, pdfUp: undefined, at: undefined, where: undefined, embedUp: undefined };
  const more = copyOf && copyOf !== v ? hashOf(pageHtml(versionCv(cv, copyOf.id), { css: '', date: '' })) : '';   // (the PDF's own content)
  const key = hashOf(html + JSON.stringify(pk) + more);
  if (!deps.force && deps.lastHash === key) return { ...out, same: true, key };
  // Someone else's page there (or theirs from before Vita): asked about before anything goes up.
  if (p.gh && p.gh.on && deps.token && !deps.replace) {
    const there = await inTheWay(deps.token, p.gh, ['index.html', ...(copyOf ? ['cv.pdf'] : []), ...(inPage(p.gh) ? EMBED : [])], deps.fetchFn);
    if (there.length) throw Object.assign(new Error('There’s already ' + (there.some((x) => /index\.html$/.test(x)) ? 'a page' : 'a file with that name') + ' at ' + pageAddress(p.gh).replace(/^https?:\/\//, '') + '. Nothing was published.'), { there });
  }
  let pdf = null;
  if (p.pdf && p.pdf.on) {
    if (!deps.storage.publishPdf) throw new Error('A PDF needs Google Drive: sign in with Google.');
    const name = (c.person.name || 'CV') + ' – CV (' + v.name + ', published by Vita).pdf';
    const r = await deps.storage.publishPdf(name, deps.toDocx(c), p.pdf && p.pdf.id);
    pdf = r.pdf;
    if (!(p.pdf && p.pdf.id === r.id && p.pdf.url === r.url)) { out.pdfId = r.id; if (r.url) out.pdfAt = r.url; }
    out.pdfUrl = pdfLink(r); out.did.push('the PDF link');
  }
  if (copyOf && !(pdf && copyOf === v)) {
    if (!deps.storage.pdfOf) throw new Error('A PDF needs Google Drive: sign in with Google.');
    pdf = await deps.storage.pdfOf(deps.toDocx(versionCv(cv, copyOf.id)));   // (nothing kept there)
  }
  if (p.gh && p.gh.on) {
    if (!deps.token) throw new Error('Add a GitHub token in the Website’s settings (it’s kept in each browser).');
    const f = cleanFolder(p.gh.folder), at = (n) => (f ? f + '/' : '') + n;
    await ghPut(deps.token, p.gh.repo, at('index.html'), utf8(html), 'Vita: update the CV page', deps.fetchFn);
    if (copyOf) { await ghPut(deps.token, p.gh.repo, at('cv.pdf'), pdf, 'Vita: update the CV PDF', deps.fetchFn); out.pdfUp = true; }
    else if (p.gh.pdfUp && ownPage(p.gh)) await ghDelete(deps.token, p.gh.repo, at('cv.pdf'), 'Vita: the page no longer offers a PDF', deps.fetchFn);   // (only one Vita put there)
    if (inPage(p.gh)) {   // (the script last: it needs the others)
      const files = { 'cv-data.js': cvData(html), 'frame.html': frameHtml(c, { css: deps.css, date: deps.date, pdf: pdfUrl, side: !!p.gh.side }), 'embed.js': embedFile() };
      for (const n of Object.keys(files)) await ghPut(deps.token, p.gh.repo, at(n), utf8(files[n]), 'Vita: update the CV for other pages (' + n + ')', deps.fetchFn);
      out.embedUp = true;
    }
    out.pageAt = placeOf(p.gh); out.pageUrl = pageAddress({ ...p.gh, folder: f });
    out.did.push('the web page');
  }
  out.key = hashOf(html + JSON.stringify({ ...pk, pdf: out.pdfId ? { ...p.pdf, id: out.pdfId, url: out.pdfAt } : p.pdf }) + more);
  return out;
}
// What a version would publish, as a key, kept with the version when published (v.publish.key):
// another key after a save means changes not yet online. (Leaves out the date and the app's own
// styles, so a new day or a Vita update doesn't count as a change, and the settings that aren't output;
// the sidebar counts by its setting, in pk, as it's made from the same content.)
export function contentKey(cv, vid) {
  const v = cv.versions.find((x) => x.id === vid), p = (v && v.publish) || {};
  const pdfUrl = v ? pagePdf(cv, v) : null, copyOf = pdfUrl === 'cv.pdf' ? pdfSource(cv, v) : null;
  const html = pageHtml(versionCv(cv, vid), { css: '', date: '', pdf: pdfUrl }) + (copyOf && copyOf !== v ? hashOf(pageHtml(versionCv(cv, copyOf.id), { css: '', date: '' })) : '');
  const { last, key, auto, ...pk } = p;
  if (pk.gh) pk.gh = { ...pk.gh, live: undefined, pdfUp: undefined, at: undefined, where: undefined, embedUp: undefined };
  return hashOf(html + JSON.stringify(pk));
}
// A published PDF's link: Dropbox's, kept with it, or Drive's, made from its id.
export const pdfLink = (pdf) => pdf.url || driveLink(pdf.id);
// The code that shows an address in a frame, in any website; for a PDF in Drive, Drive's own viewer.
export const frameCode = (url, title, height = 800) => '<iframe src="' + esc(url) + '" title="' + esc(title) + '" width="100%" height="' + height + '" style="border:0" loading="lazy"></iframe>';
// The code for a page of any site, base being the published page's address: the script puts the CV in the div in
// place of what's there; without it there's the frame, and without that the link.
export const embedSnippet = (base) => '<div data-vita-cv>\n' + frameCode(base + 'frame.html', 'Curriculum vitae') + '\n<p><a href="' + esc(base) + '">Curriculum vitae: open as a page</a></p>\n</div>\n<script src="' + esc(base) + 'embed.js" defer></script>';
export const pdfFrame = (pdf) => (pdf.url || !pdf.id ? null : 'https://drive.google.com/file/d/' + pdf.id + '/preview');
export const driveLink = (id) => 'https://drive.google.com/file/d/' + id + '/view';
// Set to publish (and so published again after saves)…
export const isPublished = (v) => !!(v.publish && ((v.publish.pdf && v.publish.pdf.on) || (v.publish.gh && v.publish.gh.on)));
// …and actually out there: a PDF with its link on, or a page that went up.
export const isLive = (v) => !!(v.publish && ((v.publish.pdf && v.publish.pdf.on && v.publish.pdf.id) || (v.publish.gh && v.publish.gh.on && v.publish.gh.live)));
