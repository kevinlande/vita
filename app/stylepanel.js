// The Style panel: preset cards (each a small picture of your own CV in that style), then the
// choices a style is made of, in groups (Page, Type, Layout, Entries). "Exact sizes" adds number
// fields for the margins, spacing and columns, in mm, inches or points. Every change is a change
// to cv.style (a preset plus what you changed, see cvstyle.js), with undo, and the page redraws.
// The style is the open version's: the one all versions share, or its own (versions.js).

import { currentVersion, ownStyle, sharing, setOwnStyle } from './versions.js?v=2026-12-23.04';
import { OPTIONS, PRESETS, SIZES, resolveStyle, matchPreset, styleFor, styleFrom, styleUpdate, updateStyle,
  sizeNow, setSize, resetSize, resetStyle, changes, limitsOf, upgradeStyle, MM_PER, ACCENTS,
  setRunning, runningOf, slotParts, fieldText, TOKENS, SECTION_SIZES, SECTION_PLACES, withSection, setSectionValue, sectionSizeNow, aosSections,
  styleFile, readStyleFile, applyStyle, sameStyle, HEAD_KEYS, CONTACT, DOC_TITLES, styleValueNow, setStyleValue, fitHeads, metrics, accentContrast } from './cvstyle.js?v=2026-12-23.04';
import { today, visibleSections, hlHex, secTitle } from './model.js?v=2026-12-23.04';
import { toPlain } from './text.js?v=2026-12-23.04';
import { renderCv } from './render.js?v=2026-12-23.04';
import { icon } from './icons.js?v=2026-12-23.04';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const OPT = Object.fromEntries(OPTIONS.flatMap((g) => g.items).map((x) => [x.k, x]));
const SZ = Object.fromEntries(SIZES.map((x) => [x.path, x]));
// The groups, their choices, and the sizes shown with them when "Exact sizes" is on.
const GROUPS = [
  { id: 'page', name: 'Page', keys: ['paper', 'footer'], sizes: ['page.margins.top', 'page.margins.bottom', 'page.margins.left', 'page.margins.right'], sizesLabel: 'Margins' },
  { id: 'type', name: 'Type and spacing', keys: ['font', 'fontSize', 'accent', 'density'], sizes: ['text.line', 'text.sectionGap', 'text.groupGap', 'text.entryGap'] },
  { id: 'layout', name: 'Layout', keys: ['header', 'heads', 'dates', 'aos'], sizes: ['heads.width', 'heads.gap', 'dates.width'] },
  { id: 'heads', name: 'Headings', keys: [], sizes: [] },
  { id: 'name', name: 'Name and contact', keys: [], sizes: [] },
  { id: 'entries', name: 'Entries', keys: ['cite', 'me', 'ref'], sizes: [] },
];
// Choices kept as set paths (cvstyle.js setStyleValue): label, and [value, button text, name].
const VCH = {
  'heads.weight': ['Weight', [['normal', 'Regular'], ['bold', 'Bold']]],
  'heads.caps': ['Capitals', [['none', 'None'], ['small', 'Small caps'], ['all', 'All caps']]],
  'heads.align': ['Alignment', [['left', 'Left'], ['center', 'Centred']]],
  'entries.bullet': ['Plain lists', [['none', 'No bullets'], ['bullet', '•', 'Bullets'], ['dash', '–', 'Dashes']]],
  'entries.number': ['Number publications', [['none', 'No'], ['up', '1, 2, 3', '1, 2, 3, from the top'], ['down', '3, 2, 1', '3, 2, 1: the first has the highest number']]],
  'entries.authors': ['Long author lists', [['all', 'All'], ['3', '3', 'Shorten to 3'], ['6', '6', 'Shorten to 6'], ['10', '10', 'Shorten to 10']]],
};
const UNITS = { mm: 'mm', in: 'in', pt: 'pt' };
const DIGITS = { mm: 1, in: 2, pt: 1 };
// Your styles, kept in this browser: [{ id, name, base, set }].
function library() {
  try { return (JSON.parse(localStorage.getItem('vita.styles') || '[]') || []).flatMap((x) => { try { return [{ ...readStyleFile({ ...x, vita: 'style' }), id: String(x.id) }]; } catch { return []; } }); }
  catch { return []; }
}
function keep(list) {
  try { localStorage.setItem('vita.styles', JSON.stringify(list.map(({ id, name, base, set }) => ({ id, name, base, set })))); return true; } catch { return false; }
}
const ls = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

// The first few sections, a few entries each: enough to fill a thumbnail.
function sample(cv) {
  const secs = cv.sections.filter((s) => !s.hidden && s.items.length).slice(0, 7)
    .map((s) => ({ ...s, items: s.kind === 'talks' ? s.items.slice(0, 2).map((t) => ({ ...t, events: (t.events || []).slice(0, 2) })) : s.items.slice(0, 4) }));
  return { ...cv, sections: secs, highlight: null };
}

export function makeStylePanel(el, { getCv, change, onClose, onPeek }) {
  let thumbs = '';
  // Groups folded: all but the first start folded, so the panel opens short; the user's own folding is kept.
  const closed = new Set(['sections', ...GROUPS.slice(1).map((g) => g.id)]);
  let pick = null;                        // the section whose own changes are shown
  const unit = () => UNITS[ls('vita.styleUnit', 'mm')] || 'mm';
  const exact = () => ls('vita.styleExact', '0') === '1';

  // A size in its stored unit (mm or pt, or a multiple) <-> as shown.
  const toShown = (x, v) => x.kind === 'len' ? +(v / MM_PER[unit()]).toFixed(DIGITS[unit()]) : x.kind === 'x' || x.kind === 'em' ? +v.toFixed(2) : +v.toFixed(1);
  const fromShown = (x, v) => x.kind === 'len' ? v * MM_PER[unit()] : v;
  const unitOf = (x) => x.kind === 'len' ? unit() : x.kind === 'pt' ? 'pt' : x.kind === 'em' ? 'em' : '× type size';

  function cards(cv, base) {
    if (!thumbs) {
      const s = sample(cv), paper = resolveStyle(cv.style).paper;
      thumbs = PRESETS.map((p) => renderCv({ ...s, style: styleFor(p.id, paper) }, {}));
    }
    return PRESETS.map((p, i) =>
      '<button type="button" class="preset" data-preset="' + p.id + '" aria-pressed="' + (p.id === base) + '" aria-describedby="pd-' + p.id + '">' +
      '<span class="thumb" aria-hidden="true"><span class="tpage">' + thumbs[i] + '</span></span>' +
      '<b>' + esc(p.name) + '</b><span class="pd" id="pd-' + p.id + '">' + esc(p.sub) + (p.credit ? ' <span class="credit">' + esc(p.credit) + '</span>' : '') + '</span></button>').join('');
  }
  function choice(o, k) {
    const x = OPT[k];
    return '<div class="srow" role="group" aria-labelledby="sl-' + x.k + '"><span class="lbl" id="sl-' + x.k + '">' + x.l + '</span><div class="sseg' + (x.k !== 'accent' && x.v.length <= 4 && x.v.every(([, l]) => l.length <= 12) ? ' joined' : '') + '">' +
      x.v.map(([v, l]) => '<button type="button" data-k="' + x.k + '" data-v="' + v + '" aria-pressed="' + (String(o[x.k]) === String(v)) + '">' +
        (x.k === 'accent' ? '<span class="sw" style="background:#' + ACCENTS[v] + '"></span>' : '') + esc(l) + '</button>').join('') +
      '</div>' + (x.hint ? '<p class="hint">' + esc(x.hint) + '</p>' : '') + (x.k === 'accent' ? lowContrast(o) : '') + '</div>';
  }
  // An accent too light to read as text (on the paper, or on the highlight in use): said, not refused.
  function lowContrast(o) {
    const cv = getCv(), hl = cv && cv.highlight && cv.highlight.on ? hlHex(cv.highlight) : null, c = accentContrast(o.accent, hl);
    return c.low ? '<p class="hint warn" role="status">This colour is hard to read as text (contrast ' + c.ratio + ':1; 4.5:1 is needed). Headings and links will be faint.</p>' : '';
  }
  function size(o, set, path) {
    const x = SZ[path]; if (x.when && !x.when(o)) return '';
    const [lo, hi] = limitsOf(path), id = 'sz-' + path.replace(/\./g, '-'), mine = path in set;
    const step = x.kind === 'len' ? { mm: 0.5, in: 0.05, pt: 1 }[unit()] : x.step;
    return '<div class="szrow' + (mine ? ' mine' : '') + '"><label for="' + id + '">' + esc(x.l) + '</label>' +
      '<span class="szin"><input type="number" id="' + id + '" data-path="' + path + '" inputmode="decimal" value="' + toShown(x, sizeNow(o, path)) + '"' +
      ' min="' + toShown(x, lo) + '" max="' + toShown(x, hi) + '" step="' + step + '" aria-describedby="' + id + '-u"><span class="unit" id="' + id + '-u">' + esc(unitOf(x)) + '</span></span>' +
      (mine ? '<button type="button" class="szreset" data-reset="' + path + '" title="Back to the style’s value" aria-label="Reset ' + esc(x.l.toLowerCase()) + ' to the style’s value">' + icon('undo') + '</button>' : '') + '</div>';
  }
  // A choice or a switch kept as a set path; the same as the layout's own isn't kept.
  function vchoice(o, path) {
    const [l, v] = VCH[path], id = 'sv-' + path.replace(/\./g, '-'), now = String(styleValueNow(o, path));
    return '<div class="srow" role="group" aria-labelledby="' + id + '"><span class="lbl" id="' + id + '">' + l + '</span><div class="sseg joined">' +
      v.map(([val, txt, name]) => '<button type="button" data-sv="' + path + '" data-v="' + val + '" aria-pressed="' + (now === val) + '"' + (name ? ' aria-label="' + name + '"' : '') + '>' + esc(txt) + '</button>').join('') + '</div></div>';
  }
  const vcheck = (o, path, label) => '<label class="chk"><input type="checkbox" data-sb="' + path + '"' + (styleValueNow(o, path) ? ' checked' : '') + '> ' + label + '</label>';
  // Headings: what this layout lets you change.
  function headsGroup(o, set) {
    const k = HEAD_KEYS[o.heads];
    const where = { margin: 'in the margin', ruled: 'above the entries, ruled', caps: 'in centred capitals', bar: 'with a colour bar', run: 'small and bold' }[o.heads];
    return '<p class="hint" style="margin:0 0 8px">For headings ' + where + '.</p>' +
      vchoice(o, 'heads.weight') + vchoice(o, 'heads.caps') + (k.includes('align') ? vchoice(o, 'heads.align') : '') +
      (k.includes('rule') ? '<div class="chks">' + vcheck(o, 'heads.rule', 'Line under it') + '</div>' : '') +
      '<div class="szs" role="group" aria-label="Heading sizes">' + ['heads.size', 'heads.spacing', 'heads.after'].map((p) => size(o, set, p)).join('') + '</div>' + fitNote(o);
  }
  // In the margin, headings too wide for the column are set smaller (and the column widened).
  function fitNote(o) {
    const m = metrics(o), f = fitHeads(m, getCv(), o);
    if (!f.hd.fitted) return '';
    const x = SZ['heads.width'], wider = f.head.width > m.head.width;
    return '<p class="hint">So every heading fits its column, they’re set at ' + f.hd.size + ' × type size' +
      (wider ? ' and the column is widened to ' + toShown(x, f.head.width * MM_PER.pt) + ' ' + unit() : '') + '.</p>';
  }
  // Name and contact: the name's size, which details show and in what order, the address, labels.
  let ownTitle = false;   // ("Your own…" just picked)
  function nameGroup(o, set) {
    const on = styleValueNow(o, 'header.contact').split(',').filter(Boolean);
    const all = [...on, ...CONTACT.map(([k]) => k).filter((k) => !on.includes(k))], label = Object.fromEntries(CONTACT);
    const t = styleValueNow(o, 'header.title'), own = ownTitle || (t && !DOC_TITLES.includes(t));
    const title = '<div class="srow dtitle"><label class="lbl" for="stTitle">Document title</label><select id="stTitle" data-title>' + DOC_TITLES.map((x) => '<option' + (!own && x === t ? ' selected' : '') + '>' + x + '</option>').join('') +
      '<option value="own"' + (own ? ' selected' : '') + '>Your own…</option><option value=""' + (!own && !t ? ' selected' : '') + '>None</option></select>' +
      (own ? '<input type="text" id="stTitleOwn" data-titleown value="' + esc(t) + '" maxlength="60" aria-label="Your own document title" placeholder="Lebenslauf">' : '') + '</div>';
    return title + '<div class="szs" role="group" aria-label="Name size">' + size(o, set, 'header.nameSize') + '</div>' +
      '<div class="srow"><span class="lbl" id="cdH">Contact details</span><ul class="corder" aria-labelledby="cdH">' + all.map((k) => {
        const i = on.indexOf(k);
        return '<li><label class="chk"><input type="checkbox" data-cshow="' + k + '"' + (i >= 0 ? ' checked' : '') + '> ' + label[k] + '</label>' +
          (i >= 0 ? '<button type="button" class="b icon ghost cmove" data-cmove="' + k + ':-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="Move ' + label[k] + ' up">↑</button>' +
            '<button type="button" class="b icon ghost cmove" data-cmove="' + k + ':1"' + (i === on.length - 1 ? ' disabled' : '') + ' aria-label="Move ' + label[k] + ' down">↓</button>' : '') + '</li>';
      }).join('') + '</ul></div>' +
      '<div class="chks">' + vcheck(o, 'header.address', 'Address') + vcheck(o, 'header.pronouns', 'Pronouns') + vcheck(o, 'header.labels', '“E-mail:” and “Website:” labels') + '</div>';
  }
  // Your own header and footer: three slots each, rules, the first page, and fields to insert.
  const SLOTS = [['l', 'left'], ['c', 'centre'], ['r', 'right']];
  function runText(t, cv, page) {
    return slotParts(t).map((x) => typeof x === 'string' ? x : x.f === 'page' ? String(page) : x.f === 'pages' ? '3' : fieldText(x.f, cv, today())).join('');
  }
  function running(o, cv) {
    const run = runningOf(o); if (!run) return '';
    const slots = (which, name) => '<div class="slots" role="group" aria-label="' + name + '">' + SLOTS.map(([k, side]) =>
      '<label class="slot"><span class="sl">' + side[0].toUpperCase() + side.slice(1) + '</span><input type="text" data-run="running.' + which + '.' + k + '" value="' + esc(run[which][k]) + '" aria-label="' + name + ', ' + side + '" maxlength="120" spellcheck="false"></label>').join('') + '</div>';
    const check = (path, label, on) => '<label class="chk"><input type="checkbox" data-runb="' + path + '"' + (on ? ' checked' : '') + '> ' + label + '</label>';
    const prev = (which, rule, page) => '<div class="rp ' + which + (rule ? ' rule' : '') + '">' + SLOTS.map(([k]) => '<span>' + esc(runText(run[which][k], cv, page)) + '</span>').join('') + '</div>';
    const ff = /firefox/i.test(navigator.userAgent);
    return '<div class="runed">' +
      '<span class="lbl">Header</span>' + slots('head', 'Header') +
      '<div class="chks">' + check('running.headRule', 'Line under it', run.headRule) + check('running.firstHead', 'On the first page too', run.firstHead) + '</div>' +
      '<span class="lbl">Footer</span>' + slots('foot', 'Footer') +
      '<div class="chks">' + check('running.footRule', 'Line above it', run.footRule) + '</div>' +
      '<div class="toks" role="group" aria-label="Insert a field where the cursor is"><span class="tl">Insert</span>' +
      TOKENS.map(([t, l]) => '<button type="button" class="tok" data-tok="' + t + '">' + esc(l) + '</button>').join('') + '</div>' +
      '<div class="rprev" aria-hidden="true"><span class="tl">Page 2 prints as</span><div class="rpage">' + prev('head', run.headRule, 2) + '<div class="rbody"></div>' + prev('foot', run.footRule, 2) + '</div></div>' +
      (ff ? '<p class="hint warn">Firefox doesn’t print headers and footers. Print from Chrome, Edge or Safari, or export to Word or LaTeX.</p>' : '') +
      '</div>';
  }
  // One section's own changes: pick a section, then its date column, spacing and a new page.
  const SSZ = Object.fromEntries(SECTION_SIZES.map((x) => [x.path, x]));
  function sectionGroup(o, cv) {
    const top = aosSections(cv, o), list = visibleSections(cv).filter((x) => x.items.length && x.id !== (top.aos && top.aos.id) && x.id !== (top.aoc && top.aoc.id));
    if (!list.length) return '';
    if (!list.some((x) => x.id === pick)) pick = list[0].id;
    const own = (o.sections || {})[pick] || {};
    const changed = list.filter((x) => (o.sections || {})[x.id]);
    const field = (x) => {
      if (x.when && !x.when(withSection(o, pick))) return '';
      const [lo, hi] = limitsOf(x.path), id = 'ss-' + x.path.replace(/\./g, '-'), mine = x.path in own;
      const step = x.kind === 'len' ? { mm: 0.5, in: 0.05, pt: 1 }[unit()] : x.step;
      return '<div class="szrow' + (mine ? ' mine' : '') + '"><label for="' + id + '">' + esc(x.l) + '</label>' +
        '<span class="szin"><input type="number" id="' + id + '" data-spath="' + x.path + '" inputmode="decimal" value="' + toShown(x, sectionSizeNow(o, pick, x.path)) + '"' +
        ' min="' + toShown(x, lo) + '" max="' + toShown(x, hi) + '" step="' + step + '" aria-describedby="' + id + '-u"><span class="unit" id="' + id + '-u">' + esc(unitOf(x)) + '</span></span>' +
        (mine ? '<button type="button" class="szreset" data-sreset="' + x.path + '" title="Back to the CV’s value" aria-label="Reset ' + esc(x.l.toLowerCase()) + ' to the CV’s value">' + icon('undo') + '</button>' : '') + '</div>';
    };
    // Its own date placement and (headings above) heading style: the CV's is marked so.
    const place = (k, path) => {
      const x = OPT[k], now = (own[path] || o[k]), vals = x.v.filter(([v]) => SECTION_PLACES[path].includes(v)), id = 'ssl-' + k;
      return '<div class="srow' + (path in own ? ' mine' : '') + '" role="group" aria-labelledby="' + id + '"><span class="lbl" id="' + id + '">' + (k === 'heads' ? 'Heading' : x.l) + '</span><div class="sseg' + (vals.every(([, l]) => l.length <= 12) ? ' joined' : '') + '">' +
        vals.map(([v, l]) => '<button type="button" data-sp="' + path + '" data-v="' + v + '" aria-pressed="' + (now === v) + '"' + (v === o[k] ? ' title="As the rest of the CV"' : '') + '>' + esc(l) + '</button>').join('') + '</div></div>';
    };
    return '<details class="sgrp" data-g="sections"' + (closed.has('sections') ? '' : ' open') + '><summary><h3>One section</h3></summary>' +
      '<p class="hint" style="margin:0 0 8px">Change one section only; the rest keep the CV’s style.</p>' +
      '<div class="srow"><label class="lbl" for="secPick">Section</label><select id="secPick" class="secpick" data-secpick>' +
      list.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === pick ? ' selected' : '') + '>' + esc(toPlain(secTitle(x))) + ((o.sections || {})[x.id] ? ' •' : '') + '</option>').join('') + '</select></div>' +
      place('dates', 'dates.place') + (o.heads !== 'margin' ? place('heads', 'heads.place') : '') +
      '<div class="szs" role="group" aria-label="This section’s sizes">' + SECTION_SIZES.map(field).join('') + '</div>' +
      '<label class="chk snew"><input type="checkbox" data-snew' + (own['section.newPage'] ? ' checked' : '') + '> Start it on a new page</label>' +
      (changed.length ? '<p class="hint">Changed: ' + changed.map((x) => esc(toPlain(secTitle(x)))).join(', ') + '</p>' : '') +
      '</details>';
  }
  // Your styles: apply, delete; save this one; export it; import one.
  function mine(cv) {
    const list = library();
    return '<div class="mine" role="group" aria-labelledby="mineH"><span class="lbl" id="mineH">Your styles</span>' +
      (list.length ? '<ul class="mlist">' + list.map((x) => '<li><button type="button" class="mapply" data-mine="' + esc(x.id) + '" aria-pressed="' + sameStyle(cv.style, x) + '">' + esc(x.name) + '</button>' +
        '<button type="button" class="b icon ghost mdel" data-mdel="' + esc(x.id) + '" aria-label="Delete ' + esc(x.name) + ' from this browser">' + icon('x') + '</button></li>').join('') + '</ul>'
        : '<p class="hint" style="margin:0 0 6px">Save this CV’s style to use it on another CV, or share it as a file.</p>') +
      '<form class="msave" data-msave><input type="text" id="msName" maxlength="60" placeholder="Name this style" aria-label="Name for this style" autocomplete="off"><button type="submit" class="b">Save</button></form>' +
      '<div class="mio"><button type="button" class="linkish" data-mexport>Export this style</button><button type="button" class="linkish" data-mimport>Import a style…</button>' +
      '<input type="file" data-mfile accept=".json,application/json" hidden></div><p class="mmsg" role="status">' + esc(mmsg) + '</p></div>';
  }
  // What the last save, import or export did (shown, and read out).
  let mmsg = '';
  const note = (t) => { mmsg = t; const m = el.querySelector('.mmsg'); if (m) m.textContent = t; };
  function download(name, text) {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const fileName = (n) => (n.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'My style') + '.vitastyle.json';
  function groups(o, set) {
    return GROUPS.map((g) => {
      const sizes = exact() ? g.sizes.map((p) => size(o, set, p)).filter(Boolean) : [];
      return '<details class="sgrp" data-g="' + g.id + '"' + (closed.has(g.id) ? '' : ' open') + '><summary><h3>' + g.name + '</h3></summary>' +
        g.keys.map((k) => choice(o, k) + (k === 'footer' ? running(o, getCv()) + (o.footer !== 'none' ? '<div class="szs" role="group" aria-label="Header and footer size">' + size(o, set, 'running.size') + '</div>' : '') : '')).join('') +
        (g.id === 'heads' ? headsGroup(o, set) : g.id === 'name' ? nameGroup(o, set) : '') +
        (g.id === 'entries' ? vchoice(o, 'entries.number') + vchoice(o, 'entries.authors') + (styleValueNow(o, 'entries.authors') === 'all' ? '' : '<p class="hint gap">The first names, then “et al.” You’re always kept, wherever you come in the list.</p>') + vchoice(o, 'entries.bullet') + '<div class="szs" role="group" aria-label="References and lists">' + size(o, set, 'entries.hang') + '</div>' : '') +
        (sizes.length ? '<div class="szs' + (g.id === 'page' ? ' grid2' : '') + '" role="group" aria-label="' + esc(g.sizesLabel || g.name) + ' (exact sizes)">' + (g.sizesLabel ? '<span class="lbl">' + g.sizesLabel + '</span>' : '') + sizes.join('') + '</div>' : '') +
        '</details>';
    }).join('') + sectionGroup(o, getCv());
  }
  // Which style this is: the one the versions share, or this version's own.
  function whose(cv) {
    const v = currentVersion(cv), own = ownStyle(v), rest = sharing(cv).filter((x) => x !== v).map((x) => x.name);
    const names = rest.length > 3 ? rest.length + ' other versions' : rest.length > 1 ? rest.slice(0, -1).join(', ') + ' and ' + rest[rest.length - 1] : rest[0];
    return '<fieldset class="whose"><legend>Style for “' + esc(v.name) + '”</legend>' +
      '<label class="chk"><input type="radio" name="whose" data-whose="shared"' + (own ? '' : ' checked') + '> <span>Shared' + (names ? ' with ' + esc(names) : '') + '</span></label>' +
      '<label class="chk"><input type="radio" name="whose" data-whose="own"' + (own ? ' checked' : '') + '> <span>Its own</span></label>' +
      '<p class="hint">' + (own ? 'Changes here affect only this version.' : names ? 'Changes here affect ' + (rest.length > 3 ? 'them all' : esc(names) + ' too') + '.' : 'No other version uses the shared style.') + '</p></fieldset>';
  }
  // fresh: redraw the thumbnails too. While a size field is being typed in, the panel isn't
  // redrawn under the cursor (the page still is); force redraws it when the field is done.
  function render(fresh, force) {
    const cv = getCv(); if (!cv) return;
    const a = el.contains(document.activeElement) ? document.activeElement : null;
    if (!force && !fresh && a && a.matches('input[type=number], input[type=text]')) return;
    const again = a && (a.dataset.sv ? '[data-sv="' + a.dataset.sv + '"][data-v="' + a.dataset.v + '"]' : a.dataset.sb ? '[data-sb="' + a.dataset.sb + '"]'
      : a.dataset.cshow ? '[data-cshow="' + a.dataset.cshow + '"]' : a.dataset.cmove ? '[data-cmove="' + a.dataset.cmove + '"]' : a.dataset.preset ? '[data-preset="' + a.dataset.preset + '"]' : a.dataset.k ? '[data-k="' + a.dataset.k + '"][data-v="' + a.dataset.v + '"]'
      : a.dataset.path ? '[data-path="' + a.dataset.path + '"]' : a.dataset.run ? '[data-run="' + a.dataset.run + '"]' : a.dataset.spath ? '[data-spath="' + a.dataset.spath + '"]' : a.dataset.sreset ? '[data-spath="' + a.dataset.sreset + '"]' : a.dataset.sp ? '[data-sp="' + a.dataset.sp + '"][data-v="' + a.dataset.v + '"]' : a.dataset.whose ? '[data-whose="' + a.dataset.whose + '"]' : a.matches('[data-snew]') ? '[data-snew]' : a.dataset.runb ? '[data-runb="' + a.dataset.runb + '"]' : a.dataset.tok ? '[data-tok="' + a.dataset.tok + '"]' : a.dataset.reset ? '[data-path="' + a.dataset.reset + '"]' : a.id ? '#' + a.id : null);
    const top = el.scrollTop;
    if (fresh) thumbs = '';
    const st = upgradeStyle(cv.style), o = resolveStyle(st), base = st.base.split('@')[0];
    const pre = PRESETS.find((p) => p.id === base), n = changes(st).length, upd = styleUpdate(st);
    const several = cv.versions && cv.versions.length > 1, saved = changes(st).length ? library().find((x) => sameStyle(st, x)) : null;
    el.innerHTML = '<div class="shead">' +
      '<h2 id="styleH" tabindex="-1">Style</h2><button type="button" class="b ghost speek" data-peek>Preview</button><button type="button" class="b" data-close>Done</button></div>' +
      '<p class="lead">Start from a style, then adjust it. Used for the page, the PDF, Word and the .tex.</p>' +
      (several ? whose(cv) : '') +
      '<p class="now">Now: <b>' + esc(pre ? pre.name : 'Margin') + '</b>' + (saved ? ' as “' + esc(saved.name) + '”' : '') + (n ? ', ' + n + (n === 1 ? ' change' : ' changes') + ' <button type="button" class="linkish" data-resetall>Reset</button>' : '') + '</p>' +
      (upd ? '<p class="supd" role="status">A style update for ' + esc(upd.name) + ' is available' + (upd.what ? ': ' + esc(upd.what.charAt(0).toLowerCase() + upd.what.slice(1)) : '.') + ' <button type="button" class="linkish" data-supd>Update</button></p>' : '') +
      '<div class="presets" role="group" aria-label="Styles">' + cards(cv, n ? null : base) + '</div>' + mine(cv) +
      '<div class="sexact"><label class="chk"><input type="checkbox" data-exact' + (exact() ? ' checked' : '') + '> Exact sizes</label>' +
      (exact() ? '<label class="sunit">Units <select data-unit>' + Object.keys(UNITS).map((u) => '<option value="' + u + '"' + (u === unit() ? ' selected' : '') + '>' + u + '</option>').join('') + '</select></label>' : '') + '</div>' +
      groups(o, st.set) + '<p class="sr-only" id="szLive" aria-live="polite"></p>';
    el.scrollTop = top;
    if (again) { const b = el.querySelector(again); if (b) b.focus({ preventScroll: true }); }
  }
  // The "Page 2 prints as" picture, redrawn while typing (the panel itself isn't).
  function updatePrev() {
    const cv = getCv(), run = cv && runningOf(resolveStyle(cv.style)); if (!run) return;
    for (const which of ['head', 'foot']) {
      const spans = el.querySelectorAll('.rp.' + which + ' span');
      SLOTS.forEach(([k], i) => { if (spans[i]) spans[i].textContent = runText(run[which][k], cv, 2); });
    }
  }
  const say = (t) => { const l = el.querySelector('#szLive'); if (l) l.textContent = t; };

  el.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-msave]')) return;
    e.preventDefault();
    const cv = getCv(), f = el.querySelector('#msName'); if (!cv || !f) return;
    const name = f.value.trim(); if (!name) { note('Give the style a name first.'); f.focus(); return; }
    const list = library().filter((x) => x.name !== name);
    list.push({ ...styleFile(cv.style, name), id: Date.now().toString(36) });
    if (!keep(list)) { note('This browser won’t keep styles (private browsing?). Export it instead.'); return; }
    render(false, true); note('Saved “' + name + '” in this browser.');
    const b = [...el.querySelectorAll('[data-mine]')].find((x) => x.textContent === name); if (b) b.focus();
  });
  el.addEventListener('click', (e) => {
    const cv = getCv(); if (!cv) return;
    const ma = e.target.closest('[data-mine]');
    if (ma) {
      const x = library().find((y) => y.id === ma.dataset.mine); if (!x) return;
      cv.style = applyStyle(cv.style, x); thumbs = ''; change('Style: ' + x.name); render(false, true);
      const b = el.querySelector('[data-mine="' + x.id + '"]'); if (b) b.focus(); return;
    }
    const md = e.target.closest('[data-mdel]');
    if (md) {
      const list = library(), x = list.find((y) => y.id === md.dataset.mdel); if (!x) return;
      if (!confirm('Delete the style “' + x.name + '” from this browser? CVs that use it keep their look.')) return;
      keep(list.filter((y) => y !== x)); render(false, true); note('Deleted “' + x.name + '”.');
      const h = el.querySelector('#msName'); if (h) h.focus(); return;
    }
    if (e.target.closest('[data-mexport]')) {
      const same = library().find((x) => sameStyle(cv.style, x));
      const pre = PRESETS.find((q) => q.id === upgradeStyle(cv.style).base.split('@')[0]);
      const name = same ? same.name : (pre ? pre.name : 'Margin') + (changes(cv.style).length ? ' (changed)' : '');
      download(fileName(name), JSON.stringify(styleFile(cv.style, name), null, 2) + '\n');
      note('Exported “' + name + '” (' + fileName(name) + ').'); return;
    }
    if (e.target.closest('[data-mimport]')) { el.querySelector('[data-mfile]').click(); return; }
    if (e.target.closest('[data-close]')) { onClose(); return; }
    if (e.target.closest('[data-peek]')) { onPeek(); return; }
    if (e.target.closest('[data-supd]')) { const u = styleUpdate(cv.style); cv.style = updateStyle(cv.style); thumbs = ''; change('Style updated: ' + u.name); render(false, true); return; }
    if (e.target.closest('[data-resetall]')) { cv.style = resetStyle(cv.style); change('Style reset to ' + (PRESETS.find((p) => p.id === cv.style.base.split('@')[0]) || PRESETS[0]).name); render(false, true); return; }
    const spl = e.target.closest('[data-sp]');
    if (spl) {
      const path = spl.dataset.sp, k = path.split('.')[0], x = OPT[k], v = spl.dataset.v;
      cv.style = setSectionValue(cv.style, pick, path, v).style;
      // Said by the change's notice (the panel is redrawn under any message of its own).
      const sec = visibleSections(cv).find((y) => y.id === pick), name = x.v.find(([y]) => y === v)[1];
      change((sec ? toPlain(secTitle(sec)) : 'This section') + ': ' + (k === 'heads' ? 'heading ' : 'dates ') + name.toLowerCase() + (v === resolveStyle(cv.style)[k] ? ', as the rest of the CV' : '')); render(false, true);
      return;
    }
    const sr = e.target.closest('[data-sreset]');
    if (sr) {
      cv.style = setSectionValue(cv.style, pick, sr.dataset.sreset, null).style; change(SSZ[sr.dataset.sreset].l + ' reset'); render(false, true);
      const f = el.querySelector('[data-spath="' + sr.dataset.sreset + '"]'); if (f) f.focus(); return;
    }
    const r = e.target.closest('[data-reset]');
    if (r) { cv.style = resetSize(cv.style, r.dataset.reset); change(SZ[r.dataset.reset].l + ' reset'); render(false, true); const f = el.querySelector('[data-path="' + r.dataset.reset + '"]'); if (f) f.focus(); return; }
    const p = e.target.closest('[data-preset]');
    if (p) {
      const own = upgradeStyle(cv.style).sections;
      cv.style = styleFor(p.dataset.preset, resolveStyle(cv.style).paper);
      if (own) cv.style.sections = own;
      change('Style: ' + PRESETS.find((x) => x.id === p.dataset.preset).name);
      render(false, true); return;
    }
    const sv = e.target.closest('[data-sv]');
    if (sv) {
      cv.style = setStyleValue(cv.style, sv.dataset.sv, sv.dataset.v);
      change((sv.dataset.sv.startsWith('heads.') ? 'Headings, ' : '') + VCH[sv.dataset.sv][0].toLowerCase() + ': ' + (sv.getAttribute('aria-label') || sv.textContent.trim()));
      render(false, true); return;
    }
    const cm = e.target.closest('[data-cmove]');
    if (cm) {
      const [k, d] = cm.dataset.cmove.split(':'), on = styleValueNow(resolveStyle(cv.style), 'header.contact').split(',').filter(Boolean), i = on.indexOf(k), j = i + +d;
      if (i < 0 || j < 0 || j >= on.length) return;
      [on[i], on[j]] = [on[j], on[i]];
      cv.style = setStyleValue(cv.style, 'header.contact', on); change(Object.fromEntries(CONTACT)[k] + ' moved ' + (+d < 0 ? 'up' : 'down'));
      render(false, true);
      let f = el.querySelector('[data-cmove="' + cm.dataset.cmove + '"]');
      if (!f || f.disabled) f = el.querySelector('[data-cmove="' + k + ':' + -d + '"]');
      if (f) f.focus();
      say(Object.fromEntries(CONTACT)[k] + ' is now ' + (j + 1) + ' of ' + on.length);
      return;
    }
    const tk = e.target.closest('[data-tok]');
    if (tk) {
      const path = caret.path || 'running.foot.c', f = el.querySelector('[data-run="' + path + '"]');
      const v = f ? f.value : '', at = f && caret.path ? caret.end : v.length, from = f && caret.path ? caret.start : v.length;
      const nv = (v.slice(0, from) + tk.dataset.tok + v.slice(at)).slice(0, 120);
      cv.style = setRunning(cv.style, path, nv); change(tk.textContent + ' inserted'); render(false, true);
      const g = el.querySelector('[data-run="' + path + '"]');
      if (g) { const pos = from + tk.dataset.tok.length; g.focus(); g.setSelectionRange(pos, pos); }
      say(tk.textContent + ' inserted in ' + (g ? g.getAttribute('aria-label') : 'the footer'));
      return;
    }
    const b = e.target.closest('[data-k]');
    if (b) {
      const was = resolveStyle(cv.style);
      const o = resolveStyle(cv.style);
      o[b.dataset.k] = b.dataset.k === 'fontSize' ? +b.dataset.v : b.dataset.v;
      cv.style = styleFrom(o, cv.style);
      // Your own header and footer start from the footer you had.
      if (b.dataset.k === 'footer' && b.dataset.v === 'custom' && was.footer !== 'custom') {
        const r = resolveStyle(cv.style).tree.running;
        if (![r.head, r.foot].some((x) => x.l || x.c || x.r)) {
          cv.style = was.footer === 'full' ? setRunning(cv.style, 'running.foot.r', '{surname} CV ({updated}), {page} of {pages}') : setRunning(cv.style, 'running.foot.c', '{page}');
        }
      }
      if (b.dataset.k === 'paper') thumbs = '';
      const lab = b.closest('.srow').querySelector('.lbl').textContent;
      change(lab + ': ' + b.textContent.trim());
      render(false, true);
    }
  });
  // Typing a size previews it as soon as it's in range; leaving the field keeps it (held within the
  // limits, and said so) as one undo step.
  // Where the cursor was in a slot, for Insert.
  const caret = { path: null, start: 0, end: 0 };
  const keepCaret = (e) => { const f = e.target.closest && e.target.closest('[data-run]'); if (f) Object.assign(caret, { path: f.dataset.run, start: f.selectionStart, end: f.selectionEnd }); };
  for (const ev of ['focusout', 'keyup', 'mouseup', 'select', 'input']) el.addEventListener(ev, keepCaret);
  // Fields keep their place while you type: the slot follows the text; leaving it is one undo step.
  el.addEventListener('input', (e) => {
    const r = e.target.closest('[data-run]'); const cv0 = getCv();
    if (r && cv0) { cv0.style = setRunning(cv0.style, r.dataset.run, r.value); change('typing'); updatePrev(); return; }
    const sp = e.target.closest('[data-spath]');
    if (sp && cv0) {
      const x = SSZ[sp.dataset.spath], [lo, hi] = limitsOf(x.path), v = fromShown(x, parseFloat(sp.value));
      if (v >= lo && v <= hi) { cv0.style = setSectionValue(cv0.style, pick, x.path, v).style; change('typing'); }
      return;
    }
    const f = e.target.closest('[data-path]'); const cv = getCv(); if (!f || !cv) return;
    const x = SZ[f.dataset.path], [lo, hi] = limitsOf(x.path), v = fromShown(x, parseFloat(f.value));
    if (!(v >= lo && v <= hi)) return;
    cv.style = setSize(cv.style, x.path, v).style; change('typing');
  });
  el.addEventListener('change', async (e) => {
    const cv = getCv(); if (!cv) return;
    if (e.target.matches('[data-mfile]')) {
      const file = e.target.files && e.target.files[0]; e.target.value = '';
      if (!file) return;
      let x;
      try { if (file.size > 200000) throw new Error('That file is too large to be a style.'); x = readStyleFile(JSON.parse(await file.text())); }
      catch (err) { note(err instanceof SyntaxError ? 'That file isn’t a Vita style.' : err.message); return; }
      const list = library().filter((y) => y.name !== x.name);
      const one = { ...x, id: Date.now().toString(36) };
      list.push(one); keep(list);
      cv.style = applyStyle(cv.style, one); thumbs = ''; change('Style imported: ' + one.name); render(false, true);
      note('Imported “' + one.name + '” and applied it.');
      const b = el.querySelector('[data-mine="' + one.id + '"]'); if (b) b.focus(); return;
    }
    if (e.target.matches('[data-exact]')) { lsSet('vita.styleExact', e.target.checked ? '1' : '0'); render(false, true); return; }
    if (e.target.matches('[data-secpick]')) { pick = e.target.value; render(false, true); el.querySelector('#secPick').focus(); return; }
    if (e.target.matches('[data-snew]')) {
      cv.style = setSectionValue(cv.style, pick, 'section.newPage', e.target.checked).style;
      change('New page ' + (e.target.checked ? 'on' : 'off')); render(false, true); return;
    }
    const sp = e.target.closest('[data-spath]');
    if (sp) {
      const x = SSZ[sp.dataset.spath];
      if (sp.value.trim() === '') { render(false, true); return; }
      const r = setSectionValue(cv.style, pick, x.path, fromShown(x, parseFloat(sp.value)));
      if (r.value == null) { render(false, true); return; }
      cv.style = r.style;
      const shown = toShown(x, r.value) + ' ' + unitOf(x);
      change(x.l + ' (one section): ' + shown); render(false, true);
      if (r.held) say(x.l + ' kept at ' + shown + ', the ' + (r.value === limitsOf(x.path)[1] ? 'most' : 'least') + ' allowed.');
      return;
    }
    if (e.target.matches('[data-whose]')) {
      const own = e.target.dataset.whose === 'own', name = currentVersion(cv).name;
      setOwnStyle(cv, own); thumbs = '';
      change(own ? name + ' has its own style now' : name + ' uses the shared style again'); render(false, true); return;
    }
    if (e.target.matches('[data-title], [data-titleown]')) {
      const pickOwn = e.target.value === 'own' && e.target.matches('[data-title]');
      ownTitle = pickOwn;
      if (!pickOwn) { cv.style = setStyleValue(cv.style, 'header.title', e.target.value); const v = styleValueNow(resolveStyle(cv.style), 'header.title'); change(v ? 'Document title: ' + v : 'No document title'); }
      render(false, true);
      if (pickOwn) { const f = el.querySelector('#stTitleOwn'); f.focus(); f.select(); }
      return;
    }
    if (e.target.matches('[data-sb]')) { cv.style = setStyleValue(cv.style, e.target.dataset.sb, e.target.checked); change(e.target.parentElement.textContent.trim() + (e.target.checked ? ': on' : ': off')); render(false, true); return; }
    if (e.target.matches('[data-cshow]')) {
      const k = e.target.dataset.cshow, on = styleValueNow(resolveStyle(cv.style), 'header.contact').split(',').filter((x) => x && x !== k);
      if (e.target.checked) on.push(k);
      cv.style = setStyleValue(cv.style, 'header.contact', on); change(Object.fromEntries(CONTACT)[k] + (e.target.checked ? ' shown' : ' hidden')); render(false, true); return;
    }
    if (e.target.matches('[data-runb]')) { cv.style = setRunning(cv.style, e.target.dataset.runb, e.target.checked); change(e.target.parentElement.textContent.trim() + (e.target.checked ? ': on' : ': off')); render(false, true); return; }
    if (e.target.matches('[data-run]')) { cv.style = setRunning(cv.style, e.target.dataset.run, e.target.value); change(e.target.getAttribute('aria-label') + ' changed'); return; }
    if (e.target.matches('[data-unit]')) { lsSet('vita.styleUnit', e.target.value); render(false, true); el.querySelector('[data-unit]').focus(); return; }
    const f = e.target.closest('[data-path]'); if (!f) return;
    const x = SZ[f.dataset.path];
    if (f.value.trim() === '') { render(false, true); return; }
    const r = setSize(cv.style, x.path, fromShown(x, parseFloat(f.value)));
    if (r.value == null) { render(false, true); return; }
    cv.style = r.style;
    const shown = toShown(x, r.value) + ' ' + unitOf(x);
    change(x.l + ': ' + shown);
    render(false, true);
    if (r.held) say(x.l + ' kept at ' + shown + ', the ' + (r.value === limitsOf(x.path)[1] ? 'most' : 'least') + ' allowed.');
  });
  el.addEventListener('toggle', (e) => {
    const d = e.target.closest && e.target.closest('details[data-g]'); if (!d) return;
    if (d.open) closed.delete(d.dataset.g); else closed.add(d.dataset.g);
  }, true);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } });
  return { render, focus: () => { const h = el.querySelector('#styleH'); if (h) h.focus(); } };
}
