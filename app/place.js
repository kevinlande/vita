// Where this browser's CVs live: 'drive' (Google Drive) or 'dropbox'. Vita's words are written
// for Google Drive; say() turns them to Dropbox's when that's the place.
import { store } from './store.js?v=2026-12-23.02';

let place = store.get('place', 'drive') === 'dropbox' ? 'dropbox' : 'drive';
export const placeNow = () => place;
export function setPlace(p) { place = p === 'dropbox' ? 'dropbox' : 'drive'; store.set('place', place === 'drive' ? null : place); }
export const placeName = (p = place) => (p === 'dropbox' ? 'Dropbox' : 'Google Drive');
export const say = (t) => (place === 'dropbox'
  ? String(t).replace(/\b(Google |My )?Drive’s trash/g, 'Dropbox’s deleted files').replace(/\b(Google |My )?Drive\b/g, 'Dropbox') : t);

// Is Dropbox offered on the sign-in page? Once it's open to everyone; until then, only in a
// browser that has opened Vita with ?dropbox (or already keeps its CVs there).
export function dropboxOffered(config = {}, search = '') {
  if (!config.dropboxKey) return false;
  if (new URLSearchParams(search).has('dropbox')) store.set('dbx.try', true);
  return !!config.dropboxOpen || place === 'dropbox' || store.get('dbx.try', false) === true;
}
