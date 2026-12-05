/**
 * Impostazioni — collegamento al Google Sheet, tema, categorie.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { theme } from '../charts.js';
import { RemoteBackend, getConnection, saveConnection, clearConnection } from '../api.js';
import { editCategoria } from '../forms.js';
import { toast, confirmDialog } from '../ui.js';
import { esc } from '../utils.js';
import { getThemePref, setThemePref } from '../theme.js';

export const title = 'Impostazioni';

export function render(root) {
  const conn = getConnection() || {};
  const d = store.data;
  const t = theme();
  const color = C.categoryColors(d, t.mode);
  const block = (tipo) => C.categoriesOf(d, tipo).map((cat) => {
    const row = d.Categorie.find((c) => c.categoria === cat && !c.sottocategoria && (c.tipo || 'Spesa') === tipo);
    const subs = d.Categorie.filter((c) => c.categoria === cat && c.sottocategoria);
    return `<li class="cat-item">
      <button class="row clickable cat-main" ${row ? `data-cat="${esc(row.id)}"` : ''}><span class="dot" style="--c:${color(cat, tipo)}"></span><span class="row-title">${esc(cat)}</span>${row ? '' : ' <span class="tag">solo nei movimenti</span>'}</button>
      ${subs.length ? `<div class="subs">${subs.map((s) => `<button class="tag clickable" data-cat="${esc(s.id)}">${esc(s.sottocategoria)}</button>`).join('')}</div>` : ''}
    </li>`;
  }).join('');

  root.innerHTML = `
  <section class="grid-2">
    <article class="card">
      <header class="card-head"><div><h2>Collegamento al Google Sheet</h2>
        <p class="muted">${store.isDemo ? 'Ora stai usando i <strong>dati dimostrativi</strong>.' : 'Collegato al tuo foglio ✓'}</p></div></header>
      <form class="form" data-conn>
        <div class="field full"><label for="c-url">URL dell'app web (Apps Script)</label>
          <input id="c-url" name="url" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(conn.url || '')}" autocomplete="off"></div>
        <div class="field full"><label for="c-token">Token segreto</label>
          <input id="c-token" name="token" type="password" placeholder="Lo trovi nel foglio: menu 💰 Budget App → Mostra il mio token" value="${esc(conn.token || '')}" autocomplete="off">
          <small>Viene salvato solo in questo browser. Ogni dispositivo va collegato una volta.</small></div>
        <div class="modal-actions">
          ${store.isDemo ? '' : '<button type="button" class="btn btn-danger-ghost" data-disconnect>Scollega</button>'}
          <span class="spacer"></span>
          <button type="submit" class="btn btn-primary">Prova e collega</button>
        </div>
      </form>
      <p class="muted small">Non hai ancora il foglio? Segui la guida <a href="https://github.com/stephj997/budget-app/blob/main/docs/SETUP.md" target="_blank" rel="noopener">docs/SETUP.md</a>.</p>
      ${store.isDemo ? '<button class="btn btn-ghost" data-reset-demo>Rigenera i dati dimostrativi</button>' : ''}
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Import estratti conto</h2><p class="muted">Carica i CSV/Excel della banca e gestisci le regole di categorizzazione.</p></div></header>
      <a class="btn" href="#/importa">Apri Importa →</a>
    </article>

    <article class="card">
      <header class="card-head"><div><h2>Aspetto</h2></div></header>
      <div class="segmented" role="radiogroup" aria-label="Tema">${[['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']]
        .map(([v, l]) => `<button data-theme-pref="${v}" aria-pressed="${getThemePref() === v}">${l}</button>`).join('')}</div>
      <p class="muted small">"Automatico" segue l'impostazione del telefono o del computer.</p>
    </article>

    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Categorie</h2><p class="muted">Clicca per rinominare o cambiare colore. Puoi modificarle anche direttamente nel foglio "Categorie".</p></div>
        <button class="btn btn-small" data-new-cat>+ Categoria</button></header>
      <div class="cat-cols">
        <div><h4>Spese</h4><ul class="cat-list">${block('Spesa')}</ul></div>
        <div><h4>Entrate</h4><ul class="cat-list">${block('Entrata')}</ul></div>
      </div>
    </article>
  </section>`;

  root.querySelector('[data-conn]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const url = String(f.get('url')).trim(), token = String(f.get('token')).trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) { toast('L\'URL deve iniziare con https://script.google.com/', 'error'); return; }
    const btn = e.target.querySelector('[type=submit]');
    btn.disabled = true; btn.textContent = 'Verifico…';
    try {
      const name = await new RemoteBackend({ url, token }).ping();
      saveConnection({ url, token });
      store.init();
      await store.load();
      toast(`Collegato a "${name}"`, 'ok');
    } catch (err) {
      toast(`Collegamento non riuscito: ${err.message}`, 'error');
    } finally { btn.disabled = false; btn.textContent = 'Prova e collega'; }
  });
  root.querySelector('[data-disconnect]')?.addEventListener('click', async () => {
    if (!await confirmDialog('Scollegare questo browser dal foglio? I dati restano nel foglio.', 'Scollega')) return;
    clearConnection(); store.init(); await store.load();
  });
  root.querySelector('[data-reset-demo]')?.addEventListener('click', async () => { store.backend.reset(); await store.load(); toast('Dati dimostrativi rigenerati'); });
  root.querySelectorAll('[data-theme-pref]').forEach((b) => b.addEventListener('click', () => { setThemePref(b.dataset.themePref); render(root); }));
  root.querySelector('[data-new-cat]').addEventListener('click', () => editCategoria());
  root.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => editCategoria(d.Categorie.find((c) => c.id === b.dataset.cat))));
}
