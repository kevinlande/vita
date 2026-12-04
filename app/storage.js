// Where the CV lives. Two backends with one interface:
//   open()          -> { cv, where, report? }   (report: notes from a first import of the .tex)
//   save(cv, force) -> resolves when written; rejects with err.conflict if the file changed elsewhere
//   saveTex(text)   -> writes "Curriculum Vitae (Vita).tex" beside cv.json
// Drive: My Drive / Curriculum Vitae / cv.json, with a daily backup in "Vita backups" (last 30 kept).
// Local (?local): this browser only, seeded from data/cv.json, for trying things out.

import { importTex } from './importtex.js';
import { today } from './model.js';

export const FOLDER = 'Curriculum Vitae';
export const FILE = 'cv.json';
export const TEX_OUT = 'Curriculum Vitae (Vita).tex';
const BACKUPS = 'Vita backups';
const KEEP = 30;

function decode(bytes) {
  const u = new TextDecoder('utf-8').decode(bytes);
  return u.includes('�') ? new TextDecoder('latin1').decode(bytes) : u;
}

export function makeDriveStorage(drive) {
  let folderId = null, fileId = null, seen = null, backedUp = null;

  async function open() {
    const f = await drive.folder(FOLDER, 'root', true);
    folderId = f.id;
    const file = await drive.find(FILE, folderId);
    if (file) {
      fileId = file.id; seen = file.modifiedTime;
      return { cv: JSON.parse(await drive.readText(file.id)), where: 'My Drive › ' + FOLDER + ' › ' + FILE };
    }
    // First time: start from the LaTeX CV in the same folder.
    const texes = (await drive.list(folderId, '.tex')).filter((x) => /\.tex$/i.test(x.name) && x.name !== TEX_OUT);
    const tex = texes.find((x) => x.name === 'Curriculum Vitae.tex') || texes[0];
    if (!tex) return { cv: null, where: 'My Drive › ' + FOLDER };
    const r = importTex(decode(await drive.readBytes(tex.id)));
    return { cv: r.cv, report: r.report, fresh: true, from: tex.name, where: 'My Drive › ' + FOLDER + ' › ' + FILE };
  }

  async function backup() {
    const day = today();
    if (!fileId || backedUp === day) return;
    const bf = await drive.folder(BACKUPS, folderId, true);
    const name = 'cv ' + day + '.json';
    const have = await drive.list(bf.id, 'cv ');
    if (!have.some((x) => x.name === name)) await drive.copy(fileId, name, bf.id);
    const old = have.filter((x) => x.name !== name).sort((a, b) => a.name < b.name ? 1 : -1).slice(KEEP - 1);
    for (const x of old) await drive.trash(x.id);
    backedUp = day;
  }

  async function save(cv, force) {
    const body = JSON.stringify(cv, null, 1);
    if (!fileId) {
      const r = await drive.create(FILE, folderId, body, 'application/json');
      fileId = r.id; seen = r.modifiedTime; return;
    }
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

  async function saveTex(text) {
    const old = await drive.find(TEX_OUT, folderId);
    if (old) await drive.update(old.id, text, 'application/x-tex');
    else await drive.create(TEX_OUT, folderId, text, 'application/x-tex');
    return 'My Drive › ' + FOLDER + ' › ' + TEX_OUT;
  }

  return { open, save, saveTex, kind: 'drive' };
}

export function makeLocalStorage(seedUrl = 'data/cv.json') {
  const KEY = 'vita.local.cv';
  return {
    kind: 'local',
    async open() {
      let cv = null;
      try { cv = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* none */ }
      if (!cv) { const r = await fetch(seedUrl); if (r.ok) cv = await r.json(); }
      return { cv, where: 'this browser (local test copy)' };
    },
    async save(cv) { localStorage.setItem(KEY, JSON.stringify(cv)); },
    async saveTex() { throw new Error('Saving .tex to Drive needs sign-in; use Download .tex.'); },
    reset() { localStorage.removeItem(KEY); },
  };
}
