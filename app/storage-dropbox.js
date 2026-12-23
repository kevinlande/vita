// The CVs in Dropbox: the same interface as Drive's (storage.js), over app/dropbox.js.
// In Vita's folder (Apps › Vita): cv.json and "<title>.vita.json", "Vita backups", "Vita snapshots",
// the exports, and vita-index.json: each CV's title and which CV each snapshot is of (Drive keeps
// those with the files). If the index is lost, both are read again from the files themselves.
import { today } from './model.js?v=2026-12-23.04';
import { FILE, FIRST_TITLE, SNAPS, BACKUPS, KEEP, cvFileName, snapFile, snapInfo, newestFirst } from './storage.js?v=2026-12-23.04';

export const INDEX = 'vita-index.json';
const isCv = (f) => !f.folder && (f.name === FILE || /\.vita\.json$/i.test(f.name));
const stem = (name) => name.replace(/\.vita\.json$/i, '');

export function makeDropboxStorage(dbx, memo, folder = 'Vita', chooser = null) {
  const WHERE = 'Dropbox › Apps › ' + folder + ' › ';
  let fileId = null, fileName = FILE, rev = null, backedUp = null;
  const body = (x) => JSON.stringify(x, null, 1);
  const nowOpen = (f) => { fileId = f.id; fileName = f.name; rev = f.rev; backedUp = null; if (memo) memo.set('cvId', fileId); };

  /* ---- the index */
  async function readIndex() {
    let f; try { f = await dbx.meta('/' + INDEX); } catch (e) { if (e.status === 404) return { rev: null, cvs: {}, snaps: {} }; throw e; }
    let j = {}; try { j = JSON.parse(await dbx.text('rev:' + f.rev)) || {}; } catch (e) { if (e.status || e.offline) throw e; }   // (unreadable: made again)
    return { rev: f.rev, cvs: j.cvs || {}, snaps: j.snaps || {} };
  }
  // (Another device may write it at the same moment: read again, and the change made again.)
  async function changeIndex(edit) {
    for (let i = 0; ; i++) {
      const x = await readIndex(); edit(x);
      try { await dbx.write('/' + INDEX, body({ version: 1, cvs: x.cvs, snaps: x.snaps }), x.rev ? { rev: x.rev } : 'add'); return; }
      catch (e) { if (e.status !== 412 || i >= 4) throw e; }
    }
  }
  // (Not worth failing over: what it holds can be read from the files.)
  const noteIndex = (edit) => changeIndex(edit).catch((e) => console.warn('Index:', e.message));

  // A new file under the first of these names that's free: name(1), name(2)…
  async function add(name, text) {
    for (let n = 1; ; n++) {
      try { return await dbx.write('/' + name(n), text, 'add'); } catch (e) { if (e.status !== 412 || n > 50) throw e; }
    }
  }
  const cvName = (title) => (n) => cvFileName(title + (n > 1 ? ' ' + n : ''));
  // A CV that has been deleted in Dropbox, written again: a new file, with the old one's title and snapshots.
  async function again(oldId, name, text) {
    const f = await add((n) => (n === 1 ? name : cvFileName((name === FILE ? FIRST_TITLE : stem(name)) + ' ' + n)), text);
    await noteIndex((x) => {
      if (x.cvs[oldId]) x.cvs[f.id] = x.cvs[oldId];
      delete x.cvs[oldId];
      for (const s of Object.values(x.snaps)) if (s.cvId === oldId) s.cvId = f.id;
    });
    return f;
  }

  /* ---- opening and saving */
  async function use(f) {
    const cv = JSON.parse(await dbx.text('rev:' + f.rev));   // (exactly the one whose rev a save is checked against)
    nowOpen(f);
    return { cv, where: WHERE + fileName, id: fileId };
  }
  async function open() {
    const id = memo && memo.get('cvId');
    if (id) try { return await use(await dbx.meta(id)); } catch (e) { if (e.status !== 404 && e.status !== 409) throw e; }
    const all = (await dbx.list('')).filter(isCv);
    const f = all.find((x) => x.name === FILE) || all.sort((a, b) => (a.when < b.when ? 1 : -1))[0];
    return f ? use(f) : { cv: null, setup: true };
  }
  async function setup(_, cv) {
    nowOpen(await add((n) => (n === 1 ? FILE : cvFileName(FIRST_TITLE + ' ' + n)), body(cv)));
    return WHERE + fileName;
  }
  const backupsOf = async () => {
    const base = fileName === FILE ? 'cv' : stem(fileName);
    return { base, have: (await dbx.list('/' + BACKUPS)).filter((x) => x.name.startsWith(base + ' ') && /^ \d{4}-\d{2}-\d{2}\.json$/.test(x.name.slice(base.length))) };
  };
  async function backup() {
    const day = today(); if (backedUp === day) return;
    try {
      const { base, have } = await backupsOf(), name = base + ' ' + day + '.json';
      if (!have.some((x) => x.name === name)) await dbx.copy(fileId, '/' + BACKUPS + '/' + name);
      for (const x of have.filter((y) => y.name !== name).sort((a, b) => (a.name < b.name ? 1 : -1)).slice(KEEP - 1)) await dbx.del(x.id);
    } catch (e) { console.warn('Backup skipped:', e.message); }
    backedUp = day;
  }
  const backups = async () => { const { base, have } = await backupsOf(); return have.map((x) => ({ id: x.id, date: x.name.slice(base.length + 1, -5) })).sort((a, b) => (a.date < b.date ? -1 : 1)); };

  async function save(cv, force) {
    if (!fileId) throw new Error('No CV open.');
    await backup();
    try { rev = (await dbx.write(fileId, body(cv), force ? 'overwrite' : { rev })).rev; }
    catch (e) {
      if (![404, 409, 412].includes(e.status)) throw e;
      let now = null; try { now = await dbx.meta(fileId); } catch (e2) { if (e2.status !== 404) throw e2; }
      if (!now) { const day = backedUp; nowOpen(await again(fileId, fileName, body(cv))); backedUp = day; return; }
      if (e.status !== 412 || force) throw e;
      throw Object.assign(new Error(fileName + ' was changed somewhere else since you opened it.'), { conflict: true, when: now.when, fileId });
    }
  }
  // Exports, in Vita's folder, written over the last one.
  async function saveOut(name, data) { await dbx.write('/' + name, data, 'overwrite'); return WHERE + name; }

  /* ---- PDFs, made by Dropbox from the Word file; a published one has a link anyone can open */
  async function pdfOf(docx) {
    const f = await dbx.write('/Vita (making a PDF ' + Math.random().toString(36).slice(2, 8) + ').docx', docx, 'overwrite');
    try { return await dbx.preview(f.id); } finally { try { await dbx.del(f.id); } catch (e) { /* left in Vita's folder: harmless */ } }
  }
  const ours = (id) => /^id:/.test(id || '');   // (not one published when the CV was in Google Drive)
  async function publishPdf(name, docx, id) {
    const pdf = await pdfOf(docx);
    if (ours(id)) {
      try { await dbx.write(id, pdf, 'overwrite'); return { id, pdf, url: await dbx.link(id) }; }
      catch (e) { if (e.status !== 404) { if (e.status !== 409) throw e; let there = true; try { await dbx.meta(id); } catch (e2) { there = false; } if (there) throw e; } }   // (gone: a new one)
    }
    const base = name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '-');
    const f = await add((n) => base + (n > 1 ? ' ' + n : '') + '.pdf', pdf);
    try { return { id: f.id, pdf, url: await dbx.link(f.id) }; }
    catch (e) { try { await dbx.del(f.id); } catch (e2) { /* left, but nobody else can see it */ } throw e; }
  }
  const ownPdf = (id) => { if (!ours(id)) throw new Error('That PDF is in Google Drive, from when this CV was kept there. Change it in Drive.'); return id; };
  const gone = (e) => { if (e.status !== 404) throw e; };
  const unpublishPdf = async (id) => dbx.unlink(ownPdf(id)).catch(gone);
  const deletePdf = async (id) => dbx.del(ownPdf(id)).catch(gone);

  /* ---- snapshots */
  async function snapshots() {
    const all = await dbx.list('/' + SNAPS); if (!all.length) return [];
    const x = await readIndex(), found = {};
    for (const f of all) if (!f.folder && !x.snaps[f.id]) {
      let cvId = null; try { cvId = JSON.parse(await dbx.text(f.id)).cvId || null; } catch (e) { if (e.offline) throw e; }
      found[f.id] = { cvId };
    }
    if (Object.keys(found).length) { x.snaps = { ...x.snaps, ...found }; await noteIndex((y) => { y.snaps = { ...found, ...y.snaps }; }); }
    const mine = (f) => { const s = x.snaps[f.id]; return s && (s.cvId ? s.cvId === fileId : fileName === FILE); };
    return all.filter(mine).map(snapInfo).filter(Boolean).sort(newestFirst);
  }
  async function saveSnapshot(name, date, snap) {
    const cvId = fileId, f = await add((n) => SNAPS + '/' + snapFile(date, name + (n > 1 ? ' ' + n : '')), body({ ...snap, cvId }));
    await noteIndex((x) => { x.snaps[f.id] = { cvId }; });
    return { id: f.id, name, date, where: SNAPS + ' › ' + f.name };
  }
  const readSnapshot = async (id) => JSON.parse(await dbx.text(id));
  async function trashSnapshot(id) { await dbx.del(id); await noteIndex((x) => { delete x.snaps[id]; }); }

  /* ---- several CVs */
  async function cvs() {
    const all = (await dbx.list('')).filter(isCv), x = await readIndex(), found = {};
    for (const f of all) if (!x.cvs[f.id]) {
      // (Its own title, unless the file has been renamed since; a cv.json without one is the first.)
      let t = ''; try { t = JSON.parse(await dbx.text(f.id)).title || ''; } catch (e) { if (e.offline) throw e; }
      found[f.id] = { title: f.name === FILE ? t || FIRST_TITLE : t && cvFileName(t) === f.name ? t : stem(f.name) };
    }
    if (Object.keys(found).length) await noteIndex((y) => { y.cvs = { ...found, ...y.cvs }; });
    return all.map((f) => ({ id: f.id, title: (x.cvs[f.id] || found[f.id]).title, first: f.name === FILE })).sort((a, b) => (b.first - a.first) || a.title.localeCompare(b.title));
  }
  const openCv = async (id) => use(await dbx.meta(id));
  const readCv = async (id) => JSON.parse(await dbx.text(id));
  async function createCv(title, cv) {
    const f = await add(cvName(title), body(cv));
    await noteIndex((x) => { x.cvs[f.id] = { title }; });
    return { id: f.id, title };
  }
  async function renameCv(id, title) {
    await changeIndex((x) => { x.cvs[id] = { title }; });
    const f = await dbx.meta(id), to = cvFileName(title);
    // (cv.json keeps its name; Dropbox can't change only a name's capitals. The title is in the index.)
    if (f.name === FILE || f.name.toLowerCase() === to.toLowerCase()) return;
    const dir = f.path.slice(0, f.path.lastIndexOf('/') + 1);
    for (let n = 1; ; n++) {
      try { const m = await dbx.move(id, dir + cvName(title)(n)); if (id === fileId) { fileName = m.name; rev = m.rev || rev; } return; }
      catch (e) { if (e.status !== 412 || n > 50) throw e; }
    }
  }
  // Deleted: Dropbox keeps it among its deleted files; Undo writes it back from here.
  const kept = new Map();
  async function trashCv(id) { const f = await dbx.meta(id), text = await dbx.text(id); await dbx.del(id); kept.set(id, { name: f.name, text }); }
  async function untrashCv(id) {
    const k = kept.get(id); if (!k) throw new Error('Bring it back from Deleted files at dropbox.com.');
    const f = await again(id, k.name, k.text); kept.delete(id); return { id: f.id };
  }

  return { kind: 'dropbox', open, setup, save, backups, saveOut, pdfOf, publishPdf, unpublishPdf, deletePdf, snapshots, saveSnapshot, readSnapshot, trashSnapshot,
    cvs, openCv, readCv, createCv, renameCv, trashCv, untrashCv, currentId: () => fileId,
    ...(chooser ? { pick: () => chooser.pick(), readPicked: (doc) => chooser.read(doc) } : {}) };
}
