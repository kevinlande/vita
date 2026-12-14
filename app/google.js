// Google sign-in and Drive, the same token-client pattern as LibLande and NextNosh.
// Limited access only (drive.file): Vita sees just the files it made itself and the
// ones you choose in Google's picker; the rest of your Drive stays out of reach.
// cv.json is an ordinary file in a folder of yours (a "Vita" folder Vita makes, or one
// you choose), marked with appProperties vita=cv so Vita finds it again.

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE = 'https://www.googleapis.com/drive/v3/';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/';
const RENEW_AFTER = 50 * 60 * 1000;
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const store = {
  get(k, d) { try { const v = localStorage.getItem('vita.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem('vita.' + k); else localStorage.setItem('vita.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

/* ------------------------------------------------------------ sign-in */
// Google opens its window only straight after a tap, so a missing or expired
// token waits for one: `onNeed` shows a bar, and any tap will do.
export function makeAuth({ clientId, onNeed }) {
  let token = store.get('token', null);
  if (token && token.scope !== SCOPE) token = null;
  let email = store.get('email', '');
  let client = null, asking = false, waiters = [];
  const age = () => (token ? Date.now() - token.at : Infinity);
  const valid = () => !!token && age() < token.expiresIn * 1000 - 60000;

  function makeClient() {
    if (client || !window.google || !google.accounts || !google.accounts.oauth2) return;
    client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      include_granted_scopes: false,
      callback: (resp) => {
        asking = false;
        if (resp.error) { onNeed('Google didn’t sign you in (' + resp.error + '). Tap to try again.'); return; }
        token = { value: resp.access_token, at: Date.now(), expiresIn: +resp.expires_in || 3600, scope: SCOPE };
        store.set('token', token);
        onNeed(null);
        const w = waiters; waiters = [];
        w.forEach((f) => f(token.value));
        if (!email) whoAmI();
      },
      error_callback: (err) => {
        asking = false;
        onNeed((err && err.type === 'popup_closed' ? 'Sign-in was closed' : 'Sign-in didn’t finish') + '. Tap to try again.');
      },
    });
  }
  function ask(another) {
    if (!navigator.onLine) { onNeed('You’re offline. Tap to try again when you’re back online.'); return; }
    makeClient();
    if (!client || asking) return;
    asking = true;
    if (another) { email = ''; store.set('email', null); }
    const opts = { prompt: another ? 'select_account consent' : email ? '' : 'consent' };
    if (email) opts.login_hint = email;
    try { client.requestAccessToken(opts); } catch (e) { asking = false; }
  }
  async function whoAmI() {
    try {
      const r = await fetch(DRIVE + 'about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + token.value } });
      const j = await r.json();
      if (j.user && j.user.emailAddress) { email = j.user.emailAddress; store.set('email', email); }
    } catch (e) { /* only a hint for next time */ }
  }
  function getToken(fresh) {
    if (fresh) token = null;
    if (valid()) return Promise.resolve(token.value);
    return new Promise((resolve) => {
      waiters.push(resolve);
      onNeed(email ? 'Tap anywhere to reconnect to Google' : 'Sign in with Google to open your CV');
    });
  }
  // (On the sign-in page only its buttons sign in: [data-quiet] marks a part a tap mustn't.)
  function onTap(e) {
    if (asking || !navigator.onLine) return;
    if (e && e.target.closest && e.target.closest('[data-quiet]') && !e.target.closest('[data-signin]')) return;
    if (waiters.length || (token && age() > RENEW_AFTER)) ask();
  }
  document.addEventListener('click', onTap, true);
  function signOut() {
    if (token && window.google && google.accounts) try { google.accounts.oauth2.revoke(token.value, () => {}); } catch (e) { /* gone anyway */ }
    token = null; email = '';
    store.set('token', null); store.set('email', null);
  }
  return { getToken, ask, signOut, get email() { return email; }, get signedIn() { return !!token; } };
}

/* -------------------------------------------------------------- Drive */
export function makeDrive(auth) {
  async function call(url, opts = {}, retry = true) {
    const t = await auth.getToken();
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + t } });
    if (r.status === 401 && retry) { await auth.getToken(true); return call(url, opts, false); }
    if (!r.ok) { const e = new Error('Google Drive said ' + r.status + ': ' + (await r.text()).slice(0, 200)); e.status = r.status; throw e; }
    return r;
  }
  const FIELDS = 'id,name,modifiedTime,mimeType,parents,trashed,appProperties';
  const q = (s) => encodeURIComponent(s);
  const lit = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  async function find(name, parent, mime) {
    let s = 'name = ' + lit(name) + ' and trashed = false and ' + lit(parent) + ' in parents';
    if (mime) s += ' and mimeType = ' + lit(mime);
    const j = await (await call(DRIVE + 'files?fields=files(' + FIELDS + ')&orderBy=modifiedTime desc&q=' + q(s))).json();
    return j.files && j.files[0] || null;
  }
  // Files Vita marked (appProperties), or any it can see by this name, newest first.
  async function findMarked(key, value, name) {
    let s = 'trashed = false and ' + (name ? 'name = ' + lit(name) : "appProperties has { key=" + lit(key) + " and value=" + lit(value) + " }");
    const j = await (await call(DRIVE + 'files?fields=files(' + FIELDS + ')&orderBy=modifiedTime desc&q=' + q(s))).json();
    return j.files || [];
  }
  async function mark(id, props) {
    return (await call(DRIVE + 'files/' + id + '?fields=id', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: props }) })).json();
  }
  async function folder(name, parent, create, props) {
    const f = await find(name, parent, FOLDER_MIME);
    if (f || !create) return f;
    return (await call(DRIVE + 'files?fields=id,name', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent], ...(props ? { appProperties: props } : {}) }),
    })).json();
  }
  async function meta(id) {
    return (await call(DRIVE + 'files/' + id + '?fields=' + FIELDS)).json();
  }
  async function readText(id) { return (await call(DRIVE + 'files/' + id + '?alt=media')).text(); }
  async function readBytes(id) { return new Uint8Array(await (await call(DRIVE + 'files/' + id + '?alt=media')).arrayBuffer()); }
  // A Google Doc as a Word file (a picked Doc can be exported with drive.file).
  async function exportDocx(id) { return new Uint8Array(await (await call(DRIVE + 'files/' + id + '/export?mimeType=' + encodeURIComponent('application/vnd.openxmlformats-officedocument.wordprocessingml.document'))).arrayBuffer()); }
  async function update(id, body, type) {
    return (await call(UPLOAD + 'files/' + id + '?uploadType=media&fields=id,modifiedTime', { method: 'PATCH', headers: { 'Content-Type': type }, body })).json();
  }
  async function create(name, parent, body, type, props) {
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ name, parents: [parent], mimeType: type, ...(props ? { appProperties: props } : {}) })], { type: 'application/json' }));
    form.append('file', new Blob([body], { type }));
    return (await call(UPLOAD + 'files?uploadType=multipart&fields=id,modifiedTime', { method: 'POST', body: form })).json();
  }
  // A copy takes the original's appProperties; props replaces the ones named (a backup of a
  // CV must not look like a CV).
  async function copy(id, name, parent, props) {
    return (await call(DRIVE + 'files/' + id + '/copy?fields=id', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parents: [parent], ...(props ? { appProperties: props } : {}) }),
    })).json();
  }
  // A Word file as a PDF, by way of a Google Doc made for the moment in parent (deleted after).
  async function docxToPdf(bytes, parent) {
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ name: 'Vita (making a PDF)', parents: [parent], mimeType: 'application/vnd.google-apps.document' })], { type: 'application/json' }));
    form.append('file', new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    const d = await (await call(UPLOAD + 'files?uploadType=multipart&fields=id', { method: 'POST', body: form })).json();
    try { return new Uint8Array(await (await call(DRIVE + 'files/' + d.id + '/export?mimeType=application%2Fpdf')).arrayBuffer()); }
    finally { try { await call(DRIVE + 'files/' + d.id, { method: 'DELETE' }); } catch { /* left in Drive: harmless */ } }
  }
  // Anyone with the link can view (a published PDF); and back to private.
  async function shareLink(id, on) {
    if (on) await call(DRIVE + 'files/' + id + '/permissions?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }) });
    else { try { await call(DRIVE + 'files/' + id + '/permissions/anyoneWithLink', { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; } }
  }
  async function rename(id, name) {
    await call(DRIVE + 'files/' + id + '?fields=id', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
  }
  async function untrash(id) {
    await call(DRIVE + 'files/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: false }) });
  }
  async function list(parent, nameContains) {
    const s = lit(parent) + ' in parents and trashed = false' + (nameContains ? ' and name contains ' + lit(nameContains) : '');
    const j = await (await call(DRIVE + 'files?pageSize=200&fields=files(id,name,modifiedTime,appProperties)&orderBy=name&q=' + q(s))).json();
    return j.files || [];
  }
  async function trash(id) {
    await call(DRIVE + 'files/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  }
  // A file just chosen in the picker can take a moment to become Vita's: try again for a while.
  async function settle(id) {
    for (const w of [0, 1500, 3000, 6000, 12000]) {
      if (w) await new Promise((r) => setTimeout(r, w));
      try { return await meta(id); } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
    }
    throw new Error('Google Drive hasn’t given Vita that file yet. Try again in a minute.');
  }

  /* -------------------------------------------------------- picker */
  // Google's picker: the only way Vita gets at files it didn't make.
  // what: 'folder' (one folder to keep the CV in) or 'cv' (a .tex or .json to start from).
  let pickerReady = null;
  function loadPicker() {
    return pickerReady || (pickerReady = new Promise((ok, no) => {
      const done = () => window.gapi.load('picker', { callback: ok, onerror: () => no(new Error('Google’s picker didn’t load.')) });
      if (window.gapi && window.gapi.load) { done(); return; }
      const s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.onload = done;
      s.onerror = () => no(new Error('Google’s picker didn’t load. Are you online?'));
      document.head.appendChild(s);
    }).catch((e) => { pickerReady = null; throw e; }));
  }
  async function pick(what) {
    const cfg = window.VITA_CONFIG || {};
    if (!cfg.pickerKey || cfg.pickerKey.startsWith('__')) throw new Error('Google’s picker isn’t set up in this copy of Vita.');
    if (window.VITA_FAKE_PICK) return window.VITA_FAKE_PICK(what);   // tests
    const [t] = await Promise.all([auth.getToken(), loadPicker()]);
    const P = window.google.picker;
    const folders = what === 'folder';
    const view = new P.DocsView(folders ? P.ViewId.FOLDERS : P.ViewId.DOCS)
      .setMode(P.DocsViewMode.LIST).setIncludeFolders(true).setSelectFolderEnabled(folders).setParent('root');
    if (folders) view.setMimeTypes(FOLDER_MIME);
    return new Promise((ok) => {
      new P.PickerBuilder()
        .addView(view)
        .setOAuthToken(t)
        .setDeveloperKey(cfg.pickerKey)
        .setAppId(cfg.clientId.split('-')[0])
        .setTitle(folders ? 'Choose the folder to keep your CV in' : 'Choose your CV (PDF, Word, Google Doc, .tex or .json)')
        .setCallback((d) => {
          if (d.action === P.Action.PICKED) { const x = d.docs[0]; ok({ id: x.id, name: x.name, mimeType: x.mimeType }); }
          else if (d.action === P.Action.CANCEL) ok(null);
        })
        .build().setVisible(true);
    });
  }
  return { find, findMarked, mark, folder, meta, readText, readBytes, exportDocx, update, create, copy, rename, list, trash, untrash, settle, pick, docxToPdf, shareLink };
}
