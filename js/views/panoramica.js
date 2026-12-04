/**
 * Panoramica — la pagina iniziale: numeri chiave, andamento spese, prossime scadenze.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { stackedBars, legendHTML, theme } from '../charts.js';
import { money, money0, monthLabel, thisMonth, addMonths, monthRange, dateShort, esc, pct, sum } from '../utils.js';
import { editMovimento, payOccurrence, receiveOccurrence, markAllPaid } from '../forms.js';
import { statusPill, emptyState } from '../ui.js';

export const title = 'Panoramica';

export function render(root) {
  const d = store.data;
  const t = theme();
  const cur = thisMonth();
  const scenario = C.principalScenario(d);
  const bal = C.currentBalances(d);
  const tot = C.totalsByType(bal);
  const { spese, entrate } = C.monthTotals(d, cur);
  const prev = C.monthTotals(d, addMonths(cur, -1));
  const cats = C.categoriesOf(d, 'Spesa');
  const budgetTot = sum(cats, (c) => C.budgetFor(d, c, cur, scenario) || 0);
  const color = C.categoryColors(d, t.mode);
  const lastSnap = bal.map((b) => b.rilevato).filter(Boolean).sort()[0];

  const months = monthRange(addMonths(cur, -11), cur);
  const byMonth = C.totalsByMonthCategory(d, months);
  const avg = sum(months.slice(0, -1), (m) => sum(Object.values(byMonth[m]))) / Math.max(1, months.length - 1);
  const next = C.upcoming(d, scenario, 30);
  const overdue = C.overdueExpenses(d, scenario);

  root.innerHTML = `
  ${overdue.length ? `<p class="note"><span>Hai <strong>${overdue.length}</strong> spese pianificate con data passata non ancora segnate come pagate (${money0(sum(overdue, (o) => o.importo))}).</span>
    <button class="btn btn-small btn-primary" data-pay-all>✓ Segna pagate tutte</button></p>` : ''}
  <section class="kpis">
    <article class="kpi">
      <h3>Liquidità</h3>
      <p class="kpi-value">${money0(tot.liquidita)}</p>
      <p class="kpi-sub">${bal.filter((b) => b.tipo !== 'Risparmio').length} conti${lastSnap ? ` · saldi dal ${dateShort(lastSnap)}` : ''}</p>
    </article>
    <article class="kpi">
      <h3>Risparmi</h3>
      <p class="kpi-value">${money0(tot.risparmio)}</p>
      <p class="kpi-sub">Totale ${money0(tot.liquidita + tot.risparmio)}</p>
    </article>
    <article class="kpi">
      <h3>Speso a ${esc(monthLabel(cur).split(' ')[0])}</h3>
      <p class="kpi-value">${money0(spese)}</p>
      <p class="kpi-sub">${budgetTot ? `${pct(spese / budgetTot)} del budget (${money0(budgetTot)})` : `Mese scorso ${money0(prev.spese)}`}</p>
    </article>
    <article class="kpi">
      <h3>Entrate a ${esc(monthLabel(cur).split(' ')[0])}</h3>
      <p class="kpi-value">${money0(entrate)}</p>
      <p class="kpi-sub">Saldo del mese ${money0(entrate - spese, { sign: true })}</p>
    </article>
  </section>

  <section class="grid-2">
    <article class="card span-2-lg">
      <header class="card-head">
        <div><h2>Spese degli ultimi 12 mesi</h2><p class="muted">Media mensile ${money0(avg)} · clicca una colonna per aprire il mese</p></div>
      </header>
      ${legendHTML(cats.map((c) => ({ label: c, color: color(c) })))}
      <div class="chart-box tall"><canvas id="ch-trend" aria-label="Spese mensili per categoria"></canvas></div>
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Prossime scadenze</h2><p class="muted">Prossimi 30 giorni · scenario ${esc(scenario)}</p></div></header>
      ${next.length ? `<ul class="list">${next.map((o, i) => `
        <li class="row">
          <div class="row-main"><span class="row-title">${esc(o.plan.descrizione)}</span>
          <span class="row-sub">${dateShort(o.date)} · ${esc(o.plan.categoria)}</span></div>
          <div class="row-end"><span class="amount ${o.plan.tipo === 'Entrata' ? 'pos' : ''}">${o.plan.tipo === 'Entrata' ? '+' : ''}${money(o.importo)}</span>
          ${statusPill(o.status)}<button class="btn btn-small" data-pay="${i}">${o.plan.tipo === 'Entrata' ? 'Segna ricevuta' : 'Segna pagato'}</button></div>
        </li>`).join('')}</ul>` : emptyState('Nessuna scadenza', 'Aggiungi spese ed entrate ricorrenti nella sezione Previsioni.')}
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Ultimi movimenti</h2></div><button class="btn btn-small" data-new>+ Nuovo</button></header>
      ${lastMovs(d)}
    </article>
  </section>`;

  stackedBars(root.querySelector('#ch-trend'), {
    labels: months.map((m) => monthLabel(m, true)),
    series: cats.map((c) => ({ label: c, color: color(c), data: months.map((m) => byMonth[m][c] || 0) })),
    onClick: (i) => { location.hash = `#/mese/${months[i]}`; },
  });

  root.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', () => {
    const o = next[Number(b.dataset.pay)];
    (o.plan.tipo === 'Entrata' ? receiveOccurrence : payOccurrence)(o);
  }));
  root.querySelector('[data-pay-all]')?.addEventListener('click', () => markAllPaid(overdue));
  root.querySelector('[data-new]')?.addEventListener('click', () => editMovimento());
  root.querySelectorAll('[data-mov]').forEach((b) => b.addEventListener('click', () => editMovimento(C.allMovements(d).find((m) => m.id === b.dataset.mov))));
}

function lastMovs(d) {
  const list = [...C.allMovements(d)].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 6);
  if (!list.length) return emptyState('Ancora nessun movimento', 'Registra la tua prima spesa con il pulsante "+ Nuovo".');
  return `<ul class="list">${list.map((m) => `
    <li class="row clickable" data-mov="${esc(m.id)}" tabindex="0">
      <div class="row-main"><span class="row-title">${esc(m.descrizione)}${m.auto ? ' <span class="tag">automatica</span>' : ''}</span><span class="row-sub">${dateShort(m.data)} · ${esc(m.categoria)}</span></div>
      <span class="amount ${m.tipo === 'Entrata' ? 'pos' : ''}">${m.tipo === 'Entrata' ? '+' : '−'}${money(m.importo)}</span>
    </li>`).join('')}</ul>`;
}
