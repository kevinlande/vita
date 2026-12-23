// Where the CV lives. Three backends (Drive, this browser, and Dropbox in storage-dropbox.js) with one interface:
//   open()              -> { cv, where } or { cv: null, setup: true } (nothing found: first run)
//   setup(folder, cv)   -> makes cv.json (in `folder` {id,name} chosen in the picker, or a new
//                          "Vita" folder in My Drive) and resolves to where it is
//   save(cv, force)     -> resolves when written; rejects with err.conflict if the file changed elsewhere
//   saveOut(name, body, type) -> writes an export (.tex, .docx) beside cv.json; resolves to where
//   readPicked(doc)     -> { name, bytes } of a file just chosen in Google's picker
//   snapshots()         -> [{ id, name, date }], newest first
//   saveSnapshot(name, date, body) -> { id, name, date }   (body: { snapshot: {...}, cv })
//   readSnapshot(id)    -> the body;  trashSnapshot(id)
// Snapshots are frozen copies, "<date> <name>.json" in "Vita snapshots" beside cv.json.
//   cvs()               -> [{ id, title, first }]: every CV (cv.json first, then "<title>.vita.json")
//   openCv(id)          -> { cv, where, id };  currentId()
//   createCv(title, cv) -> { id, title }, beside the open one;  renameCv(id, title)
//   backups()           -> [{ id, date }], the open CV's daily backups, oldest first (Drive only)
//   readCv(id) -> a CV without opening it;  trashCv(id), untrashCv(id)
// Drive, with limited access (drive.file): Vita sees only files it made and ones chosen in
// the picker. cv.json is marked appProperties vita=cv; a daily backup goes in "Vita backups"
// beside it (last 30 kept).
// Local (?local): this browser only, seeded from data/cv.json, for trying things out.

import { today } from './model.js?v=2026-12-23.01';

export const FILE = 'cv.json';
export const APP_FOLDER = 'Vita';
export const TEX_OUT = 'Curriculum Vitae (Vita).tex';
export const DOCX_OUT = 'Curriculum Vitae (Vita).docx';
export const BACKUPS = 'Vita backups';
export const SNAPS = 'Vita snapshots';
// "2026-12-04 Sent to Toronto.json" <-> { date, name }
export const snapFile = (date, name) => date + ' ' + name.replace(/[\\/:*?"<>|]/g, '-') + '.json';
export function snapInfo(file) {
  const m = /^(\d{4}-\d{2}-\d{2}) (.*)\.json$/.exec(file.name || ''); if (!m) return null;
  return { id: file.id, date: m[1], name: m[2] };
}
export const newestFirst = (a, b) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1);
export const KEEP = 30;
const CV_MARK = { vita: 'cv' }, FOLDER_MARK = { vita: 'folder' }, BACKUP_MARK = { vita: 'backup' };
export const FIRST_TITLE = 'Curriculum Vitae';
const safe = (t) => String(t).replace(/[\\/:*?"<>|]/g, '-').trim() || 'CV';
export const cvFileName = (title) => safe(title) + '.vita.json';
// A backup ("cv 2026-12-04.json") from before backups were marked can carry the CV's mark.
const isBackup = (f) => / \d{4}-\d{2}-\d{2}\.json$/.test(f.name || '') || (f.appProperties && f.appProperties.vita === 'backup');
export const cvTitle = (f) => (f.appProperties && f.appProperties.title) || (f.name === FILE ? FIRST_TITLE : String(f.name).replace(/\.vita\.json$|\.json$/i, ''));

export function decode(bytes) {
  const u = new TextDecoder('utf-8').decode(bytes);
  return u.includes('�') ? new TextDecoder('latin1').decode(bytes) : u;
}

// memo: where the id of cv.json is remembered on this device ({ get, set }).
export function makeDriveStorage(drive, memo) {
  let folderId = null, folderName = '', fileId = null, fileName = FILE, seen = null, backedUp = null;
  const where = (name) => (folderName ? folderName + ' › ' : '') + name;

  async function use(file) {
    fileId = file.id; seen = file.modifiedTime; fileName = file.name || FILE; backedUp = null;
    folderId = (file.parents || [])[0] || null;
    folderName = '';
    if (folderId) try { folderName = (await drive.meta(folderId)).name; } catch (e) { /* a folder Vita can't see */ }
    if (memo) memo.set('cvId', fileId);
    return { cv: JSON.parse(await drive.readText(file.id)), where: where(fileName), id: fileId };
  }

  async function open() {
    // 1. The one this device used last; 2. the one Vita marked; 3. a cv.json Vita made
    // before it marked them (it can see only its own).
    const id = memo && memo.get('cvId');
    if (id) {
      try { const f = await drive.meta(id); if (f && !f.trashed) return use(f); } catch (e) { if (e.status && e.status !== 404 && e.status !== 403) throw e; }
    }
    let f = (await drive.findMarked('vita', 'cv')).filter((x) => !isBackup(x))[0];
    if (!f) {
      f = (await drive.findMarked(null, null, FILE))[0];
      if (f) await drive.mark(f.id, CV_MARK);
    }
    if (f) return use(f);
    return { cv: null, setup: true };
  }

  async function ownFolder() {
    const have = (await drive.findMarked('vita', 'folder'))[0];
    if (have) return have;
    return drive.folder(APP_FOLDER, 'root', true, FOLDER_MARK);
  }

  async function setup(folder, cv) {
    const f = folder || await ownFolder();
    folderId = f.id; folderName = f.name || APP_FOLDER;
    const body = JSON.stringify(cv, null, 1);
    let r;
    try { r = await drive.create(FILE, folderId, body, 'application/json', CV_MARK); }
    catch (e) {
      if (!folder) throw e;
      // A chosen folder Vita may not write into: use its own instead.
      const o = await ownFolder(); folderId = o.id; folderName = o.name || APP_FOLDER;
      r = await drive.create(FILE, folderId, body, 'application/json', CV_MARK);
    }
    fileId = r.id; seen = r.modifiedTime; fileName = FILE; backedUp = null;
    if (memo) memo.set('cvId', fileId);
    return where(FILE);
  }

  async function backup() {
    const day = today();
    if (!fileId || !folderId || backedUp === day) return;
    try {
      const bf = await drive.folder(BACKUPS, folderId, true);
      const base = fileName === FILE ? 'cv' : fileName.replace(/\.vita\.json$/, '');
      const name = base + ' ' + day + '.json';
      const have = (await drive.list(bf.id, base + ' ')).filter((x) => x.name.slice(0, base.length + 1) === base + ' ' && /^ \d{4}-\d{2}-\d{2}\.json$/.test(x.name.slice(base.length)));
      if (!have.some((x) => x.name === name)) await drive.copy(fileId, name, bf.id, BACKUP_MARK);
      const old = have.filter((x) => x.name !== name).sort((a, b) => a.name < b.name ? 1 : -1).slice(KEEP - 1);
      for (const x of old) await drive.trash(x.id);
    } catch (e) { console.warn('Backup skipped:', e.message); }
    backedUp = day;
  }

  async function save(cv, force) {
    if (!fileId) throw new Error('No CV open.');
    const body = JSON.stringify(cv, null, 1);
    if (!force) {
      const m = await drive.meta(fileId);
      if (seen && m.modifiedTime !== seen) {
        const e = new Error(fileName + ' was changed somewhere else since you opened it.');
        e.conflict = true; e.when = m.modifiedTime; e.fileId = fileId; throw e;
      }
    }
    await backup();
    const r = await drive.update(fileId, body, 'application/json');
    seen = r.modifiedTime;
  }

  // The daily backups of the open CV, oldest first: [{ id, date }] (read one with readCv).
  async function backups() {
    if (!folderId) return [];
    const bf = await drive.folder(BACKUPS, folderId, false); if (!bf) return [];
    const base = fileName === FILE ? 'cv' : fileName.replace(/\.vita\.json$/, '');
    return (await drive.list(bf.id, base + ' '))
      .filter((x) => x.name.slice(0, base.length + 1) === base + ' ' && /^ \d{4}-\d{2}-\d{2}\.json$/.test(x.name.slice(base.length)))
      .map((x) => ({ id: x.id, date: x.name.slice(base.length + 1, -5) })).sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  // A version published as a PDF anyone with the link can see: made from its Word file, kept in
  // Vita's own folder; id: the file from last time, written over so the link stays the same.
  async function publishPdf(name, docx, id) {
    const o = await ownFolder();
    const pdf = await drive.docxToPdf(docx, o.id);
    if (id) {
      try { await drive.update(id, pdf, 'application/pdf'); await drive.shareLink(id, true); return { id, pdf }; }
      catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }   // (gone: a new one)
    }
    const f = await drive.create(name, o.id, pdf, 'application/pdf');
    await drive.shareLink(f.id, true);
    return { id: f.id, pdf };
  }
  const unpublishPdf = (id) => drive.shareLink(id, false);
  const deletePdf = (id) => drive.trash(id);
  // A PDF of a Word file, made by Drive (nothing kept), to share.
  const pdfOf = async (docx) => drive.docxToPdf(docx, (await ownFolder()).id);   // (to Drive's trash, where it can still be brought back)

  // Beside cv.json; if Vita can't write there, in its own Vita folder.
  async function saveOut(name, body, type) {
    if (folderId) {
      try {
        const old = await drive.find(name, folderId);
        if (old) await drive.update(old.id, body, type);
        else await drive.create(name, folderId, body, type);
        return where(name);
      } catch (e) { if (e.status !== 403 && e.status !== 404) throw e; }
    }
    const o = await ownFolder();
    const old = await drive.find(name, o.id);
    if (old) await drive.update(old.id, body, type);
    else await drive.create(name, o.id, body, type);
    return (o.name || APP_FOLDER) + ' › ' + name;
  }

  // Snapshots: beside cv.json, or in Vita's own folder if it can't write there.
  let snapDir = null;
  async function snapFolder(create) {
    if (snapDir) return snapDir;
    if (folderId) {
      try { const f = await drive.folder(SNAPS, folderId, create, { vita: 'snapshots' }); if (f) return (snapDir = f); }
      catch (e) { if (e.status !== 403 && e.status !== 404) throw e; }
    }
    const f = (await drive.findMarked('vita', 'snapshots'))[0] || (create ? await drive.folder(SNAPS, (await ownFolder()).id, true, { vita: 'snapshots' }) : null);
    return (snapDir = f);
  }
  // A snapshot belongs to the CV it was taken of (cvId); the oldest ones, unmarked, to cv.json.
  const mine = (f) => (f.appProperties && f.appProperties.cvId ? f.appProperties.cvId === fileId : fileName === FILE);
  async function snapshots() {
    const d = await snapFolder(false); if (!d) return [];
    return (await drive.list(d.id)).filter(mine).map(snapInfo).filter(Boolean).sort(newestFirst);
  }
  async function saveSnapshot(name, date, body) {
    const d = await snapFolder(true);
    const r = await drive.create(snapFile(date, name), d.id, JSON.stringify(body, null, 1), 'application/json', { vita: 'snapshot', cvId: fileId });
    return { id: r.id, name, date, where: (d.name || SNAPS) + ' › ' + snapFile(date, name) };
  }
  const readSnapshot = async (id) => JSON.parse(await drive.readText(id));
  const trashSnapshot = (id) => drive.trash(id);

  // Several CVs: cv.json, and "<title>.vita.json" beside it, each marked vita=cv (title in appProperties).
  async function cvs() {
    const all = (await drive.findMarked('vita', 'cv')).filter((f) => !isBackup(f));
    return all.map((f) => ({ id: f.id, title: cvTitle(f), first: f.name === FILE }))
      .sort((a, b) => (b.first - a.first) || a.title.localeCompare(b.title));
  }
  async function openCv(id) { return use(await drive.meta(id)); }
  async function createCv(title, cv) {
    const body = JSON.stringify(cv, null, 1), props = { ...CV_MARK, title };
    let dir = folderId;
    for (let i = 0; i < 2; i++) {
      try {
        let name = cvFileName(title), n = 2;
        while (await drive.find(name, dir)) name = cvFileName(title + ' ' + n++);
        const r = await drive.create(name, dir, body, 'application/json', props);
        return { id: r.id, title };
      } catch (e) { if (i || (e.status !== 403 && e.status !== 404)) throw e; dir = (await ownFolder()).id; }
    }
  }
  async function renameCv(id, title) {
    await drive.mark(id, { title });
    const f = await drive.meta(id);
    if (f.name !== FILE) await drive.rename(id, cvFileName(title));
    if (id === fileId && f.name !== FILE) fileName = cvFileName(title);
  }
  const readCv = async (id) => JSON.parse(await drive.readText(id));
  const trashCv = (id) => drive.trash(id);
  const untrashCv = (id) => drive.untrash(id);

  async function readPicked(doc) {
    await drive.settle(doc.id);
    if (doc.mimeType === 'application/vnd.google-apps.document') return { name: doc.name + '.docx', bytes: await drive.exportDocx(doc.id) };
    return { name: doc.name, bytes: await drive.readBytes(doc.id) };
  }

  return { open, setup, save, backups, saveOut, publishPdf, unpublishPdf, deletePdf, pdfOf, readPicked, snapshots, saveSnapshot, readSnapshot, trashSnapshot,
    cvs, openCv, readCv, createCv, renameCv, trashCv, untrashCv, currentId: () => fileId, pick: (what) => drive.pick(what), kind: 'drive' };
}

export function makeLocalStorage(seedUrl = 'data/cv.json', { prefix = 'vita.local', where = 'this browser (local test copy)' } = {}) {
  // The first CV under vita.local.cv, others under vita.local.cv:<id> with an index;
  // snapshots in one list, each with the id of its CV.
  const KEY = prefix + '.cv', SKEY = prefix + '.snaps', IKEY = prefix + '.cvs', OKEY = prefix + '.open', TKEY = prefix + '.trash:';
  const WHERE = where;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const keyOf = (id) => (id === 'first' ? KEY : KEY + ':' + id);
  let cur = 'first';
  const snaps = () => get(SKEY, []);
  const putSnaps = (a) => put(SKEY, a);
  const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return {
    kind: 'local',
    async open() {
      const want = localStorage.getItem(OKEY);
      if (want && want !== 'first' && get(IKEY, []).some((x) => x.id === want)) { const cv = get(keyOf(want), null); if (cv) { cur = want; return { cv, where: WHERE, id: cur }; } }
      cur = 'first';
      let cv = get(KEY, null);
      if (!cv && seedUrl) { const r = await fetch(seedUrl); if (r.ok) cv = await r.json(); }
      return cv ? { cv, where: WHERE, id: cur } : { cv: null, setup: true };
    },
    async setup(folder, cv) { cur = 'first'; put(KEY, cv); return WHERE; },
    async save(cv) { put(keyOf(cur), cv); },
    async saveOut() { throw new Error('Saving to Drive needs sign-in; use Download.'); },
    reset() { for (const x of get(IKEY, [])) localStorage.removeItem(keyOf(x.id)); for (const k of [KEY, SKEY, IKEY, OKEY]) localStorage.removeItem(k); },
    currentId: () => cur,
    async cvs() {
      const first = get(KEY, null);
      return [...(first ? [{ id: 'first', title: first.title || FIRST_TITLE, first: true }] : []),
        ...get(IKEY, []).map((x) => ({ id: x.id, title: x.title, first: false })).sort((a, b) => a.title.localeCompare(b.title))];
    },
    async openCv(id) {
      const cv = get(keyOf(id), null); if (!cv) throw new Error('That CV is gone.');
      cur = id; localStorage.setItem(OKEY, id);
      return { cv, where: WHERE, id };
    },
    async readCv(id) { const cv = get(keyOf(id), null); if (!cv) throw new Error('That CV is gone.'); return cv; },
    async createCv(title, cv) {
      const id = newId('c'); put(keyOf(id), cv); put(IKEY, [...get(IKEY, []), { id, title }]);
      return { id, title };
    },
    async renameCv(id, title) { if (id !== 'first') put(IKEY, get(IKEY, []).map((x) => (x.id === id ? { ...x, title } : x))); },
    async trashCv(id) {
      if (id === 'first') throw new Error('The first CV stays.');
      const x = get(IKEY, []).find((c) => c.id === id);
      put(TKEY + id, { ...x, cv: get(keyOf(id), null) });
      localStorage.removeItem(keyOf(id)); put(IKEY, get(IKEY, []).filter((c) => c.id !== id));
    },
    async untrashCv(id) {
      const t = get(TKEY + id, null); if (!t) throw new Error('It can’t be brought back.');
      put(keyOf(id), t.cv); put(IKEY, [...get(IKEY, []), { id, title: t.title }]); localStorage.removeItem(TKEY + id);
    },
    async snapshots() { return snaps().filter((s) => (s.cvId || 'first') === cur).map(({ id, name, date }) => ({ id, name, date })).sort(newestFirst); },
    async saveSnapshot(name, date, body) {
      const id = newId('s');
      putSnaps([...snaps(), { id, name, date, body, cvId: cur }]);
      return { id, name, date, where: 'this browser' };
    },
    async readSnapshot(id) { const x = snaps().find((s) => s.id === id); if (!x) throw new Error('That snapshot is gone.'); return x.body; },
    async trashSnapshot(id) { putSnaps(snaps().filter((s) => s.id !== id)); },
  };
}
