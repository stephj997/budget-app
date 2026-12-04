/**
 * Analisi — ripartizione delle spese per categoria, mensile e annuale.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { donut, stackedBars, legendHTML, theme } from '../charts.js';
import { money, money0, thisMonth, addMonths, monthLabel, monthRange, esc, sum, pct } from '../utils.js';
import { monthPickerHTML, bindMonthPicker, emptyState } from '../ui.js';

export const title = 'Analisi';
let mode = 'mese';

export function render(root, params) {
  if (params[0] === 'anno' || params[0] === 'mese') mode = params[0];
  const period = params[1] || (mode === 'anno' ? `${thisMonth().slice(0, 4)}-01` : thisMonth());
  const tabs = `<div class="segmented" role="tablist">
    <a role="tab" href="#/analisi/mese" aria-selected="${mode === 'mese'}">Mensile</a>
    <a role="tab" href="#/analisi/anno" aria-selected="${mode === 'anno'}">Annuale</a></div>`;
  if (mode === 'anno') renderYear(root, period, tabs); else renderMonth(root, period, tabs);
}

// ---------------------------------------------------------------------
function renderMonth(root, month, tabs) {
  const d = store.data;
  const color = C.categoryColors(d, theme().mode);
  const cats = C.categoriesOf(d, 'Spesa');
  const scenario = C.principalScenario(d);
  const [now, before] = [C.totalsByMonthCategory(d, [month])[month], C.totalsByMonthCategory(d, [addMonths(month, -1)])[addMonths(month, -1)]];
  // media degli ultimi 6 mesi precedenti
  const prev6 = monthRange(addMonths(month, -6), addMonths(month, -1));
  const hist = C.totalsByMonthCategory(d, prev6);
  const rows = cats.map((c) => ({
    cat: c, val: now[c] || 0, prev: before[c] || 0,
    avg: sum(prev6, (m) => hist[m][c] || 0) / prev6.length,
    budget: C.budgetFor(d, c, month, scenario),
  })).filter((r) => r.val || r.prev || r.avg);
  const total = sum(rows, (r) => r.val);

  // sottocategorie della categoria più grande
  const movs = d.Movimenti.filter((m) => m.tipo === 'Spesa' && m.data.startsWith(month));

  root.innerHTML = `
  <div class="toolbar">${tabs}${monthPickerHTML(month)}</div>
  ${total ? `<section class="grid-2">
    <article class="card">
      <header class="card-head"><div><h2>Ripartizione di ${esc(monthLabel(month))}</h2><p class="muted">Spese registrate per categoria</p></div></header>
      <div class="chart-box donut-box"><canvas id="ch-donut" aria-label="Ripartizione spese per categoria"></canvas></div>
      ${legendHTML(rows.filter((r) => r.val).map((r) => ({ label: r.cat, color: color(r.cat) })))}
    </article>
    <article class="card">
      <header class="card-head"><div><h2>Dettaglio categorie</h2><p class="muted">Confronto con mese precedente e media 6 mesi</p></div></header>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Categoria</th><th class="num">Speso</th><th class="num">%</th><th class="num hide-sm">Mese prec.</th><th class="num">vs media</th></tr></thead>
        <tbody>${rows.sort((a, b) => b.val - a.val).map((r) => {
          const dAvg = r.avg ? (r.val - r.avg) / r.avg : null;
          return `<tr><td><span class="dot" style="--c:${color(r.cat)}"></span>${esc(r.cat)}</td>
            <td class="num"><strong>${money0(r.val)}</strong></td><td class="num">${pct(total ? r.val / total : 0)}</td>
            <td class="num hide-sm muted">${money0(r.prev)}</td>
            <td class="num ${dAvg === null ? '' : dAvg > 0.1 ? 'neg' : dAvg < -0.1 ? 'pos' : ''}">${dAvg === null ? '–' : `${dAvg > 0 ? '▲' : '▼'} ${pct(Math.abs(dAvg))}`}</td></tr>`;
        }).join('')}</tbody>
        <tfoot><tr><td>Totale</td><td class="num"><strong>${money0(total)}</strong></td><td></td><td class="num hide-sm muted">${money0(sum(rows, (r) => r.prev))}</td><td></td></tr></tfoot>
      </table></div>
    </article>
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Sottocategorie</h2><p class="muted">Per le categorie con sottocategorie impostate</p></div></header>
      ${subTable(movs, rows, color)}
    </article>
  </section>` : emptyState('Nessuna spesa in questo mese', 'Cambia mese o registra qualche movimento.')}`;

  bindMonthPicker(root, month, (m) => { location.hash = `#/analisi/mese/${m}`; });
  if (total) {
    const withVal = rows.filter((r) => r.val);
    donut(root.querySelector('#ch-donut'), {
      labels: withVal.map((r) => r.cat), data: withVal.map((r) => r.val), colors: withVal.map((r) => color(r.cat)),
      center: { label: 'Totale', value: money0(total) },
    });
  }
}

function subTable(movs, rows, color) {
  const blocks = rows.map((r) => {
    const sub = new Map();
    movs.filter((m) => m.categoria === r.cat).forEach((m) => sub.set(m.sottocategoria || '(senza sottocategoria)', (sub.get(m.sottocategoria || '(senza sottocategoria)') || 0) + Number(m.importo)));
    if (sub.size === 0 || (sub.size < 2 && sub.has('(senza sottocategoria)'))) return '';
    return `<div class="sub-block"><h4><span class="dot" style="--c:${color(r.cat)}"></span>${esc(r.cat)}</h4>
      <ul class="budget-list">${[...sub.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><div class="budget-row"><span>${esc(k)}</span><strong>${money(v)}</strong></div>
      <div class="bar"><span style="width:${(v / r.val * 100).toFixed(1)}%;background:${color(r.cat)}"></span></div></li>`).join('')}</ul></div>`;
  }).join('');
  return blocks ? `<div class="sub-grid">${blocks}</div>` : '<p class="muted">Nessuna sottocategoria usata in questo mese.</p>';
}

// ---------------------------------------------------------------------
function renderYear(root, period, tabs) {
  const d = store.data;
  const year = period.slice(0, 4);
  const color = C.categoryColors(d, theme().mode);
  const cats = C.categoriesOf(d, 'Spesa');
  const months = monthRange(`${year}-01`, `${year}-12`);
  const by = C.totalsByMonthCategory(d, months);
  const inc = C.totalsByMonthCategory(d, months, 'Entrata');
  const catTot = Object.fromEntries(cats.map((c) => [c, sum(months, (m) => by[m][c] || 0)]));
  const monthTot = Object.fromEntries(months.map((m) => [m, sum(Object.values(by[m]))]));
  const total = sum(Object.values(catTot));
  const totalInc = sum(months, (m) => sum(Object.values(inc[m])));
  const activeMonths = months.filter((m) => monthTot[m] > 0).length || 1;
  const max = Math.max(1, ...months.flatMap((m) => cats.map((c) => by[m][c] || 0)));

  root.innerHTML = `
  <div class="toolbar">${tabs}${monthPickerHTML(`${year}-01`, { year: true })}</div>
  <section class="kpis">
    <article class="kpi"><h3>Spese ${year}</h3><p class="kpi-value">${money0(total)}</p><p class="kpi-sub">media ${money0(total / activeMonths)} al mese</p></article>
    <article class="kpi"><h3>Entrate ${year}</h3><p class="kpi-value">${money0(totalInc)}</p><p class="kpi-sub">da movimenti registrati</p></article>
    <article class="kpi"><h3>Risparmiato</h3><p class="kpi-value">${money0(totalInc - total, { sign: true })}</p><p class="kpi-sub">${totalInc ? `${pct((totalInc - total) / totalInc)} delle entrate` : '–'}</p></article>
    <article class="kpi"><h3>Categoria principale</h3><p class="kpi-value small">${esc(Object.entries(catTot).sort((a, b) => b[1] - a[1])[0]?.[0] || '–')}</p>
      <p class="kpi-sub">${total ? pct(Math.max(...Object.values(catTot)) / total) + ' del totale' : ''}</p></article>
  </section>
  ${total ? `<section class="grid-2">
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Spese mese per mese</h2><p class="muted">Clicca una colonna per aprire il mese</p></div></header>
      ${legendHTML(cats.map((c) => ({ label: c, color: color(c) })))}
      <div class="chart-box tall"><canvas id="ch-year"></canvas></div>
    </article>
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Mappa di calore</h2><p class="muted">Più il blu è scuro, più hai speso in quella categoria quel mese</p></div></header>
      <div class="table-wrap"><table class="table heat">
        <thead><tr><th>Categoria</th>${months.map((m) => `<th class="num">${esc(monthLabel(m, true).split(' ')[0])}</th>`).join('')}<th class="num">Totale</th></tr></thead>
        <tbody>${cats.filter((c) => catTot[c]).map((c) => `<tr><td><span class="dot" style="--c:${color(c)}"></span>${esc(c)}</td>
          ${months.map((m) => { const v = by[m][c] || 0; return `<td class="num heat-cell ${v / max > 0.55 ? 'hot' : ''}" style="--h:${(v / max).toFixed(3)}" title="${esc(c)} · ${esc(monthLabel(m))}: ${money(v)}">${v ? Math.round(v).toLocaleString('it-IT', { useGrouping: 'always' }) : ''}</td>`; }).join('')}
          <td class="num"><strong>${money0(catTot[c])}</strong></td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Totale</td>${months.map((m) => `<td class="num">${monthTot[m] ? Math.round(monthTot[m]).toLocaleString('it-IT', { useGrouping: 'always' }) : ''}</td>`).join('')}<td class="num"><strong>${money0(total)}</strong></td></tr></tfoot>
      </table></div>
    </article>
  </section>` : emptyState(`Nessuna spesa nel ${year}`, 'Cambia anno con le frecce.')}`;

  bindMonthPicker(root, `${year}-01`, (m) => { location.hash = `#/analisi/anno/${m}`; }, { year: true });
  if (total) {
    stackedBars(root.querySelector('#ch-year'), {
      labels: months.map((m) => monthLabel(m, true).split(' ')[0]),
      series: cats.map((c) => ({ label: c, color: color(c), data: months.map((m) => by[m][c] || 0) })),
      onClick: (i) => { location.hash = `#/mese/${months[i]}`; },
    });
  }
}
