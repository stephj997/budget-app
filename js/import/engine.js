/**
 * engine.js — Il "cervello" dell'import: nessuna grafica, solo logica.
 *
 * Riceve i movimenti normalizzati (vedi profiles.js) e li prepara per il
 * foglio Movimenti, in questo ordine:
 *   1. collega ogni conto della banca a un conto dell'app
 *   2. applica le Regole (categoria, sottocategoria, nuova descrizione, oppure "Escludi")
 *   3. rimborsi della carta → sottratti dall'acquisto (solo Revolut, "Card Refund")
 *   4. interessi giornalieri → una riga al mese
 *   5. giroconti tra i tuoi conti → esclusi (stesso importo, segno opposto, entro 3 giorni,
 *      solo tra bonifici non riconosciuti da una regola specifica)
 *   6. periodo: ciò che è prima della data "Importa dal" viene saltato
 *   7. doppioni: movimenti già presenti nel foglio non vengono reinseriti
 *   8. collega stipendio, mutuo & co. alle voci pianificate
 * Ogni riga esce con uno "stato" spiegato, così puoi controllare tutto prima di confermare.
 */
import { monthSchedule, principalScenario, categoriesOf, inScenario } from '../calc.js';
import { monthOf, isYes } from '../utils.js';

// =====================================================================
// NUMERI E DATE
// =====================================================================

/**
 * Converte un importo scritto in qualsiasi modo: -11.99, "1.234,56", "1,234.56", "€ 12,50".
 * Regola: se ci sono sia "." che ",", il separatore decimale è l'ultimo dei due.
 */
export function parseAmount(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[€\s]|EUR/gi, '').replace(/[−–]/g, '-');
  if (!s) return NaN;
  const neg = /^\(.*\)$/.test(s); // (12,50) = negativo
  s = s.replace(/[()]/g, '');
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    s = s.replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // 1.234 = milleduecentotrentaquattro
  }
  const n = Number(s);
  return neg ? -n : n;
}

/**
 * Converte una data in "AAAA-MM-GG". Accetta: numero di serie di Excel (46023),
 * "2026-01-01 11:57:05", "01/01/2026", "1.1.2026", oggetti Date.
 */
export function toISODate(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  if (typeof v === 'number') { // giorni dal 30/12/1899 (convenzione di Excel e Google Sheets)
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); // formato italiano: giorno prima del mese
  if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return '';
}

const daysBetween = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);
const normText = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Impronta di un movimento: serve a riconoscerlo se reimporti lo stesso file. */
export function fingerprint(t, n = 0) {
  const s = `${t.contoChiave}|${t.data}|${Number(t.importo).toFixed(2)}|${normText(t.descrizione)}|${n}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `imp-${h.toString(36)}`;
}

// =====================================================================
// REGOLE
// =====================================================================

/**
 * Una regola si applica se il testo compare nella descrizione del movimento.
 *   • "esselunga"              → contiene "esselunga" (maiuscole/minuscole non contano)
 *   • "trenitalia | italo"     → contiene almeno una delle alternative (separate da " | ")
 *   • "/^pagopa$/"             → espressione regolare (per esperti), anche come singola alternativa
 * Filtri facoltativi: Conto (nome del conto nell'app) e Segno (Uscita / Entrata).
 */
export function ruleMatches(rule, t) {
  if (!rule.testo || (String(rule.attiva ?? '').trim() !== '' && !isYes(rule.attiva))) return undefined;
  if (rule.conto && rule.conto !== t.conto) return undefined;
  if (/^uscit/i.test(rule.segno || '') && t.importo >= 0) return undefined;
  if (/^entrat/i.test(rule.segno || '') && t.importo < 0) return undefined;
  // si cerca nella descrizione (e nel tipo di operazione Revolut). Non nei "dettagli" di Intesa:
  // contengono anche il tuo nome come beneficiario, e una regola sul tuo nome escluderebbe lo stipendio.
  const hay = [t.descrizione, t.tipoBanca].filter(Boolean).join(' ');
  const low = normText(hay);
  // alternative separate da " | " (con gli spazi): ognuna può essere testo semplice o /espressione regolare/
  // restituisce l'alternativa che ha trovato (utile per spiegare il perché), oppure undefined
  return String(rule.testo).split(/\s+\|\s+/).map((x) => x.trim()).filter(Boolean).find((alt) => {
    const re = alt.match(/^\/(.+)\/([a-z]*)$/);
    if (re) { try { return new RegExp(re[1], re[2].includes("i") ? re[2] : re[2] + "i").test(t.descrizione); } catch { return false; } }
    return low.includes(normText(alt));
  });
}

export function sortedRules(rules) {
  const ord = (r) => (r.ordine === '' || r.ordine === null || r.ordine === undefined || isNaN(Number(r.ordine)) ? 9999 : Number(r.ordine));
  return [...(rules || [])].sort((a, b) => ord(a) - ord(b));
}

// =====================================================================
// PROCESSO COMPLETO
// =====================================================================

/**
 * @param {object} p
 *   txs         movimenti normalizzati (da profiles.js)
 *   accountMap  { contoChiave: 'Nome conto nell'app' | '' (= non importare) }
 *   data        dati del foglio (store.data)
 *   options     { dal: 'AAAA-MM-GG', aggregaInteressi: true, giroconti: true }
 *   overrides   modifiche manuali fatte in revisione, per id riga
 */
export function processImport({ txs, accountMap, data, options = {}, overrides = {} }) {
  const rules = sortedRules(data.Regole);
  const seen = new Map();
  let rows = txs.filter((t) => !t.annullato && t.data && Number.isFinite(t.importo) && t.importo !== 0).map((t) => {
    const base = `${t.contoChiave}|${t.data}|${t.importo}|${normText(t.descrizione)}`;
    const n = seen.get(base) || 0; seen.set(base, n + 1);
    return {
      ...t,
      id: fingerprint(t, n),
      conto: accountMap[t.contoChiave] ?? '',
      tipo: t.importo < 0 ? 'Spesa' : 'Entrata',
      categoria: '', sottocategoria: '', nota: '', pianificataId: '',
      stato: 'ok', motivo: '', regola: '',
      descrizioneFinale: t.descrizione,
    };
  });

  // 1. conti non collegati
  rows.forEach((r) => { if (!r.conto) set(r, 'escluso', 'Conto non collegato a nessun conto dell\'app'); });
  rows.forEach((r) => { if (r.stato === 'ok' && r.inSospeso) set(r, 'in-sospeso', 'Non ancora contabilizzato dalla banca: lo ritroverai nel prossimo estratto'); });

  // 2. regole
  rows.forEach((r) => {
    if (r.stato !== 'ok') return;
    let found;
    const rule = rules.find((ru) => (found = ruleMatches(ru, r)));
    if (!rule) { r.stato = 'da-classificare'; r.motivo = 'Nessuna regola: scegli la categoria'; r.categoria = r.tipo === 'Spesa' ? 'Altro' : 'Altre entrate'; return; }
    r.regola = rule.id || rule.testo;
    r.regolaOrdine = Number(rule.ordine) || 0;
    if (/^escludi/i.test(rule.azione || '')) { set(r, 'escluso', `Regola "${found}"${rule.note ? `: ${rule.note}` : ''}`); return; }
    r.categoria = rule.categoria || (r.tipo === 'Spesa' ? 'Altro' : 'Altre entrate');
    r.sottocategoria = rule.sottocategoria || '';
    if (rule.descrizione) r.descrizioneFinale = rule.descrizione;
    r.motivo = `Regola "${found}"`;
  });
  // una categoria di spesa su un'entrata (o viceversa) non avrebbe senso: va rivista
  const spese = new Set(categoriesOf(data, 'Spesa')), entrate = new Set(categoriesOf(data, 'Entrata'));
  rows.forEach((r) => {
    if (r.stato !== 'ok') return;
    const ok = r.tipo === 'Spesa' ? spese.has(r.categoria) : entrate.has(r.categoria);
    if (!ok && !(r.tipoBanca === 'Card Refund')) { r.stato = 'da-classificare'; r.motivo = `La regola indica "${r.categoria}", che non è una categoria di ${r.tipo === 'Spesa' ? 'spesa' : 'entrata'}`; r.categoria = r.tipo === 'Spesa' ? 'Altro' : 'Altre entrate'; }
  });

  // 3. rimborsi carta Revolut → sottratti dall'acquisto corrispondente
  rows.filter((r) => r.tipoBanca === 'Card Refund' && isActive(r)).forEach((ref) => {
    const buy = rows.filter((r) => r !== ref && isActive(r) && r.tipo === 'Spesa' && r.conto === ref.conto &&
        normText(r.descrizione) === normText(ref.descrizione) && -r.importo >= ref.importo && r.data <= ref.data && daysBetween(r.data, ref.data) <= 90)
      .sort((a, b) => b.data.localeCompare(a.data))[0];
    if (!buy) { if (!entrate.has(ref.categoria)) { ref.categoria = 'Altre entrate'; } return; }
    buy.importo = Math.round((buy.importo + ref.importo) * 100) / 100;
    buy.nota = `Rimborsati ${fmt(ref.importo)} € il ${itDate(ref.data)}`;
    set(ref, 'unito', `Rimborso sottratto dall'acquisto del ${itDate(buy.data)}`);
    if (buy.importo === 0) set(buy, 'unito', 'Rimborsato per intero');
  });

  // 4. interessi giornalieri → una riga al mese (per conto). Se nel mese c'è un saldo rilevato,
  //    gli interessi prima e dopo quella data restano separati: quelli prima sono già nel saldo.
  if (options.aggregaInteressi !== false) {
    const groups = new Map();
    rows.filter((r) => r.tipoBanca === 'Interest' && isActive(r)).forEach((r) => {
      const snaps = (data.Saldi || []).filter((s) => s.conto === r.conto && monthOf(s.data) === monthOf(r.data)).map((s) => s.data).sort();
      const cut = snaps.filter((d) => d < r.data).at(-1) || '';
      const key = `${r.conto}|${monthOf(r.data)}|${cut}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });
    groups.forEach((list) => {
      if (list.length < 2) return;
      const last = list.sort((a, b) => a.data.localeCompare(b.data)).at(-1);
      last.importo = Math.round(list.reduce((a, r) => a + r.importo, 0) * 100) / 100;
      last.descrizioneFinale = last.descrizioneFinale === last.descrizione ? 'Interessi' : last.descrizioneFinale;
      last.nota = `Somma di ${list.length} accrediti giornalieri (${itDate(list[0].data)} – ${itDate(last.data)})`;
      last.id = `${last.id}-m${list.length}`;
      list.slice(0, -1).forEach((r) => set(r, 'unito', `Sommato negli interessi del ${itDate(last.data)}`));
    });
  }

  // 5. giroconti: uscita da un conto ed entrata di pari importo su un altro conto, entro 3 giorni
  if (options.giroconti !== false) {
    // solo movimenti senza una regola specifica (o con le regole generiche sui bonifici, ordine ≥ 900):
    // così un rimborso Vinted da 10 € non viene scambiato per un giroconto con un bonifico da 10 €
    const generic = (r) => isActive(r) && (!r.regolaOrdine || r.regolaOrdine >= 900);
    const outs = rows.filter((r) => generic(r) && r.importo < 0);
    const ins = rows.filter((r) => generic(r) && r.importo > 0);
    outs.forEach((o) => {
      const i = ins.find((x) => x.stato !== 'giroconto' && x.conto !== o.conto && Math.abs(x.importo + o.importo) < 0.005 && daysBetween(x.data, o.data) <= 3);
      if (!i) return;
      set(o, 'giroconto', `Giroconto verso ${i.conto} (${itDate(i.data)})`);
      set(i, 'giroconto', `Giroconto da ${o.conto} (${itDate(o.data)})`);
    });
  }

  // 6. periodo
  if (options.dal) rows.forEach((r) => { if (r.data < options.dal && r.stato !== 'unito') set(r, 'fuori-periodo', `Prima del ${itDate(options.dal)}`); });

  // 7. doppioni con il foglio: prima per impronta, poi "stesso conto, importo e data ±3 giorni"
  const existing = (data.Movimenti || []).map((m) => ({ ...m, used: false }));
  const byId = new Map(existing.filter((m) => m.idImport).map((m) => [m.idImport, m]));
  rows.forEach((r) => {
    if (!isActive(r)) return;
    const hit = byId.get(r.id);
    if (hit) { hit.used = true; set(r, 'duplicato', 'Già importato in precedenza'); }
  });
  rows.forEach((r) => {
    if (!isActive(r)) return;
    const amount = Math.abs(r.importo);
    const hit = existing.find((m) => !m.used && m.conto === r.conto && m.tipo === r.tipo && Math.abs((Number(m.importo) || 0) - amount) < 0.005 && daysBetween(m.data, r.data) <= 3);
    if (hit) { hit.used = true; set(r, 'duplicato', `Probabilmente già nel foglio: "${hit.descrizione}" del ${itDate(hit.data)}`); }
  });

  // 8. collegamento alle voci pianificate: stessa categoria e stesso mese, e in più
  //    importo simile (±15%) OPPURE una parola del nome della voce nella descrizione
  //    (così "Stipendio O Pensione" da 3.676 € con la quattordicesima si collega a "Stipendio normale")
  const scenario = principalScenario(data);
  const taken = new Set();
  const words = (s) => normText(s).split(/[^a-zà-ù0-9]+/).filter((w) => w.length >= 4);
  rows.filter(isActive).sort((a, b) => a.data.localeCompare(b.data)).forEach((r) => {
    const amount = Math.abs(r.importo);
    const text = normText(`${r.descrizione} ${r.descrizioneFinale}`);
    const cands = monthSchedule(data, monthOf(r.data), scenario).filter((o) => !o.paid.length && !taken.has(`${o.plan.id}|${monthOf(r.data)}`) &&
      o.plan.tipo === r.tipo && o.plan.categoria === r.categoria && inScenario(o.plan.scenari, scenario));
    const close = (o) => Math.abs(amount - o.importo) <= Math.max(5, o.importo * 0.15);
    const named = (o) => words(o.plan.descrizione).some((w) => text.includes(w));
    const occ = cands.filter(close).sort((a, b) => Math.abs(amount - a.importo) - Math.abs(amount - b.importo))[0] || cands.find(named);
    if (!occ) return;
    taken.add(`${occ.plan.id}|${monthOf(r.data)}`);
    r.pianificataId = occ.plan.id;
    r.pianificata = occ.plan.descrizione;
  });

  // modifiche manuali fatte nella schermata di revisione
  rows.forEach((r) => {
    const o = overrides[r.id];
    if (!o) return;
    Object.assign(r, o.fields || {});
    if (o.include === true && !isActive(r)) { r.statoOriginale = r.stato; r.stato = 'manuale'; r.motivo = `Incluso a mano (${r.motivo})`; }
    if (o.include === false && isActive(r)) { r.stato = 'escluso'; r.motivo = 'Escluso a mano'; }
    if (o.fields?.categoria && r.stato === 'da-classificare') { r.stato = 'manuale'; r.motivo = 'Categoria scelta a mano'; }
  });

  return rows;
}

const ACTIVE = new Set(['ok', 'da-classificare', 'manuale']);
export const isActive = (r) => ACTIVE.has(r.stato);
function set(r, stato, motivo) { r.stato = stato; r.motivo = motivo; }
const fmt = (n) => new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const itDate = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';

/** Converte le righe incluse nei record del foglio Movimenti. */
export function toRecords(rows) {
  return rows.filter(isActive).map((r) => ({
    data: r.data, dataAddebito: '', descrizione: r.descrizioneFinale, tipo: r.tipo,
    categoria: r.categoria, sottocategoria: r.sottocategoria, importo: Math.abs(r.importo),
    conto: r.conto, pianificataId: r.pianificataId || '', note: r.nota || '', idImport: r.id,
  }));
}

/** Testo "pulito" da proporre come regola: la descrizione senza numeri e codici. */
export function suggestRuleText(desc) {
  return String(desc || '')
    .replace(/\b(transfer (to|from)|payment from|to|from|bonifico (istantaneo )?(disposto )?(da|a favore di)|addebito diretto disposto a favore di)\b/gi, ' ')
    .replace(/[\d*#>]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ').toLowerCase();
}
