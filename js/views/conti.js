/**
 * Conti — liquidità e risparmi: saldo attuale di ogni conto e andamento nel tempo.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { lines, legendHTML, theme } from '../charts.js';
import { money, money0, thisMonth, addMonths, monthLabel, monthRange, dateLabel, dateShort, esc } from '../utils.js';
import { editConto, editSaldo } from '../forms.js';
import { emptyState } from '../ui.js';

export const title = 'Conti';
let span = 12;

export function render(root) {
  const d = store.data;
  const t = theme();
  const bal = C.currentBalances(d);
  const tot = C.totalsByType(bal);
  const months = monthRange(addMonths(thisMonth(), -(span - 1)), thisMonth());
  const hist = C.balanceHistory(d, months).filter((h) => h.known);
  const colLiq = C.themed('#257de0', t.mode), colRis = C.themed('#00b894', t.mode), colTot = t.text2;
  const snaps = [...d.Saldi].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 12);
  const card = (b) => `
    <article class="account" style="--c:${C.themed(b.colore || '#257de0', t.mode)}">
      <div class="account-top"><span class="account-name">${esc(b.nome)}</span><span class="tag">${esc(b.tipo)}</span></div>
      <p class="account-value">${b.saldo === null ? '<span class="muted">nessun saldo</span>' : money(b.saldo)}</p>
      <p class="account-sub">${b.rilevato ? `Rilevato il ${dateShort(b.rilevato)} ${b.variazione ? `· ${money0(b.variazione, { sign: true })} da movimenti` : ''}` : 'Inserisci il saldo attuale'}${b.rendimento ? ` · ${String(b.rendimento).replace('.', ',')}% annuo` : ''}</p>
      <div class="account-actions"><button class="btn btn-small" data-saldo="${esc(b.nome)}">Aggiorna saldo</button>
      <button class="btn btn-small btn-ghost" data-conto="${esc(b.id)}">Modifica</button></div>
    </article>`;

  root.innerHTML = `
  <section class="kpis kpis-3">
    <article class="kpi"><h3>Liquidità</h3><p class="kpi-value">${money0(tot.liquidita)}</p><p class="kpi-sub">conti correnti, carte, contanti</p></article>
    <article class="kpi"><h3>Risparmi</h3><p class="kpi-value">${money0(tot.risparmio)}</p><p class="kpi-sub">conti deposito e risparmio</p></article>
    <article class="kpi"><h3>Totale</h3><p class="kpi-value">${money0(tot.liquidita + tot.risparmio)}</p><p class="kpi-sub">${bal.length} conti attivi</p></article>
  </section>

  <div class="toolbar"><h2 class="section-title">I tuoi conti</h2><span class="spacer"></span><button class="btn btn-primary" data-new-conto>+ Conto</button></div>
  ${bal.length ? `<section class="accounts">${bal.map(card).join('')}</section>`
    : emptyState('Nessun conto', 'Aggiungi i tuoi conti (es. Intesa, Revolut, conto deposito) e il loro saldo attuale.', '<button class="btn btn-primary" data-new-conto>+ Aggiungi conto</button>')}

  <section class="grid-2">
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Andamento nel tempo</h2><p class="muted">Saldo a fine mese: ultimo saldo rilevato + movimenti successivi</p></div>
        <div class="segmented small">${[12, 24, 36].map((n) => `<button data-span="${n}" aria-pressed="${span === n}">${n} mesi</button>`).join('')}</div></header>
      ${legendHTML([{ label: 'Liquidità', color: colLiq }, { label: 'Risparmi', color: colRis }, { label: 'Totale', color: colTot, dash: true }], 'line')}
      <div class="chart-box tall">${hist.length ? '<canvas id="ch-bal"></canvas>' : emptyState('Ancora nessuno storico', 'Lo storico si costruisce aggiornando i saldi nel tempo.')}</div>
    </article>
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Saldi rilevati</h2><p class="muted">Ultimi 12 inserimenti · consiglio: aggiorna i saldi una volta al mese</p></div></header>
      ${snaps.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Data</th><th>Conto</th><th class="num">Saldo</th><th class="hide-sm">Note</th><th></th></tr></thead>
        <tbody>${snaps.map((s) => `<tr><td>${dateLabel(s.data)}</td><td>${esc(s.conto)}</td><td class="num">${money(s.saldo)}</td><td class="hide-sm muted">${esc(s.note || '')}</td>
        <td class="num"><button class="btn btn-small btn-ghost" data-snap="${esc(s.id)}">Modifica</button></td></tr>`).join('')}</tbody></table></div>`
      : emptyState('Nessun saldo rilevato', 'Usa "Aggiorna saldo" su un conto.')}
    </article>
  </section>`;

  if (hist.length) {
    lines(root.querySelector('#ch-bal'), {
      labels: hist.map((h) => monthLabel(h.month, true)),
      series: [
        { label: 'Liquidità', color: colLiq, data: hist.map((h) => h.liquidita) },
        { label: 'Risparmi', color: colRis, data: hist.map((h) => h.risparmio) },
        { label: 'Totale', color: colTot, data: hist.map((h) => h.liquidita + h.risparmio), dash: [5, 4] },
      ],
    });
  }
  root.querySelectorAll('[data-new-conto]').forEach((b) => b.addEventListener('click', () => editConto()));
  root.querySelectorAll('[data-conto]').forEach((b) => b.addEventListener('click', () => editConto(d.Conti.find((c) => c.id === b.dataset.conto))));
  root.querySelectorAll('[data-saldo]').forEach((b) => b.addEventListener('click', () => {
    const cur = bal.find((x) => x.nome === b.dataset.saldo);
    editSaldo({ conto: b.dataset.saldo, saldo: cur?.saldo != null ? Math.round(cur.saldo * 100) / 100 : '' });
  }));
  root.querySelectorAll('[data-snap]').forEach((b) => b.addEventListener('click', () => editSaldo(d.Saldi.find((s) => s.id === b.dataset.snap))));
  root.querySelectorAll('[data-span]').forEach((b) => b.addEventListener('click', () => { span = Number(b.dataset.span); render(root); }));
}
