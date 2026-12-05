# 💰 Budget personale

Web app per gestire il budget personale con i dati salvati in un **Google Sheet sul tuo Drive**.
Niente server, niente abbonamenti: l'app gira nel browser e parla con il foglio tramite un piccolo Apps Script protetto da un **token segreto**.

**App:** https://stephj997.github.io/budget-app/ · senza collegamento si apre con dati dimostrativi.

## Cosa fa

| Sezione | Contenuto |
|---|---|
| **Panoramica** | liquidità, risparmi, speso ed entrate del mese, spese degli ultimi 12 mesi per categoria, prossime scadenze |
| **Mese** | spese ed entrate previste vs pagate (con scostamento), budget per categoria, movimenti del mese |
| **Analisi** | ripartizione mensile (ciambella e confronto con la media) e annuale (barre per mese e mappa di calore) |
| **Conti** | saldo di ogni conto, liquidità vs risparmi, andamento nel tempo, storico dei saldi |
| **Obiettivi** | traguardi di risparmio impostati a mano, con quanto serve al mese |
| **Importa** | estratti conto CSV/Excel (Revolut, Intesa Sanpaolo, qualsiasi banca), categorie automatiche con regole, revisione e salvataggio in blocco |
| **Previsioni** | proiezione di liquidità e risparmi, scenari confrontabili, orizzonte a scelta, voci una tantum o ricorrenti valide in uno o più scenari |

Funziona da computer e da telefono (installabile sulla schermata Home), con tema chiaro e scuro.

## Iniziare

1. 📖 **[Guida all'installazione](docs/SETUP.md)**: foglio, script, pubblicazione, collegamento (circa 15 minuti)
2. 🧠 **[Come funziona](docs/ARCHITETTURA.md)**: struttura e meccanismi spiegati
3. 📋 **[Il foglio: schede e colonne](docs/MODELLO-DATI.md)**
4. 📥 **[Importare gli estratti conto](docs/IMPORT.md)**

## Ispirazione

Funzioni e grafica prendono spunto da progetti open source:
[Actual Budget](https://github.com/actualbudget/actual) (budget per categoria),
[Firefly III](https://github.com/firefly-iii/firefly-iii) (scadenze, salvadanai, voci ricorrenti),
[Sure / Maybe](https://github.com/we-promise/sure) (panoramica di cash flow e patrimonio),
[ezBookkeeping](https://github.com/mayswind/ezbookkeeping) (interfaccia mobile),
[budgit](https://github.com/kelly9968/budgit) (Google Sheet + Apps Script come backend),
[personal-finance-planner](https://github.com/martintajur/personal-finance-planner) (previsione dei saldi).

## Sviluppo

```bash
npm start   # server locale su http://localhost:8000
npm test    # test dei calcoli e dell'Apps Script
```
Nessuna dipendenza da installare: HTML, CSS e JavaScript puri. Grafici con [Chart.js](https://www.chartjs.org/) (MIT), lettura Excel con [SheetJS](https://sheetjs.com) (Apache-2.0): entrambe copiate in `vendor/`.

## Prossimi passi

- [x] Import degli estratti conto (CSV/Excel di Intesa Sanpaolo e Revolut) con riconoscimento automatico delle categorie
- [ ] Simulazione di decisioni di investimento
- [x] Regole automatiche di categorizzazione (es. "Esselunga" → Spese per la casa)

Vedi [CHANGELOG.md](CHANGELOG.md) per lo storico delle versioni.
