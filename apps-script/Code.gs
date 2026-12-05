/**
 * =====================================================================
 *  BUDGET APP — Backend Google Apps Script
 * =====================================================================
 *
 *  Questo file vive DENTRO il tuo Google Sheet (Estensioni → Apps Script).
 *  Fa da "cameriere" tra la web app e il foglio:
 *    1. riceve una richiesta dalla web app (es. "dammi tutti i dati")
 *    2. controlla che la richiesta porti il TOKEN segreto giusto
 *    3. legge o scrive nel foglio e risponde in formato JSON
 *
 *  Il token NON è scritto nel foglio: è salvato nelle "Proprietà dello
 *  script", una cassaforte invisibile a chi apre il foglio.
 *
 *  Per adattare l'app: modifica SCHEMA qui sotto (nomi delle colonne)
 *  e lo stesso elenco in js/schema.js nella web app.
 *
 *  Versione 0.3: foglio Regole, colonna "ID import", salvataggio in blocco (createMany).
 * =====================================================================
 */

// ---------------------------------------------------------------------
// 1. SCHEMA — per ogni foglio: [chiave usata dall'app, intestazione colonna, tipo]
//    Tipi: 'text' | 'number' | 'date'
//    Puoi aggiungere colonne tue nel foglio: l'app le ignora senza problemi.
// ---------------------------------------------------------------------
const SCHEMA = {
  Movimenti: [
    ['id', 'ID', 'text'],
    ['data', 'Data', 'date'],
    ['dataAddebito', 'Data addebito', 'date'],
    ['descrizione', 'Descrizione', 'text'],
    ['tipo', 'Tipo', 'text'],               // Spesa | Entrata
    ['categoria', 'Categoria', 'text'],
    ['sottocategoria', 'Sottocategoria', 'text'],
    ['importo', 'Importo', 'number'],       // sempre positivo
    ['conto', 'Conto', 'text'],             // nome del conto (foglio Conti)
    ['pianificataId', 'ID pianificata', 'text'],
    ['note', 'Note', 'text'],
    ['idImport', 'ID import', 'text'],     // impronta del movimento importato da un estratto conto
  ],
  Pianificate: [
    ['id', 'ID', 'text'],
    ['descrizione', 'Descrizione', 'text'],
    ['tipo', 'Tipo', 'text'],
    ['categoria', 'Categoria', 'text'],
    ['sottocategoria', 'Sottocategoria', 'text'],
    ['importo', 'Importo', 'number'],
    ['conto', 'Conto', 'text'],
    ['frequenza', 'Frequenza', 'text'],     // Una tantum | Mensile | Bimestrale | ...
    ['giorno', 'Giorno del mese', 'number'],
    ['dataInizio', 'Data inizio', 'date'],
    ['dataFine', 'Data fine', 'date'],
    ['scenari', 'Scenari', 'text'],         // "Tutti" oppure "Base; Auto nuova"
    ['attiva', 'Attiva', 'text'],           // Sì | No
    ['note', 'Note', 'text'],
  ],
  Budget: [
    ['id', 'ID', 'text'],
    ['categoria', 'Categoria', 'text'],
    ['importo', 'Importo mensile', 'number'],
    ['dal', 'Dal', 'date'],
    ['al', 'Al', 'date'],
    ['scenari', 'Scenari', 'text'],
  ],
  Categorie: [
    ['id', 'ID', 'text'],
    ['tipo', 'Tipo', 'text'],
    ['categoria', 'Categoria', 'text'],
    ['sottocategoria', 'Sottocategoria', 'text'],
    ['colore', 'Colore', 'text'],
    ['ordine', 'Ordine', 'number'],
  ],
  Conti: [
    ['id', 'ID', 'text'],
    ['nome', 'Nome', 'text'],
    ['tipo', 'Tipo', 'text'],               // Liquidità | Risparmio
    ['istituto', 'Istituto', 'text'],
    ['rendimento', 'Rendimento annuo %', 'number'],
    ['colore', 'Colore', 'text'],
    ['attivo', 'Attivo', 'text'],
  ],
  Saldi: [
    ['id', 'ID', 'text'],
    ['data', 'Data', 'date'],
    ['conto', 'Conto', 'text'],
    ['saldo', 'Saldo', 'number'],
    ['note', 'Note', 'text'],
  ],
  Scenari: [
    ['id', 'ID', 'text'],
    ['nome', 'Nome', 'text'],
    ['descrizione', 'Descrizione', 'text'],
    ['orizzonte', 'Orizzonte (mesi)', 'number'],
    ['includiBudget', 'Includi budget variabili', 'text'], // Sì | No
    ['colore', 'Colore', 'text'],
    ['principale', 'Principale', 'text'],                  // Sì | No
  ],
  Obiettivi: [
    ['id', 'ID', 'text'],
    ['nome', 'Nome', 'text'],
    ['importo', 'Importo obiettivo', 'number'],
    ['accantonato', 'Accantonato', 'number'],
    ['dataObiettivo', 'Data obiettivo', 'date'],
    ['colore', 'Colore', 'text'],
    ['note', 'Note', 'text'],
  ],
  Regole: [                                 // regole per l'import degli estratti conto
    ['id', 'ID', 'text'],
    ['ordine', 'Ordine', 'number'],         // le regole si provano dalla più bassa: vince la prima che corrisponde
    ['testo', 'Contiene', 'text'],          // "esselunga | coop" oppure /espressione regolare/
    ['azione', 'Azione', 'text'],           // Categorizza | Escludi
    ['categoria', 'Categoria', 'text'],
    ['sottocategoria', 'Sottocategoria', 'text'],
    ['segno', 'Segno', 'text'],             // Uscita | Entrata | vuoto = entrambi
    ['conto', 'Conto', 'text'],             // vuoto = tutti i conti
    ['descrizione', 'Nuova descrizione', 'text'],
    ['note', 'Note', 'text'],
    ['attiva', 'Attiva', 'text'],           // Sì | No
  ],
  Impostazioni: [
    ['chiave', 'Chiave', 'text'],
    ['valore', 'Valore', 'text'],
  ],
};

// Fogli che si possono modificare dalla web app
const WRITABLE = ['Movimenti', 'Pianificate', 'Budget', 'Categorie', 'Conti', 'Saldi', 'Scenari', 'Obiettivi', 'Regole'];

// ---------------------------------------------------------------------
// 2. DATI INIZIALI — creati solo se il foglio è vuoto
// ---------------------------------------------------------------------
const DEFAULT_CATEGORIES = [
  // tipo, categoria, colore
  ['Spesa', 'Spese per la casa', '#257de0'],
  ['Spesa', 'Ristoranti', '#f47230'],
  ['Spesa', 'Shopping', '#00b894'],
  ['Spesa', 'Viaggi', '#f2a600'],
  ['Spesa', 'Servizi', '#ee7fac'],
  ['Spesa', 'Bonifici e trasferimenti', '#008a17'],
  ['Spesa', 'Altro', '#6a4ce2'],
  ['Spesa', 'Trasporti', '#ec4647'],
  ['Entrata', 'Stipendio', '#257de0'],
  ['Entrata', 'Altre entrate', '#00b894'],
];

/**
 * Regole di partenza per l'import (negozi e servizi italiani comuni).
 * [ordine, contiene, azione, categoria, sottocategoria, segno, nuova descrizione, note]
 * Stesso elenco di js/import/default-rules.js nella web app.
 */
const DEFAULT_RULES = [
  [100, "to instant access savings | from instant access savings | to investment account | to pocket | from pocket", "Escludi", "", "", "", "", "Spostamenti tra conti Revolut"],
  [110, "net interest paid | interessi creditori", "Categorizza", "Altre entrate", "Interessi", "Entrata", "Interessi", ""],
  [120, "stipendio", "Categorizza", "Stipendio", "", "Entrata", "", ""],
  [130, "cedole | dividend", "Categorizza", "Altre entrate", "Dividendi e cedole", "Entrata", "", ""],
  [140, "imposta di bollo | commissione | canone mensile | plan fee", "Categorizza", "Servizi", "Banca e commissioni", "Uscita", "", ""],
  [150, "plan termination refund", "Categorizza", "Altre entrate", "Rimborsi", "Entrata", "", ""],
  [200, "esselunga | carrefour | /\\bcoop\\b/ | conad | lidl | /^pam\\b/ | eurospin | penny | /\\baldi\\b/ | iperal | naturasi | bennet | tigros | unes | il gigante", "Categorizza", "Spese per la casa", "Spesa alimentare", "Uscita", "", ""],
  [210, "ikea | leroy merlin | tecnomat | kasanova | bricoman | brico center | /\\bobi\\b/ | maisons du monde | jysk | euronics | unieuro | mediaworld", "Categorizza", "Spese per la casa", "Arredamento e casa", "Uscita", "", ""],
  [220, "enel energia | edison | octopus | a2a | iren | hera | sorgenia | eni plenitude | fastweb | /\\btim\\b.*fibra/ | condominio", "Categorizza", "Spese per la casa", "Bollette", "Uscita", "", ""],
  [230, "vodafone | iliad | windtre | wind tre | kena mobile | ho. mobile | lycamobile | /^tim$/ | very mobile", "Categorizza", "Servizi", "Telefono", "Uscita", "", ""],
  [240, "youtube | netflix | spotify | disney | prime video | amazon prime | icloud | apple.com | nintendo | steam | playstation | xbox | instant gaming | audible | chatgpt | openai", "Categorizza", "Servizi", "Abbonamenti e app", "Uscita", "", ""],
  [250, "trenitalia | italo | trenord | atm - azienda | gruppo torinese | autostrade | telepass | satap | serravalle | brebemi | teem | free2move | share now | uber | free now | taxi | movesion | evway | ionity | be charge | enel x | ip italiana | tamoil | q8 | easypark | parcheggi | /\\bpedaggi/", "Categorizza", "Trasporti", "", "Uscita", "", ""],
  [260, "mcdonald | burger king | kfc | glovo | deliveroo | just eat | starbucks | piadineria | autogrill | poke | sushi | pizzeria | ristorante | trattoria | osteria | /\\bbar\\b/ | gelateri | caffe | caffè | /\\bcafe\\b/ | hot pot | kebab | kebap", "Categorizza", "Ristoranti", "", "Uscita", "", ""],
  [270, "amazon | zalando | zara | h&m | uniqlo | decathlon | nike | adidas | intimissimi | calzedonia | feltrinelli | mondadori | primark | sephora | douglas | vinted", "Categorizza", "Shopping", "", "Uscita", "", ""],
  [280, "booking.com | airbnb | trip.com | ctrip | ryanair | easyjet | wizz | ita airways | lufthansa | getyourguide | expedia | msc cruises | gotogate | hotel | /\\bvisas?\\b/", "Categorizza", "Viaggi", "", "Uscita", "", ""],
  [290, "farmacia | pharmacy | boots | ottica | grandvision | centro diagnostico | /\\bdott\\b/ | dentist | medic", "Categorizza", "Altro", "Salute", "Uscita", "", ""],
  [300, "ticketone | ticketmaster | cinema | museum | museo | teatro | fondazione", "Categorizza", "Altro", "Tempo libero", "Uscita", "", ""],
  [310, "f24 | agenzia delle entrate | pagopa | comune di", "Categorizza", "Altro", "Tasse e multe", "Uscita", "", ""],
  [320, "poste italiane | spid", "Categorizza", "Servizi", "Pratiche e spedizioni", "Uscita", "", ""],
  [330, "lavanderia | tintoria", "Categorizza", "Servizi", "Lavanderia", "Uscita", "", ""],
  [900, "transfer from | payment from | top-up by | apple pay deposit | bonifico disposto da", "Categorizza", "Altre entrate", "", "Entrata", "", "Bonifici ricevuti: controlla se sono rimborsi"],
  [910, "/^(transfer )?to / | bonifico disposto a favore", "Categorizza", "Bonifici e trasferimenti", "", "Uscita", "", ""]
];

// ---------------------------------------------------------------------
// 3. MENU nel foglio — compare in alto, accanto ad "Aiuto"
// ---------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('💰 Budget App')
    .addItem('1 · Prepara il foglio', 'setup')
    .addItem('Mostra il mio token', 'showToken')
    .addItem('Genera un nuovo token', 'regenerateToken')
    .addToUi();
}

/** Crea i fogli mancanti, le intestazioni, i menu a tendina e il token. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SCHEMA).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = SCHEMA[name].map(function (c) { return c[1]; });
    const existing = sh.getLastColumn() > 0
      ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String)
      : [];
    // aggiunge solo le intestazioni che mancano (non tocca quelle che hai già)
    headers.forEach(function (h) {
      if (existing.indexOf(h) === -1) {
        existing.push(h);
        sh.getRange(1, existing.length).setValue(h);
      }
    });
    sh.getRange(1, 1, 1, existing.length).setFontWeight('bold').setBackground('#eef2f7');
    sh.setFrozenRows(1);
  });

  seedIfEmpty_(ss);
  addValidation_(ss);

  // elimina il "Foglio1" vuoto creato da Google, se c'è
  ['Foglio1', 'Sheet1'].forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });

  const token = getToken_() || regenerateToken_();
  notify_('Foglio pronto ✅',
    'Il tuo token segreto è:\n\n' + token +
    '\n\nCopialo: ti servirà nella web app (Impostazioni → Collegamento).\n' +
    'Ora pubblica lo script: Esegui il deployment → Nuovo deployment → App web.');
}

function seedIfEmpty_(ss) {
  const cat = ss.getSheetByName('Categorie');
  if (cat.getLastRow() < 2) {
    DEFAULT_CATEGORIES.forEach(function (c, i) {
      appendRecord_('Categorie', { id: newId_(), tipo: c[0], categoria: c[1], sottocategoria: '', colore: c[2], ordine: i + 1 });
    });
  }
  const sc = ss.getSheetByName('Scenari');
  if (sc.getLastRow() < 2) {
    appendRecord_('Scenari', { id: newId_(), nome: 'Base', descrizione: 'Scenario di riferimento', orizzonte: 24, includiBudget: 'Sì', colore: '#257de0', principale: 'Sì' });
  }
  const reg = ss.getSheetByName('Regole');
  if (reg.getLastRow() < 2) {
    appendRecords_('Regole', DEFAULT_RULES.map(function (r) {
      return { ordine: r[0], testo: r[1], azione: r[2], categoria: r[3], sottocategoria: r[4], segno: r[5], descrizione: r[6], note: r[7], attiva: 'Sì' };
    }));
  }
  const imp = ss.getSheetByName('Impostazioni');
  if (imp.getLastRow() < 2) {
    appendRecord_('Impostazioni', { chiave: 'Valuta', valore: 'EUR' });
  }
}

/** Menu a tendina nelle colonne con valori fissi: evitano errori di battitura. */
function addValidation_(ss) {
  const rules = [
    ['Movimenti', 'tipo', ['Spesa', 'Entrata']],
    ['Pianificate', 'tipo', ['Spesa', 'Entrata']],
    ['Pianificate', 'frequenza', ['Una tantum', 'Mensile', 'Bimestrale', 'Trimestrale', 'Quadrimestrale', 'Semestrale', 'Annuale']],
    ['Pianificate', 'attiva', ['Sì', 'No']],
    ['Categorie', 'tipo', ['Spesa', 'Entrata']],
    ['Conti', 'tipo', ['Liquidità', 'Risparmio']],
    ['Conti', 'attivo', ['Sì', 'No']],
    ['Scenari', 'includiBudget', ['Sì', 'No']],
    ['Scenari', 'principale', ['Sì', 'No']],
    ['Regole', 'azione', ['Categorizza', 'Escludi']],
    ['Regole', 'segno', ['Uscita', 'Entrata']],
    ['Regole', 'attiva', ['Sì', 'No']],
  ];
  rules.forEach(function (r) {
    const sh = ss.getSheetByName(r[0]);
    const col = headerMap_(sh)[headerOf_(r[0], r[1])];
    if (!col) return;
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(r[2], true).setAllowInvalid(true).build();
    sh.getRange(2, col, sh.getMaxRows() - 1, 1).setDataValidation(rule);
  });
}

// ---------------------------------------------------------------------
// 4. TOKEN
// ---------------------------------------------------------------------
function getToken_() {
  return PropertiesService.getScriptProperties().getProperty('API_TOKEN');
}
function regenerateToken_() {
  // 32 caratteri casuali: impossibili da indovinare
  const token = Utilities.getUuid().replace(/-/g, '') ;
  PropertiesService.getScriptProperties().setProperty('API_TOKEN', token);
  return token;
}
function showToken() {
  const t = getToken_();
  notify_('Token', t ? 'Il tuo token:\n\n' + t : 'Nessun token: esegui prima "Prepara il foglio".');
}

/**
 * Mostra un messaggio nel foglio. Se la funzione è stata lanciata
 * dall'editor (dove non c'è il foglio a schermo) il messaggio finisce
 * nel "Registro di esecuzione" in basso nell'editor.
 */
function notify_(title, msg) {
  console.log(title + '\n' + msg);
  try { SpreadsheetApp.getUi().alert(title, msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* lanciata dall'editor */ }
}
function regenerateToken() {
  const ui = SpreadsheetApp.getUi();
  const ok = ui.alert('Generare un nuovo token?', 'Il vecchio smetterà di funzionare: dovrai incollare il nuovo nella web app.', ui.ButtonSet.YES_NO);
  if (ok === ui.Button.YES) ui.alert('Nuovo token:\n\n' + regenerateToken_());
}

// ---------------------------------------------------------------------
// 5. API — la web app chiama questo indirizzo con una richiesta POST
//    Corpo: { token, action, sheet?, record?, id? }
// ---------------------------------------------------------------------
function doGet() {
  return json_({ ok: true, message: 'Budget App API attiva. Usa la web app per accedere ai dati.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    const token = getToken_();
    if (!token || req.token !== token) return json_({ ok: false, error: 'Token non valido' });

    switch (req.action) {
      case 'ping':
        return json_({ ok: true, name: SpreadsheetApp.getActive().getName() });
      case 'getAll':
        return json_({ ok: true, data: readAll_() });
      case 'create':
        checkSheet_(req.sheet);
        return withLock_(function () { return { ok: true, record: appendRecord_(req.sheet, req.record) }; });
      case 'createMany':
        checkSheet_(req.sheet);
        return withLock_(function () { return { ok: true, count: appendRecords_(req.sheet, req.records || []).length }; });
      case 'update':
        checkSheet_(req.sheet);
        return withLock_(function () { return { ok: true, record: updateRecord_(req.sheet, req.record) }; });
      case 'delete':
        checkSheet_(req.sheet);
        return withLock_(function () { deleteRecord_(req.sheet, req.id); return { ok: true }; });
      default:
        return json_({ ok: false, error: 'Azione sconosciuta: ' + req.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function checkSheet_(name) {
  if (WRITABLE.indexOf(name) === -1) throw new Error('Foglio non modificabile: ' + name);
}

/** Il "lucchetto" evita che due scritture contemporanee si sovrappongano. */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return json_(fn()); } finally { lock.releaseLock(); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------
// 6. LETTURA / SCRITTURA
// ---------------------------------------------------------------------
function readAll_() {
  const out = {};
  Object.keys(SCHEMA).forEach(function (name) { out[name] = readSheet_(name); });
  return out;
}

function readSheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  const values = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const headers = values[0].map(String);
  const cols = SCHEMA[name].map(function (c) { return { key: c[0], type: c[2], idx: headers.indexOf(c[1]) }; });
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(function (v) { return v === '' || v === null; })) continue; // salta righe vuote
    const rec = {};
    cols.forEach(function (c) {
      let v = c.idx >= 0 ? row[c.idx] : '';
      if (c.type === 'date') v = (v instanceof Date) ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '');
      else if (c.type === 'number') v = (v === '' || v === null) ? null : Number(v);
      else v = (v instanceof Date) ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v);
      rec[c.key] = v;
    });
    // righe inserite a mano nel foglio senza ID: ne creiamo uno al volo
    if ('id' in rec && !rec.id) {
      rec.id = newId_();
      const idCol = headers.indexOf('ID');
      if (idCol >= 0) sh.getRange(r + 1, idCol + 1).setValue(rec.id);
    }
    rows.push(rec);
  }
  return rows;
}

function appendRecord_(name, record) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const map = headerMap_(sh);
  if (SCHEMA[name][0][0] === 'id' && !record.id) record.id = newId_();
  const row = new Array(sh.getLastColumn()).fill('');
  SCHEMA[name].forEach(function (c) {
    const col = map[c[1]];
    if (col && c[0] in record) row[col - 1] = toCell_(record[c[0]], c[2]);
  });
  sh.appendRow(row);
  return record;
}

/** Molte righe in una sola scrittura: 500 movimenti in un paio di secondi invece di minuti. */
function appendRecords_(name, records) {
  if (!records.length) return records;
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const map = headerMap_(sh);
  const width = sh.getLastColumn();
  const hasId = SCHEMA[name][0][0] === 'id';
  const rows = records.map(function (record) {
    if (hasId && !record.id) record.id = newId_();
    const row = new Array(width).fill('');
    SCHEMA[name].forEach(function (c) {
      const col = map[c[1]];
      if (col && c[0] in record) row[col - 1] = toCell_(record[c[0]], c[2]);
    });
    return row;
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, width).setValues(rows);
  return records;
}

function updateRecord_(name, record) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const rowNum = findRow_(sh, record.id);
  if (!rowNum) throw new Error('Record non trovato: ' + record.id);
  const map = headerMap_(sh);
  SCHEMA[name].forEach(function (c) {
    const col = map[c[1]];
    if (col && c[0] in record && c[0] !== 'id') sh.getRange(rowNum, col).setValue(toCell_(record[c[0]], c[2]));
  });
  return record;
}

function deleteRecord_(name, id) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const rowNum = findRow_(sh, id);
  if (rowNum) sh.deleteRow(rowNum);
}

// ---------------------------------------------------------------------
// 7. UTILITÀ
// ---------------------------------------------------------------------
function headerMap_(sh) {
  const headers = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
  const map = {};
  headers.forEach(function (h, i) { if (h) map[String(h)] = i + 1; });
  return map;
}

function headerOf_(sheet, key) {
  const c = SCHEMA[sheet].filter(function (x) { return x[0] === key; })[0];
  return c ? c[1] : null;
}

function findRow_(sh, id) {
  const col = headerMap_(sh)['ID'];
  if (!col || !id || sh.getLastRow() < 2) return null;
  const hit = sh.getRange(2, col, sh.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : null;
}

/**
 * Converte un valore dell'app nel formato giusto per la cella.
 * Le date arrivano come "2026-12-04": le trasformiamo in una vera data
 * alle 12:00, così nessun fuso orario può spostarla al giorno prima.
 */
function toCell_(v, type) {
  if (v === null || v === undefined || v === '') return '';
  if (type === 'number') return Number(v);
  if (type === 'date') {
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0) : v;
  }
  return String(v);
}

function newId_() {
  return Utilities.getUuid().slice(0, 8);
}
