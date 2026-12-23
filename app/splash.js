// The sign-in page, shown while Vita waits for Google before a CV is open. Someone new gets what
// Vita does beside a sample page; someone who has signed in on this device before gets
// "Welcome back" with the CVs this device remembers (recent(), cleared on Sign out).
// Only its buttons sign in: the page is [data-quiet] to google.js's tap-to-sign-in.

import { store } from './store.js?v=2026-12-22.13';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const G = '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z"/><path fill="#FBBC05" d="M10.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';
const D = '<svg class="g" viewBox="0 0 24 20.5" aria-hidden="true"><path fill="#0061FF" d="M6 0L0 3.85l6 3.85 6-3.85zM18 0l-6 3.85 6 3.85 6-3.85zM0 11.55l6 3.85 6-3.85-6-3.85zM18 7.7l-6 3.85 6 3.85 6-3.85zM6 16.7l6 3.8 6-3.8-6-3.85z"/></svg>';
const LOCK = svg('<path d="M7 10.5V8a5 5 0 0 1 10 0v2.5M5.5 10.5h13v9.5h-13z"/>');

// What this device remembers of the CVs last opened here: [{ id, title, versions, opened }].
export const recent = () => store.get('recent', []);
export function remember(list) { store.set('recent', list && list.length ? list.slice(0, 6) : null); }

const fmt = (d) => { const [y, m, dd] = String(d).split('-'); const t = new Date(+y, +m - 1, +dd); return isNaN(t) ? '' : t.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(+y === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };

// The made-up page, and below it what Vita makes from it: a stem from the page branching to three versions.
const SAMPLE_PAGE = '<div class="spstack"><div class="sppaper sback" aria-hidden="true"><div class="nm">Alex Person</div><div class="ct">Department of Philosophy · University of Somewhere</div><div class="ssec"><h3>Grants</h3><div><div class="row"><span>Insight Grant</span><span>2025–28</span></div></div></div></div>' +
  '<div class="sppaper" role="img" aria-label="A made-up CV page, with this year’s work shaded">' +
  '<div class="nm">Alex Person</div><div class="ct">Department of Philosophy · University of Somewhere</div>' +
  '<div class="ssec"><h3>Employment</h3><div><div class="row"><span>Associate Professor, University of Somewhere</span><span>2021–</span></div><div class="row"><span>Assistant Professor, Coastal University</span><span>2016–21</span></div></div></div>' +
  '<div class="ssec"><h3>Education</h3><div><div class="row"><span>PhD, Philosophy, Inland University</span><span>2016</span></div></div></div>' +
  '<div class="ssec"><h3>Publications</h3><div><div class="ref hl"><b>Person, A.</b> (2025). Seeing shapes. <i>Mind</i>, 134(2), 301–329.</div>' +
  '<div class="ref"><b>Person, A.</b>, &amp; Other, B. (2023). Colour without content. <i>Noûs</i>, 57(1), 88–110.</div>' +
  '<div class="ref"><b>Person, A.</b> (2019). Old problems, new models. <i>Philosophical Studies</i>, 176, 1–22.</div></div></div>' +
  '<div class="ssec"><h3>Talks</h3><div><div class="row hl"><span>“Seeing shapes,” Pacific APA</span><span>Mar 2025</span></div><div class="row"><span>“Colour without content,” Colloquium</span><span>Oct 2024</span></div></div></div></div>' +
  '</div>' +
  // A stem from the page, branching into a leaf for each version (the logo's sprig).
  '<div class="sfiles sstem" aria-hidden="true"><svg viewBox="0 0 400 150" width="400" height="150">' +
  '<path class="st" d="M200 0V92M200 38C200 70 118 62 74 96M200 38C200 70 282 62 326 96"/>' +
  '<path class="lf l2" transform="translate(74 96) rotate(165)" d="M0 0C12-15 36-17 52 0C36 17 12 15 0 0Z"/>' +
  '<path class="lf l1" transform="translate(200 92) rotate(90)" d="M0 0C12-15 36-17 52 0C36 17 12 15 0 0Z"/>' +
  '<path class="lf l2" transform="translate(326 96) rotate(15)" d="M0 0C12-15 36-17 52 0C36 17 12 15 0 0Z"/>' +
  '<path class="lf l3" transform="translate(200 20) rotate(-25) scale(.55)" d="M0 0C12-15 36-17 52 0C36 17 12 15 0 0Z"/>' +
  '<path class="lf l3" transform="translate(200 26) rotate(205) scale(.45)" d="M0 0C12-15 36-17 52 0C36 17 12 15 0 0Z"/>' +
  '</svg><div class="sfrow">' +
  [['Full', 'for tenure'], ['Grant', '2 pages'], ['Job market', 'for applications']].map(([name, what]) =>
    '<div class="sfile"><b>' + name + '</b><small>' + what + '</small></div>').join('') +
  '</div><p class="sfcap">Three versions, one set of entries</p></div>';

// root: the #splash element; back: whether to greet someone coming back (auth.email or recent()).
// place(): where this browser's CVs live; offered(): whether Dropbox is a choice.
export function makeSplash(root, { returning, onSignIn, place = () => 'drive', offered = () => false, sampleUrl = '?sample' }) {
  let shown = false;
  const others = () => [document.querySelector('header.bar'), document.getElementById('ws'), document.getElementById('need')];

  const signBtn = (to, words) => '<button type="button" class="gbtn" data-signin="' + to + '">' + (to === 'dropbox' ? D : G) + words + (to === 'dropbox' ? 'Dropbox' : 'Google') + '</button>';
  function html() {
    const dbx = place() === 'dropbox', here = dbx ? 'dropbox' : 'drive', both = offered(), other = dbx ? 'drive' : 'dropbox';
    const list = recent().filter((x) => both || (x.place || 'drive') === here);
    if (returning() || list.length) {
      return '<div class="sback-page"><div class="stop"><img src="app/favicon.svg" alt="" width="26" height="26"><span class="sword">Vita</span></div>' +
        '<div class="smid"><div class="sbox"><h1>Welcome back</h1><p class="ssub">Sign in again to open your CVs. ' + (dbx ? 'Dropbox has signed Vita out' : 'Google asks every so often') + '; nothing is lost.</p>' +
        (list.length ? '<ul class="scvs" aria-label="CVs opened on this device">' + list.map((x) => '<li><button type="button" class="scv" data-signin="' + (x.place || 'drive') + '"' + (x.id ? ' data-cv="' + esc(x.id) + '"' : '') + '><span class="sic" aria-hidden="true"></span><span><b>' + esc(x.title) + '</b><small>' +
          esc([(x.versions || []).join(', '), x.opened && 'opened ' + fmt(x.opened), both && (x.place === 'dropbox' ? 'in Dropbox' : 'in Google Drive')].filter(Boolean).join(' · ')) + '</small></span><span class="swhere">Open</span></button></li>').join('') + '</ul>' : '') +
        signBtn(here, 'Continue with ') +
        '<p class="sstatus" role="status"></p>' +
        '<p class="spriv">A different ' + (dbx ? 'Dropbox' : 'Google') + ' account? <button type="button" class="slnk" data-another>Use another account</button></p>' +
        (both ? '<p class="spriv">Or keep CVs in ' + (dbx ? 'Google Drive' : 'Dropbox') + ': <button type="button" class="slnk" data-signin="' + other + '">Sign in with ' + (dbx ? 'Google' : 'Dropbox') + '</button></p>' : '') + '</div></div>' +
        '<div class="sfoot"><a href="' + esc(sampleUrl) + '">Try a sample CV</a><span>' + LOCK + 'Your CV stays in your ' + (dbx ? 'Dropbox' : 'Google Drive') + '</span></div></div>';
    }
    return '<div class="ssplit"><div class="sl">' +
      '<div class="sbrand"><img src="app/favicon.svg" alt="" width="44" height="44"><span class="sword">Vita</span></div>' +
      '<h1>One life, told many ways</h1>' +
      '<p class="ssub">A centralized CV, from which you can spin off different versions for different purposes.</p>' +
      '<ul class="spts">' +
      '<li><i>' + svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>') + '</i><span><b>Versions share entries.</b> All versions draw from the same CV, but show only what you need for the task at hand.</span></li>' +
      '<li><i>' + svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="13.5" r="3.5"/>') + '</i><span><b>Save snapshots.</b> Keep a record of what you sent in for a job or grant.</span></li>' +
      '<li><i>' + svg('<path d="M14.5 3.5l6 6-7 7-6-6z"/><path d="M7.5 10.5L5 16l3 3 5.5-2.5"/><path d="M5 16l-2.5 2.5L4 20h3"/><path d="M14 21h7"/>') + '</i><span><b>Shade recent work.</b> Highlight new work, within a date range, for annual reviews.</span></li>' +
      '<li><i>' + svg('<path d="M4 6h16M4 12h10M4 18h16"/><path d="M18 10l2 2-2 2"/>') + '</i><span><b>Consistent formatting.</b> Choose a style and Vita applies it everywhere.</span></li>' +
      '<li><i>' + svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>') + '</i><span><b>Publish online.</b> Keep an up-to-date version live on ' + (both ? 'Google Drive, Dropbox' : 'Google Drive') + ' or GitHub Pages.</span></li>' +
      '<li><i>' + svg('<path d="M20 11a8 8 0 0 0-14.7-4.3L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 4.3L20 16"/><path d="M20 20v-4h-4"/>') + '</i><span><b>Keep publications up to date.</b> Vita finds them on ORCID and Crossref and updates them.</span></li>' +
      '<li><i>' + svg('<path d="M12 3v11M7 9l5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>') + '</i><span><b>Start from your current CV.</b> Import it from Word, PDF or LaTeX.</span></li></ul>' +
      '<div class="sacts">' + signBtn('drive', 'Sign in with ') + (both ? signBtn('dropbox', 'Sign in with ') : '') + '<a class="slnk" href="' + esc(sampleUrl) + '">Try a sample CV</a></div>' +
      '<p class="sstatus" role="status"></p>' +
      '<p class="spriv">' + LOCK + (both ? 'Your CV is kept in your own Google Drive or Dropbox: sign in with the one you want it in. Vita sees only its own files and the ones you choose.' : 'Your CV is kept in your Google Drive. Vita sees only the files it makes and the ones you choose.') + '</p></div>' +
      '<div class="sr">' + SAMPLE_PAGE + '</div></div>';
  }

  function show(msg) {
    if (!shown) {
      root.innerHTML = html(); root.hidden = false; shown = true;
      for (const el of others()) if (el) el.inert = true;
      document.body.classList.add('splashing');
    }
    // (Only what went wrong is said; the page itself says to sign in.)
    const st = root.querySelector('.sstatus');
    if (st) st.textContent = msg && /closed|didn’t|offline/i.test(msg) ? msg.replace(/\s*Tap( anywhere)? to try again( when you’re back online)?\.?/, '').replace(/\.?$/, '.') + ' Try again.' : '';
  }
  function hide() {
    if (!shown) return;
    root.hidden = true; root.innerHTML = ''; shown = false;
    for (const el of others()) if (el) el.inert = false;
    document.body.classList.remove('splashing');
  }
  // Only a message (a window that was opened to sign in, and isn't needed any more).
  function message(title, text) {
    show('');
    root.innerHTML = '<div class="sback-page"><div class="stop"><img src="app/favicon.svg" alt="" width="26" height="26"><span class="sword">Vita</span></div><div class="smid"><div class="sbox"><h1>' + esc(title) + '</h1><p class="ssub" role="status">' + esc(text) + '</p></div></div></div>';
  }
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-another]')) { onSignIn(place(), true); return; }
    const b = e.target.closest('[data-signin]'); if (!b) return;
    // A CV picked from the list is the one opened once you're signed in.
    if (b.dataset.cv) store.set(b.dataset.signin === 'dropbox' ? 'dbx.cvId' : 'cvId', b.dataset.cv);
    onSignIn(b.dataset.signin, false);
  });
  return { show, hide, message, get shown() { return shown; } };
}
