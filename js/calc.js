/**
 * calc.js — Il "cervello" dell'app: tutti i calcoli, nessuna grafica.
 *
 * Ogni funzione riceve i dati del foglio e restituisce numeri pronti da
 * mostrare. Tenere i calcoli separati dalla grafica permette di
 * verificarli da soli (vedi tests/calc.test.mjs) e di cambiare l'aspetto
 * dell'app senza rischiare di rompere i conti.
 */
import { FREQUENZE, PALETTE } from './schema.js';
import { addMonths, dateInMonth, monthDiff, monthOf, monthRange, thisMonth, todayISO, toISO, isYes, sum, daysInMonth } from './utils.js';

// =====================================================================
// SCENARI
// =====================================================================

/** Una voce appartiene allo scenario se "Scenari" è vuoto, "Tutti" o contiene il nome. */
export function inScenario(field, scenario) {
  const s = String(field ?? '').trim();
  if (!s || /^tutti$/i.test(s)) return true;
  if (!scenario) return false;
  return s.split(/[;,]/).map((x) => x.trim().toLowerCase()).includes(String(scenario).toLowerCase());
}

export function scenarioNames(data) {
  return (data.Scenari || []).map((s) => s.nome).filter(Boolean);
}

export function principalScenario(data) {
  const sc = data.Scenari || [];
  return (sc.find((s) => isYes(s.principale)) || sc[0] || { nome: 'Base' }).nome;
}

// =====================================================================
// VOCI PIANIFICATE (spese ed entrate previste)
// =====================================================================

const isActivePlan = (p) => String(p.attiva ?? '').trim() === '' || isYes(p.attiva);

/**
 * Restituisce la data in cui la voce "scatta" nel mese indicato, oppure null.
 * Esempio: Bimestrale, inizio 2026-01-20 → scatta a gen, mar, mag... il giorno 20.
 */
export function occurrenceInMonth(plan, month) {
  if (!plan.dataInizio) return null;
  const startMonth = monthOf(plan.dataInizio);
  const step = FREQUENZE[plan.frequenza] ?? 1;
  const day = plan.giorno || Number(plan.dataInizio.slice(8, 10)) || 1;

  if (step === 0) return startMonth === month ? plan.dataInizio : null; // una tantum
  const diff = monthDiff(startMonth, month);
  if (diff < 0 || diff % step !== 0) return null;
  const date = dateInMonth(month, day);
  if (date < plan.dataInizio) return null;
  if (plan.dataFine && date > plan.dataFine) return null;
  return date;
}

/** Stati che significano "già avvenuto": non vanno più contati come futuri. */
export const DONE = new Set(['pagato', 'ricevuto', 'auto']);

/** Tutte le scadenze di un mese per uno scenario, con lo stato di pagamento. */
export function monthSchedule(data, month, scenario) {
  const today = todayISO();
  const movs = data.Movimenti || [];
  return (data.Pianificate || [])
    .filter((p) => isActivePlan(p) && inScenario(p.scenari, scenario))
    .map((plan) => {
      const date = occurrenceInMonth(plan, month);
      if (!date) return null;
      const paid = movs.filter((m) => m.pianificataId === plan.id && monthOf(m.data) === month);
      const paidAmount = sum(paid, (m) => m.importo);
      const isIncome = plan.tipo === 'Entrata';
      // Spese:   pagato | scaduto (data passata, non pagata) | previsto
      // Entrate: ricevuto (registrata) | auto (data passata: considerata ricevuta) | atteso (futura)
      let status;
      if (isIncome) status = paid.length ? 'ricevuto' : date <= today ? 'auto' : 'atteso';
      else status = paid.length ? 'pagato' : date < today ? 'scaduto' : 'previsto';
      return { plan, date, importo: Number(plan.importo) || 0, paid, paidAmount, delta: paid.length ? paidAmount - plan.importo : 0, status, done: DONE.has(status) };
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Prossime scadenze non pagate nei prossimi `days` giorni (anche quelle scadute). */
export function upcoming(data, scenario, days = 30) {
  const today = todayISO();
  const limit = new Date(); limit.setDate(limit.getDate() + days);
  const lim = toISO(limit);
  const months = monthRange(addMonths(thisMonth(), -1), monthOf(lim));
  return months.flatMap((m) => monthSchedule(data, m, scenario))
    .filter((o) => !o.done && o.date <= lim && (o.date >= today || monthOf(o.date) === thisMonth()));
}

/** Tutte le spese pianificate con data passata e non ancora segnate come pagate. */
export function overdueExpenses(data, scenario) {
  const start = trackingStart(data);
  const plans = (data.Pianificate || []).filter((p) => p.tipo !== 'Entrata' && p.dataInizio);
  if (!plans.length) return [];
  let from = plans.map((p) => monthOf(p.dataInizio)).sort()[0];
  if (start && monthOf(start) > from) from = monthOf(start);
  // ciò che è precedente all'inizio del monitoraggio non conta come "scaduto"
  return monthRange(from, thisMonth()).flatMap((m) => monthSchedule(data, m, scenario)).filter((o) => o.status === 'scaduto' && (!start || o.date >= start));
}

// =====================================================================
// ENTRATE AUTOMATICHE
// Le entrate pianificate con data già passata si considerano ricevute anche
// se non le hai registrate: l'app crea dei movimenti "virtuali" (non scritti
// nel foglio) che contano nei totali e nei saldi. Se registri il movimento
// vero (collegato alla voce), quello virtuale sparisce da solo.
// =====================================================================

/** Data da cui inizi a tenere traccia: il primo movimento o il primo saldo rilevato. */
export function trackingStart(data) {
  const dates = [...(data.Movimenti || []).map((m) => m.data), ...(data.Saldi || []).map((s) => s.data)].filter(Boolean).sort();
  return dates[0] || null;
}

const autoCache = new WeakMap();
export function autoIncomes(data) {
  const hit = autoCache.get(data);
  if (hit && hit.version === data.__version && hit.today === todayISO()) return hit.list;
  const today = todayISO();
  const start = trackingStart(data);
  const scenario = principalScenario(data);
  const linked = new Set((data.Movimenti || []).filter((m) => m.pianificataId).map((m) => `${m.pianificataId}|${monthOf(m.data)}`));
  const list = [];
  if (start) {
    (data.Pianificate || []).filter((p) => p.tipo === 'Entrata' && p.dataInizio && isActivePlan(p) && inScenario(p.scenari, scenario)).forEach((p) => {
      const from = monthOf(p.dataInizio) > monthOf(start) ? monthOf(p.dataInizio) : monthOf(start);
      if (from > thisMonth()) return;
      monthRange(from, thisMonth()).forEach((m) => {
        const date = occurrenceInMonth(p, m);
        if (!date || date > today || date < start || linked.has(`${p.id}|${m}`)) return;
        list.push({ id: `auto-${p.id}-${m}`, auto: true, data: date, dataAddebito: '', descrizione: p.descrizione, tipo: 'Entrata',
          categoria: p.categoria, sottocategoria: p.sottocategoria || '', importo: Number(p.importo) || 0, conto: p.conto || '', pianificataId: p.id, note: '' });
      });
    });
  }
  autoCache.set(data, { version: data.__version, today, list });
  return list;
}

/** Movimenti registrati + entrate automatiche. Usato per totali e saldi. */
export function allMovements(data) {
  const auto = autoIncomes(data);
  return auto.length ? [...(data.Movimenti || []), ...auto] : (data.Movimenti || []);
}

// =====================================================================
// CATEGORIE E COLORI
// =====================================================================

export function categoriesOf(data, tipo = 'Spesa') {
  const rows = (data.Categorie || []).filter((c) => (c.tipo || 'Spesa') === tipo);
  const main = rows.filter((c) => !c.sottocategoria).sort((a, b) => (a.ordine || 99) - (b.ordine || 99)).map((c) => c.categoria);
  // aggiunge categorie usate nei movimenti ma non elencate
  (data.Movimenti || []).filter((m) => m.tipo === tipo).forEach((m) => { if (m.categoria && !main.includes(m.categoria)) main.push(m.categoria); });
  return [...new Set(main)];
}

export function subcategoriesOf(data, categoria) {
  return (data.Categorie || []).filter((c) => c.categoria === categoria && c.sottocategoria).map((c) => c.sottocategoria);
}

/** Colore per ogni categoria: quello del foglio, oppure il prossimo della palette. */
export function categoryColors(data, theme = 'light') {
  const map = new Map();
  ['Spesa', 'Entrata'].forEach((tipo) => {
    categoriesOf(data, tipo).forEach((cat, i) => {
      const row = (data.Categorie || []).find((c) => c.categoria === cat && !c.sottocategoria && (c.tipo || 'Spesa') === tipo);
      const key = `${tipo}:${cat}`;
      map.set(key, themed(row?.colore || PALETTE[i % PALETTE.length].light, theme));
    });
  });
  return (cat, tipo = 'Spesa') => map.get(`${tipo}:${cat}`) || themed(PALETTE[6].light, theme);
}

/** Converte un colore della palette nella sua versione per il tema scuro. */
export function themed(hex, theme) {
  if (theme !== 'dark') return hex;
  const p = PALETTE.find((x) => x.light.toLowerCase() === String(hex).toLowerCase());
  return p ? p.dark : hex;
}

// =====================================================================
// SPESE ED ENTRATE STORICHE
// =====================================================================

/** { "2026-11": { "Ristoranti": 230, ... }, ... } */
export function totalsByMonthCategory(data, months, tipo = 'Spesa') {
  const out = Object.fromEntries(months.map((m) => [m, {}]));
  allMovements(data).forEach((mv) => {
    if (mv.tipo !== tipo) return;
    const m = monthOf(mv.data);
    if (!out[m]) return;
    out[m][mv.categoria || 'Altro'] = (out[m][mv.categoria || 'Altro'] || 0) + (Number(mv.importo) || 0);
  });
  return out;
}

export function monthTotals(data, month) {
  const movs = allMovements(data).filter((m) => monthOf(m.data) === month);
  return {
    spese: sum(movs.filter((m) => m.tipo === 'Spesa'), (m) => m.importo),
    entrate: sum(movs.filter((m) => m.tipo === 'Entrata'), (m) => m.importo),
    movs,
  };
}

// =====================================================================
// BUDGET
// =====================================================================

/** Budget mensile valido per categoria/mese/scenario (vince la riga con "Dal" più recente). */
export function budgetFor(data, categoria, month, scenario) {
  const rows = (data.Budget || []).filter((b) =>
    b.categoria === categoria && inScenario(b.scenari, scenario) &&
    (!b.dal || monthOf(b.dal) <= month) && (!b.al || monthOf(b.al) >= month));
  if (!rows.length) return null;
  rows.sort((a, b) => String(b.dal || '').localeCompare(String(a.dal || '')));
  return Number(rows[0].importo) || 0;
}

// =====================================================================
// CONTI E SALDI
// =====================================================================

export function activeAccounts(data) {
  return (data.Conti || []).filter((c) => String(c.attivo ?? '').trim() === '' || isYes(c.attivo));
}
export function defaultAccount(data) {
  const acc = activeAccounts(data);
  return (acc.find((c) => c.tipo === 'Liquidità') || acc[0] || { nome: '' }).nome;
}
const effDate = (m) => m.dataAddebito || m.data;

/**
 * Saldo di un conto a una certa data:
 *   ultimo saldo rilevato (foglio Saldi) + movimenti successivi su quel conto.
 * I movimenti senza conto vengono attribuiti al conto di liquidità principale.
 */
export function balanceAt(data, conto, dateISO) {
  const snaps = (data.Saldi || []).filter((s) => s.conto === conto && s.data && s.data <= dateISO)
    .sort((a, b) => b.data.localeCompare(a.data));
  if (!snaps.length) return null;
  const snap = snaps[0];
  const def = defaultAccount(data);
  const delta = sum(allMovements(data).filter((m) => (m.conto || def) === conto && effDate(m) > snap.data && effDate(m) <= dateISO),
    (m) => (m.tipo === 'Entrata' ? 1 : -1) * (Number(m.importo) || 0));
  return { saldo: Number(snap.saldo) + delta, rilevato: snap.data, saldoRilevato: Number(snap.saldo), variazione: delta };
}

export function currentBalances(data) {
  const today = todayISO();
  return activeAccounts(data).map((c) => ({ ...c, ...(balanceAt(data, c.nome, today) || { saldo: null, rilevato: null }) }));
}

export function totalsByType(balances) {
  return {
    liquidita: sum(balances.filter((b) => b.tipo !== 'Risparmio'), (b) => b.saldo),
    risparmio: sum(balances.filter((b) => b.tipo === 'Risparmio'), (b) => b.saldo),
  };
}

/** Saldi a fine mese, per i grafici storici. */
export function balanceHistory(data, months) {
  const today = todayISO();
  return months.map((m) => {
    const end = `${m}-${String(daysInMonth(m)).padStart(2, '0')}`;
    const at = end > today ? today : end;
    const per = activeAccounts(data).map((c) => ({ ...c, saldo: balanceAt(data, c.nome, at)?.saldo ?? null }));
    const known = per.filter((p) => p.saldo !== null);
    return { month: m, known: known.length > 0, ...totalsByType(known), perConto: per };
  });
}

// =====================================================================
// PREVISIONI
// =====================================================================

/**
 * Proietta i saldi mese per mese per uno scenario.
 *
 * Punto di partenza: i saldi di oggi.
 * Ogni mese:
 *   + entrate pianificate         (sul conto indicato, o sul conto principale)
 *   − spese pianificate
 *   − spese variabili stimate     = per ogni categoria, la parte di budget
 *                                   non già coperta dalle spese pianificate
 *   + interessi sui conti con "Rendimento annuo %"
 * Nel mese in corso si considerano solo le voci non ancora pagate e il
 * budget non ancora speso.
 */
export function forecast(data, scenarioName, horizon = 24) {
  const today = todayISO();
  const cur = thisMonth();
  const scenario = (data.Scenari || []).find((s) => s.nome === scenarioName) || {};
  const includeBudget = scenario.includiBudget === undefined || String(scenario.includiBudget).trim() === '' || isYes(scenario.includiBudget);
  const accounts = activeAccounts(data);
  const def = defaultAccount(data) || 'Liquidità';
  const bal = Object.fromEntries(currentBalances(data).map((b) => [b.nome, b.saldo ?? 0]));
  if (!(def in bal)) bal[def] = 0; // nessun conto ancora: usiamo un conto "virtuale"
  const typeOf = Object.fromEntries(accounts.map((a) => [a.nome, a.tipo]));
  const rate = Object.fromEntries(accounts.map((a) => [a.nome, Number(a.rendimento) || 0]));
  const target = (conto) => (conto && conto in bal ? conto : def);
  const spendCats = categoriesOf(data, 'Spesa');

  const snapshot = () => {
    const per = Object.entries(bal).map(([nome, saldo]) => ({ nome, tipo: typeOf[nome], saldo }));
    return { ...totalsByType(per), perConto: per };
  };
  const start = snapshot();
  const rows = [];

  for (let i = 0; i < horizon; i++) {
    const m = addMonths(cur, i);
    const schedule = monthSchedule(data, m, scenarioName);
    const due = i === 0 ? schedule.filter((o) => !o.done) : schedule;

    let entrate = 0, spese = 0, variabili = 0, interessi = 0;
    due.forEach((o) => {
      const v = o.importo;
      if (o.plan.tipo === 'Entrata') { entrate += v; bal[target(o.plan.conto)] += v; }
      else { spese += v; bal[target(o.plan.conto)] -= v; }
    });

    if (includeBudget) {
      spendCats.forEach((cat) => {
        const b = budgetFor(data, cat, m, scenarioName);
        if (b === null) return;
        const plannedCat = sum(schedule.filter((o) => o.plan.tipo === 'Spesa' && o.plan.categoria === cat), (o) => o.importo);
        let rest;
        if (i === 0) {
          const spent = sum((data.Movimenti || []).filter((mv) => mv.tipo === 'Spesa' && mv.categoria === cat && monthOf(mv.data) === m), (mv) => mv.importo);
          const unpaid = sum(due.filter((o) => o.plan.tipo === 'Spesa' && o.plan.categoria === cat), (o) => o.importo);
          rest = Math.max(0, b - spent - unpaid);
        } else {
          rest = Math.max(0, b - plannedCat);
        }
        variabili += rest;
      });
      bal[def] -= variabili;
    }

    if (i > 0) {
      Object.keys(bal).forEach((nome) => {
        if (rate[nome] && bal[nome] > 0) {
          const int = bal[nome] * rate[nome] / 100 / 12;
          bal[nome] += int; interessi += int;
        }
      });
    }

    const snap = snapshot();
    rows.push({ month: m, entrate, spese, variabili, interessi, netto: entrate - spese - variabili + interessi, eventi: due, ...snap, totale: snap.liquidita + snap.risparmio });
  }
  return { scenario: scenarioName, start: { ...start, totale: start.liquidita + start.risparmio, date: today }, rows };
}

// =====================================================================
// OBIETTIVI
// =====================================================================

export function goalProgress(goal) {
  const target = Number(goal.importo) || 0;
  const saved = Number(goal.accantonato) || 0;
  const missing = Math.max(0, target - saved);
  let monthsLeft = null, perMonth = null;
  if (goal.dataObiettivo) {
    monthsLeft = Math.max(0, monthDiff(thisMonth(), monthOf(goal.dataObiettivo)));
    perMonth = monthsLeft > 0 ? missing / monthsLeft : missing;
  }
  return { target, saved, missing, ratio: target ? Math.min(1, saved / target) : 0, monthsLeft, perMonth };
}

export { monthRange };
