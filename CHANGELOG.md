# Changelog

## v0.2.0 — 4 dicembre 2026 · Scadenze passate ed entrate
- **Segna pagate in un clic**: in *Mese* il pulsante "✓ Segna pagate le scadute" registra tutte le spese scadute del mese; un avviso (anche in *Panoramica*) permette di segnare insieme quelle di tutti i mesi. Prima di procedere chiede conferma con numero e totale.
- **Entrate senza "pagato"**: le entrate pianificate con data passata contano automaticamente come ricevute (stato *Ricevuta · auto*), senza scrivere nulla nel foglio. Quelle future sono *In arrivo* e si possono segnare *Ricevute* in anticipo. *Correggi* registra l'importo effettivo se diverso.
- Colonna "Pagato" rinominata "Effettivo"; il riquadro Entrate mostra quante sono già ricevute.
- Le scadenze precedenti all'inizio del monitoraggio (primo movimento o saldo) non vengono più segnalate.
- Grafico delle spese senza dati: asse verticale leggibile.

## v0.1.1 — 4 dicembre 2026
- Legende dei grafici a linee: la voce "Totale" ora è tratteggiata come la sua linea (Previsioni e Conti). Le voci di legenda accettano `dash: true` in `legendHTML()`.

## v0.1.0 — 4 dicembre 2026 · Prima versione

**Decisioni prese**
- Dati in un Google Sheet privato, collegato tramite Apps Script pubblicato come app web e protetto da token (nessun login Google nell'app).
- Web app statica su GitHub Pages: HTML/CSS/JavaScript senza fasi di compilazione, per poterla leggere e modificare facilmente.
- "Previste vs pagate" in due modi: voci pianificate da segnare come pagate + tetto mensile (budget) per categoria.
- Liquidità = conti di tipo *Liquidità*; risparmi = conti di tipo *Risparmio*. I giroconti non si registrano: i saldi ripartono dall'ultimo saldo rilevato.
- "Bonifici e trasferimenti" = solo bonifici verso terzi (è una normale categoria di spesa).
- Carta di credito: data di acquisto per i grafici delle spese, *Data addebito* facoltativa per il saldo.
- Obiettivi di risparmio gestiti a mano, separati dai saldi dei conti.
- Scenari e orizzonti modificabili; ogni voce pianificata e ogni budget vale in "Tutti" gli scenari o solo in quelli scelti.
- Entrate previste inserite a mano (voci pianificate); entrate effettive dai movimenti.
- Categorie e sottocategorie modificabili dall'app o dal foglio.
- Niente PIN. Interfaccia in italiano, valuta EUR.

**Contenuto**
- Sezioni: Panoramica, Mese, Analisi (mensile/annuale), Conti, Obiettivi, Previsioni, Impostazioni.
- Modalità dimostrativa con 14 mesi di dati finti.
- Tema chiaro/scuro, layout per telefono, installabile sulla schermata Home.
- Palette delle categorie verificata per daltonismo (chiaro e scuro).
- Test automatici di calcoli e Apps Script (`npm test`).

**Rimandato**
- Import degli estratti conto di Intesa Sanpaolo e Revolut.
- Simulazione degli investimenti.
