/**
 * Importa — carica gli estratti conto (CSV/Excel), controlla e aggiungi i movimenti al foglio.
 *
 * Tre passaggi:
 *   1. Carica  → scegli i file, collega i conti della banca a quelli dell'app, opzioni
 *   2. Controlla → tabella con ogni movimento, la categoria proposta e il perché
 *   3. Fatto   → riepilogo
 * Tutta la logica sta in js/import/engine.js: qui c'è solo l'interfaccia.
 */
import { store } from '../store.js';
import * as C from '../calc.js';
import { readTable, loadSheetJS } from '../import/read.js';
import { detectProfile, genericRows, guessGeneric } from '../import/profiles.js';
import { processImport, toRecords, isActive, suggestRuleText, sortedRules } from '../import/engine.js';
import { editRegola } from '../forms.js';
import { toast, confirmDialog, emptyState } from '../ui.js';
import { esc, money, money0, dateLabel, sum } from '../utils.js';

export const title = 'Importa';

const LS_MAP = 'budgetapp.importMap';
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } };

const S = {
  step: 'carica',
  files: [],            // { name, table, det, generic, txs }
  accountMap: lsGet(LS_MAP) || {},
  options: { dal: '', aggregaInteressi: true, giroconti: true },
  dalTouched: false,
  overrides: {},
  rows: [],
  tab: 'importa',
  search: '',
  limit: 200,
  result: null,
  ruleSearch: '',
  saving: null,         // { done, tot } mentre salva nel foglio
};

const STATI = {
  ok: ['ok', 'Pronto'], manuale: ['ok', 'Pronto'], 'da-classificare': ['warn', 'Da classificare'],
  escluso: ['neutral', 'Escluso'], giroconto: ['neutral', 'Giroconto'], unito: ['neutral', 'Unito'],
  duplicato: ['neutral', 'Già presente'], 'fuori-periodo': ['neutral', 'Fuori periodo'], 'in-sospeso': ['neutral', 'In sospeso'],
};

export function render(root) {
  if (S.step === 'controlla') return renderReview(root);
  if (S.step === 'fatto') return renderDone(root);
  renderUpload(root);
}

// =====================================================================
// 1. CARICA
// =====================================================================
function renderUpload(root) {
  const d = store.data;
  const keys = [...new Set(S.files.flatMap((f) => (f.txs || []).map((t) => t.contoChiave)))];
  const conti = C.activeAccounts(d).map((c) => c.nome);
  keys.forEach((k) => { if (!(k in S.accountMap)) S.accountMap[k] = guessAccount(k, conti); });
  if (!S.dalTouched) S.options.dal = suggestDal(keys.map((k) => S.accountMap[k]).filter(Boolean));
  const totTx = sum(S.files, (f) => (f.txs || []).length);

  root.innerHTML = `
  ${outdatedWarning()}
  <section class="grid-2">
    <article class="card span-2-lg">
      <header class="card-head"><div><h2>1. Estratti conto</h2>
        <p class="muted">CSV o Excel scaricati dalla banca. Riconosco da solo Revolut e Intesa Sanpaolo; per le altre banche scegli tu le colonne. I file restano nel tuo browser.</p></div></header>
      <label class="dropzone" data-drop>
        <input type="file" accept=".csv,.txt,.xlsx,.xls" multiple data-file hidden>
        <strong>Trascina qui i file</strong> oppure <span class="link-like">sceglili dal computer</span>
      </label>
      ${S.files.length ? `<ul class="file-list">${S.files.map((f, i) => fileItem(f, i)).join('')}</ul>` : ''}
    </article>

    ${keys.length ? `<article class="card">
      <header class="card-head"><div><h2>2. Collega i conti</h2><p class="muted">A quale conto dell'app corrisponde ogni conto della banca. Lo ricordo per le prossime volte.</p></div></header>
      <div class="map-list">${keys.map((k) => `<label class="map-row"><span><strong>${esc(k)}</strong><small class="muted">${S.files.flatMap((f) => f.txs || []).filter((t) => t.contoChiave === k).length} movimenti</small></span>
        <select data-map="${esc(k)}"><option value="">— non importare —</option>${conti.map((c) => `<option ${S.accountMap[k] === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`).join('')}</div>
    </article>
    <article class="card">
      <header class="card-head"><div><h2>3. Opzioni</h2></div></header>
      <div class="form-grid compact">
        <div class="field full"><label for="o-dal">Importa i movimenti dal</label>
          <input id="o-dal" type="date" value="${esc(S.options.dal)}" data-opt="dal">
          <small>Proposta: una settimana prima dell'ultimo movimento già nel foglio per questi conti. I doppioni vengono comunque riconosciuti.</small></div>
        <label class="check full"><input type="checkbox" data-opt="aggregaInteressi" ${S.options.aggregaInteressi ? 'checked' : ''}> Somma gli interessi giornalieri in una riga al mese</label>
        <label class="check full"><input type="checkbox" data-opt="giroconti" ${S.options.giroconti ? 'checked' : ''}> Riconosci i giroconti tra i tuoi conti (stesso importo in uscita e in entrata entro 3 giorni)</label>
      </div>
      <div class="modal-actions"><span class="spacer"></span><button class="btn btn-primary" data-analyze ${totTx ? '' : 'disabled'}>Analizza ${totTx} movimenti →</button></div>
    </article>` : ''}

    <article class="card span-2-lg">
      <header class="card-head"><div><h2>Regole</h2>
        <p class="muted">Decidono categoria ed esclusioni. Si provano dall'alto: vince la prima che corrisponde. Le trovi anche nel foglio "Regole".</p></div>
        <input class="select-small" type="search" placeholder="Cerca…" value="${esc(S.ruleSearch)}" data-rule-search>
        <button class="btn btn-small" data-new-rule>+ Regola</button></header>
      ${rulesTable()}
    </article>
  </section>`;

  // eventi
  const input = root.querySelector('[data-file]');
  input.addEventListener('change', () => addFiles([...input.files], root));
  const drop = root.querySelector('[data-drop]');
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); addFiles([...e.dataTransfer.files], root); });
  root.querySelectorAll('[data-remove-file]').forEach((b) => b.addEventListener('click', () => { S.files.splice(Number(b.dataset.removeFile), 1); render(root); }));
  root.querySelectorAll('[data-generic]').forEach((sel) => sel.addEventListener('change', () => {
    const f = S.files[Number(sel.dataset.idx)];
    const v = sel.dataset.generic === 'contoChiave' ? sel.value : (sel.value === '' ? '' : Number(sel.value));
    f.generic[sel.dataset.generic] = v;
    if (sel.dataset.generic === 'header') Object.assign(f.generic, guessGeneric(f.table.slice(Number(sel.value))), { header: Number(sel.value) });
    buildGeneric(f); render(root);
  }));
  root.querySelectorAll('[data-map]').forEach((sel) => sel.addEventListener('change', () => {
    S.accountMap[sel.dataset.map] = sel.value; lsSet(LS_MAP, S.accountMap); S.dalTouched || render(root);
  }));
  root.querySelectorAll('[data-opt]').forEach((el) => el.addEventListener('change', () => {
    const k = el.dataset.opt;
    S.options[k] = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'dal') S.dalTouched = true;
  }));
  root.querySelector('[data-analyze]')?.addEventListener('click', () => { lsSet(LS_MAP, S.accountMap); S.overrides = {}; analyze(); S.step = 'controlla'; S.tab = 'importa'; render(root); });
  bindRules(root);
}

function fileItem(f, i) {
  if (f.error) return `<li class="file-item"><span class="pill pill-warn">!</span><div class="row-main"><strong>${esc(f.name)}</strong><small class="neg">${esc(f.error)}</small></div><button class="icon-btn" data-remove-file="${i}" aria-label="Rimuovi">✕</button></li>`;
  const head = f.det ? `<span class="tag">${esc(f.det.profile.nome)}</span>` : '<span class="tag">Formato da configurare</span>';
  const cols = !f.det ? genericForm(f, i) : '';
  return `<li class="file-item"><div class="row-main"><strong>${esc(f.name)}</strong> ${head}
    <small class="muted">${(f.txs || []).length} movimenti${f.txs?.length ? ` · dal ${dateLabel(minDate(f.txs))} al ${dateLabel(maxDate(f.txs))}` : ''}</small>${cols}</div>
    <button class="icon-btn" data-remove-file="${i}" aria-label="Rimuovi">✕</button></li>`;
}

/** Per i formati non riconosciuti: scegli quale colonna è la data, la descrizione, l'importo. */
function genericForm(f, i) {
  const g = f.generic;
  const header = f.table[g.header] || [];
  const opts = (sel, allowEmpty) => `${allowEmpty ? '<option value="">—</option>' : ''}${header.map((h, k) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(String(h || `Colonna ${k + 1}`))}</option>`).join('')}`;
  const field = (key, label, allowEmpty) => `<label>${label}<select data-generic="${key}" data-idx="${i}">${opts(g[key], allowEmpty)}</select></label>`;
  return `<div class="generic-form">
    <label>Riga intestazioni<select data-generic="header" data-idx="${i}">${f.table.slice(0, 30).map((r, k) => `<option value="${k}" ${g.header === k ? 'selected' : ''}>${k + 1}: ${esc(r.filter(Boolean).slice(0, 3).join(' · ').slice(0, 40))}</option>`).join('')}</select></label>
    ${field('data', 'Data')}${field('descrizione', 'Descrizione')}${field('importo', 'Importo (±)', true)}${field('uscite', 'oppure Uscite', true)}${field('entrate', 'e Entrate', true)}
    <label>Nome del conto<select data-generic="contoChiave" data-idx="${i}">${[f.name.replace(/\.[^.]+$/, ''), ...C.activeAccounts(store.data).map((c) => c.nome)].map((n) => `<option ${g.contoChiave === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
  </div>`;
}

async function addFiles(list, root) {
  if (!list.length) return;
  try { await loadSheetJS(); } catch (e) { toast(e.message, 'error'); return; }
  for (const file of list) {
    const f = { name: file.name };
    try {
      f.table = await readTable(file);
      f.det = detectProfile(f.table);
      if (f.det) f.txs = f.det.profile.rows(f.table, f.det.header);
      else { f.generic = { ...guessGeneric(f.table), contoChiave: file.name.replace(/\.[^.]+$/, '') }; buildGeneric(f); }
    } catch (e) { f.error = `File non leggibile: ${e.message}`; }
    S.files.push(f);
  }
  render(root);
}
function buildGeneric(f) {
  const g = f.generic;
  const m = { ...g };
  if (m.importo === '' || m.importo < 0) m.importo = undefined;
  try { f.txs = genericRows(f.table, m, g.contoChiave); } catch { f.txs = []; }
}

function guessAccount(key, conti) {
  const k = key.toLowerCase();
  const words = k.split(/\s+/).map((w) => w.slice(0, 5));
  let best = '', score = 0;
  conti.forEach((c) => {
    const n = c.toLowerCase();
    const hits = words.filter((w) => n.includes(w)).length;
    const s = hits * 10 - Math.abs(n.length - k.length) / 100; // a parità di parole, vince il nome più simile in lunghezza
    if (hits && s > score) { score = s; best = c; }
  });
  return best;
}
function suggestDal(conti) {
  const dates = store.data.Movimenti.filter((m) => conti.includes(m.conto) && m.data).map((m) => m.data).sort();
  if (!dates.length) return '';
  const d = new Date(dates.at(-1)); d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}
const minDate = (txs) => txs.map((t) => t.data).filter(Boolean).sort()[0];
const maxDate = (txs) => txs.map((t) => t.data).filter(Boolean).sort().at(-1);

function analyze() {
  const txs = S.files.flatMap((f) => f.txs || []);
  S.rows = processImport({ txs, accountMap: S.accountMap, data: store.data, options: S.options, overrides: S.overrides });
}

// =====================================================================
// 2. CONTROLLA
// =====================================================================
function renderReview(root) {
  const d = store.data;
  const rows = S.rows;
  const act = rows.filter(isActive);
  const groups = {
    importa: act,
    classifica: rows.filter((r) => r.stato === 'da-classificare'),
    esclusi: rows.filter((r) => ['escluso', 'giroconto', 'in-sospeso', 'fuori-periodo', 'unito'].includes(r.stato)),
    doppioni: rows.filter((r) => r.stato === 'duplicato'),
    tutti: rows,
  };
  const q = S.search.toLowerCase();
  const shown = groups[S.tab].filter((r) => !q || `${r.descrizione} ${r.descrizioneFinale} ${r.categoria} ${r.sottocategoria} ${r.motivo}`.toLowerCase().includes(q))
    .sort((a, b) => b.data.localeCompare(a.data));
  const spese = sum(act.filter((r) => r.tipo === 'Spesa'), (r) => -r.importo);
  const entrate = sum(act.filter((r) => r.tipo === 'Entrata'), (r) => r.importo);
  const catSpesa = C.categoriesOf(d, 'Spesa'), catEntrata = C.categoriesOf(d, 'Entrata');
  const allCats = [...catSpesa, ...catEntrata, ...new Set(rows.map((r) => r.categoria))];
  const catIdx = (c) => allCats.indexOf(c);
  const tab = (k, l) => `<button role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${l} <span class="count">${groups[k].length}</span></button>`;

  root.innerHTML = `
  ${outdatedWarning()}
  <section class="kpis">
    <article class="kpi"><h3>Da importare</h3><p class="kpi-value">${act.length}</p><p class="kpi-sub">spese ${money0(spese)} · entrate ${money0(entrate)}</p></article>
    <article class="kpi"><h3>Da classificare</h3><p class="kpi-value ${groups.classifica.length ? 'neg' : ''}">${groups.classifica.length}</p><p class="kpi-sub">nessuna regola: messi in "Altro"</p></article>
    <article class="kpi"><h3>Esclusi</h3><p class="kpi-value">${groups.esclusi.length}</p><p class="kpi-sub">giroconti, uniti, fuori periodo…</p></article>
    <article class="kpi"><h3>Già presenti</h3><p class="kpi-value">${groups.doppioni.length}</p><p class="kpi-sub">non verranno duplicati</p></article>
  </section>

  <article class="card">
    <div class="toolbar wrap">
      <div class="segmented" role="tablist">${tab('importa', 'Da importare')}${tab('classifica', 'Da classificare')}${tab('esclusi', 'Esclusi')}${tab('doppioni', 'Già presenti')}${tab('tutti', 'Tutti')}</div>
      <input class="select-small grow" type="search" placeholder="Cerca descrizione, categoria…" value="${esc(S.search)}" data-search>
    </div>
    <p class="muted small">La casella a sinistra include o esclude un movimento. Se cambi la categoria, la applico anche ai movimenti con la stessa descrizione ancora da classificare. "Regola" salva la scelta per le prossime importazioni.</p>
    ${shown.length ? `<div class="table-wrap"><table class="table import-table">
      <thead><tr><th></th><th>Data</th><th>Descrizione</th><th class="hide-sm">Conto</th><th class="num">Importo</th><th>Categoria</th><th class="hide-sm">Sottocategoria</th><th>Stato</th><th></th></tr></thead>
      <tbody>${shown.slice(0, S.limit).map((r) => {
        const [cls, lab] = STATI[r.stato] || STATI.escluso;
        const cats = r.tipo === 'Spesa' ? catSpesa : catEntrata;
        return `<tr data-id="${esc(r.id)}" class="${isActive(r) ? '' : 'inactive'}">
          <td><input type="checkbox" data-inc ${isActive(r) ? 'checked' : ''} aria-label="Includi"></td>
          <td>${esc(dateLabel(r.data))}</td>
          <td><input class="cell-input" data-f="descrizioneFinale" value="${esc(r.descrizioneFinale)}" title="${esc(r.descrizione)}">
            ${r.pianificata ? `<small class="muted">↳ voce pianificata: ${esc(r.pianificata)}</small>` : ''}${r.nota ? `<small class="muted">${esc(r.nota)}</small>` : ''}</td>
          <td class="hide-sm">${esc(r.conto || r.contoChiave)}</td>
          <td class="num ${r.importo > 0 ? 'pos' : ''}">${money(r.importo, { sign: true })}</td>
          <td><select class="cell-input" data-f="categoria">${cats.includes(r.categoria) ? '' : `<option selected>${esc(r.categoria)}</option>`}${cats.map((c) => `<option ${c === r.categoria ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></td>
          <td class="hide-sm"><input class="cell-input" data-f="sottocategoria" value="${esc(r.sottocategoria)}" list="subs-${catIdx(r.categoria)}"></td>
          <td><span class="pill pill-${cls}">${lab}</span><small class="muted block">${esc(r.motivo)}</small></td>
          <td><button class="btn btn-small btn-ghost" data-rule title="Crea una regola da questo movimento">Regola</button></td></tr>`;
      }).join('')}</tbody></table></div>
      ${[...new Set(rows.map((r) => r.categoria))].map((c) => `<datalist id="subs-${catIdx(c)}">${C.subcategoriesOf(d, c).map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`).join('')}
      ${shown.length > S.limit ? `<p class="center"><button class="btn" data-more>Mostra altri ${Math.min(200, shown.length - S.limit)} (di ${shown.length - S.limit})</button></p>` : ''}`
    : emptyState('Niente da mostrare', 'Nessun movimento in questa scheda.')}
  </article>

  <div class="sticky-actions">
    <button class="btn btn-ghost" data-back>← Cambia file o opzioni</button>
    <span class="spacer"></span>
    <span class="muted small hide-sm">${act.length} movimenti · ${groups.classifica.length} da classificare</span>
    <button class="btn btn-primary" data-confirm ${act.length && !store.scriptOutdated && !S.saving ? '' : 'disabled'}>${S.saving ? `Salvo nel foglio… ${S.saving.done}/${S.saving.tot}` : `Importa ${act.length} movimenti`}</button>
  </div>`;

  root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { S.tab = b.dataset.tab; S.limit = 200; render(root); }));
  root.querySelector('[data-search]').addEventListener('input', debounce((e) => { S.search = e.target.value; render(root); root.querySelector('[data-search]').focus(); }, 250));
  root.querySelector('[data-more]')?.addEventListener('click', () => { S.limit += 200; render(root); });
  root.querySelector('[data-back]').addEventListener('click', () => { S.step = 'carica'; render(root); });
  root.querySelector('[data-confirm]').addEventListener('click', () => confirmImport(root));

  const table = root.querySelector('.import-table');
  table?.addEventListener('change', (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const id = tr.dataset.id;
    const row = S.rows.find((r) => r.id === id);
    const o = (S.overrides[id] ||= { fields: {} });
    if (e.target.matches('[data-inc]')) o.include = e.target.checked;
    else {
      const f = e.target.dataset.f;
      o.fields[f] = e.target.value;
      if (f === 'categoria') {
        o.fields.sottocategoria = '';
        // stessa scelta per i movimenti uguali ancora da classificare
        const twins = S.rows.filter((r) => r !== row && r.stato === 'da-classificare' && r.tipo === row.tipo && suggestRuleText(r.descrizione) === suggestRuleText(row.descrizione));
        twins.forEach((t) => { (S.overrides[t.id] ||= { fields: {} }).fields.categoria = e.target.value; });
        if (twins.length) toast(`Categoria applicata anche ad altri ${twins.length} movimenti simili`);
      }
    }
    analyze(); render(root);
  });
  table?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rule]'); if (!b) return;
    const r = S.rows.find((x) => x.id === b.closest('tr').dataset.id);
    editRegola({ testo: suggestRuleText(r.descrizione), categoria: r.categoria, sottocategoria: r.sottocategoria, segno: r.tipo === 'Spesa' ? 'Uscita' : 'Entrata',
      descrizione: r.descrizioneFinale !== r.descrizione ? r.descrizioneFinale : '' }, { onSaved: () => { analyze(); render(root); } });
  });
}

async function confirmImport(root) {
  const recs = toRecords(S.rows);
  const unclassified = S.rows.filter((r) => r.stato === 'da-classificare').length;
  const ok = await confirmDialog(`Aggiungere ${recs.length} movimenti al foglio?${unclassified ? ` ${unclassified} sono ancora "da classificare" e finiranno in Altro / Altre entrate: potrai cambiarli anche dopo.` : ''}`, 'Importa', 'primary');
  if (!ok) return;
  S.saving = { done: 0, tot: recs.length };
  render(root);
  try {
    await store.createMany('Movimenti', recs, (done, tot) => {
      S.saving = { done, tot };
      const btn = document.querySelector('[data-confirm]'); // la pagina può essere stata ridisegnata nel frattempo
      if (btn) btn.textContent = `Salvo nel foglio… ${done}/${tot}`;
    });
    S.saving = null;
    S.result = { count: recs.length, spese: sum(recs.filter((r) => r.tipo === 'Spesa'), (r) => r.importo), entrate: sum(recs.filter((r) => r.tipo === 'Entrata'), (r) => r.importo),
      dal: recs.map((r) => r.data).sort()[0], al: recs.map((r) => r.data).sort().at(-1) };
    S.step = 'fatto'; S.files = []; S.rows = []; S.overrides = {}; S.dalTouched = false;
    render(root);
  } catch { S.saving = null; render(root); }
}

// =====================================================================
// 3. FATTO
// =====================================================================
function renderDone(root) {
  const r = S.result || { count: 0 };
  root.innerHTML = `<article class="card done-card">
    <p class="done-icon" aria-hidden="true">✓</p>
    <h2>${r.count} movimenti importati</h2>
    <p class="muted">${r.dal ? `Dal ${dateLabel(r.dal)} al ${dateLabel(r.al)} · ` : ''}spese ${money(r.spese || 0)} · entrate ${money(r.entrate || 0)}</p>
    <p class="muted small">Ricordati di aggiornare i saldi dei conti (sezione Conti) con quelli di oggi.</p>
    <div class="modal-actions center"><a class="btn" href="#/mese">Vai al mese</a><a class="btn" href="#/analisi">Analisi</a><button class="btn btn-primary" data-again>Importa altri file</button></div>
  </article>`;
  root.querySelector('[data-again]').addEventListener('click', () => { S.step = 'carica'; render(root); });
}

// =====================================================================
// REGOLE
// =====================================================================
function rulesTable() {
  if (store.scriptOutdated) return '<p class="muted">Le regole saranno disponibili dopo l\'aggiornamento dello script (vedi sopra).</p>';
  const q = S.ruleSearch.toLowerCase();
  const list = sortedRules(store.data.Regole).filter((r) => !q || `${r.testo} ${r.categoria} ${r.sottocategoria} ${r.note}`.toLowerCase().includes(q));
  if (!list.length) return emptyState('Nessuna regola', 'Crea la prima regola, oppure aggiungile direttamente dalla schermata di controllo.');
  return `<div class="table-wrap tall-table"><table class="table">
    <thead><tr><th class="num">#</th><th>Se contiene</th><th>Allora</th><th class="hide-sm">Solo</th></tr></thead>
    <tbody>${list.map((r) => `<tr class="clickable ${/^no$/i.test(r.attiva || '') ? 'inactive' : ''}" data-rule-id="${esc(r.id)}" tabindex="0">
      <td class="num muted">${esc(r.ordine)}</td><td><code>${esc(r.testo)}</code></td>
      <td>${/^escludi/i.test(r.azione || '') ? '<span class="tag">Escludi</span>' : `${esc(r.categoria)}${r.sottocategoria ? ` › ${esc(r.sottocategoria)}` : ''}${r.descrizione ? ` <small class="muted">("${esc(r.descrizione)}")</small>` : ''}`}</td>
      <td class="hide-sm muted">${[r.segno && (r.segno === 'Uscita' ? 'uscite' : 'entrate'), r.conto].filter(Boolean).map(esc).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`;
}
function bindRules(root) {
  const rerender = () => render(root);
  root.querySelector('[data-new-rule]')?.addEventListener('click', () => editRegola({}, { onSaved: rerender }));
  root.querySelector('[data-rule-search]')?.addEventListener('input', debounce((e) => { S.ruleSearch = e.target.value; render(root); root.querySelector('[data-rule-search]').focus(); }, 250));
  root.querySelectorAll('[data-rule-id]').forEach((tr) => {
    const open = () => editRegola(store.data.Regole.find((r) => r.id === tr.dataset.ruleId), { onSaved: rerender });
    tr.addEventListener('click', open);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
}

function outdatedWarning() {
  if (!store.scriptOutdated) return '';
  return `<p class="alert" role="alert"><strong>Lo script del tuo foglio va aggiornato</strong> per usare l'import (foglio Regole e salvataggio in blocco).
    Segui la guida <a href="https://github.com/stephj997/budget-app/blob/main/docs/IMPORT.md#aggiornare-lo-script" target="_blank" rel="noopener">docs/IMPORT.md</a>: bastano 3 minuti.</p>`;
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
