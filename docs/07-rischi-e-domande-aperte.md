# 07 — Rischi, assunzioni e domande aperte

> Stato: bozza v0.4 — 26/11/2026 (aggiornata con il terzo giro di risposte)
> Scala: Probabilità / Impatto = **A**lta, **M**edia, **B**assa.

## 1. Registro dei rischi

| ID | Rischio | P | I | Mitigazione | Riferimenti |
|---|---|---|---|---|---|
| R-01 | **Backup cifrato con il codice di accesso**: con un PIN di 6 cifre, chi ottiene il file `.kbak` (es. da un account Google compromesso) può provare tutte le combinazioni. | M | A | L'app consiglia la password; rifiuto dei codici banali; Argon2id; consiglio di attivare la verifica in due passaggi su Google. | RNF-BAK-03, ADR-05/06 |
| R-02 | **Codice dimenticato**: nessun recupero possibile; i backup diventano illeggibili. | M | A | Avviso al primo avvio e a ogni cambio; se la biometria funziona ancora si imposta un nuovo codice, che lancia subito un nuovo backup. | RF-ACC-01, RF-ACC-04 |
| R-03 | **Backup automatico fermo in silenzio** (token Google scaduto, rete assente) e poi il tablet si rompe. | M | A | Backup dopo lo sblocco; avviso di backup scaduto con un messaggio specifico per Drive; app OAuth in produzione. | RF-BAK-02, RF-BAK-05, RNF-BAK-12 |
| R-04 | **Libreria calendario** con drag & drop poco fluido, o che non affianca bene gli eventi sovrapposti. | M | A | Spike in M0; adattatore `CalendarView`; fallback. | ADR-04 |
| R-05 | **SQLCipher + Drizzle + migrazioni** non compatibili con l'SDK Expo in uso. | B | A | Spike in M0; piano B op-sqlite. | ADR-02/03 |
| R-06 | **Migrazione fallita** durante un aggiornamento. | B | A | Transazioni; backup prima della migrazione; test su DB di ogni versione. | RNF-INT, RNF-BAK-08 |
| R-07 | **Aggiornamento OTA incompatibile** con lo schema del DB. | B | A | OTA solo per correzioni JS; di default solo APK. | ADR-09 |
| R-08 | **Firma dell'APK persa o cambiata**: l'aggiornamento non si installa e il login Google smette di funzionare. | B | A | Keystore EAS più una copia offline; impronta SHA-1 documentata. | RNF-COMP-02, ADR-11 |
| R-09 | **Requisiti di Google** per l'app OAuth più onerosi del previsto. | M | M | Scope `drive.file`; spike in M0 (T-06); alternativa su file / USB. | ADR-11 |
| R-10 | **Eliminare una seduta pagata** per errore fa "sparire" la seduta dallo storico. | M | B | Conferma più "Annulla" per 5 secondi; le quote pagate tornano all'anticipo o al credito (nessun incasso perso). | RF-CAL-15 |
| R-11 | **Sedute con più trattamenti**: calcoli di cicli, anticipi e resoconti più complessi e soggetti a errori. | M | M | Logica nel dominio puro con test dedicati (seduta condivisa da due cicli, anticipo su una sola riga). | RF-CAL-17, §5 di [04](04-modello-dati.md) |
| R-12 | **"Da incassare" gonfiato** dalle sedute future che poi non si svolgono e restano in calendario. | M | B | Dettaglio "già svolte / future"; gli appuntamenti passati ancora Programmati sono evidenziati come "da aggiornare". | RF-REP-04, RF-CAL-11 |
| R-13 | **Dati sanitari impliciti** (nomi dei trattamenti, note). | M | M | Suggerimenti nell'interfaccia; cifratura; testo WhatsApp neutro. | RNF-PRI-03 |
| R-14 | **File Excel non cifrato** condiviso. | A | B | Contiene solo nome e importo; avviso prima della condivisione. | RF-REP-06 |
| R-15 | **Ora legale e confini di settimana e mese**: visite, incassi o "promemoria di domani" attribuiti al giorno sbagliato. | M | M | Calcoli sui confini locali di Europe/Rome; test sulle date di cambio dell'ora. | §5.7 di [04](04-modello-dati.md) |
| R-16 | **Calendario affollato** con molti appuntamenti sovrapposti. | M | M | Larghezza minima dei blocchi, "+N", prova d'uso dopo M2. | RF-CAL-06 |
| R-17 | **Adozione**: la fisioterapista continua a usare la carta. | M | A | Prove d'uso dopo M2 e M4; un periodo di doppio uso. | MS-01…06 |
| R-18 | **Sviluppatore unico** (bus factor). | M | M | Documentazione, ADR, test, keystore documentato. | — |
| R-19 | **Versione iOS** da fare dopo (Google Sign-In, Face ID, account Apple). | M | M | Nessuna API solo Android senza alternativa. | RNF-COMP-03 |

## 2. Assunzioni ancora aperte

| ID | Assunzione | Verifica |
|---|---|---|
| A-01 | Un solo dispositivo attivo alla volta; il passaggio avviene tramite backup/ripristino. | — |
| A-04 | "Da incassare" è calcolato e non è uno stato del pagamento. | T-03 |
| A-07 | Fuso orario fisso Europe/Rome. | — |
| A-08 | Telefoni con +39 di default, numeri esteri accettati; promemoria tramite link `wa.me`. | — |
| A-10 | Codice fiscale facoltativo, con validazione non bloccante e non esportato. | — |
| A-11 | Un paziente con storico si archivia, non si cancella. | — |
| A-13 | Solo italiano, testi centralizzati. | — |
| A-18 | PIN banali e password comuni rifiutati. | — |
| A-19 | Codice errato: solo un ritardo crescente. | — |
| A-20 | Griglia di default di 30 minuti. | — |
| A-28 | Calendario mostrato di default dalle 07:00 alle 21:00, da lunedì a sabato. | — |
| A-31 | Avviso di backup scaduto dopo la frequenza + 3 giorni. | T-08 |

### Assunzioni risolte o superate
A-02 (sovrapposizioni → ammesse), A-03 (listino compilato da lei), A-05 (criterio di cassa: decisione nostra, D-11 non rilevante), A-06 (regole di addebito → rimosse: le disdette si eliminano), A-09 (CSV non necessario, D-22), A-12 (blocco dopo 5 minuti: confermato), A-14 (prenotazione dei pazienti: esclusa, l'app è solo per la fisioterapista), A-15 (usa Google Drive), A-16 (nessun modello di tablet specifico), A-17 e A-21 (niente orari di lavoro), A-22 (contanti e carta), A-23 (screenshot consentiti), A-24 (rete solo verso Google), A-25 (informativa fuori dall'ambito dell'app), A-26 (**superata**: il "da incassare" comprende le sedute future), A-29 (più cicli contemporanei: confermato), A-27 (un solo codice più la biometria se supportata: confermato, T-07), A-30 (superata: un'assenza si elimina dal calendario, D-20), A-32 (confermata: una seduta con più trattamenti è una sola visita, D-21), A-33 (superata: al commercialista vanno i pagamenti del mese, D-22).

## 3. Domande per la fisioterapista

### Risolte
| ID | Esito |
|---|---|
| D-01 | Nessun orario di lavoro: il calendario lo gestisce lei. |
| D-02 | Prezzi per trattamento, nella pagina che compila lei. |
| D-03 | Sovrapposizioni ammesse. |
| D-04 / D-04b | Prezzo modificabile nell'evento; anticipi sul ciclo; sedute del ciclo sempre aumentabili; **"da incassare" comprende le sedute future**. |
| D-05 | Le disdette non si gestiscono: la seduta si elimina dal calendario. |
| D-06 | Contanti o carta. |
| D-07 | Backup su Google Drive, settimanale o mensile. |
| D-08 | Il modello del tablet non è rilevante. |
| D-09 / D-09b | Numeri reali: promemoria il giorno prima. Testo di default scelto da noi (RF-PRO-01), modificabile nelle impostazioni. |
| D-10 / D-22 | Al commercialista servono solo i **pagamenti del mese** (nome e importo), in Excel. Nient'altro. |
| D-14 | Si parte da zero: nessuna importazione. |
| D-20 | Un'assenza si elimina dal calendario: una visita in meno. Lo stato "Non presentato" è rimosso. |
| D-11, D-12, D-13, D-16, D-18 | Non rilevanti (l'app è solo per la fisioterapista). |
| D-15 / D-15b | Screenshot consentiti; blocco automatico dopo 5 minuti. |
| D-17 | Più metodi di sblocco: PIN, password, biometria. |
| D-19 | Sì, più cicli contemporanei, anche nello stesso appuntamento. |

### Ancora aperte
Nessuna: i requisiti sono completi per passare all'architettura. D-21 risolta: una seduta con più trattamenti conta come **una sola visita**.

## 4. Domande per lo sviluppatore (decisioni tecniche aperte)

- **T-01** SDK Expo di partenza.
- **T-02** Account EAS e custodia del keystore (serve anche per l'impronta SHA-1 di Google).
- **T-03** Conferma di A-04 (nessuno stato "da incassare" sul pagamento).
- **T-04** Esito degli spike sul calendario (ADR-04) e su SQLCipher + Drizzle (ADR-02/03).
- **T-05** Libreria KDF e calibrazione dei parametri.
- **T-06** Progetto Google Cloud: proprietario (consigliato un account dedicato all'app), classificazione di `drive.file`, pubblicazione in produzione.
- ~~T-07~~ Risolta: un solo codice (PIN o password) più la biometria, se il dispositivo la supporta.
- **T-08** Conferma di A-31: soglia dell'avviso di backup scaduto.
