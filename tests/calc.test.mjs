/**
 * Test dei calcoli. Si lanciano con:  node tests/calc.test.mjs
 * Non serve il browser: verificano solo che i numeri tornino.
 */
import assert from 'node:assert/strict';
import { occurrenceInMonth, inScenario, budgetFor, balanceAt, forecast, monthSchedule, monthTotals, overdueExpenses, currentBalances } from '../js/calc.js';
import { buildDemoData } from '../js/demo-data.js';
import { thisMonth, addMonths } from '../js/utils.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('✓', name); };

test('frequenza bimestrale scatta ogni 2 mesi dal mese di inizio', () => {
  const p = { dataInizio: '2026-01-20', frequenza: 'Bimestrale', giorno: 20 };
  assert.equal(occurrenceInMonth(p, '2026-01'), '2026-01-20');
  assert.equal(occurrenceInMonth(p, '2026-02'), null);
  assert.equal(occurrenceInMonth(p, '2026-03'), '2026-03-20');
  assert.equal(occurrenceInMonth(p, '2025-11'), null);
});

test('giorno 31 in un mese corto diventa fine mese; data fine rispettata', () => {
  const p = { dataInizio: '2026-01-31', frequenza: 'Mensile', giorno: 31, dataFine: '2026-03-31' };
  assert.equal(occurrenceInMonth(p, '2026-02'), '2026-02-28');
  assert.equal(occurrenceInMonth(p, '2026-04'), null);
});

test('una tantum solo nel suo mese', () => {
  const p = { dataInizio: '2027-04-10', frequenza: 'Una tantum' };
  assert.equal(occurrenceInMonth(p, '2027-04'), '2027-04-10');
  assert.equal(occurrenceInMonth(p, '2027-05'), null);
});

test('scenari: vuoto/Tutti valgono ovunque, lista separata da ;', () => {
  assert.ok(inScenario('', 'Base'));
  assert.ok(inScenario('Tutti', 'Auto nuova'));
  assert.ok(inScenario('Base; Auto nuova', 'auto nuova'));
  assert.ok(!inScenario('Viaggio', 'Base'));
});

test('budget: vince la riga con "Dal" più recente', () => {
  const data = { Budget: [
    { categoria: 'Ristoranti', importo: 200, dal: '2026-01-01', scenari: 'Tutti' },
    { categoria: 'Ristoranti', importo: 300, dal: '2026-06-01', scenari: 'Tutti' },
  ] };
  assert.equal(budgetFor(data, 'Ristoranti', '2026-03', 'Base'), 200);
  assert.equal(budgetFor(data, 'Ristoranti', '2026-07', 'Base'), 300);
  assert.equal(budgetFor(data, 'Viaggi', '2026-07', 'Base'), null);
});

test('saldo = ultimo saldo rilevato + movimenti successivi', () => {
  const data = {
    Conti: [{ nome: 'CC', tipo: 'Liquidità' }],
    Saldi: [{ conto: 'CC', data: '2026-01-31', saldo: 1000 }, { conto: 'CC', data: '2025-12-31', saldo: 5 }],
    Movimenti: [
      { conto: 'CC', data: '2026-01-31', tipo: 'Spesa', importo: 999 },     // stesso giorno del saldo: già incluso
      { conto: 'CC', data: '2026-02-03', tipo: 'Spesa', importo: 100 },
      { conto: '', data: '2026-02-05', tipo: 'Entrata', importo: 50 },      // senza conto → conto principale
      { conto: 'CC', data: '2026-02-01', dataAddebito: '2026-03-15', tipo: 'Spesa', importo: 70 }, // carta: conta all'addebito
    ],
  };
  assert.equal(balanceAt(data, 'CC', '2026-02-28').saldo, 950);
  assert.equal(balanceAt(data, 'CC', '2026-03-31').saldo, 880);
});

test('previsione: il saldo cambia esattamente del netto mensile', () => {
  const data = buildDemoData();
  const f = forecast(data, 'Base', 24);
  assert.equal(f.rows.length, 24);
  let prev = f.start.totale;
  f.rows.forEach((r) => {
    assert.ok(Math.abs(prev + r.netto - r.totale) < 0.01, `mese ${r.month}`);
    prev = r.totale;
  });
});

test('previsione: lo scenario "Viaggio Giappone" costa 3.500 € in più del Base', () => {
  const data = buildDemoData();
  const base = forecast(data, 'Base', 24);
  const trip = forecast(data, 'Viaggio Giappone', 24);
  const last = (f) => f.rows.at(-1).totale;
  // il viaggio rientra nel budget Viaggi del mese: si paga 3.500 ma si risparmiano i 150 € di budget variabile di quel mese
  const diff = last(base) - last(trip);
  assert.ok(diff > 3300 && diff < 3600, `differenza ${diff}`);
});

test('mese corrente: le voci già pagate non vengono contate di nuovo', () => {
  const data = buildDemoData();
  const sched = monthSchedule(data, thisMonth(), 'Base');
  const f = forecast(data, 'Base', 1);
  const unpaid = sched.filter((o) => !o.done);
  assert.equal(f.rows[0].eventi.length, unpaid.length);
});

test('entrate passate non registrate contano come ricevute (automatiche)', () => {
  const m0 = addMonths(thisMonth(), -1);
  const data = {
    Scenari: [{ nome: 'Base', principale: 'Sì' }],
    Conti: [{ nome: 'CC', tipo: 'Liquidità' }],
    Saldi: [{ conto: 'CC', data: `${addMonths(m0, -1)}-28`, saldo: 100 }],
    Movimenti: [],
    Pianificate: [
      { id: 's', descrizione: 'Stipendio', tipo: 'Entrata', categoria: 'Stipendio', importo: 2000, frequenza: 'Mensile', giorno: 1, dataInizio: `${m0}-01`, scenari: 'Tutti' },
      { id: 'x', descrizione: 'Ipotesi', tipo: 'Entrata', categoria: 'Altro', importo: 999, frequenza: 'Mensile', giorno: 1, dataInizio: `${m0}-01`, scenari: 'Altro scenario' },
    ],
  };
  assert.equal(monthTotals(data, m0).entrate, 2000, 'stipendio del mese scorso conteggiato');
  assert.equal(monthSchedule(data, m0, 'Base').find((o) => o.plan.id === 's').status, 'auto');
  assert.equal(currentBalances(data)[0].saldo, 100 + 2000 * 2, 'saldo include i due stipendi passati');
  // registrando il movimento vero collegato, quello automatico sparisce
  data.Movimenti.push({ id: 'r', data: `${m0}-02`, tipo: 'Entrata', categoria: 'Stipendio', importo: 2100, conto: 'CC', pianificataId: 's' });
  data.__version = 1;
  assert.equal(monthTotals(data, m0).entrate, 2100);
  assert.equal(monthSchedule(data, m0, 'Base').find((o) => o.plan.id === 's').status, 'ricevuto');
});

test('spese scadute: elenco di tutte quelle passate non pagate', () => {
  const m0 = addMonths(thisMonth(), -2);
  const data = {
    Scenari: [{ nome: 'Base', principale: 'Sì' }],
    Saldi: [{ conto: 'CC', data: `${m0}-01`, saldo: 0 }],
    Movimenti: [{ id: 'p', data: `${addMonths(m0, 1)}-01`, tipo: 'Spesa', importo: 800, pianificataId: 'a' }],
    Pianificate: [{ id: 'a', descrizione: 'Affitto', tipo: 'Spesa', categoria: 'Casa', importo: 800, frequenza: 'Mensile', giorno: 1, dataInizio: `${m0}-01`, scenari: 'Tutti' }],
  };
  const od = overdueExpenses(data, 'Base');
  // mese m0 non pagato, mese m0+1 pagato, mese corrente: il giorno 1 è passato (o è oggi) → scaduto solo se prima di oggi
  assert.ok(od.some((o) => o.date === `${m0}-01`));
  assert.ok(!od.some((o) => o.date === `${addMonths(m0, 1)}-01`));
});

console.log(`\n${passed} test superati`);
