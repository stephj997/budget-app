/**
 * api.js — Come l'app parla con i dati.
 *
 * Ci sono due "motori" con gli stessi comandi (getAll, create, update, remove):
 *   • RemoteBackend → il tuo Google Sheet, tramite l'Apps Script e il token
 *   • DemoBackend   → dati finti nel browser, per provare l'app senza foglio
 *
 * Il resto dell'app non sa quale dei due sta usando: questo rende facile
 * aggiungerne un terzo in futuro (es. un file Excel, un database...).
 */
import { buildDemoData } from './demo-data.js';

const LS_CONN = 'budgetapp.connection';
const LS_DEMO = 'budgetapp.demo';

// ---------- salvataggio locale (nel browser) ----------
function lsGet(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function lsSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* storage non disponibile */ } }
function lsDel(key) { try { localStorage.removeItem(key); } catch { /* */ } }

export function getConnection() { return lsGet(LS_CONN); }
export function saveConnection(conn) { lsSet(LS_CONN, conn); }
export function clearConnection() { lsDel(LS_CONN); }

// ---------- motore remoto: Google Sheet ----------
export class RemoteBackend {
  constructor({ url, token }) { this.url = url; this.token = token; this.kind = 'remote'; }

  async call(action, payload = {}) {
    // Nessun header "Content-Type": il browser invia testo semplice e Google
    // accetta la richiesta senza il controllo preliminare CORS (preflight),
    // che gli Apps Script non sanno gestire.
    const res = await fetch(this.url, {
      method: 'POST',
      body: JSON.stringify({ token: this.token, action, ...payload }),
    });
    if (!res.ok) throw new Error(`Errore di rete (${res.status})`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Errore sconosciuto');
    return json;
  }
  async ping() { return (await this.call('ping')).name; }
  async getAll() { return (await this.call('getAll')).data; }
  async create(sheet, record) { return (await this.call('create', { sheet, record })).record; }
  async update(sheet, record) { return (await this.call('update', { sheet, record })).record; }
  async remove(sheet, id) { await this.call('delete', { sheet, id }); }
  /** Molte righe con una sola richiesta. Gli script più vecchi non la conoscono: allora una alla volta. */
  async createMany(sheet, records, onProgress = () => {}) {
    try {
      for (let i = 0; i < records.length; i += 200) {
        await this.call('createMany', { sheet, records: records.slice(i, i + 200) });
        onProgress(Math.min(records.length, i + 200), records.length);
      }
    } catch (e) {
      if (!/sconosciuta/i.test(e.message)) throw e;
      for (let i = 0; i < records.length; i++) { await this.create(sheet, records[i]); onProgress(i + 1, records.length); }
    }
  }
}

// ---------- motore demo: dati finti nel browser ----------
export class DemoBackend {
  constructor() {
    this.kind = 'demo';
    this.data = lsGet(LS_DEMO) || buildDemoData();
    if (!this.data.Regole) this.data.Regole = buildDemoData().Regole; // demo salvate prima della v0.3
  }
  persist() { lsSet(LS_DEMO, this.data); }
  reset() { this.data = buildDemoData(); this.persist(); }
  async ping() { return 'Dati dimostrativi'; }
  async getAll() { return structuredClone(this.data); }
  async create(sheet, record) {
    (this.data[sheet] ||= []).push(structuredClone(record));
    this.persist();
    return record;
  }
  async update(sheet, record) {
    const list = this.data[sheet] || [];
    const i = list.findIndex((r) => r.id === record.id);
    if (i >= 0) list[i] = { ...list[i], ...structuredClone(record) };
    this.persist();
    return record;
  }
  async remove(sheet, id) {
    this.data[sheet] = (this.data[sheet] || []).filter((r) => r.id !== id);
    this.persist();
  }
  async createMany(sheet, records, onProgress = () => {}) {
    (this.data[sheet] ||= []).push(...structuredClone(records));
    this.persist();
    onProgress(records.length, records.length);
  }
}
