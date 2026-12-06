# Guida all'installazione

Ci vogliono circa 15 minuti, una volta sola. Le parti sono quattro:

1. **Google Sheet**: il "database" dove finiscono i dati
2. **Apps Script**: il piccolo programma che fa da ponte tra foglio e app, protetto dal token
3. **GitHub Pages**: pubblica gratis la web app su internet
4. **Collegamento**: incolli URL e token nell'app

> Se vuoi solo provare l'app, aprila e basta: senza collegamento usa dati dimostrativi.

---

## Parte 1 · Crea il Google Sheet

1. Vai su [sheets.new](https://sheets.new) (oppure Google Drive → **Nuovo** → **Fogli Google**).
   *Crea un foglio vuoto nel tuo Drive.*
2. In alto a sinistra clicca su "Foglio di lavoro senza titolo" e rinominalo, ad esempio **Budget personale**.
   *Il nome compare nell'app quando ti colleghi.*

Non serve creare le schede: le crea lo script da solo.

## Parte 2 · Installa l'Apps Script

### 2a. Incolla il codice

1. Nel foglio: menu **Estensioni** → **Apps Script**.
   *Si apre l'editor dello script "attaccato" a questo foglio.*
2. In alto a sinistra clicca su "Progetto senza titolo" e rinominalo **Budget App**.
3. Nel file `Codice.gs` cancella tutto e incolla il contenuto di [`apps-script/Code.gs`](../apps-script/Code.gs).
   *Su GitHub, apri il file e usa il pulsante "Copy raw file" (icona dei due fogli) in alto a destra.*
4. Premi l'icona del dischetto **Salva progetto** (o Ctrl/Cmd+S).
5. Clicca l'ingranaggio **Impostazioni progetto** (menu a sinistra) e controlla che il **Fuso orario** sia *(GMT+01:00) Ora dell'Europa centrale – Roma*.
   *Serve perché le date non slittino di un giorno.*

### 2b. Prepara il foglio e genera il token

1. Torna nell'editor (icona **< >** a sinistra). Nella barra in alto, nel menu a tendina delle funzioni, scegli **setup** e premi **▶ Esegui**.
2. La prima volta Google chiede i permessi:
   - **Rivedi autorizzazioni** → scegli il tuo account
   - compare "Google non ha verificato questa app": clicca **Avanzate** → **Vai a Budget App (non sicuro)**
   - **Consenti**

   *"Non verificata" significa solo che l'app non è stata sottoposta a Google: l'hai scritta tu e gira solo sul tuo account.*
3. In basso nell'editor si apre il **Registro di esecuzione**: contiene "Foglio pronto ✅" e il tuo **token segreto** (32 caratteri). Copialo e tienilo da parte.
   *Se lo perdi: ricarica la scheda del foglio, compare il menu **💰 Budget App** → **Mostra il mio token**.*

Ora il foglio contiene le schede: Movimenti, Pianificate, Budget, Categorie, Conti, Saldi, Scenari, Obiettivi, Impostazioni, Regole (le regole per l'import degli estratti conto).

### 2c. Pubblica lo script come "app web"

1. Nell'editor Apps Script, in alto a destra: **Esegui il deployment** → **Nuovo deployment**.
2. Clicca l'ingranaggio accanto a "Seleziona tipo" → **App web**.
3. Compila:
   - **Descrizione**: `v1`
   - **Esegui come**: **Me** (*lo script legge il foglio con i tuoi permessi*)
   - **Chi ha accesso**: **Chiunque** (*l'app deve poterlo chiamare senza login Google; senza il token però non ottiene nulla*)
4. **Esegui il deployment** → copia l'**URL dell'app web** (finisce con `/exec`).

> **Quando aggiorni il codice dello script** (nuove versioni dal repository): **Esegui il deployment** → **Gestisci deployment** → matita ✎ → *Versione*: **Nuova versione** → **Esegui il deployment**. L'URL resta uguale.

## Parte 3 · Pubblica la web app con GitHub Pages

1. Apri il repository su GitHub → scheda **Settings** (in alto).
2. Nel menu a sinistra: **Pages**.
3. In *Build and deployment* → *Source*: **Deploy from a branch**.
4. In *Branch*: scegli **main** e cartella **/ (root)** → **Save**.
   *GitHub prende i file del ramo principale e li pubblica come sito.*
5. Dopo 1–2 minuti, ricarica la pagina: in alto compare "Your site is live at **https://stephj997.github.io/budget-app/**".

Ogni volta che il repository viene aggiornato, il sito si aggiorna da solo in un paio di minuti.

## Parte 4 · Collega l'app al foglio

1. Apri l'app → **Impostazioni** (ingranaggio).
2. Incolla l'**URL dell'app web** e il **token** → **Prova e collega**.
3. Se compare "Collegato a 'Budget personale'", è fatto. Il banner "dati dimostrativi" sparisce.

Il collegamento resta salvato in quel browser. Su ogni altro dispositivo (iPhone, PC dell'ufficio…) ripeti solo questa parte 4.

### Installare l'app sulla schermata Home dell'iPhone

1. Apri l'indirizzo dell'app in **Safari**.
2. Tocca il pulsante **Condividi** (quadrato con la freccia) → **Aggiungi alla schermata Home** → **Aggiungi**.
   *L'app si apre a tutto schermo, senza la barra di Safari.*

---

## Primi passi consigliati

1. **Conti**: aggiungi i tuoi conti (es. *Intesa Sanpaolo*, *Revolut*, un eventuale conto deposito) e il saldo di oggi.
2. **Previsioni → + Voce pianificata**: stipendio, affitto, bollette, abbonamenti, assicurazioni.
3. **Mese → + Budget**: un tetto mensile per le categorie variabili (Ristoranti, Shopping…).
4. Registra le spese con il pulsante **+**. Quando arriva una scadenza, usa **Segna pagato**.
   *Oppure scarica gli estratti conto e caricali in **Importa**: vedi [Importare gli estratti conto](IMPORT.md).*
5. Una volta al mese aggiorna i saldi dei conti (**Conti → Aggiorna saldo**): è il "punto fermo" da cui partono i calcoli.

## Usarla con un altro account Google

Chiunque può usare la stessa web app con il proprio foglio: ripete le parti 1, 2 e 4 sul suo account. Ognuno ha il suo URL e il suo token, quindi vede solo i propri dati.

## Problemi frequenti

| Messaggio | Causa e soluzione |
|---|---|
| *Token non valido* | Token copiato male, o rigenerato. Ricopialo da **💰 Budget App → Mostra il mio token**. |
| *Errore di rete* / non si collega | L'URL deve finire con `/exec`. Controlla che "Chi ha accesso" sia **Chiunque**. |
| *Lo script del tuo foglio va aggiornato* (pagina Importa) | Lo script è di una versione precedente: segui [Aggiornare lo script](IMPORT.md#aggiornare-lo-script). |
| Ho modificato lo script ma non cambia nulla | Serve una **Nuova versione** del deployment (vedi riquadro in 2c). |
| Date spostate di un giorno | Fuso orario del progetto Apps Script e del foglio (File → Impostazioni) su Roma. |
| Ho scritto delle righe direttamente nel foglio | Va benissimo: premi ↻ nell'app. Le righe senza ID ricevono un ID automaticamente. |

## Sicurezza in breve

- Il foglio resta **privato** nel tuo Drive: lo script lo legge con i tuoi permessi.
- Chi non ha il token non ottiene nessun dato, anche se conosce l'URL.
- Il token è salvato solo nel browser dei dispositivi che hai collegato. Se perdi un dispositivo: **💰 Budget App → Genera un nuovo token**, poi ricollega gli altri.
- Il codice dell'app è pubblico su GitHub; i tuoi dati no.
