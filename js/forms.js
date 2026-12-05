/**
 * forms.js — I moduli per creare/modificare ogni tipo di voce.
 * Ognuno descrive i suoi campi e cosa fare quando premi "Salva".
 */
import { store } from './store.js';
import { openForm, confirmDialog, toast } from './ui.js';
import { FREQUENZE, PALETTE, TIPI_CONTO } from './schema.js';
import { categoriesOf, subcategoriesOf, activeAccounts, scenarioNames, defaultAccount } from './calc.js';
import { todayISO, money } from './utils.js';

const swatches = PALETTE.map((p) => p.light);
const accountNames = () => activeAccounts(store.data).map((c) => c.nome);
const save = (sheet) => (vals) => (vals.id ? store.update(sheet, vals) : store.create(sheet, vals));
const del = (sheet) => (rec) => store.remove(sheet, rec.id);

// ---------------------------------------------------------------------
export function editMovimento(record = {}) {
  // un'entrata automatica non esiste nel foglio: aprirla significa registrarla davvero
  if (record.auto) { const { id, auto, ...rest } = record; record = rest; }
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Nuovo movimento' : 'Modifica movimento',
    record: { tipo: 'Spesa', data: todayISO(), conto: defaultAccount(store.data), ...record },
    fields: [
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['Spesa', 'Entrata'], required: true },
      { key: 'importo', label: 'Importo (€)', type: 'number', required: true, step: '0.01', placeholder: '0,00' },
      { key: 'descrizione', label: 'Descrizione', required: true, full: true, placeholder: 'Es. Cena con amici' },
      { key: 'data', label: 'Data', type: 'date', required: true },
      { key: 'conto', label: 'Conto', type: 'select', options: accountNames },
      { key: 'categoria', label: 'Categoria', type: 'select', required: true, dependsOn: 'tipo', options: (v) => categoriesOf(store.data, v.tipo || 'Spesa') },
      { key: 'sottocategoria', label: 'Sottocategoria', suggest: (v) => subcategoriesOf(store.data, v.categoria) },
      { key: 'dataAddebito', label: 'Data addebito (carta di credito)', type: 'date', help: 'Solo se l\'addebito avviene dopo l\'acquisto: il saldo del conto cambia a questa data.', full: true },
      { key: 'note', label: 'Note', type: 'textarea', full: true },
    ],
    onSubmit: save('Movimenti'),
    onDelete: isNew ? null : del('Movimenti'),
  });
}

const fromOccurrence = (occ, date) => {
  const p = occ.plan;
  return { tipo: p.tipo, importo: p.importo, descrizione: p.descrizione, data: date, categoria: p.categoria,
    sottocategoria: p.sottocategoria || '', conto: p.conto || defaultAccount(store.data), pianificataId: p.id, dataAddebito: '', note: '' };
};

/**
 * "Segna pagate": registra in un colpo tutte le scadenze passate indicate,
 * con l'importo previsto e la loro data. Se un importo era diverso lo
 * correggi poi aprendo il movimento.
 */
export async function markAllPaid(occs) {
  if (!occs.length) return;
  const tot = occs.reduce((a, o) => a + o.importo, 0);
  const ok = await confirmDialog(`Segnare come pagate ${occs.length} spese scadute per ${money(tot)} in totale? Verranno registrate con la data e l'importo previsti.`, 'Segna pagate', 'primary');
  if (!ok) return;
  try {
    await store.createMany('Movimenti', occs.map((o) => fromOccurrence(o, o.date)));
    toast(`${occs.length} spese segnate come pagate`, 'ok');
  } catch { /* errore già mostrato */ }
}

/** "Segna ricevuta" per un'entrata futura arrivata in anticipo (modulo precompilato, data di oggi). */
export function receiveOccurrence(occ) {
  editMovimento(fromOccurrence(occ, todayISO()));
}

/** "Segna come pagato": crea un movimento già compilato dalla voce pianificata. */
export function payOccurrence(occ) {
  const p = occ.plan;
  editMovimento({
    tipo: p.tipo, importo: p.importo, descrizione: p.descrizione, data: occ.date > todayISO() ? todayISO() : occ.date,
    categoria: p.categoria, sottocategoria: p.sottocategoria, conto: p.conto || defaultAccount(store.data), pianificataId: p.id,
  });
}

// ---------------------------------------------------------------------
export function editPianificata(record = {}) {
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Nuova voce pianificata' : 'Modifica voce pianificata',
    record: { tipo: 'Spesa', frequenza: 'Mensile', dataInizio: todayISO(), scenari: 'Tutti', attiva: 'Sì', ...record },
    fields: [
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['Spesa', 'Entrata'], required: true },
      { key: 'importo', label: 'Importo (€)', type: 'number', required: true, step: '0.01' },
      { key: 'descrizione', label: 'Descrizione', required: true, full: true, placeholder: 'Es. Affitto, Stipendio, Bolletta gas' },
      { key: 'categoria', label: 'Categoria', type: 'select', required: true, dependsOn: 'tipo', options: (v) => categoriesOf(store.data, v.tipo || 'Spesa') },
      { key: 'sottocategoria', label: 'Sottocategoria', suggest: (v) => subcategoriesOf(store.data, v.categoria) },
      { key: 'frequenza', label: 'Frequenza', type: 'select', options: Object.keys(FREQUENZE), required: true },
      { key: 'giorno', label: 'Giorno del mese', type: 'number', step: '1', help: 'Vuoto = stesso giorno della data di inizio. 31 = fine mese.', show: (v) => v.frequenza !== 'Una tantum' },
      { key: 'dataInizio', label: 'Data (inizio)', type: 'date', required: true },
      { key: 'dataFine', label: 'Data fine', type: 'date', help: 'Vuoto = senza fine', show: (v) => v.frequenza !== 'Una tantum' },
      { key: 'conto', label: 'Conto', type: 'select', options: accountNames, help: 'Vuoto = conto di liquidità principale' },
      { key: 'attiva', label: 'Attiva', type: 'yesno' },
      { key: 'scenari', label: 'In quali scenari vale', type: 'multi', options: () => scenarioNames(store.data), full: true, help: '"Tutti" = vale in ogni scenario. Altrimenti scegli uno o più scenari.' },
      { key: 'note', label: 'Note', type: 'textarea', full: true },
    ],
    onSubmit: save('Pianificate'),
    onDelete: isNew ? null : del('Pianificate'),
  });
}

// ---------------------------------------------------------------------
export function editBudget(record = {}) {
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Nuovo budget' : 'Modifica budget',
    record: { dal: `${todayISO().slice(0, 7)}-01`, scenari: 'Tutti', ...record },
    fields: [
      { key: 'categoria', label: 'Categoria', type: 'select', required: true, options: () => categoriesOf(store.data, 'Spesa') },
      { key: 'importo', label: 'Tetto mensile (€)', type: 'number', required: true, step: '1' },
      { key: 'dal', label: 'Valido dal', type: 'date' },
      { key: 'al', label: 'Valido fino al', type: 'date', help: 'Vuoto = senza fine' },
      { key: 'scenari', label: 'Scenari', type: 'multi', options: () => scenarioNames(store.data), full: true },
    ],
    onSubmit: save('Budget'),
    onDelete: isNew ? null : del('Budget'),
  });
}

// ---------------------------------------------------------------------
export function editConto(record = {}) {
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Nuovo conto' : 'Modifica conto',
    record: { tipo: 'Liquidità', attivo: 'Sì', rendimento: 0, colore: swatches[store.data.Conti.length % swatches.length], ...record },
    fields: [
      { key: 'nome', label: 'Nome', required: true, placeholder: 'Es. Intesa conto corrente', full: true },
      { key: 'tipo', label: 'Tipo', type: 'select', options: TIPI_CONTO, required: true },
      { key: 'istituto', label: 'Banca / istituto' },
      { key: 'rendimento', label: 'Rendimento annuo %', type: 'number', step: '0.01', help: 'Usato nelle previsioni (es. conto deposito al 2,5%).' },
      { key: 'attivo', label: 'Attivo', type: 'yesno' },
      { key: 'colore', label: 'Colore', type: 'color', swatches, full: true },
    ],
    onSubmit: async (vals) => {
      const wasNew = !vals.id;
      await save('Conti')(vals);
      if (wasNew) editSaldo({ conto: vals.nome });
    },
    onDelete: isNew ? null : del('Conti'),
  });
}

export function editSaldo(record = {}) {
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Aggiorna saldo' : 'Modifica saldo rilevato',
    record: { data: todayISO(), ...record },
    submitLabel: 'Salva saldo',
    fields: [
      { key: 'conto', label: 'Conto', type: 'select', options: accountNames, required: true },
      { key: 'saldo', label: 'Saldo (€)', type: 'number', step: '0.01', required: true, help: 'Il saldo che leggi oggi nell\'app della banca.' },
      { key: 'data', label: 'Data', type: 'date', required: true },
      { key: 'note', label: 'Note', full: true },
    ],
    onSubmit: save('Saldi'),
    onDelete: isNew ? null : del('Saldi'),
  });
}

// ---------------------------------------------------------------------
export function editScenario(record = {}) {
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Nuovo scenario' : 'Modifica scenario',
    record: { orizzonte: 24, includiBudget: 'Sì', principale: 'No', colore: swatches[store.data.Scenari.length % swatches.length], ...record },
    fields: [
      { key: 'nome', label: 'Nome', required: true, full: true, placeholder: 'Es. Cambio casa' },
      { key: 'descrizione', label: 'Descrizione', full: true },
      { key: 'orizzonte', label: 'Orizzonte (mesi)', type: 'number', step: '1', required: true },
      { key: 'includiBudget', label: 'Includi spese variabili (budget)', type: 'yesno' },
      { key: 'principale', label: 'Scenario principale', type: 'yesno', help: 'Quello usato nelle viste del mese.' },
      { key: 'colore', label: 'Colore', type: 'color', swatches, full: true },
    ],
    onSubmit: async (vals) => {
      const old = store.data.Scenari.find((s) => s.id === vals.id);
      if (vals.principale === 'Sì') {
        for (const s of store.data.Scenari.filter((s) => s.id !== vals.id && s.principale === 'Sì')) await store.update('Scenari', { id: s.id, principale: 'No' });
      }
      await save('Scenari')(vals);
      // se il nome è cambiato, aggiorna le voci che lo citavano
      if (old && old.nome !== vals.nome) {
        for (const sheet of ['Pianificate', 'Budget']) {
          for (const r of store.data[sheet].filter((r) => String(r.scenari || '').split(/[;,]/).map((x) => x.trim()).includes(old.nome))) {
            await store.update(sheet, { id: r.id, scenari: r.scenari.split(/[;,]/).map((x) => (x.trim() === old.nome ? vals.nome : x.trim())).join('; ') });
          }
        }
      }
    },
    onDelete: isNew ? null : del('Scenari'),
  });
}

// ---------------------------------------------------------------------
export function editObiettivo(record = {}) {
  const isNew = !record.id;
  openForm({
    title: isNew ? 'Nuovo obiettivo' : 'Modifica obiettivo',
    record: { accantonato: 0, colore: swatches[store.data.Obiettivi.length % swatches.length], ...record },
    fields: [
      { key: 'nome', label: 'Nome', required: true, full: true, placeholder: 'Es. Fondo emergenza' },
      { key: 'importo', label: 'Importo obiettivo (€)', type: 'number', step: '1', required: true },
      { key: 'accantonato', label: 'Già messo da parte (€)', type: 'number', step: '0.01' },
      { key: 'dataObiettivo', label: 'Entro il', type: 'date' },
      { key: 'colore', label: 'Colore', type: 'color', swatches },
      { key: 'note', label: 'Note', type: 'textarea', full: true },
    ],
    onSubmit: save('Obiettivi'),
    onDelete: isNew ? null : del('Obiettivi'),
  });
}

export function addToGoal(goal) {
  openForm({
    title: `Aggiungi a "${goal.nome}"`,
    record: { quanto: '' },
    submitLabel: 'Aggiungi',
    fields: [{ key: 'quanto', label: `Importo da aggiungere (ora: ${money(goal.accantonato || 0)})`, type: 'number', step: '0.01', required: true, help: 'Usa un numero negativo per togliere.', full: true }],
    onSubmit: (v) => store.update('Obiettivi', { id: goal.id, accantonato: Math.round(((Number(goal.accantonato) || 0) + Number(v.quanto)) * 100) / 100 }),
  });
}

// ---------------------------------------------------------------------
export function editCategoria(record = {}) {
  const isNew = !record.id;
  const used = store.data.Categorie.filter((c) => !c.sottocategoria).length;
  openForm({
    title: isNew ? 'Nuova categoria' : 'Modifica categoria',
    record: { tipo: 'Spesa', colore: swatches[used % swatches.length], ordine: used + 1, ...record },
    fields: [
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['Spesa', 'Entrata'], required: true },
      { key: 'categoria', label: 'Categoria', required: true, suggest: (v) => categoriesOf(store.data, v.tipo || 'Spesa') },
      { key: 'sottocategoria', label: 'Sottocategoria', help: 'Lascia vuoto per creare una categoria principale.' },
      { key: 'ordine', label: 'Ordine', type: 'number', step: '1', show: (v) => !v.sottocategoria },
      { key: 'colore', label: 'Colore', type: 'color', swatches, full: true, show: (v) => !v.sottocategoria },
    ],
    onSubmit: save('Categorie'),
    onDelete: isNew ? null : del('Categorie'),
  });
}

// ---------------------------------------------------------------------
/** Regola di import: "se la descrizione contiene … allora categoria … (oppure escludi)". */
export function editRegola(record = {}, { onSaved } = {}) {
  const isNew = !record.id;
  const maxOrd = Math.max(0, ...store.data.Regole.map((r) => Number(r.ordine) || 0).filter((n) => n < 900));
  const allCats = () => [...new Set([...categoriesOf(store.data, 'Spesa'), ...categoriesOf(store.data, 'Entrata')])];
  openForm({
    title: isNew ? 'Nuova regola di import' : 'Modifica regola',
    record: { azione: 'Categorizza', attiva: 'Sì', ordine: isNew ? Math.min(899, maxOrd + 1) : '', ...record },
    fields: [
      { key: 'testo', label: 'Se la descrizione contiene', required: true, full: true, placeholder: 'es. esselunga | carrefour',
        help: 'Maiuscole e minuscole non contano. Più alternative separate da " | ". Per esperti: /espressione regolare/.' },
      { key: 'azione', label: 'Allora', type: 'select', options: [['Categorizza', 'Assegna categoria'], ['Escludi', 'Escludi (giroconto, investimento…)']], required: true },
      { key: 'segno', label: 'Solo per', type: 'select', options: [['Uscita', 'Uscite'], ['Entrata', 'Entrate']], help: 'Vuoto = sia uscite sia entrate' },
      { key: 'categoria', label: 'Categoria', type: 'select', options: allCats, show: (v) => v.azione !== 'Escludi' },
      { key: 'sottocategoria', label: 'Sottocategoria', suggest: (v) => subcategoriesOf(store.data, v.categoria), show: (v) => v.azione !== 'Escludi' },
      { key: 'descrizione', label: 'Nuova descrizione', placeholder: 'facoltativa, es. "Rata mutuo"', show: (v) => v.azione !== 'Escludi' },
      { key: 'conto', label: 'Solo per il conto', type: 'select', options: accountNames, help: 'Vuoto = tutti i conti' },
      { key: 'ordine', label: 'Priorità', type: 'number', step: '1', help: 'Si prova prima la regola con il numero più basso: vince la prima che corrisponde.' },
      { key: 'attiva', label: 'Attiva', type: 'yesno' },
      { key: 'note', label: 'Note', full: true },
    ],
    onSubmit: async (vals) => { await save('Regole')(vals); onSaved?.(); },
    onDelete: isNew ? null : async (rec) => { await del('Regole')(rec); onSaved?.(); },
  });
}
