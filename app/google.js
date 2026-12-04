// Google sign-in and Drive, the same token-client pattern as LibLande and NextNosh.
// Vita keeps cv.json in your "Curriculum Vitae" folder in My Drive (beside the .tex),
// so it is an ordinary file you can see, and Claude Code can read it from the Mac.

const SCOPE = 'https://www.googleapis.com/auth/drive';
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
  function ask() {
    if (!navigator.onLine) { onNeed('You’re offline. Tap to try again when you’re back online.'); return; }
    makeClient();
    if (!client || asking) return;
    asking = true;
    const opts = { prompt: email ? '' : 'consent' };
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
  function onTap() {
    if (asking || !navigator.onLine) return;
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
    if (!r.ok) throw new Error('Google Drive said ' + r.status + ': ' + (await r.text()).slice(0, 200));
    return r;
  }
  const q = (s) => encodeURIComponent(s);
  const lit = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  async function find(name, parent, mime) {
    let s = 'name = ' + lit(name) + ' and trashed = false and ' + lit(parent) + ' in parents';
    if (mime) s += ' and mimeType = ' + lit(mime);
    const j = await (await call(DRIVE + 'files?fields=files(id,name,modifiedTime,mimeType)&orderBy=modifiedTime desc&q=' + q(s))).json();
    return j.files && j.files[0] || null;
  }
  async function folder(name, parent, create) {
    const f = await find(name, parent, FOLDER_MIME);
    if (f || !create) return f;
    return (await call(DRIVE + 'files?fields=id,name', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }),
    })).json();
  }
  async function meta(id) {
    return (await call(DRIVE + 'files/' + id + '?fields=id,name,modifiedTime')).json();
  }
  async function readText(id) { return (await call(DRIVE + 'files/' + id + '?alt=media')).text(); }
  async function readBytes(id) { return new Uint8Array(await (await call(DRIVE + 'files/' + id + '?alt=media')).arrayBuffer()); }
  async function update(id, body, type) {
    return (await call(UPLOAD + 'files/' + id + '?uploadType=media&fields=id,modifiedTime', { method: 'PATCH', headers: { 'Content-Type': type }, body })).json();
  }
  async function create(name, parent, body, type) {
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ name, parents: [parent], mimeType: type })], { type: 'application/json' }));
    form.append('file', new Blob([body], { type }));
    return (await call(UPLOAD + 'files?uploadType=multipart&fields=id,modifiedTime', { method: 'POST', body: form })).json();
  }
  async function copy(id, name, parent) {
    return (await call(DRIVE + 'files/' + id + '/copy?fields=id', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parents: [parent] }),
    })).json();
  }
  async function list(parent, nameContains) {
    const s = lit(parent) + ' in parents and trashed = false' + (nameContains ? ' and name contains ' + lit(nameContains) : '');
    const j = await (await call(DRIVE + 'files?pageSize=200&fields=files(id,name,modifiedTime)&orderBy=name&q=' + q(s))).json();
    return j.files || [];
  }
  async function trash(id) {
    await call(DRIVE + 'files/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  }
  return { find, folder, meta, readText, readBytes, update, create, copy, list, trash };
}
