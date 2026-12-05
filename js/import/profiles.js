/**
 * profiles.js — Come leggere l'estratto conto di ogni banca.
 *
 * Ogni "profilo" sa fare due cose:
 *   1. riconoscere il proprio file guardando le intestazioni delle colonne
 *   2. trasformare ogni riga in un movimento "normalizzato", uguale per tutte le banche:
 *      { data: 'AAAA-MM-GG', descrizione, dettagli, importo (negativo = uscita),
 *        contoChiave, tipoBanca, inSospeso, categoriaBanca }
 *
 * Per aggiungere una banca nuova basta aggiungere un oggetto a PROFILES.
 * Per tutte le altre c'è il profilo "generico": scegli tu le colonne.
 */
import { parseAmount, toISODate } from './engine.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

/** Trova la riga di intestazione: la prima che contiene tutte le parole indicate. */
function findHeader(table, words, maxScan = 40) {
  for (let i = 0; i < Math.min(table.length, maxScan); i++) {
    const cells = table[i].map(norm);
    if (words.every((w) => cells.includes(w))) return i;
  }
  return -1;
}
const colIndex = (header) => {
  const map = {};
  header.forEach((h, i) => { const k = norm(h); if (k && !(k in map)) map[k] = i; });
  return map;
};

export const PROFILES = [
  // -------------------------------------------------------------------
  {
    id: 'revolut',
    nome: 'Revolut (CSV)',
    detect: (table) => findHeader(table, ['type', 'product', 'started date', 'amount', 'state']),
    rows(table, h) {
      const c = colIndex(table[h]);
      return table.slice(h + 1).filter((r) => r.some((x) => x !== '')).map((r) => {
        const state = String(r[c.state] ?? '').toUpperCase();
        const product = String(r[c.product] ?? '').trim();
        const fee = parseAmount(r[c.fee]) || 0;
        return {
          data: toISODate(r[c['started date']]),
          descrizione: String(r[c.description] ?? '').replace(/\s+/g, ' ').trim(),
          dettagli: '',
          importo: Math.round(((parseAmount(r[c.amount]) || 0) - fee) * 100) / 100, // la commissione è un costo
          contoChiave: product === 'Current' || !product ? 'Revolut' : `Revolut ${product}`,
          tipoBanca: String(r[c.type] ?? ''),
          inSospeso: state === 'PENDING',
          annullato: state !== 'COMPLETED' && state !== 'PENDING',
          categoriaBanca: '',
        };
      });
    },
  },
  // -------------------------------------------------------------------
  {
    id: 'intesa',
    nome: 'Intesa Sanpaolo (Excel "Lista operazioni")',
    detect: (table) => findHeader(table, ['data', 'operazione', 'dettagli', 'importo']),
    rows(table, h) {
      const c = colIndex(table[h]);
      return table.slice(h + 1).filter((r) => r[c.importo] !== '' && r[c.importo] != null).map((r) => {
        const cc = String(r[c['conto o carta']] ?? '');
        return {
          data: toISODate(r[c.data]),
          descrizione: String(r[c.operazione] ?? '').replace(/\s+/g, ' ').trim(),
          dettagli: String(r[c.dettagli] ?? '').replace(/\s+/g, ' ').trim(),
          importo: parseAmount(r[c.importo]),
          contoChiave: /^carta/i.test(cc) ? `Intesa ${cc.replace(/\s+/g, ' ').trim()}` : 'Intesa',
          tipoBanca: '',
          inSospeso: norm(r[c.contabilizzazione]) === 'no',
          annullato: false,
          categoriaBanca: String(r[c.categoria] ?? '').trim(),
        };
      });
    },
  },
];

/** Riconosce il formato di una tabella. Restituisce { profile, header } oppure null. */
export function detectProfile(table) {
  for (const p of PROFILES) {
    const h = p.detect(table);
    if (h >= 0) return { profile: p, header: h };
  }
  return null;
}

/**
 * Profilo generico: l'utente sceglie le colonne.
 * mapping = { header: n° riga intestazioni, data, descrizione, importo } oppure
 *           { header, data, descrizione, uscite, entrate } (banche con due colonne Dare/Avere)
 */
export function genericRows(table, mapping, contoChiave) {
  const { header, data, descrizione, importo, uscite, entrate } = mapping;
  return table.slice(header + 1).map((r) => {
    let amount;
    if (importo !== undefined && importo !== '') amount = parseAmount(r[importo]);
    else amount = (parseAmount(r[entrate]) || 0) - Math.abs(parseAmount(r[uscite]) || 0);
    return {
      data: toISODate(r[data]),
      descrizione: String(r[descrizione] ?? '').replace(/\s+/g, ' ').trim(),
      dettagli: '', importo: amount, contoChiave, tipoBanca: '', inSospeso: false, annullato: false, categoriaBanca: '',
    };
  }).filter((t) => t.data && Number.isFinite(t.importo) && t.importo !== 0);
}

/** Indovina le colonne per il profilo generico, per precompilare il modulo. */
export function guessGeneric(table) {
  let header = 0;
  for (let i = 0; i < Math.min(table.length, 30); i++) {
    if (table[i].filter((x) => String(x).trim()).length >= 3) { header = i; break; }
  }
  const cells = table[header].map(norm);
  const find = (...keys) => cells.findIndex((c) => keys.some((k) => c.includes(k)));
  return {
    header,
    data: Math.max(0, find('data', 'date')),
    descrizione: Math.max(0, find('descrizione', 'description', 'causale', 'operazione', 'dettagli')),
    importo: find('importo', 'amount', 'valore'),
    uscite: find('uscite', 'dare', 'addebiti'),
    entrate: find('entrate', 'avere', 'accrediti'),
  };
}
