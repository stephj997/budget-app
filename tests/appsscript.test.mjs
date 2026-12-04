/**
 * Test dell'Apps Script SENZA Google: simuliamo un foglio in memoria
 * (SpreadsheetApp, PropertiesService, ecc. finti) ed eseguiamo Code.gs.
 * Lancia con:  node tests/appsscript.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// ---------- foglio finto ----------
class Range {
  constructor(sh, r, c, nr = 1, nc = 1) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.sh.get(this.r + i, this.c + j))); }
  setValue(v) { this.sh.set(this.r, this.c, v); return this; }
  setFontWeight() { return this; } setBackground() { return this; } setDataValidation() { return this; }
  createTextFinder(text) {
    const self = this;
    return { matchEntireCell() { return this; }, findNext() {
      for (let i = 0; i < self.nr; i++) if (String(self.sh.get(self.r + i, self.c)) === text) return { getRow: () => self.r + i };
      return null;
    } };
  }
}
class Sheet {
  constructor(name) { this.name = name; this.rows = []; }
  get(r, c) { return this.rows[r - 1]?.[c - 1] ?? ''; }
  set(r, c, v) { while (this.rows.length < r) this.rows.push([]); this.rows[r - 1][c - 1] = v; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return Math.max(0, ...this.rows.map((r) => r.length)); }
  getMaxRows() { return 1000; }
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr, nc); }
  appendRow(arr) { this.rows.push([...arr]); }
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  setFrozenRows() {}
}
const sheets = new Map();
const ss = {
  getSheetByName: (n) => sheets.get(n) || null,
  insertSheet: (n) => { const s = new Sheet(n); sheets.set(n, s); return s; },
  getSheets: () => [...sheets.values()],
  deleteSheet: (s) => sheets.delete(s.name),
  getName: () => 'Budget test',
  getSpreadsheetTimeZone: () => 'Europe/Rome',
};
const props = {};
let uuid = 0;
const ctx = {
  SpreadsheetApp: {
    getActive: () => ss,
    getUi: () => ({ alert: () => {}, ButtonSet: {}, Button: {}, createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
    newDataValidation: () => ({ requireValueInList() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } }),
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
  Utilities: {
    getUuid: () => `0000000${++uuid}-aaaa-bbbb-cccc-dddddddddddd`.slice(-36),
    formatDate: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), ctx);

const call = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);

// ---------- test ----------
ctx.setup();
const token = props.API_TOKEN;
assert.ok(token && token.length === 32, 'token creato');
assert.equal(sheets.size, 9, 'creati 9 fogli');

assert.equal(call({ token: 'sbagliato', action: 'getAll' }).ok, false, 'token sbagliato rifiutato');
assert.equal(call({ token, action: 'ping' }).name, 'Budget test');

let all = call({ token, action: 'getAll' }).data;
assert.equal(all.Categorie.length, 9, 'categorie iniziali');
assert.equal(all.Scenari[0].nome, 'Base');

const rec = call({ token, action: 'create', sheet: 'Movimenti', record: { id: 'm1', data: '2026-12-04', descrizione: 'Pizza', tipo: 'Spesa', categoria: 'Ristoranti', importo: 18.5 } }).record;
assert.equal(rec.id, 'm1');
all = call({ token, action: 'getAll' }).data;
assert.deepEqual(
  { data: all.Movimenti[0].data, importo: all.Movimenti[0].importo, cat: all.Movimenti[0].categoria },
  { data: '2026-12-04', importo: 18.5, cat: 'Ristoranti' }, 'data e importo riletti correttamente');

call({ token, action: 'update', sheet: 'Movimenti', record: { id: 'm1', importo: 20 } });
assert.equal(call({ token, action: 'getAll' }).data.Movimenti[0].importo, 20, 'aggiornamento');

// colonna aggiunta a mano dall'utente: non deve rompere nulla
sheets.get('Movimenti').set(1, 20, 'Mia colonna');
call({ token, action: 'create', sheet: 'Movimenti', record: { id: 'm2', data: '2026-12-05', descrizione: 'Treno', tipo: 'Spesa', importo: 30 } });
assert.equal(call({ token, action: 'getAll' }).data.Movimenti.length, 2);

call({ token, action: 'delete', sheet: 'Movimenti', id: 'm1' });
all = call({ token, action: 'getAll' }).data;
assert.deepEqual(all.Movimenti.map((m) => m.id), ['m2'], 'eliminazione');

assert.equal(call({ token, action: 'create', sheet: 'Impostazioni', record: {} }).ok, false, 'foglio protetto');

// riga inserita a mano senza ID → riceve un ID
const mov = sheets.get('Movimenti');
mov.appendRow(['', new Date(2026, 11, 6, 12), '', 'A mano', 'Spesa', 'Altro', '', 5]);
all = call({ token, action: 'getAll' }).data;
assert.ok(all.Movimenti.at(-1).id, 'ID assegnato alle righe scritte a mano');

// setup ripetuto non duplica i dati
ctx.setup();
assert.equal(call({ token, action: 'getAll' }).data.Categorie.length, 9, 'setup idempotente');

console.log('✓ Apps Script: tutti i controlli superati');
