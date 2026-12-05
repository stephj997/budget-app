/**
 * read.js — Legge i file scelti dall'utente (CSV o Excel) e li trasforma in tabelle.
 *
 * Usa la libreria SheetJS (vendor/xlsx.mini.min.js), caricata solo quando
 * serve: chi non importa mai file non la scarica nemmeno.
 * Tutto avviene nel browser: i file non vengono inviati da nessuna parte.
 */
let loading = null;
export function loadSheetJS() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/xlsx.mini.min.js';
    s.onload = () => resolve(window.XLSX);
    s.onerror = () => reject(new Error('Impossibile caricare il lettore di file Excel'));
    document.head.appendChild(s);
  });
  return loading;
}

/** File → array di righe (ogni riga è un array di celle). Prende il primo foglio. */
export async function readTable(file) {
  const XLSX = await loadSheetJS();
  const isText = /\.(csv|txt|tsv)$/i.test(file.name);
  const wb = isText
    ? XLSX.read(await file.text(), { type: 'string', raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
}
