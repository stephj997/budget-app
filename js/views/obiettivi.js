/**
 * Obiettivi — traguardi di risparmio impostati a mano (es. fondo emergenza, viaggio).
 * Sono indipendenti dai conti: aggiorni tu quanto hai messo da parte.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { theme } from '../charts.js';
import { money0, dateLabel, esc, pct } from '../utils.js';
import { editObiettivo, addToGoal } from '../forms.js';
import { emptyState } from '../ui.js';

export const title = 'Obiettivi';

export function render(root) {
  const d = store.data;
  const t = theme();
  const goals = d.Obiettivi;
  root.innerHTML = `
  <div class="toolbar"><p class="muted">Obiettivi di risparmio gestiti a mano: indipendenti dai saldi dei conti.</p><span class="spacer"></span>
    <button class="btn btn-primary" data-new>+ Obiettivo</button></div>
  ${goals.length ? `<section class="goals">${goals.map((g) => {
    const p = C.goalProgress(g);
    const c = C.themed(g.colore || '#257de0', t.mode);
    return `<article class="card goal" style="--c:${c}">
      <header class="card-head"><div><h2>${esc(g.nome)}</h2>${g.note ? `<p class="muted">${esc(g.note)}</p>` : ''}</div>
        <button class="icon-btn" data-edit="${esc(g.id)}" aria-label="Modifica">✎</button></header>
      <div class="ring" style="--p:${(p.ratio * 100).toFixed(1)}"><div><strong>${pct(p.ratio)}</strong><small>completato</small></div></div>
      <dl class="goal-facts">
        <div><dt>Messi da parte</dt><dd>${money0(p.saved)}</dd></div>
        <div><dt>Obiettivo</dt><dd>${money0(p.target)}</dd></div>
        <div><dt>Mancano</dt><dd>${money0(p.missing)}</dd></div>
        ${g.dataObiettivo ? `<div><dt>Entro il</dt><dd>${dateLabel(g.dataObiettivo)}</dd></div>
        <div class="full"><dt>Servono al mese</dt><dd>${p.missing ? `${money0(p.perMonth)} per ${p.monthsLeft} mesi` : 'Obiettivo raggiunto 🎉'}</dd></div>` : ''}
      </dl>
      <button class="btn" data-add="${esc(g.id)}">+ Aggiungi importo</button>
    </article>`;
  }).join('')}</section>` : emptyState('Nessun obiettivo', 'Crea un obiettivo (es. "Fondo emergenza 10.000 €") e aggiorna quanto hai messo da parte.')}`;

  root.querySelector('[data-new]').addEventListener('click', () => editObiettivo());
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editObiettivo(goals.find((g) => g.id === b.dataset.edit))));
  root.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => addToGoal(goals.find((g) => g.id === b.dataset.add))));
}
