/**
 * utils.js — Piccoli strumenti usati ovunque: date, importi, testo sicuro.
 *
 * Le date viaggiano sempre come testo "AAAA-MM-GG" (es. "2026-12-04"):
 * è un formato che si ordina alfabeticamente nel modo giusto e non
 * risente dei fusi orari. I mesi come "AAAA-MM" (es. "2026-12").
 */

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

let currency = 'EUR';
export function setCurrency(c) { currency = c || 'EUR'; }

// ---------- importi ----------
export function money(n, { decimals = 2, sign = false } = {}) {
  const v = Number(n) || 0;
  const s = new Intl.NumberFormat('it-IT', { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: 'always' }).format(v);
  return sign && v > 0 ? '+' + s : s;
}
export const money0 = (n, o = {}) => money(n, { ...o, decimals: 0 });

export function moneyShort(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1000) return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(v / 1000) + 'k';
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(v);
}

export function pct(n, decimals = 0) {
  if (!isFinite(n)) return '–';
  return new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: decimals }).format(n);
}

// ---------- date ----------
export function todayISO() { return toISO(new Date()); }
export function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parseISO(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export const monthOf = (iso) => String(iso || '').slice(0, 7);
export const thisMonth = () => monthOf(todayISO());

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function monthDiff(a, b) { // quanti mesi da a a b
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
}
export function monthRange(from, to) {
  const out = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}
export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
export function dateInMonth(month, day) {
  const d = Math.min(Math.max(1, Number(day) || 1), daysInMonth(month));
  return `${month}-${String(d).padStart(2, '0')}`;
}
export function monthLabel(month, short = false) {
  const [y, m] = month.split('-').map(Number);
  return short ? `${MESI_BREVI[m - 1]} ${String(y).slice(2)}` : `${MESI[m - 1]} ${y}`;
}
export const monthName = (month) => MESI[Number(month.split('-')[1]) - 1];
export function dateLabel(iso) {
  if (!iso) return '';
  const d = parseISO(iso);
  return `${d.getDate()} ${MESI_BREVI[d.getMonth()]} ${d.getFullYear()}`;
}
export function dateShort(iso) {
  if (!iso) return '';
  const d = parseISO(iso);
  return `${d.getDate()} ${MESI_BREVI[d.getMonth()]}`;
}

// ---------- testo ----------
/** "Disinnesca" il testo prima di inserirlo nella pagina (evita codice malevolo). */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function newId() {
  return Math.random().toString(36).slice(2, 10);
}
export const isYes = (v) => /^(s[iì]|yes|true|1|x)$/i.test(String(v ?? '').trim());
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
export function groupBy(arr, f) {
  const m = new Map();
  arr.forEach((x) => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  return m;
}
