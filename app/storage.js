// Where the CV lives. Two backends with one interface:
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
// Drive, with limited access (drive.file): Vita sees only files it made and ones chosen in
// the picker. cv.json is marked appProperties vita=cv; a daily backup goes in "Vita backups"
// beside it (last 30 kept).
// Local (?local): this browser only, seeded from data/cv.json, for trying things out.

import { today } from './model.js?v=2026-12-04.08';

export const FILE = 'cv.json';
export const APP_FOLDER = 'Vita';
export const TEX_OUT = 'Curriculum Vitae (Vita).tex';
export const DOCX_OUT = 'Curriculum Vitae (Vita).docx';
const BACKUPS = 'Vita backups';
export const SNAPS = 'Vita snapshots';
// "2026-12-04 Sent to Toronto.json" <-> { date, name }
export const snapFile = (date, name) => date + ' ' + name.replace(/[\\/:*?"<>|]/g, '-') + '.json';
export function snapInfo(file) {
  const m = /^(\d{4}-\d{2}-\d{2}) (.*)\.json$/.exec(file.name || ''); if (!m) return null;
  return { id: file.id, date: m[1], name: m[2] };
}
const newestFirst = (a, b) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1);
const KEEP = 30;
const CV_MARK = { vita: 'cv' }, FOLDER_MARK = { vita: 'folder' };

export function decode(bytes) {
  const u = new TextDecoder('utf-8').decode(bytes);
  return u.includes('�') ? new TextDecoder('latin1').decode(bytes) : u;
}

// memo: where the id of cv.json is remembered on this device ({ get, set }).
export function makeDriveStorage(drive, memo) {
  let folderId = null, folderName = '', fileId = null, seen = null, backedUp = null;
  const where = (name) => (folderName ? folderName + ' › ' : '') + name;

  async function use(file) {
    fileId = file.id; seen = file.modifiedTime;
    folderId = (file.parents || [])[0] || null;
    folderName = '';
    if (folderId) try { folderName = (await drive.meta(folderId)).name; } catch (e) { /* a folder Vita can't see */ }
    if (memo) memo.set('cvId', fileId);
    return { cv: JSON.parse(await drive.readText(file.id)), where: where(FILE) };
  }

  async function open() {
    // 1. The one this device used last; 2. the one Vita marked; 3. a cv.json Vita made
    // before it marked them (it can see only its own).
    const id = memo && memo.get('cvId');
    if (id) {
      try { const f = await drive.meta(id); if (f && !f.trashed) return use(f); } catch (e) { if (e.status && e.status !== 404 && e.status !== 403) throw e; }
    }
    let f = (await drive.findMarked('vita', 'cv'))[0];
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
    fileId = r.id; seen = r.modifiedTime;
    if (memo) memo.set('cvId', fileId);
    return where(FILE);
  }

  async function backup() {
    const day = today();
    if (!fileId || !folderId || backedUp === day) return;
    try {
      const bf = await drive.folder(BACKUPS, folderId, true);
      const name = 'cv ' + day + '.json';
      const have = await drive.list(bf.id, 'cv ');
      if (!have.some((x) => x.name === name)) await drive.copy(fileId, name, bf.id);
      const old = have.filter((x) => x.name !== name).sort((a, b) => a.name < b.name ? 1 : -1).slice(KEEP - 1);
      for (const x of old) await drive.trash(x.id);
    } catch (e) { console.warn('Backup skipped:', e.message); }
    backedUp = day;
  }

  async function save(cv, force) {
    if (!fileId) throw new Error('No cv.json yet.');
    const body = JSON.stringify(cv, null, 1);
    if (!force) {
      const m = await drive.meta(fileId);
      if (seen && m.modifiedTime !== seen) {
        const e = new Error('cv.json was changed somewhere else since you opened it.');
        e.conflict = true; throw e;
      }
    }
    await backup();
    const r = await drive.update(fileId, body, 'application/json');
    seen = r.modifiedTime;
  }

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
  async function snapshots() {
    const d = await snapFolder(false); if (!d) return [];
    return (await drive.list(d.id)).map(snapInfo).filter(Boolean).sort(newestFirst);
  }
  async function saveSnapshot(name, date, body) {
    const d = await snapFolder(true);
    const r = await drive.create(snapFile(date, name), d.id, JSON.stringify(body, null, 1), 'application/json', { vita: 'snapshot' });
    return { id: r.id, name, date, where: (d.name || SNAPS) + ' › ' + snapFile(date, name) };
  }
  const readSnapshot = async (id) => JSON.parse(await drive.readText(id));
  const trashSnapshot = (id) => drive.trash(id);

  async function readPicked(doc) {
    await drive.settle(doc.id);
    return { name: doc.name, bytes: await drive.readBytes(doc.id) };
  }

  return { open, setup, save, saveOut, readPicked, snapshots, saveSnapshot, readSnapshot, trashSnapshot, pick: (what) => drive.pick(what), kind: 'drive' };
}

export function makeLocalStorage(seedUrl = 'data/cv.json') {
  const KEY = 'vita.local.cv', SKEY = 'vita.local.snaps';
  const snaps = () => { try { return JSON.parse(localStorage.getItem(SKEY)) || []; } catch (e) { return []; } };
  const putSnaps = (a) => localStorage.setItem(SKEY, JSON.stringify(a));
  return {
    kind: 'local',
    async open() {
      let cv = null;
      try { cv = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* none */ }
      if (!cv && seedUrl) { const r = await fetch(seedUrl); if (r.ok) cv = await r.json(); }
      return cv ? { cv, where: 'this browser (local test copy)' } : { cv: null, setup: true };
    },
    async setup(folder, cv) { localStorage.setItem(KEY, JSON.stringify(cv)); return 'this browser (local test copy)'; },
    async save(cv) { localStorage.setItem(KEY, JSON.stringify(cv)); },
    async saveOut() { throw new Error('Saving to Drive needs sign-in; use Download.'); },
    reset() { localStorage.removeItem(KEY); localStorage.removeItem(SKEY); },
    async snapshots() { return snaps().map(({ id, name, date }) => ({ id, name, date })).sort(newestFirst); },
    async saveSnapshot(name, date, body) {
      const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      putSnaps([...snaps(), { id, name, date, body }]);
      return { id, name, date, where: 'this browser' };
    },
    async readSnapshot(id) { const x = snaps().find((s) => s.id === id); if (!x) throw new Error('That snapshot is gone.'); return x.body; },
    async trashSnapshot(id) { putSnaps(snaps().filter((s) => s.id !== id)); },
  };
}
