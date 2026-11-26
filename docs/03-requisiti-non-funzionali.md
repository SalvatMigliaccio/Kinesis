# 03 — Requisiti non funzionali

> Stato: bozza v0.4 — 26/11/2026 · Le priorità sono MoSCoW, come in [02](02-requisiti-funzionali.md).

## RNF-SEC — Sicurezza

Modello delle minacce (sintesi): **(T1)** tablet perso o rubato; **(T2)** persona in studio che prende il tablet sbloccato; **(T3)** file di backup finito in mani sbagliate (account Google compromesso, chiavetta persa); **(T4)** altre app sul dispositivo; **(T5)** dati in chiaro in log, cache o screenshot. Fuori dal modello: dispositivo con root/jailbreak compromesso da malware mirato.

| ID | Requisito | Priorità | Minaccia |
|---|---|---|---|
| RNF-SEC-01 | L'accesso all'app richiede il **codice di accesso** (PIN ≥ 6 cifre o password ≥ 8 caratteri) o la **biometria** a ogni apertura e dopo ogni blocco. Il codice **non** viene salvato in chiaro: si conserva solo un verificatore derivato con KDF lenta (Argon2id, oppure scrypt) e salt casuale, in secure storage. | Must | T1, T2 |
| RNF-SEC-02 | Blocco automatico dopo inattività (default 5 minuti) e dopo 30 secondi in background (RF-ACC-03). | Must | T2 |
| RNF-SEC-03 | Database cifrato a riposo con **SQLCipher** (AES-256). La chiave del DB è una chiave casuale da 256 bit generata al primo avvio e salvata in **expo-secure-store**, quindi protetta da Android Keystore o iOS Keychain, con accessibilità "solo questo dispositivo, dopo il primo sblocco". La chiave del DB **non** deriva dal codice di accesso, così cambiarlo non richiede di ricifrare il DB (ADR-05). | Must | T1, T4 |
| RNF-SEC-04 | La biometria (expo-local-authentication) è solo un modo comodo per sbloccare l'app, non una chiave crittografica. Se la biometria del dispositivo cambia, serve di nuovo il codice. | Must | T2 |
| RNF-SEC-05 | Tentativi di codice errati: ritardo crescente dopo 5 errori (RF-ACC-02). Nessuna cancellazione automatica. | Must | T2 |
| RNF-SEC-06 | **Screenshot consentiti** (D-15): niente `FLAG_SECURE`. *(Could)* Anteprima nelle app recenti nascosta dove il sistema lo permette senza bloccare gli screenshot (Android 13+ `setRecentsScreenshotEnabled(false)`; iOS: schermata di copertura in background). ⚠️ A-23 | Could | T5 |
| RNF-SEC-07 | Nessun dato personale nei log, nei messaggi di errore o nei report di crash. Nell'MVP non c'è nessun servizio di crash reporting remoto; se ne verrà aggiunto uno (es. Sentry), dovrà essere opt-in e con i dati personali rimossi. | Must | T5 |
| RNF-SEC-08 | Le uniche connessioni di rete dell'app sono verso **Google** (accesso OAuth e Google Drive API) per il backup. Nessuna analytics o telemetria. ⚠️ A-24 | Must | T4 |
| RNF-SEC-12 | I token di accesso a Google sono gestiti dalla libreria di Google Sign-In o salvati in secure storage, mai nel DB o nei log. Si chiede il permesso minimo (`drive.file`: solo i file creati dall'app). | Must | T3, T4 |
| RNF-SEC-09 | Backup automatico di sistema disattivato (`android:allowBackup=false`), perché il DB è cifrato con una chiave legata al dispositivo e quindi un suo backup di sistema sarebbe inutile e fuorviante. Il solo backup supportato è quello di RF-BAK. | Must | T3 |
| RNF-SEC-10 | I file temporanei (export Excel e backup in preparazione) vengono scritti nella cache dell'app e cancellati dopo la condivisione o al successivo avvio. | Should | T5 |
| RNF-SEC-11 | Le dipendenze vengono controllate per vulnerabilità note a ogni rilascio (`npm audit` o equivalente). | Should | — |

## RNF-PRI — Privacy e GDPR

> ⚠️ Questa sezione non è una consulenza legale. Va condivisa con la fisioterapista, ed eventualmente con il suo consulente, prima del rilascio.

### RNF-PRI-01 — Ruoli
- **Titolare del trattamento**: la fisioterapista.
- Lo sviluppatore **non** è responsabile del trattamento, perché non ha accesso ai dati: nessun server, nessuna telemetria. Se in futuro offrisse assistenza con accesso ai dati (es. per recuperare un backup), andrebbe valutata una nomina a responsabile (art. 28).
- L'app carica su **Google Drive** (account della titolare) solo il backup **cifrato end-to-end**: Google conserva un file illeggibile senza il codice di accesso e vede solo i metadati (nome file, dimensione, data). È comunque un trattamento affidato a un fornitore scelto dalla titolare (Google come fornitore cloud, con server anche extra-UE). Gli obblighi verso i pazienti (informativa, registro) sono della titolare e restano **fuori dall'ambito dell'app** (D-13).

### RNF-PRI-02 — Inventario dei dati trattati

| Dato | Categoria | Finalità | Base giuridica (indicativa) | Obbligatorio |
|---|---|---|---|---|
| Nome, cognome | Identificativo | Gestire gli appuntamenti e identificare il paziente | Esecuzione del contratto (art. 6.1.b) | Sì |
| Telefono | Contatto | Contatto e promemoria WhatsApp | Esecuzione del contratto | No |
| Email | Contatto | Contatto | Esecuzione del contratto | No |
| Codice fiscale | Identificativo | Anagrafica, per uso della professionista (non viene esportato) | Obbligo legale (art. 6.1.c) | No |
| Note amministrative | Libero | Annotazioni organizzative (es. "preferisce il pomeriggio") | Esecuzione del contratto | No |
| Appuntamenti (date, orari, tipo di trattamento, stato) | **Potenzialmente relativo alla salute** | Organizzare l'agenda | Art. 9.2.h (finalità di cura) | Sì |
| Pagamenti (importi, date, metodi) | Economico | Contabilità e adempimenti fiscali | Obbligo legale | Sì |

### RNF-PRI-03 — Dati sanitari impliciti (attenzione)
Anche senza cartella clinica, il **fatto** che una persona sia paziente di una fisioterapista, e soprattutto il **nome del trattamento**, possono rivelare informazioni sulla salute (art. 9 GDPR). Quindi:
- i tipi di trattamento vanno chiamati in modo generico ("Seduta 45'", "Terapia manuale"), non con la patologia ("Riabilitazione LCA"): l'app lo suggerisce in RF-IMP-04;
- le note amministrative mostrano l'avviso "Non inserire informazioni cliniche";
- il testo dei promemoria WhatsApp di default non menziona il trattamento;
- questi dati giustificano le misure di RNF-SEC (cifratura, blocco).

### RNF-PRI-04 — Minimizzazione e conservazione
- Solo nome e cognome sono obbligatori.
- **Conservazione**: i dati collegati a pagamenti vanno di norma conservati per gli adempimenti fiscali (la durata è una scelta della titolare, D-12). L'app non cancella mai nulla da sola: il paziente con storico si archivia (RF-PAZ-03).
- *(Could, M7)* Funzione "Anonimizza paziente", che sostituisce nome, contatti e note con un identificativo e mantiene importi e date.

### RNF-PRI-05 — Dati che escono dall'app
- **Backup**: sempre cifrati (RNF-BAK-02).
- **Export Excel**: **non cifrato**, per necessità (deve essere leggibile dal commercialista). Contiene **solo nome e importo** dei pagamenti del mese (D-22), quindi ha un rischio ridotto. L'app mostra comunque un avviso prima di condividerlo (RF-REP-06 CA3).
- **WhatsApp**: il testo del messaggio passa a WhatsApp, che è un servizio terzo scelto dall'utente; il default contiene solo nome, data e ora.

### RNF-PRI-06 — Informativa
Fuori dall'ambito: l'app è usata solo dalla fisioterapista e non gestisce informative né consensi (D-13).

## RNF-BAK — Backup e ripristino

| ID | Requisito | Priorità |
|---|---|---|
| RNF-BAK-01 | Il backup è un **file autonomo** che non dipende da chiavi salvate sul dispositivo: è leggibile su un nuovo dispositivo, dopo una reinstallazione e su un'altra piattaforma (Android → iOS) conoscendo solo il codice di accesso. | Must |
| RNF-BAK-02 | Cifratura **AES-256-GCM** (cifratura autenticata, che rileva manomissioni e corruzioni) con chiave derivata dal **codice di accesso** (PIN o password) tramite **Argon2id** (memoria ≥ 64 MB, parametri calibrati per circa 1 s sul tablet di riferimento), oppure scrypt come alternativa, con un salt casuale generato all'installazione e rigenerato a ogni cambio del codice (RNF-BAK-10); nonce casuale per ogni backup. I parametri della KDF sono salvati nell'intestazione del file, così possono crescere nelle versioni future. | Must |
| RNF-BAK-03 | ⚠️ **Rischio accettato (decisione dell'utente)**: se il codice è un PIN di 6 cifre (10⁶ combinazioni), chi ottiene il file può provarle tutte in tempi gestibili anche con una KDF da circa 1 s. Con una **password** il rischio scende molto. Mitigazioni: l'app consiglia la password (RF-ACC-01); rifiuto di PIN e password banali; Argon2id costoso in memoria; account Google con verifica in due passaggi (consigliata nella configurazione del backup). Vedi R-01 in [07](07-rischi-e-domande-aperte.md). | Must |
| RNF-BAK-04 | Formato **logico e versionato** (ADR-06): intestazione in chiaro (magic number, versione del formato, versione dello schema, parametri della KDF, salt, nonce) seguita dal contenuto cifrato (dump JSON compresso di tutte le tabelle, più impostazioni e checksum). | Must |
| RNF-BAK-05 | Destinazione principale: **Google Drive API v3** con scope `drive.file`, cartella "Kinesis Backup", caricamento *resumable*. Destinazione secondaria (Should): selettore di file di sistema (Storage Access Framework su Android, app File su iOS). L'app non chiede permessi di accesso generale allo storage né a tutto il Drive. | Must |
| RNF-BAK-10 | **Backup automatico senza chiedere il codice**: al momento della configurazione (e a ogni cambio del codice) l'app deriva la **chiave del backup** = Argon2id(codice, salt dell'installazione) e la salva in secure storage, così il backup periodico non deve chiedere il codice. Salt e parametri vanno nell'intestazione del file. Il codice in chiaro non viene mai salvato. | Must |
| RNF-BAK-11 | Il backup automatico parte **dopo lo sblocco** se è scaduto (affidabile, perché l'app si apre ogni giorno); i task in background (WorkManager, BGTaskScheduler) sono solo un aiuto in più, perché il sistema non garantisce quando vengono eseguiti. | Must |
| RNF-BAK-12 | Il progetto OAuth su Google Cloud deve essere **pubblicato in produzione**: in stato "Testing" le autorizzazioni scadono dopo 7 giorni e il backup automatico si interromperebbe. Da verificare se lo scope `drive.file` richiede la verifica dell'app da parte di Google (T-06). | Must |
| RNF-BAK-06 | Un backup di 5 anni di dati (circa 10.000 appuntamenti e 2.000 pazienti) occupa meno di 5 MB e richiede meno di 10 s, escluso il caricamento su Drive. | Should |
| RNF-BAK-07 | Il ripristino è all-or-nothing: tutto avviene in una transazione, oppure si costruisce un DB temporaneo che sostituisce quello attuale solo se tutto va a buon fine. | Must |
| RNF-BAK-08 | **Backup automatico locale prima di ogni migrazione** dello schema (copia nella memoria privata dell'app, si conservano le ultime 3). Non sostituisce il backup esterno, perché non sopravvive alla disinstallazione. | Must |
| RNF-BAK-09 | Un test automatico verifica a ogni rilascio il ciclo "backup → reinstallazione simulata → ripristino → confronto dei dati", anche partendo da backup creati con versioni precedenti (si conserva un archivio di backup di test per ogni versione dello schema). | Must |

## RNF-INT — Integrità dei dati

| ID | Requisito | Priorità |
|---|---|---|
| RNF-INT-01 | Lo schema del DB è versionato; le migrazioni sono generate e tenute nel repository (drizzle-kit), sono **solo in avanti** e vengono applicate all'avvio prima di mostrare dati. | Must |
| RNF-INT-02 | Ogni migrazione gira in una transazione. Se fallisce, l'app non parte in uno stato inconsistente: mostra un errore, conserva il DB precedente e offre di esportare un backup. | Must |
| RNF-INT-03 | Le migrazioni distruttive (rimozione di colonne o tabelle) sono vietate per almeno una versione: prima si smette di usare il campo, poi lo si rimuove (pattern expand/contract). | Should |
| RNF-INT-04 | Vincoli nel DB: chiavi esterne attive (`PRAGMA foreign_keys=ON`), `CHECK` sugli importi (≥ 0) e sugli stati; il controllo delle ripartizioni dei pagamenti avviene nel livello dati, dentro transazioni. Le sovrapposizioni degli appuntamenti sono ammesse (RF-CAL-06). | Must |
| RNF-INT-05 | Gli importi sono interi in **centesimi di euro**, mai numeri a virgola mobile. | Must |
| RNF-INT-06 | Date e ore sono salvate come istanti UTC (ISO 8601); i giorni interi (chiusure, data di incasso) come date locali `AAAA-MM-GG`. Fuso di riferimento: Europe/Rome; il passaggio all'ora legale non sposta gli appuntamenti né crea slot duplicati. ⚠️ A-07 | Must |
| RNF-INT-07 | Gli aggiornamenti OTA (EAS Update), se usati, non possono contenere migrazioni: una nuova migrazione richiede una nuova build (ADR-09). | Must |
| RNF-INT-08 | Ogni record ha `created_at` e `updated_at`. Le eliminazioni di entità con storico sono logiche (`archived_at` / `deleted_at`). | Must |

## RNF-USA — Usabilità

| ID | Requisito | Priorità |
|---|---|---|
| RNF-USA-01 | Layout ottimizzato per **tablet in orizzontale** (es. calendario e pannello di dettaglio affiancati), utilizzabile anche in verticale e su smartphone, con layout ad una colonna sotto i 600 dp di larghezza. | Must |
| RNF-USA-02 | Numero massimo di tocchi: nuovo appuntamento ≤ 3, segna pagato ≤ 2, segna svolto ≤ 2, WhatsApp ≤ 2 partendo dal calendario. | Must |
| RNF-USA-03 | Area toccabile minima di 48×48 dp; testo base ≥ 16 sp; supporto all'ingrandimento del testo di sistema fino al 130% senza rompere il layout. | Must |
| RNF-USA-04 | Contrasto WCAG AA (4,5:1 per il testo); lo stato non è comunicato solo dal colore (RF-CAL-12); etichette di accessibilità in italiano. | Should |
| RNF-USA-05 | Tutti i testi in italiano; formati `gg/mm/aaaa`, `HH:mm` (24 ore), `1.234,50 €`; settimana che inizia di lunedì; nomi di giorni e mesi in italiano. | Must |
| RNF-USA-06 | Le azioni distruttive o di massa chiedono conferma; le azioni frequenti e reversibili usano un avviso con "Annulla" invece di una conferma. | Must |
| RNF-USA-07 | Tema chiaro (Must); tema scuro che segue il sistema (Could). | Should |
| RNF-USA-08 | La tastiera numerica si apre automaticamente per PIN, importi e telefono. | Must |
| RNF-USA-09 | Gli appuntamenti sovrapposti restano leggibili e toccabili (larghezza minima del blocco ≥ 48 dp). | Must |

## RNF-PERF — Prestazioni

Dataset di riferimento per i test: **5 anni**, 2.000 pazienti, 12.000 appuntamenti, 10.000 pagamenti. Banco di prova: un tablet Android di fascia media qualsiasi (D-08: nessun modello specifico).

| ID | Requisito | Priorità |
|---|---|---|
| RNF-PERF-01 | Avvio a freddo fino alla schermata di sblocco < 2 s; dallo sblocco alla vista di oggi < 1 s. | Must |
| RNF-PERF-02 | Cambio di giorno o settimana < 300 ms; drag & drop a 60 fps (animazioni sul thread UI con Reanimated), anche con appuntamenti sovrapposti. | Must |
| RNF-PERF-03 | Ricerca pazienti < 100 ms per ogni tasto premuto. | Must |
| RNF-PERF-04 | Report annuali < 1 s. | Must |
| RNF-PERF-05 | Indici su `appointment(start_at)`, `appointment(patient_id, start_at)`, `payment(paid_on)`, `payment(patient_id)`, `payment(series_id)`, `appointment_item(appointment_id)`, `appointment_item(series_id)` e `payment_allocation(appointment_item_id)`; colonna di ricerca normalizzata per i pazienti. | Must |
| RNF-PERF-06 | Il calendario carica solo l'intervallo visibile più uno di margine (finestra), non tutti gli appuntamenti. | Must |

## RNF-COMP — Compatibilità e distribuzione

| ID | Requisito | Priorità |
|---|---|---|
| RNF-COMP-01 | Android: versione minima pari a quella supportata dall'SDK Expo in uso; nessun modello di tablet specifico (D-08). | Must |
| RNF-COMP-02 | Distribuzione Android come **APK** firmato e installato direttamente (profilo EAS `preview` o `production` con `buildType: apk`). Il keystore di firma è custodito in EAS **e** in una copia di riserva offline: senza la stessa chiave gli aggiornamenti non si installano sopra la versione precedente, e una disinstallazione cancella i dati. | Must |
| RNF-COMP-03 | iOS (fase successiva): stessa codebase; distribuzione tramite TestFlight o App Store (serve un account Apple Developer). Nessuna funzione deve dipendere da API solo Android senza un'alternativa iOS. | Should |
| RNF-COMP-04 | Smartphone: tutte le funzioni sono usabili; layout ad una colonna. | Should |

## RNF-MAN — Manutenibilità

| ID | Requisito | Priorità |
|---|---|---|
| RNF-MAN-01 | TypeScript `strict`; lint e formattazione automatici; nessun `any` implicito. | Must |
| RNF-MAN-02 | La logica di dominio (layout dei sovrapposti, righe di trattamento, contatori dei cicli, ripartizioni e anticipi, saldi, resoconti) è in moduli puri, indipendenti da React Native, coperti da test unitari (obiettivo ≥ 90% delle righe del dominio). | Must |
| RNF-MAN-03 | Test di integrazione sul livello dati (migrazioni, vincoli, backup e ripristino), con un mock dell'API di Drive. | Must |
| RNF-MAN-04 | Versionamento semantico; changelog in italiano per l'utente a ogni APK. | Should |
| RNF-MAN-05 | Testi dell'interfaccia centralizzati in un unico punto (A-13). | Should |
