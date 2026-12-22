// Publish online: a version of the CV kept up to date somewhere others can see it.
//   PDF link: a PDF in Drive that anyone with the link can see; written over each time, so the
//             link stays the same (made from the version's Word file by Google Drive).
//   GitHub Pages: a web page (index.html, and cv.pdf if wanted) in a folder of your site's
//             repository, written with a token kept only in this browser.
// In the file, on the version: v.publish = { pdf: { on, id }, gh: { on, repo, folder, withPdf, side, embed }, auto }
//   (side: the page has a sidebar with the CV's sections, webpage.js; without it, just the CV;
//   embed: with embed.js beside it, to put the CV inside a page of the site, embed.js).
// Publishing again only happens when the page would change (a hash kept in this browser).

import { renderCv } from './render.js?v=2026-12-22.08';
import { resolveStyle, metrics } from './cvstyle.js?v=2026-12-22.08';
import { embedFile } from './embed.js?v=2026-12-22.08';
import { sideBody, SIDE_CSS } from './webpage.js?v=2026-12-22.08';
import { fullUrl } from './text.js?v=2026-12-22.08';
import { syncIn, forSave, ensureVersions } from './versions.js?v=2026-12-22.08';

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
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + esc(title || name + ' – CV') + '</title><meta name="generator" content="Vita">' +
    '<style>\n' + css + '\n' +
    'html { background: #f3f1f6; } body { margin: 0; font: 14px/1.45 -apple-system, "Segoe UI", system-ui, sans-serif; color: #2a2433; --link: #33456e; }\n' +
    '.paper { background: #fff; color: #000; max-width: 8.5in; margin: 32px auto 24px; padding: 0.9in; box-shadow: 0 1px 3px rgba(0,0,0,.08), 0 10px 30px rgba(40,30,60,.08); border-radius: 3px; box-sizing: border-box; }\n' +
    '.meta { max-width: 8.5in; margin: 0 auto 40px; padding: 0 8px; display: flex; gap: 16px; justify-content: space-between; color: #6b6478; font-size: 12.5px; }\n' +
    '.meta a { color: #4b3e60; }\n' +
    '@media (max-width: 700px) { .paper { margin: 0; padding: 24px 18px; border-radius: 0; box-shadow: none; } .meta { padding: 12px 18px; } }\n' +
    '@media print { html { background: none; } .paper { margin: 0; padding: 0; box-shadow: none; max-width: none; } .meta { display: none; } }\n' +
    (side ? SIDE_CSS + '</style></head><body>\n' + sideBody({ html: renderCv(c, { date }), name, date, pdf, site: siteOf(c) }) + '\n</body></html>\n' :
    '</style></head><body>\n<main class="paper">' + renderCv(c, { date }) + '</main>\n' +
    '<p class="meta"><span>Updated ' + esc(date) + '</span>' + (pdf ? '<a href="' + esc(pdf) + '">PDF</a>' : '') + '</p>\n</body></html>\n');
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
export const repoOk = (r) => /^[\w.-]+\/[\w.-]+$/.test(String(r || '').trim());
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
// The page's folder as a page of the site should name it: on your own site just its path (so www. or
// not doesn't matter); a GitHub Pages address in full, as pages anywhere may load from it.
export function embedBase(gh) {
  const u = pageAddress(gh);
  try { return String(gh.url || '').trim() ? new URL(u).pathname : u; } catch { return u; }
}
export function pagesUrl(repo, folder, base) {
  const [o, r] = String(repo).trim().split('/'), f = cleanFolder(folder);
  const root = base ? base.replace(/\/?$/, '/') : 'https://' + o.toLowerCase() + '.github.io/' + (r.toLowerCase() === o.toLowerCase() + '.github.io' ? '' : r + '/');
  return root + (f ? f + '/' : '');
}

// Write one file (bytes) to the repository, unless it's already the same. -> 'same' | 'written'
export async function ghPut(token, repo, path, bytes, message, fetchFn = fetch) {
  const url = GH + repo.trim() + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
  const head = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const got = await fetchFn(url, { headers: head, cache: 'no-store' });
  let sha;
  if (got.ok) { const j = await got.json(); sha = j.sha; if (j.content && j.content.replace(/\s/g, '') === b64(bytes)) return 'same'; }
  else if (got.status !== 404) throw ghError(got.status);
  const put = await fetchFn(url, { method: 'PUT', headers: { ...head, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: b64(bytes), ...(sha ? { sha } : {}) }) });
  if (!put.ok) throw ghError(put.status);
  return 'written';
}
function ghError(status) {
  return new Error(status === 401 ? 'GitHub didn’t accept the token (it may have expired).'
    : status === 403 || status === 404 ? 'GitHub said no: check the repository’s name, and that the token can write its contents.'
    : 'GitHub answered ' + status + '.');
}
// Remove one file from the repository (if it's there). -> 'gone' | 'removed'
export async function ghDelete(token, repo, path, message, fetchFn = fetch) {
  const url = GH + repo.trim() + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
  const head = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const got = await fetchFn(url, { headers: head, cache: 'no-store' });
  if (got.status === 404) return 'gone';
  if (!got.ok) throw ghError(got.status);
  const del = await fetchFn(url, { method: 'DELETE', headers: { ...head, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, sha: (await got.json()).sha }) });
  if (!del.ok) throw ghError(del.status);
  return 'removed';
}
// Take a published page down: its index.html and cv.pdf (the rest of the site is left alone).
export async function takeDownPage(gh, token, fetchFn = fetch) {
  if (!token) throw new Error('Add the GitHub token first: Vita needs it to remove the page.');
  const f = cleanFolder(gh.folder), at = (n) => (f ? f + '/' : '') + n;
  for (const n of ['index.html', 'cv.pdf', 'embed.js']) await ghDelete(token, gh.repo, at(n), 'Vita: take the CV ' + (n === 'cv.pdf' ? 'PDF' : n === 'embed.js' ? 'embed script' : 'page') + ' down', fetchFn);
}

// The site's address if GitHub knows it (a custom domain), else null.
export async function ghSite(token, repo, fetchFn = fetch) {
  try {
    const r = await fetchFn(GH + repo.trim() + '/pages', { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } });
    return r.ok ? (await r.json()).html_url || null : null;
  } catch { return null; }
}

/* ---------------------------------------------------------------- publishing */
// Publish version vid. deps: { storage, toDocx, css, date, token, fetchFn, force }.
// -> { did: [...], pdfUrl, pageUrl, pdfId, pdfAt, same } ; pdfId: a new file to remember, and pdfAt its
// link when that can't be told from the id (Dropbox).
export async function publishVersion(cv, vid, deps) {
  const v = cv.versions.find((x) => x.id === vid), p = (v && v.publish) || {};
  const c = versionCv(cv, vid), out = { did: [] };
  const wantPdf = (p.pdf && p.pdf.on) || (p.gh && p.gh.on && p.gh.withPdf);
  const pdfUrl = p.pdf && p.pdf.on && p.pdf.id ? pdfLink(p.pdf) : null;
  const html = pageHtml(c, { css: deps.css, date: deps.date, pdf: p.gh && p.gh.withPdf ? 'cv.pdf' : pdfUrl, side: !!(p.gh && p.gh.side) });
  const { last, key: _k, ...pk } = p;   // (when it was last published isn't part of what's published, nor whether it's live)
  if (pk.gh) pk.gh = { ...pk.gh, live: undefined };
  const key = hashOf(html + JSON.stringify(pk));
  if (!deps.force && deps.lastHash === key) return { ...out, same: true, key };
  let pdf = null;
  if (wantPdf) {
    if (!deps.storage.publishPdf) throw new Error('A PDF needs Google Drive: sign in with Google.');
    const name = (c.person.name || 'CV') + ' – CV (' + v.name + ', published by Vita).pdf';
    const r = await deps.storage.publishPdf(name, deps.toDocx(c), p.pdf && p.pdf.id);
    pdf = r.pdf;
    if (!(p.pdf && p.pdf.id === r.id && p.pdf.url === r.url)) { out.pdfId = r.id; if (r.url) out.pdfAt = r.url; }
    if (p.pdf && p.pdf.on) { out.pdfUrl = pdfLink(r); out.did.push('the PDF link'); }
  }
  if (p.gh && p.gh.on) {
    if (!deps.token) throw new Error('Add a GitHub token in Publish online (it’s kept in each browser).');
    const f = cleanFolder(p.gh.folder), at = (n) => (f ? f + '/' : '') + n;
    await ghPut(deps.token, p.gh.repo, at('index.html'), utf8(html), 'Vita: update the CV page', deps.fetchFn);
    if (p.gh.withPdf && pdf) await ghPut(deps.token, p.gh.repo, at('cv.pdf'), pdf, 'Vita: update the CV PDF', deps.fetchFn);
    if (p.gh.embed) await ghPut(deps.token, p.gh.repo, at('embed.js'), utf8(embedFile()), 'Vita: the script that puts the CV in a page', deps.fetchFn);
    out.pageUrl = pageAddress({ ...p.gh, folder: f });
    out.did.push('the web page');
  }
  out.key = hashOf(html + JSON.stringify({ ...pk, pdf: out.pdfId ? { ...p.pdf, id: out.pdfId, url: out.pdfAt } : p.pdf }));
  return out;
}
// What a version would publish, as a key, kept with the version when published (v.publish.key):
// another key after a save means changes not yet online. (Leaves out the date and the app's own
// styles, so a new day or a Vita update doesn't count as a change, and the settings that aren't output;
// the sidebar counts by its setting, in pk, as it's made from the same content.)
export function contentKey(cv, vid) {
  const v = cv.versions.find((x) => x.id === vid), p = (v && v.publish) || {};
  const pdfUrl = p.pdf && p.pdf.on && p.pdf.id ? pdfLink(p.pdf) : null;
  const html = pageHtml(versionCv(cv, vid), { css: '', date: '', pdf: p.gh && p.gh.withPdf ? 'cv.pdf' : pdfUrl });
  const { last, key, auto, ...pk } = p;
  if (pk.gh) pk.gh = { ...pk.gh, live: undefined };
  return hashOf(html + JSON.stringify(pk));
}
// A published PDF's link: Dropbox's, kept with it, or Drive's, made from its id.
export const pdfLink = (pdf) => pdf.url || driveLink(pdf.id);
export const driveLink = (id) => 'https://drive.google.com/file/d/' + id + '/view';
// Set to publish (and so published again after saves)…
export const isPublished = (v) => !!(v.publish && ((v.publish.pdf && v.publish.pdf.on) || (v.publish.gh && v.publish.gh.on)));
// …and actually out there: a PDF with its link on, or a page that went up.
export const isLive = (v) => !!(v.publish && ((v.publish.pdf && v.publish.pdf.on && v.publish.pdf.id) || (v.publish.gh && v.publish.gh.on && v.publish.gh.live)));
