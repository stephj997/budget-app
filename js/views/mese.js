/**
 * Mese — spese previste vs pagate, budget per categoria, movimenti del mese.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { theme } from '../charts.js';
import { money, money0, thisMonth, dateShort, esc, sum, pct } from '../utils.js';
import { editMovimento, payOccurrence, editPianificata, editBudget } from '../forms.js';
import { monthPickerHTML, bindMonthPicker, statusPill, progressBar, emptyState } from '../ui.js';

export const title = 'Mese';
let filterCat = '';

export function render(root, params) {
  const month = /^\d{4}-\d{2}$/.test(params[0] || '') ? params[0] : thisMonth();
  const d = store.data;
  const scenario = C.principalScenario(d);
  const color = C.categoryColors(d, theme().mode);
  const sched = C.monthSchedule(d, month, scenario);
  const spSched = sched.filter((o) => o.plan.tipo === 'Spesa');
  const inSched = sched.filter((o) => o.plan.tipo === 'Entrata');
  const { spese, entrate, movs } = C.monthTotals(d, month);
  const cats = C.categoriesOf(d, 'Spesa');
  const budgets = cats.map((c) => ({
    cat: c, budget: C.budgetFor(d, c, month, scenario),
    speso: sum(movs.filter((m) => m.tipo === 'Spesa' && m.categoria === c), (m) => m.importo),
    previsto: sum(spSched.filter((o) => o.plan.categoria === c && o.status !== 'pagato'), (o) => o.importo),
  })).filter((b) => b.budget !== null || b.speso > 0);
  const budgetTot = sum(budgets, (b) => b.budget || 0);
  const daPagare = sum(spSched.filter((o) => o.status !== 'pagato'), (o) => o.importo);
  const paidCount = spSched.filter((o) => o.status === 'pagato').length;
  const list = movs.filter((m) => !filterCat || m.categoria === filterCat).sort((a, b) => b.data.localeCompare(a.data));

  root.innerHTML = `
  <div class="toolbar">${monthPickerHTML(month)}<span class="spacer"></span>
    <button class="btn btn-primary" data-new>+ Movimento</button></div>

  <section class="kpis">
    <article class="kpi"><h3>Speso</h3><p class="kpi-value">${money0(spese)}</p>
      <p class="kpi-sub">${budgetTot ? `su ${money0(budgetTot)} di budget (${pct(spese / budgetTot)})` : 'nessun budget impostato'}</p></article>
    <article class="kpi"><h3>Scadenze pagate</h3><p class="kpi-value">${paidCount} / ${spSched.length}</p>
      <p class="kpi-sub">da pagare ${money0(daPagare)}</p></article>
    <article class="kpi"><h3>Entrate</h3><p class="kpi-value">${money0(entrate)}</p>
      <p class="kpi-sub">previste ${money0(sum(inSched, (o) => o.importo))}</p></article>
    <article class="kpi"><h3>Saldo del mese</h3><p class="kpi-value">${money0(entrate - spese, { sign: true })}</p>
      <p class="kpi-sub">entrate − spese registrate</p></article>
  </section>

  <section class="grid-2">
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Spese ed entrate previste</h2>
        <p class="muted">Dalle voci pianificate dello scenario ${esc(scenario)}. "Segna pagato" crea il movimento già compilato.</p></div>
        <button class="btn btn-small" data-new-plan>+ Voce</button></header>
      ${sched.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Data</th><th>Voce</th><th class="hide-sm">Categoria</th><th class="num">Previsto</th><th class="num">Pagato</th><th class="num hide-sm">Scostamento</th><th>Stato</th><th></th></tr></thead>
        <tbody>${sched.map((o, i) => `<tr>
          <td>${dateShort(o.date)}</td>
          <td><button class="link" data-plan="${esc(o.plan.id)}">${esc(o.plan.descrizione)}</button>${o.plan.tipo === 'Entrata' ? ' <span class="tag">entrata</span>' : ''}</td>
          <td class="hide-sm"><span class="dot" style="--c:${color(o.plan.categoria, o.plan.tipo)}"></span>${esc(o.plan.categoria)}</td>
          <td class="num">${money(o.importo)}</td>
          <td class="num">${o.paid.length ? money(o.paidAmount) : '–'}</td>
          <td class="num hide-sm ${o.delta > 0.005 ? (o.plan.tipo === 'Spesa' ? 'neg' : 'pos') : o.delta < -0.005 ? (o.plan.tipo === 'Spesa' ? 'pos' : 'neg') : ''}">${o.paid.length ? money(o.delta, { sign: true }) : ''}</td>
          <td>${statusPill(o.status)}</td>
          <td class="num">${o.paid.length ? `<button class="btn btn-small btn-ghost" data-edit-mov="${esc(o.paid[0].id)}">Apri</button>` : `<button class="btn btn-small" data-pay="${i}">Segna pagato</button>`}</td>
        </tr>`).join('')}</tbody></table></div>`
      : emptyState('Nessuna voce prevista in questo mese', 'Aggiungi affitto, bollette, abbonamenti o lo stipendio come voci pianificate.', '<button class="btn" data-new-plan>+ Voce pianificata</button>')}
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Budget per categoria</h2><p class="muted">Speso nel mese rispetto al tetto</p></div>
        <button class="btn btn-small" data-new-budget>+ Budget</button></header>
      ${budgets.length ? `<ul class="budget-list">${budgets.map((b) => {
        const over = b.budget !== null && b.speso > b.budget;
        return `<li>
          <div class="budget-row"><span><span class="dot" style="--c:${color(b.cat)}"></span>${esc(b.cat)}</span>
          <span class="budget-num">${over ? '<span class="over-icon" aria-label="Sforato">▲</span> ' : ''}<strong>${money0(b.speso)}</strong>${b.budget !== null ? ` / ${money0(b.budget)}` : ''}</span></div>
          ${b.budget !== null ? progressBar(b.budget ? b.speso / b.budget : 1, { over }) : ''}
          ${b.previsto ? `<small class="muted">+ ${money0(b.previsto)} ancora previsti</small>` : ''}
        </li>`;
      }).join('')}</ul>` : emptyState('Nessun budget', 'Imposta un tetto mensile per categoria per vedere quanto ti resta.')}
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Movimenti del mese</h2><p class="muted">${movs.length} movimenti</p></div>
        <select class="select-small" data-filter aria-label="Filtra per categoria"><option value="">Tutte le categorie</option>
          ${[...new Set(movs.map((m) => m.categoria))].map((c) => `<option ${c === filterCat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></header>
      ${list.length ? `<ul class="list scroll">${list.map((m) => `
        <li class="row clickable" data-edit-mov="${esc(m.id)}" tabindex="0">
          <span class="dot" style="--c:${color(m.categoria, m.tipo)}"></span>
          <div class="row-main"><span class="row-title">${esc(m.descrizione)}</span>
          <span class="row-sub">${dateShort(m.data)} · ${esc(m.categoria)}${m.sottocategoria ? ` › ${esc(m.sottocategoria)}` : ''}${m.conto ? ` · ${esc(m.conto)}` : ''}</span></div>
          <span class="amount ${m.tipo === 'Entrata' ? 'pos' : ''}">${m.tipo === 'Entrata' ? '+' : '−'}${money(m.importo)}</span>
        </li>`).join('')}</ul>` : emptyState('Nessun movimento', 'Non ci sono movimenti registrati in questo mese.')}
    </article>
  </section>`;

  bindMonthPicker(root, month, (m) => { location.hash = `#/mese/${m}`; });
  root.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => editMovimento(month === thisMonth() ? {} : { data: `${month}-01` })));
  root.querySelectorAll('[data-new-plan]').forEach((b) => b.addEventListener('click', () => editPianificata()));
  root.querySelectorAll('[data-new-budget]').forEach((b) => b.addEventListener('click', () => editBudget()));
  root.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', () => payOccurrence(sched[Number(b.dataset.pay)])));
  root.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => editPianificata(d.Pianificate.find((p) => p.id === b.dataset.plan))));
  root.querySelectorAll('[data-edit-mov]').forEach((b) => {
    const open = () => editMovimento(d.Movimenti.find((m) => m.id === b.dataset.editMov));
    b.addEventListener('click', open);
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
  root.querySelector('[data-filter]')?.addEventListener('change', (e) => { filterCat = e.target.value; render(root, [month]); });
}
