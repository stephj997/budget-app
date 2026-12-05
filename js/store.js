/**
 * store.js — La "memoria" dell'app mentre è aperta.
 *
 * Carica tutti i dati una volta sola (getAll), li tiene qui, e quando
 * aggiungi/modifichi qualcosa:
 *   1. aggiorna subito la copia locale (l'app risponde all'istante)
 *   2. manda la modifica al foglio in background
 *   3. se il foglio risponde con un errore, ricarica tutto da capo
 * Questa tecnica si chiama "aggiornamento ottimistico".
 */
import { RemoteBackend, DemoBackend, getConnection } from './api.js';
import { SHEETS } from './schema.js';
import { newId, setCurrency } from './utils.js';

const listeners = new Set();

export const store = {
  backend: null,
  data: Object.fromEntries(SHEETS.map((s) => [s, []])),
  loading: false,
  error: null,

  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit() {
    // il "numero di versione" dice ai calcoli in cache che i dati sono cambiati
    this.data.__version = (this.data.__version || 0) + 1;
    listeners.forEach((fn) => fn());
  },

  /** Sceglie il motore: foglio se c'è un collegamento salvato, altrimenti demo. */
  init() {
    const conn = getConnection();
    this.backend = conn?.url && conn?.token ? new RemoteBackend(conn) : new DemoBackend();
  },

  get isDemo() { return this.backend?.kind === 'demo'; },

  async load() {
    this.loading = true; this.error = null; this.emit();
    try {
      const data = await this.backend.getAll();
      SHEETS.forEach((s) => { this.data[s] = data[s] || []; });
      // uno script pubblicato prima della v0.3 non conosce il foglio Regole
      this.scriptOutdated = !('Regole' in data);
      setCurrency(this.setting('Valuta') || 'EUR');
    } catch (e) {
      this.error = e.message;
    } finally {
      this.loading = false; this.emit();
    }
  },

  setting(key) {
    return (this.data.Impostazioni || []).find((r) => r.chiave === key)?.valore;
  },

  async create(sheet, record) {
    const rec = { id: newId(), ...record };
    this.data[sheet].push(rec);
    this.emit();
    await this.sync(() => this.backend.create(sheet, rec));
    return rec;
  },

  /** Più righe in un colpo: compaiono subito tutte, poi il foglio le riceve in blocchi da 200. */
  async createMany(sheet, records, onProgress) {
    const recs = records.map((r) => ({ id: newId(), ...r }));
    this.data[sheet].push(...recs);
    this.emit();
    await this.sync(() => this.backend.createMany(sheet, recs, onProgress));
    return recs;
  },

  async update(sheet, record) {
    const list = this.data[sheet];
    const i = list.findIndex((r) => r.id === record.id);
    if (i >= 0) list[i] = { ...list[i], ...record };
    this.emit();
    await this.sync(() => this.backend.update(sheet, record));
  },

  async remove(sheet, id) {
    this.data[sheet] = this.data[sheet].filter((r) => r.id !== id);
    this.emit();
    await this.sync(() => this.backend.remove(sheet, id));
  },

  async sync(fn) {
    try {
      await fn();
    } catch (e) {
      await this.load(); // riallinea la copia locale con il foglio
      this.error = `Salvataggio non riuscito: ${e.message}. Ho ricaricato i dati dal foglio.`;
      this.emit();
      throw e;
    }
  },
};
