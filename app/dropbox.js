// Dropbox sign-in and files. Vita's Dropbox app has "App folder" access: it sees only its own
// folder (Apps › Vita), and every path here is inside it ('' is the folder itself).
// Sign-in is OAuth with PKCE, no secret: it leaves for Dropbox's page and comes back here with a
// code; from then on a refresh token, kept in this browser, renews it with no tap needed.
import { store } from './store.js?v=2026-12-23.05';

const API = 'https://api.dropboxapi.com/2/', CONTENT = 'https://content.dropboxapi.com/2/';
const TOKEN_URL = 'https://api.dropboxapi.com/oauth2/token';
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ sign-in */
// onNeed(message | null): a sign-in is needed (say so, and call ask() from a tap), or no longer.
export function makeDropboxAuth({ appKey, onNeed }) {
  const HERE = location.origin + location.pathname.replace(/index\.html$/, '');
  let t = store.get('dbx.token', null), email = store.get('dbx.email', ''), waiters = [], renewing = null;
  const keep = (next) => { t = next; store.set('dbx.token', t); };
  const valid = () => !!t && !!t.access && t.expires > Date.now() + 60000;

  async function tokenCall(params) {
    let r;
    try { r = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams({ client_id: appKey, ...params }) }); }
    catch (e) { throw Object.assign(new Error('Dropbox can’t be reached just now.'), { offline: true }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error('Dropbox didn’t sign you in (' + (j.error_description || j.error || r.status) + ').'), { status: r.status, signedOut: j.error === 'invalid_grant' });
    keep({ access: j.access_token, expires: Date.now() + (+j.expires_in || 14400) * 1000, refresh: j.refresh_token || (t && t.refresh) });
    return t.access;
  }
  function settle() { onNeed(null); const w = waiters; waiters = []; w.forEach((f) => f(t.access)); }
  async function whoAmI() {
    try {
      const r = await fetch(API + 'users/get_current_account', { method: 'POST', headers: { Authorization: 'Bearer ' + t.access, 'Content-Type': 'application/json' }, body: 'null' });
      const j = r.ok ? await r.json() : {};
      if (j.email) { email = j.email; store.set('dbx.email', email); }
    } catch (e) { /* only for Settings */ }
  }

  // Off to Dropbox's page: in this window, or (aside) in one of its own, so what's open here stays.
  async function ask({ aside = false, another = false } = {}) {
    if (!navigator.onLine) { onNeed('You’re offline. Tap to try again when you’re back online.'); return; }
    const w = aside ? window.open('', '_blank') : null;   // (opened at once: later than the tap, browsers block it)
    if (aside && !w) { onNeed('The Dropbox window didn’t open. Let this site open windows, then tap to try again.'); return; }
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
    store.set('dbx.signin', { verifier, state, aside });
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const url = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({ client_id: appKey, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
      redirect_uri: HERE, token_access_type: 'offline', state, ...(another ? { force_reauthentication: 'true' } : {}) });
    (w || window).location.href = url;
  }
  // Back from Dropbox's page, its answer in the address (taken out at once).
  // -> null (not a return), or { ok, aside, error }.
  async function comeBack() {
    const q = new URLSearchParams(location.search), was = store.get('dbx.signin', null), code = q.get('code'), err = q.get('error_description') || q.get('error');
    if (!q.get('state') || (!code && !err)) return null;
    history.replaceState(null, '', HERE);
    if (!was || was.state !== q.get('state')) return { ok: false, error: 'Dropbox didn’t finish signing you in.' };
    store.set('dbx.signin', null);
    if (err) return { ok: false, aside: was.aside, error: q.get('error') === 'access_denied' ? 'Dropbox sign-in was closed.' : 'Dropbox didn’t sign you in (' + err + ').' };
    try { await tokenCall({ grant_type: 'authorization_code', code, code_verifier: was.verifier, redirect_uri: HERE }); await whoAmI(); return { ok: true, aside: was.aside }; }
    catch (e) { return { ok: false, aside: was.aside, error: e.message }; }
  }
  // Signed in (or renewed) in another window: used here too.
  window.addEventListener('storage', (e) => {
    if (e.key !== 'vita.dbx.token' || !e.newValue) return;
    t = store.get('dbx.token', null); email = store.get('dbx.email', email);
    if (valid() && waiters.length) settle();
  });

  async function getToken(fresh) {
    const kept = store.get('dbx.token', null);
    if (kept && (!t || kept.expires > t.expires)) { fresh = fresh && t && kept.access === t.access; t = kept; }
    if (!fresh && valid()) return t.access;
    const signIn = (msg) => new Promise((resolve) => { waiters.push(resolve); onNeed(msg); });
    if (!t || !t.refresh) return signIn('Sign in with Dropbox to open your CV');
    if (!renewing) renewing = tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh }).finally(() => { renewing = null; });
    try { return await renewing; }
    catch (e) {
      if (!e.signedOut) throw e;
      keep(null); return signIn('Dropbox has signed Vita out. Tap to sign in again.');
    }
  }
  async function signOut() {
    const old = t; keep(null); email = ''; store.set('dbx.email', null); store.set('dbx.cvId', null);
    if (old && old.access) try { await fetch(API + 'auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + old.access } }); } catch (e) { /* forgotten here anyway */ }
  }
  return { getToken, ask, comeBack, signOut, get email() { return email; }, get signedIn() { return !!t; } };
}

/* -------------------------------------------------------------- files */
// (Dropbox-API-Arg is a header: ASCII only, the rest escaped.)
const headerJson = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const fileOf = (m) => ({ id: m.id, name: m.name, path: m.path_display || m.path_lower, rev: m.rev, when: m.server_modified, folder: m['.tag'] === 'folder' });

// Errors carry .status: 404 not there, 412 changed or in the way; and .summary, Dropbox's word for it.
export function makeDropbox(auth, fetchFn = (...a) => fetch(...a), pause = wait) {
  async function call(url, init) {
    let fresh = false;
    for (let tries = 0; ; tries++) {
      const token = await auth.getToken(fresh);
      let r;
      try { r = await fetchFn(url, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + token } }); }
      catch (e) { throw Object.assign(new Error('Dropbox can’t be reached just now.'), { offline: true }); }
      if (r.status === 401 && !fresh) { fresh = true; continue; }
      fresh = false;
      if (r.status === 429 && tries < 4) { await pause(Math.min(60, +(r.headers.get('Retry-After') || 0) || 2 ** tries) * 1000); continue; }
      if (r.ok) return r;
      let summary = '';
      try { summary = (await r.json()).error_summary || ''; } catch (e) { /* not JSON */ }
      const e = new Error('Dropbox said ' + r.status + (summary ? ': ' + summary.replace(/[/.]+$/, '') : ''));
      e.summary = summary;
      e.status = r.status !== 409 ? r.status : /not_found/.test(summary) ? 404 : /conflict/.test(summary) ? 412 : 409;
      throw e;
    }
  }
  const rpc = async (ep, arg) => (await call(API + ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(arg) })).json();
  const content = (ep, arg, body) => call(CONTENT + ep, { method: 'POST', headers: { 'Dropbox-API-Arg': headerJson(arg), ...(body === undefined ? {} : { 'Content-Type': 'application/octet-stream' }) }, body });

  // What's in a folder ([] if there's no such folder).
  async function list(path) {
    const out = [];
    let j;
    try { j = await rpc('files/list_folder', { path, limit: 2000 }); } catch (e) { if (e.status === 404) return []; throw e; }
    for (;;) {
      out.push(...j.entries.filter((m) => m['.tag'] !== 'deleted').map(fileOf));
      if (!j.has_more) return out;
      j = await rpc('files/list_folder/continue', { cursor: j.cursor });
    }
  }
  const meta = async (at) => fileOf(await rpc('files/get_metadata', { path: at }));
  const bytes = async (at) => new Uint8Array(await (await content('files/download', { path: at })).arrayBuffer());
  const text = async (at) => new TextDecoder().decode(await bytes(at));
  // how: 'add' (refused if something's there), 'overwrite', or { rev } (refused if changed since).
  async function write(at, body, how) {
    const mode = how && how.rev ? { '.tag': 'update', update: how.rev } : how;
    return fileOf(await (await content('files/upload', { path: at, mode, autorename: false, mute: true, strict_conflict: how === 'add' }, new Blob([body]))).json());
  }
  const move = async (from, to) => fileOf((await rpc('files/move_v2', { from_path: from, to_path: to, autorename: false })).metadata);
  const copy = async (from, to) => fileOf((await rpc('files/copy_v2', { from_path: from, to_path: to, autorename: false })).metadata);
  const del = (at) => rpc('files/delete_v2', { path: at });
  // A Word file as a PDF: Dropbox's own preview of it (which can take a moment to be ready).
  async function preview(at) {
    for (let i = 0; ; i++) {
      try { return new Uint8Array(await (await content('files/get_preview', { path: at })).arrayBuffer()); }
      catch (e) { if (i >= 5 || !/in_progress/.test(e.summary || '')) throw e; await pause(1000 * (i + 1)); }
    }
  }
  // The link anyone can open a file by: the one it has, or a new one.
  const links = async (at) => (await rpc('sharing/list_shared_links', { path: at, direct_only: true })).links || [];
  const open = (l) => { const p = l.link_permissions || {}, v = p.resolved_visibility; return !v || v['.tag'] === 'public'; };
  async function link(at) {
    let l = (await links(at)).find(open);
    if (!l) {
      try { l = await rpc('sharing/create_shared_link_with_settings', { path: at, settings: { audience: 'public', access: 'viewer' } }); }
      catch (e) { if (!/settings_error|access_denied|already_exists/.test(e.summary || '')) throw e; }
    }
    if (!l || !open(l)) throw new Error('This Dropbox account doesn’t allow links that anyone can open.');
    return l.url;
  }
  async function unlink(at) { for (const l of await links(at)) await rpc('sharing/revoke_shared_link', { url: l.url }).catch((e) => { if (e.status !== 409 && e.status !== 404) throw e; }); }
  return { list, meta, bytes, text, write, move, copy, del, preview, link, unlink };
}

/* ------------------------------------------------------------ chooser */
// Dropbox's own file chooser: any file in the person's Dropbox, handed to Vita one at a time (Vita's
// sign-in still sees only its own folder). It opens a window, so its script is loaded ahead of the click.
export function makeChooser(appKey) {
  let ready = null;
  const load = () => ready || (ready = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://www.dropbox.com/static/api/2/dropins.js'; s.id = 'dropboxjs'; s.dataset.appKey = appKey;
    s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Dropbox’s file chooser didn’t load. Are you online?')); };
    document.head.appendChild(s);
  }).catch((e) => { ready = null; throw e; }));
  // -> { name, link } (a link to its contents, good for four hours), or null if none was chosen.
  async function pick() {
    if (!window.Dropbox) await load();
    return new Promise((ok) => window.Dropbox.choose({ linkType: 'direct', multiselect: false, extensions: ['.pdf', '.docx', '.tex', '.json'],
      success: (files) => ok(files[0] ? { name: files[0].name, link: files[0].link } : null), cancel: () => ok(null) }));
  }
  async function read(doc) {
    let r; try { r = await fetch(doc.link); } catch (e) { r = null; }
    if (!r || !r.ok) throw new Error('Dropbox didn’t hand over “' + doc.name + '”. Try again.');
    return { name: doc.name, bytes: new Uint8Array(await r.arrayBuffer()) };
  }
  return { load: () => load().catch(() => { /* tried again when it's needed */ }), pick, read };
}
