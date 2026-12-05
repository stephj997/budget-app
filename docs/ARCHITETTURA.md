# Come funziona l'app

Questa pagina spiega la struttura e i meccanismi più interessanti, senza dare per scontato che tu sappia programmare.

## Il quadro generale

```
┌──────────────────────────┐   richiesta + token    ┌─────────────────────────┐        ┌──────────────────┐
│  Web app (GitHub Pages)  │ ─────────────────────▶ │  Apps Script (Code.gs)  │ ─────▶ │   Google Sheet   │
│  HTML + CSS + JavaScript │ ◀───────────────────── │  controlla il token,    │ ◀───── │   (i tuoi dati)  │
│  gira nel tuo browser    │      dati in JSON      │  legge e scrive         │        │                  │
└──────────────────────────┘                        └─────────────────────────┘        └──────────────────┘
```

- **La web app è "statica"**: sono solo file che il browser scarica e fa girare. Non c'è un server nostro, quindi non c'è niente da pagare né da mantenere.
- **Il foglio Google è il database**: ogni scheda è una tabella, ogni riga un record. Puoi aprirlo e modificarlo a mano quando vuoi.
- **L'Apps Script è il "cameriere"**: riceve la richiesta, controlla il token e solo allora legge o scrive.
- **JSON** è il formato con cui viaggiano i dati: testo strutturato, tipo `{"descrizione":"Pizza","importo":18.5}`.

## I file

```
budget-app/
├── index.html              la pagina: struttura, menu, pulsante +
├── manifest.webmanifest    permette di "installare" l'app sul telefono
├── css/style.css           l'aspetto: colori, spaziature, versione mobile e tema scuro
├── js/
│   ├── app.js              punto di partenza + router (quale pagina mostrare)
│   ├── store.js            la memoria dell'app mentre è aperta
│   ├── api.js              come parlare col foglio (o con i dati demo)
│   ├── calc.js             TUTTI i calcoli: scadenze, saldi, budget, previsioni
│   ├── charts.js           i grafici (libreria Chart.js)
│   ├── forms.js            i moduli di inserimento/modifica
│   ├── ui.js               mattoncini: finestre, avvisi, selettore del mese
│   ├── schema.js           fogli, frequenze, palette colori
│   ├── theme.js            tema chiaro/scuro
│   ├── utils.js            date, importi in euro, testo sicuro
│   ├── demo-data.js        generatore di dati finti
│   ├── import/             l'import degli estratti conto
│   │   ├── read.js         apre CSV ed Excel (SheetJS)
│   │   ├── profiles.js     come leggere il file di ogni banca
│   │   ├── engine.js       regole, giroconti, doppioni, collegamento alle scadenze
│   │   └── default-rules.js le regole generali di partenza
│   └── views/              una pagina per file: panoramica, mese, analisi, conti, obiettivi, previsioni, importa, impostazioni
├── apps-script/
│   ├── Code.gs             il backend da incollare nel foglio
│   └── appsscript.json     impostazioni dello script (fuso orario, accesso)
├── vendor/                 copia locale delle librerie (grafici, lettura Excel)
├── tests/                  controlli automatici dei calcoli e dello script
└── docs/                   questa documentazione
```

## Meccanismi interessanti

### 1. Il token: una chiave condivisa
Quando prepari il foglio, lo script genera 32 caratteri casuali e li salva nelle *Proprietà dello script*, una zona nascosta che non compare nel foglio. L'app allega il token a ogni richiesta; lo script lo confronta con il suo e, se non coincidono, risponde "Token non valido". È lo stesso principio delle chiavi API dei servizi professionali.

### 2. Il trucco per far parlare browser e Google (CORS)
I browser impediscono a una pagina di leggere dati da un altro sito, a meno che quel sito non dia il permesso (si chiama **CORS**). Per le richieste "complesse" il browser chiede prima il permesso con una richiesta di prova (*preflight*), che gli Apps Script non sanno gestire. In `api.js` inviamo i dati come testo semplice, senza intestazioni speciali: per il browser diventa una richiesta "semplice", senza prova preliminare, e Google risponde normalmente.

### 3. Aggiornamento ottimistico
Quando salvi una spesa, l'app **non aspetta** il foglio (1–2 secondi): aggiorna subito la sua copia e manda la modifica in background. Se il foglio risponde con un errore, ricarica tutto e ti avvisa. È lo stesso meccanismo di WhatsApp, che mostra il messaggio prima della doppia spunta (`store.js`).

### 4. Colonne cercate per nome, non per posizione
Lo script trova le colonne leggendo le intestazioni ("Data", "Importo"…). Puoi quindi riordinare le colonne o aggiungerne di tue nel foglio senza rompere nulla.

### 5. Le date a mezzogiorno
Una data come "4 dicembre" in realtà è un istante preciso. Se fosse mezzanotte, un fuso orario diverso la sposterebbe al 3 dicembre. Lo script salva ogni data alle 12:00: qualunque fuso orario resta lo stesso giorno.

### 6. Il "lucchetto"
Se salvi due cose quasi insieme (per esempio da telefono e PC), lo script usa `LockService`: una scrittura alla volta, così le righe non si sovrappongono.

### 7. Il router
L'indirizzo dopo il `#` dice quale pagina mostrare: `#/mese/2026-11` apre novembre 2026. Così funzionano i tasti avanti/indietro e puoi salvare una pagina nei preferiti.

### 8. Calcoli separati dalla grafica
`calc.js` non sa nulla di grafici o pulsanti: riceve dati e restituisce numeri. Per questo si può controllare da solo con i test (`npm test`), e si può cambiare l'aspetto senza rischiare di sbagliare i conti.

### 9. Caricare una libreria solo quando serve
La libreria che legge gli Excel pesa circa 250 KB. Invece di caricarla all'apertura dell'app, `import/read.js` aggiunge il suo `<script>` alla pagina solo quando trascini un file `.xlsx`. Chi non importa mai non la scarica mai.

### 10. L'impronta digitale dei movimenti
Per non importare due volte lo stesso movimento, ogni riga riceve un codice calcolato da data, conto, importo e descrizione (funzione di *hash* "djb2": trasforma un testo in un numero, e testi uguali danno sempre lo stesso numero). Il codice finisce nella colonna *ID import*: al giro successivo basta confrontare i codici. Se nello stesso giorno ci sono due caffè identici, il secondo riceve un contatore in più nel calcolo e resta distinto.

### 11. Una pipeline a stadi
L'import è una catena di piccoli passaggi indipendenti: leggi, applica regole, unisci rimborsi, somma interessi, trova giroconti, filtra periodo, togli doppioni, collega scadenze, applica le tue correzioni. Ogni passaggio prende la lista e la restituisce arricchita. Le tue modifiche nella revisione non toccano i dati: sono "ritocchi" salvati a parte e riapplicati a ogni giro. Per questo puoi cambiare una regola e vedere subito la lista ricalcolata, senza perdere le correzioni. Guida completa: [IMPORT.md](IMPORT.md).

## Come vengono calcolati i numeri

### Saldo di un conto
```
saldo oggi = ultimo saldo rilevato (foglio Saldi)
           + entrate registrate su quel conto dopo quella data
           − spese registrate su quel conto dopo quella data
```
Visto che i giroconti non si registrano, aggiorna i saldi una volta al mese: il calcolo riparte da un punto fermo e gli errori non si accumulano. I movimenti senza conto vanno sul primo conto di tipo *Liquidità*. Se una spesa ha una **Data addebito** (carta di credito), nei grafici delle spese conta la data di acquisto, nel saldo la data di addebito.

### Spese previste e pagate
Ogni voce pianificata genera le sue scadenze (es. *Bimestrale dal 20/01* → 20 gen, 20 mar, 20 mag…). Una scadenza è **pagata** se esiste un movimento collegato a quella voce (colonna *ID pianificata*) nello stesso mese. "Segna pagato" crea proprio quel movimento.

- **Spese**: *Da pagare* → *Scaduto* (data passata) → *Pagato*. "Segna pagate le scadute" registra in un colpo tutte le spese scadute, con data e importo previsti. Le scadenze precedenti all'inizio del monitoraggio (primo movimento o primo saldo rilevato) vengono ignorate.
- **Entrate**: con data passata sono *Ricevute · auto* senza fare nulla; future sono *In arrivo* e puoi segnarle *Ricevute* se arrivano prima.

### Entrate automatiche (movimenti "virtuali")
Un'entrata pianificata dello scenario principale, con data già passata e senza movimento collegato, diventa un **movimento virtuale**: conta nei totali, nei grafici e nei saldi, ma **non viene scritto nel foglio**. Se l'importo reale è diverso, premi *Correggi*: registri il movimento vero e quello virtuale sparisce. Sono virtuali e non scritti per due motivi: nessuna scrittura "nascosta" ogni volta che apri l'app, e nessun doppione se apri l'app da due dispositivi insieme.

### Previsioni
Per ogni mese dell'orizzonte, partendo dai saldi di oggi:
```
+ entrate pianificate dello scenario
− spese pianificate dello scenario
− spese variabili  = per ogni categoria, max(0, budget − spese pianificate di quella categoria)
+ interessi        = saldo × rendimento annuo ÷ 12 (sui conti che ce l'hanno)
```
Nel mese in corso si contano solo le voci non ancora pagate e il budget non ancora speso.

Una voce vale in **tutti** gli scenari se la colonna *Scenari* è vuota o contiene `Tutti`. Altrimenti vale solo negli scenari elencati, separati da `;` (es. `Base; Auto nuova`).

## Adattare l'app

| Vuoi… | Dove |
|---|---|
| cambiare colori o caratteri | `css/style.css`, variabili in cima al file |
| aggiungere una colonna gestita dall'app | `SCHEMA` in `apps-script/Code.gs` + il modulo in `js/forms.js` |
| aggiungere una frequenza (es. ogni 18 mesi) | `FREQUENZE` in `js/schema.js` e l'elenco in `Code.gs` |
| cambiare la logica delle previsioni | `forecast()` in `js/calc.js` (e poi `npm test`) |
| aggiungere una pagina | un file in `js/views/`, registrato in `ROUTES` dentro `js/app.js` e nel menu di `index.html` |

## Provare l'app sul tuo computer

```bash
npm start        # avvia un piccolo server su http://localhost:8000
npm test         # controlla calcoli e script
```
Serve un server (anche minimo) perché i browser non caricano i moduli JavaScript da un file aperto con doppio clic.
