/**
 * app.js — Il punto di partenza. Fa tre cose:
 *   1. sceglie la sorgente dati (foglio o demo) e carica tutto
 *   2. legge l'indirizzo dopo il "#" (es. #/mese/2026-12) e mostra la pagina giusta
 *      → questo si chiama "router": ogni pagina ha il suo indirizzo, i tasti
 *        avanti/indietro del browser funzionano e puoi salvarla nei preferiti
 *   3. ridisegna la pagina quando i dati o il tema cambiano
 */
import { store } from './store.js';
import { destroyAll } from './charts.js';
import { applyTheme, watchTheme } from './theme.js';
import { editMovimento } from './forms.js';
import * as panoramica from './views/panoramica.js';
import * as mese from './views/mese.js';
import * as analisi from './views/analisi.js';
import * as conti from './views/conti.js';
import * as obiettivi from './views/obiettivi.js';
import * as previsioni from './views/previsioni.js';
import * as impostazioni from './views/impostazioni.js';
import * as importa from './views/importa.js';

const ROUTES = { panoramica, mese, analisi, conti, obiettivi, previsioni, importa, impostazioni };
const main = document.getElementById('view');
const titleEl = document.getElementById('page-title');
const banner = document.getElementById('banner');

function parseHash() {
  const [name, ...params] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { name: ROUTES[name] ? name : 'panoramica', params };
}

function render() {
  const { name, params } = parseHash();
  const view = ROUTES[name];
  document.querySelectorAll('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === name));
  document.body.dataset.route = name;
  titleEl.textContent = view.title;
  document.title = `${view.title} · Budget`;

  banner.hidden = !(store.isDemo || store.error);
  banner.className = `banner ${store.error ? 'banner-error' : ''}`;
  banner.innerHTML = store.error
    ? `<span>⚠ ${escapeText(store.error)}</span><button class="btn btn-small" data-retry>Riprova</button>`
    : '<span>Stai guardando <strong>dati dimostrativi</strong>. Collega il tuo Google Sheet da Impostazioni.</span><a class="btn btn-small" href="#/impostazioni">Collega</a>';
  banner.querySelector('[data-retry]')?.addEventListener('click', () => store.load());

  main.classList.toggle('is-loading', store.loading);
  if (store.loading && !store.data.Movimenti.length && !store.data.Conti.length) {
    main.innerHTML = '<div class="loading"><span class="spinner"></span>Carico i dati dal foglio…</div>';
    return;
  }
  destroyAll();
  try {
    view.render(main, params);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="empty"><p class="empty-title">Qualcosa non ha funzionato</p><p>${escapeText(e.message)}</p></div>`;
  }
}

function escapeText(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

// ridisegno "a lotti": più cambiamenti ravvicinati → un solo ridisegno
let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; render(); });
}

window.addEventListener('hashchange', () => { render(); main.scrollTo?.(0, 0); window.scrollTo(0, 0); });
store.subscribe(schedule);
watchTheme(schedule);
document.getElementById('fab').addEventListener('click', () => editMovimento());
document.getElementById('refresh').addEventListener('click', () => store.load());

applyTheme();
store.init();
store.load();
