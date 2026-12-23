// Your details beyond the name and one address: pronouns after the name, a second address,
// a phone number and links. How the page, Word and LaTeX all read them.
//   cv.person: pronouns 'they/them', address2: [lines], phone, links: [{ label, url }]
import { fullUrl } from './text.js?v=2026-12-23.06';

export const pronounsOf = (p, nb) => (nb.pronouns && String(p.pronouns || '').trim().replace(/^\(|\)$/g, '')) || '';
// The address or addresses the style shows, each a list of lines.
export const addressesOf = (p, nb) => (nb.address ? [p.address || [], ...((p.address2 || []).length ? [p.address2] : [])] : [[]]);
// Beside each other in one column: a blank line between two.
export const addressLines = (p, nb) => addressesOf(p, nb).reduce((a, b) => (a.length ? [...a, '', ...b] : b), []);
// Links worth printing: web addresses only, named (by the site when there's no name).
export function linksOf(p) {
  return (p.links || []).map(({ label, url }) => {
    const u = String(url || '').trim(); if (!u) return null;
    const full = fullUrl(u); if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(full)) return null;
    return { url: full.replace(/\(/g, '%28').replace(/\)/g, '%29'), label: String(label || '').replace(/[[\]]/g, '').trim() || full.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/.*$/, '') };
  }).filter(Boolean);
}
// The filled-in details the style leaves out ('phone', 'links', 'pronouns', 'address'…), to say so in the form.
export function notShown(p, nb) {
  const has = { email: p.email, phone: p.phone, website: p.website, orcid: p.orcid, links: linksOf(p).length };
  const out = Object.keys(has).filter((k) => has[k] && !nb.contact.includes(k));
  if (p.pronouns && !nb.pronouns) out.push('pronouns');
  if ((p.address || []).length && !nb.address) out.push('address');
  return out;
}
