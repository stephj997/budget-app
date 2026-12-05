/**
 * Test dell'import con dati inventati. Lancia con:  node tests/import.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseAmount, toISODate, processImport, toRecords, ruleMatches, suggestRuleText } from '../js/import/engine.js';
import { detectProfile, genericRows, guessGeneric } from '../js/import/profiles.js';

// SheetJS gira anche in Node: lo carichiamo come farebbe il browser
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../vendor/xlsx.mini.min.js', import.meta.url), 'utf8'), ctx);
const XLSX = ctx.XLSX;
const csvTable = (text) => XLSX.utils.sheet_to_json(XLSX.read(text, { type: 'string', raw: true }).Sheets.Sheet1, { header: 1, raw: true, defval: '' });

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('✓', name); };

test('importi in tutti i formati', () => {
  assert.equal(parseAmount('-11.99'), -11.99);
  assert.equal(parseAmount('1.234,56'), 1234.56);
  assert.equal(parseAmount('1,234.56'), 1234.56);
  assert.equal(parseAmount('€ -12,50'), -12.5);
  assert.equal(parseAmount('1.000'), 1000);
  assert.equal(parseAmount('(45,00)'), -45);
  assert.equal(parseAmount(839.46), 839.46);
});

test('date in tutti i formati', () => {
  assert.equal(toISODate('2026-01-01 11:57:05'), '2026-01-01');
  assert.equal(toISODate('05/12/2026'), '2026-12-05');
  assert.equal(toISODate(46360), '2026-12-04');
  assert.equal(toISODate('1.3.26'), '2026-03-01');
});

const REVOLUT = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
Card Payment,Current,2026-11-26 21:17:39,2026-11-27 10:04:54,MSC Cruises,-401.20,0.00,EUR,COMPLETED,500
Card Refund,Current,2026-11-26 21:14:17,2026-11-28 10:13:26,MSC Cruises,231.00,0.00,EUR,COMPLETED,731
Card Payment,Current,2026-11-20 18:49:47,,Esselunga,-12.00,0.00,EUR,REVERTED,
Card Payment,Current,2026-11-20 18:49:47,2026-11-21 11:17:28,Esselunga,-35.86,0.00,EUR,COMPLETED,695
Transfer,Current,2026-11-28 16:36:53,2026-11-28 16:36:53,To Instant Access Savings,-420.00,0.00,EUR,COMPLETED,275
Transfer,Deposit,2026-11-28 16:36:53,2026-11-28 16:36:53,To Instant Access Savings,420.00,0.00,EUR,COMPLETED,4193
Interest,Deposit,2026-11-29 03:39:30,2026-11-29 03:39:30,"Net interest paid to ""Instant Access Savings"" for Nov 29, 2026",0.28,0.07,EUR,COMPLETED,4193.32
Interest,Deposit,2026-11-30 03:39:27,2026-11-30 03:39:27,"Net interest paid to ""Instant Access Savings"" for Nov 30, 2026",0.29,0.07,EUR,COMPLETED,4193.54
Charge,Current,2026-07-06 02:36:50,2026-07-06 02:36:50,Metal plan fee,0.00,21.99,EUR,COMPLETED,623
Transfer,Current,2026-11-25 10:37:05,2026-11-25 10:37:06,Transfer from JING WANG,57.00,0.00,EUR,COMPLETED,700
Deposit,Current,2026-11-24 10:00:00,2026-11-24 10:00:01,Payment from MARIO ROSSI,1000.00,0.00,EUR,COMPLETED,1700
Card Payment,Current,2026-11-02 10:00:00,2026-11-02 11:00:00,Sconosciuto Srl,-9.99,0.00,EUR,COMPLETED,1690`;

const INTESA = [
  ['', '', ''], ['Conti e Carte:', 'Conto 1000 / 0001'], [],
  ['Data', 'Operazione', 'Dettagli', 'Conto o carta', 'Contabilizzazione', 'Categoria ', 'Valuta', 'Importo'],
  [46353, 'Stipendio O Pensione', 'Bonifico ... ACME S.P.A.', 'Conto 1000/0001', 'SI', 'Stipendi e pensioni', 'EUR', 2190.85],
  [46352, 'Bonifico istantaneo da voi disposto a favore di MARIO ROSSI', '...', 'Conto 1000/0001', 'SI', 'Giroconti in uscita', 'EUR', -1000],
  [46359, 'Disposizione Di Bonifico', '...', 'Conto 1000/0001', 'NO', 'Bonifici in uscita', 'EUR', -8000],
];

const data = {
  Scenari: [{ nome: 'Base', principale: 'Sì' }],
  Categorie: [
    { tipo: 'Spesa', categoria: 'Spese per la casa' }, { tipo: 'Spesa', categoria: 'Viaggi' }, { tipo: 'Spesa', categoria: 'Servizi' }, { tipo: 'Spesa', categoria: 'Altro' },
    { tipo: 'Entrata', categoria: 'Stipendio' }, { tipo: 'Entrata', categoria: 'Altre entrate' },
  ],
  Conti: [{ nome: 'Revolut conto', tipo: 'Liquidità' }, { nome: 'Revolut Deposito', tipo: 'Risparmio' }, { nome: 'Intesa', tipo: 'Liquidità' }],
  Saldi: [],
  Movimenti: [{ id: 'x', data: '2026-11-21', descrizione: 'Spesa', tipo: 'Spesa', categoria: 'Spese per la casa', importo: 35.86, conto: 'Revolut conto' }],
  Pianificate: [{ id: 'stip', descrizione: 'Stipendio', tipo: 'Entrata', categoria: 'Stipendio', importo: 2200, frequenza: 'Mensile', giorno: 27, dataInizio: '2026-01-27', scenari: 'Tutti', attiva: 'Sì' }],
  Regole: [
    { id: 'r1', ordine: 1, testo: 'instant access savings', azione: 'Escludi', note: 'giroconto deposito' },
    { id: 'r2', ordine: 2, testo: 'msc cruises | gotogate', azione: 'Categorizza', categoria: 'Viaggi' },
    { id: 'r3', ordine: 3, testo: 'esselunga', azione: 'Categorizza', categoria: 'Spese per la casa', sottocategoria: 'Spesa alimentare' },
    { id: 'r4', ordine: 4, testo: 'stipendio', azione: 'Categorizza', categoria: 'Stipendio', segno: 'Entrata' },
    { id: 'r5', ordine: 5, testo: 'metal plan fee', azione: 'Categorizza', categoria: 'Servizi', descrizione: 'Canone Revolut' },
    { id: 'r6', ordine: 6, testo: 'transfer from', azione: 'Categorizza', categoria: 'Altre entrate', sottocategoria: 'Rimborsi da amici', segno: 'Entrata' },
    { id: 'r7', ordine: 0, testo: 'interest', azione: 'Categorizza', categoria: 'Altre entrate', sottocategoria: 'Interessi', conto: 'Revolut Deposito' },
  ],
};
const accountMap = { Revolut: 'Revolut conto', 'Revolut Deposit': 'Revolut Deposito', Intesa: 'Intesa' };

function run(options = {}, overrides = {}) {
  const rev = csvTable(REVOLUT);
  const d1 = detectProfile(rev), d2 = detectProfile(INTESA);
  assert.equal(d1.profile.id, 'revolut'); assert.equal(d2.profile.id, 'intesa'); assert.equal(d2.header, 3);
  const txs = [...d1.profile.rows(rev, d1.header), ...d2.profile.rows(INTESA, d2.header)];
  return processImport({ txs, accountMap, data, options, overrides });
}
const find = (rows, s) => rows.find((r) => r.descrizione.includes(s));

test('riconosce i formati e scarta le operazioni annullate', () => {
  const rows = run();
  assert.equal(rows.filter((r) => r.descrizione === 'Esselunga').length, 1);
});

test('regole: categoria, esclusione, nuova descrizione, segno', () => {
  const rows = run();
  assert.equal(find(rows, 'To Instant Access Savings').stato, 'escluso');
  assert.equal(find(rows, 'Metal plan fee').descrizioneFinale, 'Canone Revolut');
  assert.equal(find(rows, 'Metal plan fee').importo, -21.99);
  assert.equal(find(rows, 'JING WANG').sottocategoria, 'Rimborsi da amici');
  assert.equal(find(rows, 'Sconosciuto').stato, 'da-classificare');
});

test('rimborso carta sottratto dall\'acquisto', () => {
  const rows = run();
  const msc = rows.filter((r) => r.descrizione === 'MSC Cruises');
  assert.equal(msc.find((r) => r.tipo === 'Spesa').importo, -170.2);
  assert.equal(msc.find((r) => r.tipo === 'Entrata').stato, 'unito');
});

test('interessi giornalieri sommati in una riga al mese', () => {
  const rows = run();
  const int = rows.filter((r) => r.tipoBanca === 'Interest');
  const kept = int.filter((r) => r.stato !== 'unito');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].importo, 0.43);
  assert.equal(kept[0].sottocategoria, 'Interessi');
});

test('giroconto tra due conti riconosciuto da solo', () => {
  const rows = run();
  assert.equal(find(rows, 'MARIO ROSSI').stato === 'giroconto' && find(rows, 'favore di MARIO ROSSI').stato, 'giroconto');
});

test('doppione con il foglio e operazioni non contabilizzate', () => {
  const rows = run();
  assert.equal(find(rows, 'Esselunga').stato, 'duplicato');
  assert.equal(find(rows, 'Disposizione Di Bonifico').stato, 'in-sospeso');
});

test('stipendio collegato alla voce pianificata', () => {
  const rows = run();
  const s = find(rows, 'Stipendio');
  assert.equal(s.pianificataId, 'stip');
  // importo molto diverso (quattordicesima) ma nome della voce nella descrizione → collegato lo stesso
  const big = processImport({ txs: [{ data: '2026-06-26', descrizione: 'Stipendio O Pensione', importo: 3676.25, contoChiave: 'Intesa' }], accountMap, data });
  assert.equal(big[0].pianificataId, 'stip');
  // stessa categoria ma nome diverso e importo lontano → non collegato
  const other = processImport({ txs: [{ data: '2026-06-26', descrizione: 'Bonus', importo: 900, contoChiave: 'Intesa' }], accountMap,
    data: { ...data, Regole: [{ testo: 'bonus', azione: 'Categorizza', categoria: 'Stipendio' }] } });
  assert.equal(other[0].pianificataId, '');
});

test('periodo "importa dal" e modifiche manuali', () => {
  const rows = run({ dal: '2026-11-01' });
  assert.equal(find(rows, 'Metal plan fee').stato, 'fuori-periodo');
  const id = find(rows, 'Sconosciuto').id;
  const again = run({ dal: '2026-11-01' }, { [id]: { fields: { categoria: 'Servizi' } } });
  assert.equal(find(again, 'Sconosciuto').categoria, 'Servizi');
  assert.equal(find(again, 'Sconosciuto').stato, 'manuale');
});

test('record pronti per il foglio, importi positivi e impronta', () => {
  const recs = toRecords(run());
  assert.ok(recs.every((r) => r.importo > 0 && r.idImport && r.conto));
  // reimportando lo stesso file, tutto risulta già importato
  const data2 = { ...data, Movimenti: [...data.Movimenti, ...recs.map((r, i) => ({ id: 'n' + i, ...r }))] };
  const rev = csvTable(REVOLUT); const d1 = detectProfile(rev), d2 = detectProfile(INTESA);
  const txs = [...d1.profile.rows(rev, d1.header), ...d2.profile.rows(INTESA, d2.header)];
  const rows2 = processImport({ txs, accountMap, data: data2 });
  assert.equal(rows2.filter((r) => ['ok', 'da-classificare'].includes(r.stato)).length, 0);
});

test('profilo generico con colonne Dare/Avere', () => {
  const table = [['Data', 'Causale', 'Dare', 'Avere'], ['03/12/2026', 'POS Bar', '4,50', ''], ['04/12/2026', 'Accredito', '', '100,00']];
  const g = guessGeneric(table);
  assert.deepEqual([g.data, g.descrizione, g.uscite, g.entrate], [0, 1, 2, 3]);
  const tx = genericRows(table, { ...g, importo: '' }, 'BBVA');
  assert.deepEqual(tx.map((t) => t.importo), [-4.5, 100]);
});

test('regole con alternative ed espressioni regolari; testo suggerito', () => {
  assert.ok(ruleMatches({ testo: 'italo | trenitalia' }, { descrizione: 'TRENITALIA', importo: -5 }));
  assert.ok(ruleMatches({ testo: '/^pago\\s?pa$/' }, { descrizione: 'pagoPA', importo: -5 }));
  assert.ok(!ruleMatches({ testo: 'esselunga', attiva: 'No' }, { descrizione: 'Esselunga', importo: -5 }));
  assert.equal(suggestRuleText('Transfer to MARIO ROSSI'), 'mario rossi');
});

console.log(`\n${passed} test superati`);
