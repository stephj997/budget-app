# Il foglio Google: schede e colonne

Ogni scheda è una tabella. La prima riga contiene le intestazioni: **non rinominarle** (l'app le cerca per nome), ma puoi spostarle o aggiungere colonne tue.
Le colonne **ID** le gestisce l'app: se scrivi una riga a mano lasciale vuote, l'ID viene assegnato al primo caricamento.

## Movimenti — spese ed entrate effettive
| Colonna | Esempio | Note |
|---|---|---|
| ID | `k3f9a1b2` | automatico |
| Data | 04/12/2026 | data della spesa (conta per i grafici) |
| Data addebito | 15/01/2027 | facoltativa: carta di credito, conta per il saldo |
| Descrizione | Cena da Mario | |
| Tipo | Spesa / Entrata | |
| Categoria | Ristoranti | dal foglio Categorie |
| Sottocategoria | | facoltativa |
| Importo | 45,50 | **sempre positivo**: il segno lo dà il Tipo |
| Conto | Intesa conto corrente | nome dal foglio Conti; vuoto = primo conto Liquidità |
| ID pianificata | `p8d2...` | collega il movimento alla scadenza che paga |
| Note | | |
| ID import | `imp-1x9k3a` | impronta del movimento importato da un estratto conto: evita i doppioni. Vuota per i movimenti inseriti a mano |

## Pianificate — spese ed entrate previste (una tantum o ricorrenti)
| Colonna | Esempio | Note |
|---|---|---|
| Descrizione, Tipo, Categoria, Sottocategoria, Importo, Conto | | come sopra |
| Frequenza | Mensile | Una tantum, Mensile, Bimestrale, Trimestrale, Quadrimestrale, Semestrale, Annuale |
| Giorno del mese | 27 | vuoto = giorno della data inizio; 31 = sempre fine mese |
| Data inizio | 27/01/2026 | per *Una tantum* è la data della voce |
| Data fine | | vuoto = senza fine |
| Scenari | `Tutti` oppure `Base; Auto nuova` | in quali scenari vale |
| Attiva | Sì / No | "No" la sospende senza cancellarla |

## Budget — tetto mensile per categoria
| Colonna | Esempio | Note |
|---|---|---|
| Categoria | Ristoranti | |
| Importo mensile | 250 | |
| Dal / Al | 01/01/2026 / vuoto | periodo di validità; se ci sono più righe vince il "Dal" più recente |
| Scenari | Tutti | si può avere un budget diverso per scenario |

## Categorie
Una riga per categoria principale (*Sottocategoria* vuota) e una riga per ogni sottocategoria.
| Colonna | Esempio |
|---|---|
| Tipo | Spesa / Entrata |
| Categoria | Spese per la casa |
| Sottocategoria | Bollette |
| Colore | #257de0 (solo per le principali) |
| Ordine | 1 (ordine nei grafici) |

## Conti
| Colonna | Esempio | Note |
|---|---|---|
| Nome | Revolut | usato in Movimenti, Saldi, Pianificate |
| Tipo | Liquidità / Risparmio | decide dove compare il saldo |
| Istituto | Revolut | informativo |
| Rendimento annuo % | 2,5 | interessi nelle previsioni |
| Colore, Attivo | | |

## Saldi — saldi letti dalla banca
| Colonna | Esempio |
|---|---|
| Data | 30/11/2026 |
| Conto | Revolut |
| Saldo | 1.250,00 |
| Note | |

## Scenari
| Colonna | Esempio | Note |
|---|---|---|
| Nome | Auto nuova | |
| Descrizione | | |
| Orizzonte (mesi) | 60 | durata della previsione |
| Includi budget variabili | Sì / No | se "No" conta solo le voci pianificate |
| Colore | | colore della linea nel confronto |
| Principale | Sì / No | quello usato nelle viste del mese (uno solo) |

## Obiettivi
| Colonna | Esempio |
|---|---|
| Nome | Fondo emergenza |
| Importo obiettivo | 10.000 |
| Accantonato | 4.500 |
| Data obiettivo | 31/12/2027 |
| Colore, Note | |

## Impostazioni
Coppie chiave/valore. Per ora: `Valuta` = `EUR`.

## Regole — categorie automatiche per l'import
Usate dalla pagina **Importa**. Si provano in ordine di *Ordine*: vince la prima che corrisponde. Spiegazione completa in [IMPORT.md](IMPORT.md#3--le-regole).
| Colonna | Esempio | Note |
|---|---|---|
| ID | `r7c2...` | automatico |
| Ordine | 200 | più basso = provata prima |
| Contiene | `esselunga \| carrefour` | alternative separate da ` \| `; `/.../` = espressione regolare |
| Azione | Categorizza / Escludi | |
| Categoria | Spese per la casa | |
| Sottocategoria | Spesa alimentare | facoltativa |
| Segno | Uscita / Entrata | vuoto = entrambe |
| Conto | Intesa | facoltativo |
| Nuova descrizione | Rata mutuo | facoltativa |
| Note | | |
| Attiva | Sì / No | |
