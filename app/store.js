// This browser's own settings, kept under "vita.": { get(key, default), set(key, value) } (null: forgotten).
export const store = {
  get(k, d) { try { const v = localStorage.getItem('vita.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem('vita.' + k); else localStorage.setItem('vita.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
