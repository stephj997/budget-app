/**
 * ui.js — Mattoncini dell'interfaccia: finestre di modifica, avvisi, selettore mese.
 *
 * La finestra di modifica è "generica": le passi una lista di campi
 * (testo, numero, data, menu...) e lei costruisce il modulo da sola.
 * Così lo stesso codice serve per movimenti, conti, scenari, obiettivi...
 */
import { esc, monthLabel, addMonths } from './utils.js';

// ---------------------------------------------------------------------
// Avvisi brevi in basso ("toast")
// ---------------------------------------------------------------------
export function toast(msg, kind = 'info') {
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.setAttribute('role', 'status');
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

// ---------------------------------------------------------------------
// Finestra di conferma
// ---------------------------------------------------------------------
export function confirmDialog(message, okLabel = 'Elimina', kind = 'danger') {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal modal-small';
    dlg.innerHTML = `<form method="dialog"><p class="confirm-msg"></p>
      <div class="modal-actions"><button value="no" class="btn btn-ghost">Annulla</button>
      <button value="yes" class="btn btn-${kind === 'danger' ? 'danger' : 'primary'}">${esc(okLabel)}</button></div></form>`;
    dlg.querySelector('.confirm-msg').textContent = message;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'yes'); dlg.remove(); });
    dlg.showModal();
  });
}

// ---------------------------------------------------------------------
// Modulo generico
// fields: [{ key, label, type, options, suggest, required, help, show, step, placeholder, full }]
//   type: text | number | date | select | multi | textarea | color | yesno
// ---------------------------------------------------------------------
export function openForm({ title, fields, record = {}, onSubmit, onDelete, submitLabel = 'Salva' }) {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal';
  const values = { ...record };

  const optionsOf = (f) => (typeof f.options === 'function' ? f.options(values) : f.options) || [];

  function fieldHTML(f) {
    const id = `f-${f.key}`;
    const v = values[f.key] ?? '';
    const req = f.required ? 'required' : '';
    let input;
    switch (f.type) {
      case 'select':
        input = `<select id="${id}" name="${f.key}" ${req}>${f.required ? '' : '<option value=""></option>'}${optionsOf(f).map((o) => {
          const [val, lab] = Array.isArray(o) ? o : [o, o];
          return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`;
        }).join('')}</select>`;
        break;
      case 'yesno':
        input = `<label class="switch"><input type="checkbox" id="${id}" name="${f.key}" ${/^s[iì]$/i.test(v) || v === true ? 'checked' : ''}><span></span></label>`;
        break;
      case 'multi': {
        const sel = String(v || 'Tutti').split(/[;,]/).map((s) => s.trim()).filter(Boolean);
        const all = sel.length === 0 || sel.some((s) => /^tutti$/i.test(s));
        input = `<div class="chips" id="${id}">
          <label class="chip"><input type="checkbox" value="Tutti" ${all ? 'checked' : ''}><span>Tutti</span></label>
          ${optionsOf(f).map((o) => `<label class="chip"><input type="checkbox" value="${esc(o)}" ${!all && sel.includes(o) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}
        </div>`;
        break;
      }
      case 'textarea':
        input = `<textarea id="${id}" name="${f.key}" rows="2" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
        break;
      case 'color':
        input = `<div class="color-row"><input type="color" id="${id}" name="${f.key}" value="${esc(v || '#257de0')}">
          ${(f.swatches || []).map((c) => `<button type="button" class="swatch" data-color="${c}" style="--c:${c}" aria-label="Colore ${c}"></button>`).join('')}</div>`;
        break;
      default: {
        const list = f.suggest ? `list="${id}-list"` : '';
        input = `<input id="${id}" name="${f.key}" type="${f.type || 'text'}" value="${esc(v)}" ${req} ${list}
          ${f.type === 'number' ? `step="${f.step || 'any'}" inputmode="decimal"` : ''} placeholder="${esc(f.placeholder || '')}">
          ${f.suggest ? `<datalist id="${id}-list">${f.suggest(values).map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`;
      }
    }
    const hidden = f.show && !f.show(values) ? 'hidden' : '';
    return `<div class="field ${f.full ? 'full' : ''}" data-key="${f.key}" ${hidden}>
      <label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>${input}
      ${f.help ? `<small>${esc(f.help)}</small>` : ''}</div>`;
  }

  dlg.innerHTML = `<form class="form" novalidate>
    <header class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Chiudi">✕</button></header>
    <div class="form-grid">${fields.map(fieldHTML).join('')}</div>
    <p class="form-error" hidden></p>
    <footer class="modal-actions">
      ${onDelete ? '<button type="button" class="btn btn-danger-ghost" data-delete>Elimina</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>Annulla</button>
      <button type="submit" class="btn btn-primary">${esc(submitLabel)}</button>
    </footer></form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form');

  function read() {
    fields.forEach((f) => {
      const el = form.querySelector(`#f-${f.key}`);
      if (!el) return;
      if (f.type === 'yesno') values[f.key] = el.checked ? 'Sì' : 'No';
      else if (f.type === 'multi') {
        const checked = [...el.querySelectorAll('input:checked')].map((i) => i.value);
        values[f.key] = checked.includes('Tutti') || !checked.length ? 'Tutti' : checked.join('; ');
      } else if (f.type === 'number') values[f.key] = el.value === '' ? '' : Number(String(el.value).replace(',', '.'));
      else values[f.key] = el.value.trim();
    });
  }

  // quando cambia un campo, aggiorna visibilità e menu che dipendono dagli altri
  form.addEventListener('change', (e) => {
    if (e.target.closest('.chips') && e.target.value === 'Tutti' && e.target.checked) {
      e.target.closest('.chips').querySelectorAll('input').forEach((i) => { if (i !== e.target) i.checked = false; });
    } else if (e.target.closest('.chips') && e.target.checked) {
      const t = e.target.closest('.chips').querySelector('input[value="Tutti"]'); if (t) t.checked = false;
    }
    read();
    fields.forEach((f) => {
      const box = form.querySelector(`.field[data-key="${f.key}"]`);
      if (f.show) box.hidden = !f.show(values);
      if (f.suggest) {
        const dl = form.querySelector(`#f-${f.key}-list`);
        dl.innerHTML = f.suggest(values).map((o) => `<option value="${esc(o)}">`).join('');
      }
      if (f.type === 'select' && typeof f.options === 'function' && f.dependsOn && e.target.name === f.dependsOn) {
        box.outerHTML = fieldHTML(f);
      }
    });
  });
  form.addEventListener('click', (e) => {
    const sw = e.target.closest('.swatch');
    if (sw) { sw.parentElement.querySelector('input[type=color]').value = sw.dataset.color; }
    if (e.target.closest('[data-close]')) dlg.close();
  });
  form.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (await confirmDialog('Vuoi eliminare questa voce? L\'operazione si riflette anche sul foglio.')) {
      dlg.close();
      try { await onDelete(record); toast('Eliminato'); } catch { /* errore già mostrato */ }
    }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    read();
    const missing = fields.filter((f) => f.required && (!f.show || f.show(values)) && (values[f.key] === '' || values[f.key] === undefined));
    const err = form.querySelector('.form-error');
    if (missing.length) {
      err.textContent = `Compila: ${missing.map((f) => f.label).join(', ')}`;
      err.hidden = false;
      return;
    }
    dlg.close();
    try { await onSubmit(values); toast('Salvato', 'ok'); } catch { /* errore già mostrato */ }
  });
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
  form.querySelector('input:not([type=checkbox]),select')?.focus();
}

// ---------------------------------------------------------------------
// Selettore del mese: ‹ dicembre 2026 ›
// ---------------------------------------------------------------------
export function monthPickerHTML(month, { year = false } = {}) {
  const label = year ? month.slice(0, 4) : monthLabel(month);
  return `<div class="month-picker" role="group" aria-label="Periodo">
    <button class="icon-btn" data-step="-1" aria-label="Precedente">‹</button>
    <span class="month-label">${esc(label)}</span>
    <button class="icon-btn" data-step="1" aria-label="Successivo">›</button></div>`;
}
export function bindMonthPicker(root, month, onChange, { year = false } = {}) {
  root.querySelectorAll('.month-picker [data-step]').forEach((b) => b.addEventListener('click', () => {
    onChange(addMonths(month, Number(b.dataset.step) * (year ? 12 : 1)));
  }));
}

// ---------------------------------------------------------------------
// Pezzi ricorrenti
// ---------------------------------------------------------------------
export function emptyState(title, text, actionHTML = '') {
  return `<div class="empty"><p class="empty-title">${esc(title)}</p><p>${esc(text)}</p>${actionHTML}</div>`;
}

export function progressBar(ratio, { over = false } = {}) {
  const w = Math.max(0, Math.min(1, ratio)) * 100;
  return `<div class="bar ${over ? 'over' : ''}"><span style="width:${w.toFixed(1)}%"></span></div>`;
}

export function statusPill(status) {
  const map = {
    pagato: ['ok', '✓', 'Pagato'], scaduto: ['warn', '!', 'Scaduto'], previsto: ['neutral', '○', 'Da pagare'],
    ricevuto: ['ok', '✓', 'Ricevuta'], auto: ['ok', '✓', 'Ricevuta · auto'], atteso: ['neutral', '○', 'In arrivo'],
  };
  const [cls, icon, label] = map[status] || map.previsto;
  return `<span class="pill pill-${cls}"><span aria-hidden="true">${icon}</span> ${label}</span>`;
}
