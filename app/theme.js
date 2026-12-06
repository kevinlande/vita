// Light, dark, or the device's own (Settings → Appearance), kept in this browser as vita.theme.
// A plain script loaded straight after style.css, so the chosen look is there from the first paint.
// The stylesheet's dark colours sit in @media (prefers-color-scheme: dark) rules; choosing Light or
// Dark turns those rules off or on, and System puts them back as written.
(function () {
  var KEY = 'vita.theme', DARK = /^\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*$/, orig = new WeakMap();
  function darkRules(list, out) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r.media || !r.cssRules) continue;
      if (DARK.test(orig.has(r) ? orig.get(r) : r.media.mediaText)) out.push(r);
      darkRules(r.cssRules, out);
    }
    return out;
  }
  function get() { var t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'system'; }
  function apply(t) {
    for (var i = 0; i < document.styleSheets.length; i++) {
      var rules; try { rules = document.styleSheets[i].cssRules; } catch (e) { continue; }
      darkRules(rules, []).forEach(function (r) {
        if (!orig.has(r)) orig.set(r, r.media.mediaText);
        r.media.mediaText = t === 'dark' ? 'all' : t === 'light' ? 'not all' : orig.get(r);
      });
    }
    // Form controls and scrollbars follow too.
    document.documentElement.style.colorScheme = t === 'system' ? '' : t;
    document.documentElement.dataset.theme = t;
  }
  function set(t) {
    if (t === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t);
    apply(get());
  }
  // Another Vita tab changed it.
  addEventListener('storage', function (e) { if (e.key === KEY) apply(get()); });
  window.vitaTheme = { get: get, set: set, apply: function () { apply(get()); } };
  apply(get());
})();
