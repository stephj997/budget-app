/**
 * theme.js — Tema chiaro/scuro. "auto" segue il sistema operativo.
 * Il valore effettivo finisce in <html data-theme-resolved="light|dark">,
 * che il CSS usa per scegliere i colori.
 */
const KEY = 'budgetapp.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
let onChange = () => {};

export function getThemePref() { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } }

export function setThemePref(v) {
  try { localStorage.setItem(KEY, v); } catch { /* */ }
  applyTheme();
}

export function applyTheme() {
  const pref = getThemePref();
  const resolved = pref === 'auto' ? (media.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.themeResolved = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#16181d' : '#f6f7f9');
  onChange();
}

export function watchTheme(fn) {
  onChange = fn;
  media.addEventListener('change', () => { if (getThemePref() === 'auto') applyTheme(); });
}
