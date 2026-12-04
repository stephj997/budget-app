/**
 * Previsioni — come evolveranno liquidità e risparmi, scenario per scenario.
 *
 * Gli ingredienti sono tutti modificabili:
 *   • Scenari: nome, orizzonte, se includere le spese variabili (budget)
 *   • Voci pianificate: entrate/spese una tantum o ricorrenti, ognuna
 *     valida in "Tutti" gli scenari o solo in alcuni
 *   • Budget: il tetto mensile per categoria = stima delle spese variabili
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { lines, legendHTML, theme } from '../charts.js';
import { money, money0, monthLabel, dateLabel, esc, sum } from '../utils.js';
import { editPianificata, editScenario, editBudget } from '../forms.js';
import { emptyState } from '../ui.js';

export const title = 'Previsioni';
let selected = null;     // scenari selezionati
let horizon = 'auto';
let planFilter = '';
let focus = null;        // scenario mostrato nella tabella

export function render(root) {
  const d = store.data;
  const t = theme();
  const names = C.scenarioNames(d);
  if (!names.length) {
    root.innerHTML = emptyState('Nessuno scenario', 'Crea il primo scenario (es. "Base") per iniziare.', '<button class="btn btn-primary" data-new-sc>+ Scenario</button>');
    root.querySelector('[data-new-sc]').addEventListener('click', () => editScenario({ principale: 'Sì', nome: 'Base' }));
    return;
  }
  selected = (selected || [C.principalScenario(d)]).filter((n) => names.includes(n));
  if (!selected.length) selected = [names[0]];
  if (!focus || !selected.includes(focus)) focus = selected[0];

  const scOf = (n) => d.Scenari.find((s) => s.nome === n) || {};
  const colorOf = (n, i) => C.themed(scOf(n).colore || ['#257de0', '#f47230', '#00b894', '#f2a600'][i % 4], t.mode);
  const H = horizon === 'auto' ? Math.max(...selected.map((n) => Number(scOf(n).orizzonte) || 24)) : Number(horizon);
  const results = selected.map((n) => C.forecast(d, n, H));
  const fr = results[selected.indexOf(focus)];
  const labels = ['Oggi', ...fr.rows.map((r) => monthLabel(r.month, true))];
  const low = fr.rows.reduce((a, r) => (r.liquidita < a.liquidita ? r : a), fr.rows[0]);
  const end = fr.rows.at(-1);
  const avgNet = sum(fr.rows, (r) => r.netto) / fr.rows.length;
  const colLiq = C.themed('#257de0', t.mode), colRis = C.themed('#00b894', t.mode);

  const plans = d.Pianificate.filter((p) => !planFilter || C.inScenario(p.scenari, planFilter));

  root.innerHTML = `
  <div class="toolbar wrap">
    <div class="chips" role="group" aria-label="Scenari da confrontare">${names.map((n, i) => `
      <label class="chip" style="--c:${colorOf(n, i)}"><input type="checkbox" data-sc="${esc(n)}" ${selected.includes(n) ? 'checked' : ''}><span><span class="dot"></span>${esc(n)}</span></label>`).join('')}</div>
    <label class="inline-field">Orizzonte
      <select data-horizon>${[['auto', 'Da scenario'], ['6', '6 mesi'], ['12', '12 mesi'], ['24', '24 mesi'], ['36', '3 anni'], ['60', '5 anni'], ['120', '10 anni']]
        .map(([v, l]) => `<option value="${v}" ${String(horizon) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <span class="spacer"></span>
    <button class="btn" data-new-sc>+ Scenario</button>
    <button class="btn btn-primary" data-new-plan>+ Voce pianificata</button>
  </div>

  <section class="kpis">
    <article class="kpi"><h3>Oggi</h3><p class="kpi-value">${money0(fr.start.totale)}</p><p class="kpi-sub">liquidità + risparmi</p></article>
    <article class="kpi"><h3>Tra ${H} mesi · ${esc(focus)}</h3><p class="kpi-value">${money0(end.totale)}</p><p class="kpi-sub">${money0(end.totale - fr.start.totale, { sign: true })} rispetto a oggi</p></article>
    <article class="kpi"><h3>Liquidità minima</h3><p class="kpi-value ${low.liquidita < 0 ? 'neg' : ''}">${low.liquidita < 0 ? '<span aria-hidden="true">▲ </span>' : ''}${money0(low.liquidita)}</p><p class="kpi-sub">a fine ${esc(monthLabel(low.month))}</p></article>
    <article class="kpi"><h3>Risparmio medio</h3><p class="kpi-value">${money0(avgNet, { sign: true })}</p><p class="kpi-sub">al mese nello scenario</p></article>
  </section>
  ${results.some((r) => r.rows.some((x) => x.liquidita < 0)) ? `<p class="alert" role="alert"><strong>Attenzione:</strong> in ${results.filter((r) => r.rows.some((x) => x.liquidita < 0)).map((r) => esc(r.scenario)).join(', ')} la liquidità scende sotto zero. Valuta di spostare risparmi o rivedere le spese.</p>` : ''}

  <section class="grid-2">
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>${selected.length > 1 ? 'Confronto scenari · totale disponibile' : `Proiezione · ${esc(focus)}`}</h2>
        <p class="muted">Saldo a fine mese. ${scOf(focus).includiBudget === 'No' ? 'Spese variabili escluse.' : 'Include le spese variabili stimate dal budget.'}</p></div></header>
      ${selected.length > 1
        ? legendHTML(selected.map((n, i) => ({ label: n, color: colorOf(n, names.indexOf(n)) })), 'line')
        : legendHTML([{ label: 'Liquidità', color: colLiq }, { label: 'Risparmi', color: colRis }, { label: 'Totale', color: t.text2, dash: true }], 'line')}
      <div class="chart-box tall"><canvas id="ch-fc"></canvas></div>
    </article>

    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Mese per mese</h2><p class="muted">Clicca un mese per vedere le voci che lo compongono</p></div>
        ${selected.length > 1 ? `<select class="select-small" data-focus>${selected.map((n) => `<option ${n === focus ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}</header>
      <div class="table-wrap tall-table"><table class="table">
        <thead><tr><th>Mese</th><th class="num">Entrate</th><th class="num">Spese pianif.</th><th class="num hide-sm">Spese variabili</th><th class="num hide-sm">Interessi</th><th class="num">Netto</th><th class="num">Liquidità</th><th class="num">Risparmi</th></tr></thead>
        <tbody>${fr.rows.map((r, i) => `<tr class="clickable" data-row="${i}">
          <td>${esc(monthLabel(r.month, true))}</td><td class="num">${money0(r.entrate)}</td><td class="num">${money0(r.spese)}</td>
          <td class="num hide-sm">${money0(r.variabili)}</td><td class="num hide-sm">${r.interessi ? money0(r.interessi) : ''}</td>
          <td class="num ${r.netto < 0 ? 'neg' : 'pos'}">${money0(r.netto, { sign: true })}</td>
          <td class="num ${r.liquidita < 0 ? 'neg' : ''}">${money0(r.liquidita)}</td><td class="num">${money0(r.risparmio)}</td></tr>
          <tr class="detail" data-detail="${i}" hidden><td colspan="8">${r.eventi.length ? `<ul class="inline-list">${r.eventi.map((o) => `<li>${esc(o.plan.descrizione)} <strong class="${o.plan.tipo === 'Entrata' ? 'pos' : ''}">${o.plan.tipo === 'Entrata' ? '+' : '−'}${money(o.importo)}</strong></li>`).join('')}</ul>` : '<span class="muted">Nessuna voce pianificata</span>'}</td></tr>`).join('')}</tbody>
      </table></div>
    </article>

    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Voci pianificate</h2><p class="muted">Entrate e spese future, una tantum o ricorrenti. Ognuna vale in tutti gli scenari o solo in quelli scelti.</p></div>
        <select class="select-small" data-plan-filter aria-label="Filtra per scenario"><option value="">Tutte le voci</option>${names.map((n) => `<option ${n === planFilter ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></header>
      ${plans.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Voce</th><th class="num">Importo</th><th>Frequenza</th><th class="hide-sm">Periodo</th><th>Scenari</th></tr></thead>
        <tbody>${plans.sort((a, b) => (a.tipo === b.tipo ? b.importo - a.importo : a.tipo === 'Entrata' ? -1 : 1)).map((p) => `
          <tr class="clickable ${/^no$/i.test(p.attiva || '') ? 'inactive' : ''}" data-plan="${esc(p.id)}" tabindex="0">
            <td><span class="row-title">${esc(p.descrizione)}</span><br><span class="row-sub">${esc(p.tipo)} · ${esc(p.categoria)}${/^no$/i.test(p.attiva || '') ? ' · disattivata' : ''}</span></td>
            <td class="num ${p.tipo === 'Entrata' ? 'pos' : ''}">${p.tipo === 'Entrata' ? '+' : '−'}${money(p.importo)}</td>
            <td>${esc(p.frequenza)}${p.giorno && p.frequenza !== 'Una tantum' ? ` · il ${esc(p.giorno)}` : ''}</td>
            <td class="hide-sm">${p.frequenza === 'Una tantum' ? dateLabel(p.dataInizio) : `dal ${dateLabel(p.dataInizio)}${p.dataFine ? ` al ${dateLabel(p.dataFine)}` : ''}`}</td>
            <td>${C.inScenario(p.scenari, '\u0000') ? '<span class="tag">Tutti</span>' : String(p.scenari).split(/[;,]/).map((s) => `<span class="tag">${esc(s.trim())}</span>`).join(' ')}</td>
          </tr>`).join('')}</tbody></table></div>` : emptyState('Nessuna voce', 'Aggiungi lo stipendio e le spese ricorrenti.')}
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Scenari</h2><p class="muted">Clicca per modificare nome, orizzonte e opzioni</p></div><button class="btn btn-small" data-new-sc>+ Scenario</button></header>
      <ul class="list">${d.Scenari.map((s, i) => `<li class="row clickable" data-sc-edit="${esc(s.id)}" tabindex="0">
        <span class="dot" style="--c:${colorOf(s.nome, i)}"></span>
        <div class="row-main"><span class="row-title">${esc(s.nome)}${/^s[iì]$/i.test(s.principale) ? ' <span class="tag">principale</span>' : ''}</span>
        <span class="row-sub">${[s.descrizione, `${s.orizzonte || 24} mesi`, `budget ${/^no$/i.test(s.includiBudget || '') ? 'escluso' : 'incluso'}`].filter(Boolean).map(esc).join(' · ')}</span></div></li>`).join('')}</ul>
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Budget (spese variabili)</h2><p class="muted">Tetto mensile per categoria: nelle previsioni stima ciò che spendi oltre le voci pianificate</p></div><button class="btn btn-small" data-new-budget>+ Budget</button></header>
      ${d.Budget.length ? `<ul class="list">${d.Budget.map((b) => `<li class="row clickable" data-budget="${esc(b.id)}" tabindex="0">
        <div class="row-main"><span class="row-title">${esc(b.categoria)}</span><span class="row-sub">${b.dal ? `dal ${dateLabel(b.dal)}` : 'sempre'}${b.al ? ` al ${dateLabel(b.al)}` : ''} · ${esc(b.scenari || 'Tutti')}</span></div>
        <span class="amount">${money0(b.importo)}/mese</span></li>`).join('')}</ul>` : emptyState('Nessun budget', 'Senza budget le previsioni considerano solo le voci pianificate.')}
    </article>
  </section>`;

  // grafico
  if (selected.length > 1) {
    lines(root.querySelector('#ch-fc'), {
      labels: ['Oggi', ...results[0].rows.map((r) => monthLabel(r.month, true))],
      series: results.map((r) => ({ label: r.scenario, color: colorOf(r.scenario, names.indexOf(r.scenario)), data: [r.start.totale, ...r.rows.map((x) => x.totale)] })),
    });
  } else {
    lines(root.querySelector('#ch-fc'), {
      labels,
      series: [
        { label: 'Liquidità', color: colLiq, data: [fr.start.liquidita, ...fr.rows.map((r) => r.liquidita)] },
        { label: 'Risparmi', color: colRis, data: [fr.start.risparmio, ...fr.rows.map((r) => r.risparmio)] },
        { label: 'Totale', color: t.text2, dash: [5, 4], data: [fr.start.totale, ...fr.rows.map((r) => r.totale)] },
      ],
    });
  }

  // interazioni
  root.querySelectorAll('[data-sc]').forEach((cb) => cb.addEventListener('change', () => {
    selected = [...root.querySelectorAll('[data-sc]:checked')].map((x) => x.dataset.sc);
    if (!selected.length) selected = [cb.dataset.sc];
    render(root);
  }));
  root.querySelector('[data-horizon]').addEventListener('change', (e) => { horizon = e.target.value; render(root); });
  root.querySelector('[data-focus]')?.addEventListener('change', (e) => { focus = e.target.value; render(root); });
  root.querySelector('[data-plan-filter]').addEventListener('change', (e) => { planFilter = e.target.value; render(root); });
  root.querySelectorAll('[data-row]').forEach((tr) => tr.addEventListener('click', () => {
    const det = root.querySelector(`[data-detail="${tr.dataset.row}"]`); det.hidden = !det.hidden;
  }));
  root.querySelectorAll('[data-new-plan]').forEach((b) => b.addEventListener('click', () => editPianificata(planFilter ? { scenari: planFilter } : {})));
  root.querySelectorAll('[data-new-sc]').forEach((b) => b.addEventListener('click', () => editScenario()));
  root.querySelectorAll('[data-new-budget]').forEach((b) => b.addEventListener('click', () => editBudget()));
  const bindOpen = (sel, attr, fn) => root.querySelectorAll(sel).forEach((el) => {
    const open = () => fn(el.dataset[attr]);
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
  bindOpen('[data-plan]', 'plan', (id) => editPianificata(d.Pianificate.find((p) => p.id === id)));
  bindOpen('[data-sc-edit]', 'scEdit', (id) => editScenario(d.Scenari.find((s) => s.id === id)));
  bindOpen('[data-budget]', 'budget', (id) => editBudget(d.Budget.find((b) => b.id === id)));
}
