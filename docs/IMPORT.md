# Importare gli estratti conto

La pagina **Importa** (menu a sinistra, oppure *Mese → Importa estratto conto*) legge i file scaricati dalla banca, propone categoria e conto per ogni movimento, ti fa controllare e poi scrive tutto nel foglio in un colpo solo.

> 🔒 **I file non lasciano il tuo computer.** Vengono letti dal browser; al foglio arrivano solo i movimenti che confermi.

---

## 1 · Scaricare i file dalla banca

### Revolut (CSV)
1. App Revolut → tocca l'**icona del conto** (in alto) → **Estratti conto** (*Statements*). *Qui Revolut genera i file.*
2. Scegli **Excel/CSV** (non PDF). *Il CSV ha una riga per movimento, leggibile dall'app.*
3. Imposta il **periodo** (es. da gennaio) → **Genera**. *Puoi anche scegliere più conti: conto corrente e Deposito finiscono nello stesso file.*
4. Salva il file `.csv` e trascinalo nella pagina Importa.

### Intesa Sanpaolo (Excel)
1. Sito o app Intesa → **Conto corrente** → **Movimenti** (*la lista delle operazioni*).
2. Imposta il periodo con il filtro date.
3. Clicca **Esporta** → **Excel**. *Scarica il file "Lista operazioni" `.xlsx`.*
4. Trascinalo nella pagina Importa (anche insieme al CSV di Revolut).

### Altre banche
Qualsiasi CSV o Excel con almeno *data*, *descrizione* e *importo* (oppure colonne separate *uscite* ed *entrate*). L'app non lo riconosce da sola, quindi ti chiede quali colonne usare: lo scegli una volta e basta.

---

## 2 · Come funziona, passo per passo

```
 file banca ──► profilo banca ──► movimenti "normalizzati" ──► regole ──► pulizia ──► revisione ──► foglio
 (CSV/Excel)    (legge colonne)    {data, descrizione,          (categoria   (doppioni,   (tu)          (Movimenti)
                                    importo, conto}              o escludi)   giroconti…)
```

1. **Lettura.** I CSV si leggono come testo; gli Excel con la libreria [SheetJS](https://sheetjs.com) (copia locale in `vendor/`, caricata solo quando serve).
2. **Profilo banca** (`js/import/profiles.js`). Ogni banca ha un "profilo" che riconosce il suo file dalle intestazioni delle colonne e traduce ogni riga in un formato unico per tutte le banche. Revolut: l'importo è *Amount − Fee*, le operazioni annullate o rifiutate vengono saltate, quelle *PENDING* restano "in sospeso". Intesa: le righe non ancora contabilizzate restano "in sospeso".
3. **Conti.** Ogni conto della banca (es. *Revolut*, *Revolut Deposit*, *Intesa*) va collegato a un conto dell'app. L'app propone l'abbinamento per somiglianza di nome e ricorda la scelta per la volta successiva.
4. **Regole** (scheda *Regole* del foglio). Si provano dall'alto in basso, in ordine di **Ordine**: vince la prima che corrisponde. Una regola può *Categorizzare* (categoria, sottocategoria, nuova descrizione) o *Escludere* (giroconti, investimenti…). I dettagli sono nella sezione 3.
5. **Pulizia automatica** (`js/import/engine.js`):
   - **Rimborsi Revolut** (*Card Refund*) sottratti dall'acquisto a cui si riferiscono.
   - **Interessi giornalieri** sommati in un solo movimento al mese, così il foglio non si riempie di righe da 0,03 €. La somma si spezza alla data dell'ultimo saldo registrato, per non contarli due volte.
   - **Giroconti**: due movimenti di importo opposto su due conti tuoi entro 3 giorni (es. −500 Intesa / +500 Revolut). Non sono spese, quindi vengono esclusi. Si cercano solo fra i movimenti senza regola o con le regole generiche (Ordine ≥ 900), per non scambiare il rimborso di un amico per un giroconto.
   - **Periodo**: il campo *Importa dal* (proposto: una settimana prima dell'ultimo movimento già nel foglio) scarta ciò che è più vecchio.
   - **Doppioni**: ogni movimento importato riceve un'**impronta** (colonna *ID import*, calcolata da data, conto, importo e descrizione). Se l'impronta c'è già, il movimento è "già presente". Per i movimenti inseriti a mano senza impronta, c'è un controllo "morbido": stesso conto, stesso tipo, stesso importo, entro 3 giorni.
   - **Scadenze pianificate**: se un movimento corrisponde a una voce pianificata dello stesso mese e della stessa categoria (importo simile, o una parola del nome della voce nella descrizione: es. "stipendio"), viene collegato e la scadenza risulta pagata o ricevuta.
6. **Revisione.** Schede *Da importare*, *Da classificare*, *Esclusi*, *Già presenti*, *Tutti*. Puoi spuntare o togliere un movimento, cambiarne descrizione, categoria e sottocategoria. Se cambi la categoria di un movimento "da classificare", la stessa scelta va anche agli altri con la stessa descrizione. Il pulsante **Regola** crea una regola già compilata, così la prossima volta lo riconosce da solo.
7. **Salvataggio.** Tutti i movimenti in un'unica scrittura (`createMany`, a blocchi da 200): qualche secondo anche per 600 righe.

### Gli stati di un movimento
| Stato | Significato | Viene importato? |
|---|---|---|
| Pronto | una regola ha deciso la categoria | ✅ |
| Da classificare | nessuna regola: messo in *Altro* / *Altre entrate* | ✅ (cambia la categoria se serve) |
| Modificato | l'hai corretto tu | ✅ |
| Escluso | lo ha escluso una regola | ❌ |
| Giroconto | spostamento fra due tuoi conti | ❌ |
| Unito | rimborso o interesse sommato a un altro movimento | ❌ |
| In sospeso | la banca non l'ha ancora contabilizzato | ❌ (lo prenderai al prossimo import) |
| Fuori periodo | precedente a *Importa dal* | ❌ |
| Già presente | è già nel foglio | ❌ |

Ogni stato si può forzare: spunta la casella e il movimento viene importato comunque.

---

## 3 · Le regole

Scheda **Regole** del foglio, modificabile anche dall'app (*Importa → Regole → + Regola*).

| Colonna | Esempio | Note |
|---|---|---|
| Ordine | `200` | più basso = provata prima |
| Contiene | `esselunga \| carrefour \| /\bcoop\b/` | alternative separate da ` \| ` (spazio, barra, spazio) |
| Azione | Categorizza / Escludi | |
| Categoria, Sottocategoria | Spese per la casa › Spesa alimentare | |
| Segno | Uscita / Entrata / vuoto | vuoto = entrambe |
| Conto | Intesa | facoltativo: vale solo per quel conto |
| Nuova descrizione | Rata mutuo | facoltativa: sostituisce la descrizione della banca |
| Note | | appare come motivo nella revisione |
| Attiva | Sì / No | per spegnerla senza cancellarla |

**Come si confronta il testo.** Maiuscole e accenti non contano. Ogni alternativa si cerca dentro la descrizione e il tipo di operazione della banca: `esselunga` trova "ESSELUNGA MILANO VIALE…". Per i casi difficili, un'alternativa scritta fra barre è un'**espressione regolare** (un mini-linguaggio per descrivere testo):
- `/^mas$/`: la descrizione è *esattamente* "mas" (non trova "Maserati"), perché `^` = inizio e `$` = fine;
- `/\bcoop\b/`: "coop" come parola intera (non trova "cooperativa"), perché `\b` = confine di parola.

**Convenzione degli ordini.**
- **1–99**: regole personali (nomi, negozi tuoi). Vincono su tutto.
- **100–399**: regole generali (supermercati, bollette, trasporti…), già pronte.
- **900+**: "reti di sicurezza" per bonifici generici ricevuti o fatti.

Le regole generali sono in `js/import/default-rules.js` e vengono scritte nel foglio la prima volta che esegui `setup`. Da lì in poi la copia che conta è quella nel foglio.

---

## 4 · Aggiungere una banca

In `js/import/profiles.js` aggiungi un oggetto a `PROFILES` con:
- `detect(table)`: restituisce il numero della riga di intestazione se il file è di quella banca (usa `findHeader(table, ['data', 'importo', …])`), altrimenti `-1`;
- `rows(table, h)`: trasforma ogni riga in `{ data, descrizione, dettagli, importo, contoChiave, tipoBanca, inSospeso }`. L'importo è negativo per le uscite.

Tutto il resto (regole, doppioni, giroconti, revisione) funziona senza altre modifiche. Aggiungi un test in `tests/import.test.mjs` con poche righe finte.

---

## Aggiornare lo script

L'import usa due novità del backend: la scheda **Regole** e l'azione **createMany** (scrittura in blocco). Se la pagina Importa mostra *"Il tuo Apps Script è di una versione precedente"*, aggiorna lo script così:

1. Apri il **Google Sheet** → menu **Estensioni** → **Apps Script**. *Si apre l'editor del codice collegato al foglio.*
2. Clicca il file **Code.gs** a sinistra, seleziona tutto (Ctrl/Cmd + A) e cancella.
3. Apri [`apps-script/Code.gs`](../apps-script/Code.gs) su GitHub → icona **Copia** (*Copy raw file*) in alto a destra del codice → incolla nell'editor → **💾 Salva**.
4. In alto, nel menu a tendina delle funzioni, scegli **`setup`** → **▶ Esegui**. *Crea la scheda Regole (se manca) con le regole generali, aggiunge la colonna "ID import" e i menu a tendina. Non tocca i tuoi dati e non cambia il token.*
5. **Esegui il deployment** → **Gestisci deployment** → icona matita ✎ → *Versione*: **Nuova versione** → **Esegui il deployment**. *Senza questo passaggio l'app continua a parlare con la versione vecchia. L'URL resta lo stesso.*
6. Nell'app premi **↻**: l'avviso sparisce.

Se `setup` chiede di nuovo le autorizzazioni, conferma come la prima volta (*Avanzate → Vai a … (non sicuro) → Consenti*).

Finché lo script non è aggiornato puoi caricare i file e vedere l'anteprima, ma il pulsante **Importa** resta disattivato: lo script vecchio non conosce la scheda Regole e non saprebbe leggerla.
