# 03 — Requisiti non funzionali

> Stato: bozza v0.9 — 11/12/2026 (vendita solo su Google Play; recupero con lo sblocco del tablet) · Le priorità sono MoSCoW, come in [02](02-requisiti-funzionali.md).

## RNF-SEC — Sicurezza

Modello delle minacce (sintesi): **(T1)** tablet perso o rubato; **(T2)** persona in studio che prende il tablet sbloccato; **(T3)** file di backup finito in mani sbagliate (account Google compromesso, chiavetta persa); **(T4)** altre app sul dispositivo; **(T5)** dati in chiaro in log, cache, galleria fotografica o screenshot; **(T6)** paziente presente in studio che vede documenti clinici di altri. Fuori dal modello: dispositivo con root/jailbreak compromesso da malware mirato.

| ID | Requisito | Priorità | Minaccia |
|---|---|---|---|
| RNF-SEC-01 | L'accesso all'app richiede il **codice di accesso** (PIN ≥ 6 cifre o password ≥ 8 caratteri) o la **biometria** a ogni apertura e dopo ogni blocco. Il codice **non** viene salvato in chiaro: si conserva solo un verificatore derivato con KDF lenta (Argon2id, oppure scrypt) e salt casuale, in secure storage. | Must | T1, T2 |
| RNF-SEC-02 | Blocco automatico dopo inattività (default 5 minuti) e dopo 30 secondi in background (RF-ACC-03). | Must | T2 |
| RNF-SEC-03 | Database cifrato a riposo con **SQLCipher** (AES-256). La chiave del DB è una chiave casuale da 256 bit generata al primo avvio e salvata in **expo-secure-store**, quindi protetta da Android Keystore o iOS Keychain, con accessibilità "solo questo dispositivo, dopo il primo sblocco". La chiave del DB **non** deriva dal codice di accesso, così cambiarlo non richiede di ricifrare il DB (ADR-05). | Must | T1, T4 |
| RNF-SEC-04 | La biometria (expo-local-authentication) è solo un modo comodo per sbloccare l'app, non una chiave crittografica. Se la biometria del dispositivo cambia, serve di nuovo il codice. | Must | T2 |
| RNF-SEC-05 | Tentativi di codice errati: ritardo crescente dopo 5 errori (RF-ACC-02). Nessuna cancellazione automatica. | Must | T2 |
| RNF-SEC-06 | **Screenshot consentiti** nell'agenda e nelle altre schermate (D-15). **Nelle schermate della cartella clinica** (elenco, visualizzatore) screenshot e anteprima nelle app recenti sono **bloccati** (`FLAG_SECURE` attivato solo mentre la schermata è aperta; su iOS, copertura in background). ⚠️ A-43 | Must | T5, T6 |
| RNF-SEC-07 | Nessun dato personale nei log, nei messaggi di errore o nei report di crash. Nell'MVP non c'è nessun servizio di crash reporting remoto; se ne verrà aggiunto uno (es. Sentry), dovrà essere opt-in e con i dati personali rimossi. | Must | T5 |
| RNF-SEC-08 | Le uniche connessioni di rete dell'app sono verso **Google** (accesso OAuth e Google Drive API) per il backup. Nessuna analytics o telemetria. ⚠️ A-24 | Must | T4 |
| RNF-SEC-12 | I token di accesso a Google sono gestiti dalla libreria di Google Sign-In o salvati in secure storage, mai nel DB o nei log. Si chiede il permesso minimo (`drive.file`: solo i file creati dall'app). | Must | T3, T4 |
| RNF-SEC-09 | Backup automatico di sistema disattivato (`android:allowBackup=false`), perché il DB è cifrato con una chiave legata al dispositivo e quindi un suo backup di sistema sarebbe inutile e fuorviante. Il solo backup supportato è quello di RF-BAK. | Must | T3 |
| RNF-SEC-10 | I file temporanei (export Excel, backup in preparazione, documenti decifrati per visualizzazione o condivisione) vengono scritti nella cache privata dell'app e cancellati dopo l'uso, al blocco e al successivo avvio. | Must | T5 |
| RNF-SEC-13 | **Documenti cifrati a riposo**: ogni file della cartella clinica (e la sua miniatura) è cifrato con **AES-256-GCM** con una **chiave casuale per file**, salvata solo nella riga del documento dentro il DB cifrato con SQLCipher. I file si trovano nello spazio privato dell'app (`documentDirectory/vault/`) con un nome casuale, che non rivela né il paziente né il tipo (ADR-16). | Must | T1, T3, T4 |
| RNF-SEC-14 | **Nessuna copia in chiaro**: le foto non finiscono nella galleria; i file importati vengono letti e cifrati subito; immagini e PDF si visualizzano dentro l'app, senza passare ad app esterne (salvo la condivisione esplicita, RF-DOC-07). | Must | T4, T5 |
| RNF-SEC-15 | Il file decifrato in memoria viene rilasciato alla chiusura del visualizzatore e al blocco dell'app; il visualizzatore viene chiuso automaticamente quando l'app si blocca. | Must | T2, T5 |
| RNF-SEC-17 | Il codice dell'app si reimposta solo dopo un'autenticazione forte: biometria dell'app oppure **credenziale del dispositivo** (PIN, sequenza o password del tablet, tramite la richiesta di sistema). Senza nessuna delle due resta solo la cancellazione con importazione di un backup (RF-ACC-05). Non esistono codici "da sviluppatore". ⚠️ Conseguenza: chi conosce il PIN del tablet può reimpostare il codice dell'app; va detto all'utente (R-30). | Must | T1, T2 |
| RNF-SEC-16 | Permessi richiesti solo al primo utilizzo e con spiegazione in italiano: **fotocamera** (acquisizione dei documenti). Nessun permesso di accesso alla galleria o all'archivio (si usa il selettore di sistema). | Must | T4 |
| RNF-SEC-11 | Le dipendenze vengono controllate per vulnerabilità note a ogni rilascio (`npm audit` o equivalente). | Should | — |

## RNF-PRI — Privacy e GDPR

> **App per singoli professionisti (C-05).** Le professioni previste (fisioterapia, medicina, psicologia, nutrizione, osteopatia) sono quasi tutte sanitarie: l'analisi che segue vale per tutte, con il titolare che è il singolo professionista. Per le professioni con regole più severe (es. psicologi, per il segreto professionale e i dati di minori) l'utente deve verificare con il proprio ordine se servono misure aggiuntive (D-41).
> ⚠️ Questa sezione non è una consulenza legale. **Da v0.5 l'app tratta dati relativi alla salute in modo esplicito** (cartella clinica, piani di trattamento): gli obblighi che ne derivano sono della fisioterapista come titolare e valgono anche se l'app la usa solo lei. Prima del rilascio di M6 va condivisa con lei e, se possibile, con un consulente privacy (D-27).

### RNF-PRI-01 — Ruoli
- **Titolare del trattamento**: la fisioterapista, che è anche professionista sanitaria tenuta al **segreto professionale**.
- **Sviluppatore**: non è responsabile del trattamento finché non ha accesso ai dati (nessun server, nessuna telemetria, nessuna assistenza con accesso ai backup). Se in futuro desse assistenza con accesso ai dati (es. per recuperare un backup), servirebbe una **nomina a responsabile** (art. 28).
- **Google** (Drive): conserva i backup **cifrati sul dispositivo prima del caricamento**. Senza il codice di accesso non può leggere né i dati né i documenti; vede solo i metadati (nomi casuali dei file, dimensioni, date). Resta un fornitore di servizi cloud scelto dalla titolare, con server anche fuori dall'UE: va citato nell'informativa e nel registro dei trattamenti.

### RNF-PRI-02 — Inventario dei dati trattati

| Dato | Categoria | Finalità | Base giuridica (indicativa) | Obbligatorio |
|---|---|---|---|---|
| Nome, cognome | Identificativo | Gestire gli appuntamenti e identificare il paziente | Esecuzione del contratto (art. 6.1.b) | Sì |
| Data di nascita, indirizzo | Identificativo | Anagrafica (mockup *Dati anagrafici*) | Esecuzione del contratto | No |
| Medico prescrittore | **Salute** (dato di un terzo collegato alla terapia) | Collegare la terapia alla prescrizione | Art. 9.2.h | No |
| Data del consenso privacy | Amministrativo | Prova della consegna dell'informativa / del consenso | Obbligo legale (art. 5.2) | No |
| Telefono, email | Contatto | Contatto e promemoria | Esecuzione del contratto | No |
| Codice fiscale | Identificativo | Anagrafica (non esportato) | Obbligo legale (art. 6.1.c) | No |
| Note amministrative | Libero | Annotazioni organizzative | Esecuzione del contratto | No |
| Appuntamenti (date, orari, prestazione, stato) | **Salute** | Organizzare le sedute | Art. 9.2.h (finalità di cura, sotto segreto professionale, art. 9.3) | Sì |
| **Piani di trattamento** (titolo, prestazioni, sedute, avanzamento) | **Salute** | Pianificare ed erogare la terapia | Art. 9.2.h | Sì, se usati |
| **Documenti della cartella clinica** (referti, immagini, prescrizioni, consensi) | **Salute**, anche dati di terzi (es. nome del medico prescrittore) | Documentare la terapia | Art. 9.2.h; i **consensi** sono la prova documentale di consensi raccolti dalla titolare | No |
| Pagamenti, piani di pagamento e rate | Economico | Contabilità e adempimenti fiscali | Obbligo legale ed esecuzione del contratto | Sì |
| Registro degli accessi ai documenti (Could) | Tecnico | Responsabilizzazione e sicurezza (art. 5.2, art. 32) | Obbligo legale / legittimo interesse | — |

### RNF-PRI-03 — Dati relativi alla salute (art. 9)
- Le categorie particolari di dati richiedono misure di sicurezza adeguate al rischio (art. 32): l'app le garantisce con cifratura del DB e dei file, blocco, nessuna copia in chiaro e backup cifrato (RNF-SEC, RNF-BAK).
- **Minimizzazione**: si caricano solo i documenti necessari alla terapia; le immagini vengono ridimensionate e ripulite dai metadati, compresa la posizione GPS (RNF-PRI-07); il testo dei promemoria WhatsApp e l'export al commercialista **non** contengono mai prestazioni, titoli dei piani o documenti.
- I suggerimenti della v0.4 restano utili: nomi delle prestazioni generici, nessuna informazione clinica nelle **note amministrative** (la cartella clinica è il solo posto previsto per i dati clinici).

### RNF-PRI-04 — Obblighi della titolare che l'app aiuta a rispettare
| Obbligo | Come aiuta l'app | Fuori dall'app |
|---|---|---|
| **Informativa** ai pazienti (art. 13) | — | Testo da consegnare ai pazienti, che citi anche l'uso di Google Drive per i backup cifrati. Il consenso firmato può essere archiviato come documento di tipo **Consenso** (RF-DOC-03). |
| **Registro delle attività di trattamento** (art. 30) | L'inventario di RNF-PRI-02 è una base pronta. | Obbligatorio anche per una professionista singola, perché tratta dati sanitari in modo non occasionale (l'esenzione dell'art. 30.5 non si applica). |
| **Valutazione d'impatto (DPIA, art. 35)** | Le misure tecniche di questo documento ne sono la parte tecnica. | Per una singola professionista di norma **non** è obbligatoria (considerando 91: il trattamento di un singolo professionista sanitario non è "su larga scala"). Da confermare con il consulente (D-27). |
| **Diritti dell'interessato** (accesso, portabilità, rettifica, cancellazione) | Export della cartella del paziente (RF-DOC-08); modifica ed eliminazione dei documenti (RF-DOC-06); anonimizzazione (Could). | Valutare le richieste di cancellazione rispetto agli obblighi di conservazione della documentazione sanitaria e fiscale. |
| **Violazioni dei dati** (art. 33–34) | La cifratura rende improbabile un rischio per i pazienti in caso di perdita del tablet o di un backup, e la documenta (RNF-SEC-03, RNF-SEC-13, RNF-BAK-02). | Valutare e, se serve, notificare al Garante entro 72 ore. |
| **Conservazione** | L'app non cancella mai nulla da sola: pazienti con storico archiviati, documenti eliminati solo dall'utente (con cestino, RF-DOC-06). | La durata di conservazione della documentazione clinica è una scelta della titolare, da definire (D-26). |

### RNF-PRI-05 — Dati che escono dall'app
- **Backup**: sempre cifrati, documenti compresi (RNF-BAK-02, RNF-BAK-13).
- **Export degli incassi (Excel, CSV, PDF)**: **non cifrato**, per necessità; contiene **solo nome e importo** dei pagamenti del mese, del trimestre o dell'anno (RF-REP-06). Avviso prima della condivisione.
- **Condivisione di un documento** (RF-DOC-07) ed **export della cartella** (RF-DOC-08): l'unico modo in cui un dato clinico esce in chiaro. Sempre su azione esplicita, con avviso, e il file temporaneo viene cancellato subito dopo.
- **WhatsApp**: solo nome, data e ora (e, per le rate, l'importo).

### RNF-PRI-06 — Privacy by design nelle schermate cliniche
- La cartella clinica si apre solo dalla scheda del paziente, mai da elenchi globali che mostrino documenti di più pazienti insieme (rischio che un paziente presente veda dati di altri).
- Le schermate della cartella clinica bloccano screenshot e anteprime (RNF-SEC-06).

### RNF-PRI-07 — Metadati delle immagini
Le foto scattate o importate vengono ricodificate e private dei metadati EXIF (posizione GPS, modello del dispositivo, data originale). La data del documento si inserisce a mano (RF-DOC-03).

## RNF-BAK — Backup e ripristino

| ID | Requisito | Priorità |
|---|---|---|
| RNF-BAK-01 | Il backup (dati **e documenti**) non dipende da chiavi salvate sul dispositivo: è leggibile su un nuovo dispositivo, dopo una reinstallazione e su un'altra piattaforma (Android → iOS) conoscendo solo il codice di accesso. | Must |
| RNF-BAK-02 | Cifratura **AES-256-GCM** (cifratura autenticata, che rileva manomissioni e corruzioni) con chiave derivata dal **codice di accesso** (PIN o password) tramite **Argon2id** (memoria ≥ 64 MB, parametri calibrati per circa 1 s sul tablet di riferimento), oppure scrypt come alternativa, con un salt casuale generato all'installazione e rigenerato a ogni cambio del codice (RNF-BAK-10); nonce casuale per ogni backup. I parametri della KDF sono salvati nell'intestazione del file, così possono crescere nelle versioni future. | Must |
| RNF-BAK-03 | ⚠️ **Rischio accettato (decisione dell'utente)**: se il codice è un PIN di 6 cifre (10⁶ combinazioni), chi ottiene il file può provarle tutte in tempi gestibili anche con una KDF da circa 1 s. Con una **password** il rischio scende molto. Mitigazioni: l'app consiglia la password (RF-ACC-01); rifiuto di PIN e password banali; Argon2id costoso in memoria; account Google con verifica in due passaggi (consigliata nella configurazione del backup). Vedi R-01 in [07](07-rischi-e-domande-aperte.md). | Must |
| RNF-BAK-04 | Formato **logico e versionato** (ADR-06, ADR-17): un **manifesto** `.kbak` (intestazione in chiaro con magic number, versione del formato e dello schema, parametri della KDF, salt e nonce, seguita dal dump JSON cifrato di tutte le tabelle, compreso l'elenco dei documenti con le loro chiavi) più i **file dei documenti**, già cifrati, ciascuno identificato dall'hash SHA-256 del contenuto cifrato. | Must |
| RNF-BAK-05 | Destinazione principale: **Google Drive API v3** con scope `drive.file`, cartella "Kinesis Backup", caricamento *resumable*. Destinazione secondaria (Should): selettore di file di sistema (Storage Access Framework su Android, app File su iOS). L'app non chiede permessi di accesso generale allo storage né a tutto il Drive. | Must |
| RNF-BAK-10 | **Backup automatico senza chiedere il codice**: al momento della configurazione (e a ogni cambio del codice) l'app deriva la **chiave del backup** = Argon2id(codice, salt dell'installazione) e la salva in secure storage, così il backup periodico non deve chiedere il codice. Salt e parametri vanno nell'intestazione del file. Il codice in chiaro non viene mai salvato. | Must |
| RNF-BAK-11 | Il backup automatico parte **dopo lo sblocco** se è scaduto (affidabile, perché l'app si apre ogni giorno); i task in background (WorkManager, BGTaskScheduler) sono solo un aiuto in più, perché il sistema non garantisce quando vengono eseguiti. | Must |
| RNF-BAK-12 | Il progetto OAuth su Google Cloud deve essere **pubblicato in produzione**: in stato "Testing" le autorizzazioni scadono dopo 7 giorni e il backup automatico si interromperebbe. Da verificare se lo scope `drive.file` richiede la verifica dell'app da parte di Google (T-06). | Must |
| RNF-BAK-06 | Il **manifesto** di 5 anni di dati (circa 10.000 appuntamenti e 2.000 pazienti) occupa meno di 5 MB e si crea in meno di 10 s, escluso il caricamento. I documenti pesano a parte: con una stima di 2.000 documenti da 1 MB in media servono circa 2 GB su Drive (⚠️ A-46, D-25). | Should |
| RNF-BAK-17 | Il backup **scaricato su file** (RF-BAK-03 CA2) è un unico archivio con manifesto e documenti, importabile su un altro dispositivo (D-48). | Must |
| RNF-BAK-13 | **Backup incrementale dei documenti**: su Drive ogni documento cifrato si carica **una sola volta** (cartella `Kinesis Backup/allegati`, nome = hash). Un backup carica il manifesto e solo i documenti nuovi. Un documento remoto si cancella solo quando nessun manifesto conservato lo cita più. | Must |
| RNF-BAK-14 | Prima del caricamento l'app legge la quota libera su Drive (`about.get`) e avvisa se lo spazio non basta, oppure se ne resta meno del 10%. | Should |
| RNF-BAK-15 | Il backup dei documenti riprende da dove si era interrotto (caricamento *resumable* e registro dei file già caricati); un backup interrotto non lascia manifesti che citano documenti mancanti, perché il manifesto si carica **per ultimo**. | Must |
| RNF-BAK-07 | Il ripristino è all-or-nothing: DB e documenti vengono ricostruiti in una cartella temporanea (ogni documento verificato con il suo hash) e sostituiscono quelli attuali solo se tutto va a buon fine. | Must |
| RNF-BAK-08 | **Backup automatico locale prima di ogni migrazione** dello schema (copia nella memoria privata dell'app, si conservano le ultime 3). Non sostituisce il backup esterno, perché non sopravvive alla disinstallazione. | Must |
| RNF-BAK-09 | Un test automatico verifica a ogni rilascio il percorso "backup → reinstallazione simulata → ripristino → confronto dei dati e dei documenti", anche partendo da backup creati con versioni precedenti (si conserva un archivio di backup di test per ogni versione dello schema). | Must |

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
| RNF-USA-11 | Interfaccia secondo i **design tokens** di [`docs/mockup/design-tokens.json`](mockup/design-tokens.json): font **Inter** (400–700), primario `#0B57D0`, contenitore `#D3E3FD`, sfondo `#F0F5FE`, colori di stato (programmato, prossimo, pagato, da incassare), raggi 12 (chip, campi) · 22 (pulsanti) · 24 (schede) · 28 (finestre), padding dello schermo 24. Tablet 1280×800 con menu laterale da 240 px; telefono 390×844 con barra in basso a 5 voci. | Must |
| RNF-USA-03 | Area toccabile minima di 48×48 dp (Android; 44 pt su iOS, C-08); testo base ≥ 16 sp; supporto all'ingrandimento del testo di sistema fino al 130% senza rompere il layout. | Must |
| RNF-USA-04 | Contrasto WCAG AA (4,5:1 per il testo); lo stato non è comunicato solo dal colore (RF-CAL-12); etichette di accessibilità in italiano. | Should |
| RNF-USA-05 | Tutti i testi in italiano; formati `gg/mm/aaaa`, `HH:mm` (24 ore), `1.234,50 €`; settimana che inizia di lunedì; nomi di giorni e mesi in italiano. | Must |
| RNF-USA-06 | Le azioni distruttive o di massa chiedono conferma; le azioni frequenti e reversibili usano un avviso con "Annulla" invece di una conferma. | Must |
| RNF-USA-07 | Tema chiaro (Must); tema scuro che segue il sistema (Could). | Should |
| RNF-USA-08 | La tastiera numerica si apre automaticamente per PIN, importi e telefono. | Must |
| RNF-USA-09 | Gli appuntamenti sovrapposti restano leggibili e toccabili (larghezza minima del blocco ≥ 48 dp). | Must |
| RNF-USA-10 | Aggiungere un documento richiede al massimo 4 tocchi dalla scheda paziente: Cartella → Aggiungi → Fotocamera/File → (scatto) → Tipo e Salva. | Should |

## RNF-PERF — Prestazioni

Dataset di riferimento per i test: **5 anni**, 2.000 pazienti, 12.000 appuntamenti, 10.000 pagamenti, 500 piani di trattamento, 2.000 documenti (1 MB in media). Banco di prova: un tablet Android di fascia media qualsiasi (D-08: nessun modello specifico).

| ID | Requisito | Priorità |
|---|---|---|
| RNF-PERF-01 | Avvio a freddo fino alla schermata di sblocco < 2 s; dallo sblocco alla vista di oggi < 1 s. | Must |
| RNF-PERF-02 | Cambio di giorno o settimana < 300 ms; drag & drop a 60 fps (animazioni sul thread UI con Reanimated), anche con appuntamenti sovrapposti. | Must |
| RNF-PERF-03 | Ricerca pazienti < 100 ms per ogni tasto premuto. | Must |
| RNF-PERF-04 | Report annuali e trimestrali < 1 s. | Must |
| RNF-PERF-07 | Apertura di un'immagine di 3 MB < 1 s; prima pagina di un PDF di 10 MB < 2 s; cifratura di una foto appena scattata < 1 s; elenco della cartella con miniature < 500 ms. | Should |
| RNF-PERF-08 | La generazione di un piano di 30 sedute (anteprima compresa) richiede meno di 1 s. | Should |
| RNF-PERF-05 | Indici su `appointment(start_at)`, `appointment(patient_id, start_at)`, `payment(paid_on)`, `payment(patient_id)`, `payment(plan_id)`, `appointment_item(appointment_id)`, `appointment_item(plan_line_id)`, `payment_allocation(appointment_item_id)`, `plan_installment(plan_id, due_on)` e `document(patient_id, document_on)`; colonna di ricerca normalizzata per i pazienti. | Must |
| RNF-PERF-06 | Il calendario carica solo l'intervallo visibile più uno di margine (finestra), non tutti gli appuntamenti. | Must |

## RNF-COMP — Compatibilità e distribuzione

| ID | Requisito | Priorità |
|---|---|---|
| RNF-COMP-01 | Android: versione minima pari a quella supportata dall'SDK Expo in uso; nessun modello di tablet specifico (D-08). | Must |
| RNF-COMP-02 | Distribuzione Android su **Google Play** (AAB, profilo EAS `production`, Play App Signing, RNF-DIS-02). La **chiave di upload** è custodita in EAS **e** in una copia offline; la chiave di firma la custodisce Google. Gli APK di test (profilo `preview`) non si installano sopra la versione di Play. | Must |
| RNF-COMP-03 | **iOS fuori dall'MVP** (vendita solo su Google Play, D-45, ⚠️ A-55): la codebase resta compatibile e nessuna funzione deve dipendere da API solo Android senza un'alternativa iOS, così una versione per l'App Store resta possibile in futuro. | Should |
| RNF-COMP-04 | Smartphone: tutte le funzioni sono usabili; layout ad una colonna. | Should |

## RNF-DIS — Distribuzione e vendita

> Decisione dell'11/12/2026 (D-45): vendita **solo su Google Play**, per Android (il tablet di riferimento è Android), con un prezzo di 5–10 € da definire alla fine (D-50). **iOS esce dall'MVP** (⚠️ A-55). Gli APK restano solo per test e installazioni dirette di prova.

| ID | Requisito | Priorità |
|---|---|---|
| RNF-DIS-01 | **Google Play**: app **a pagamento** con **acquisto una tantum** (prezzo tra 5 e 10 €), senza acquisti in-app né abbonamenti nell'MVP. Account sviluppatore Google Play (quota una tantum di circa 25 $); commissione di Google del 15% sul primo milione di ricavi annui. Google gestisce pagamento e IVA verso l'acquirente. | Must |
| RNF-DIS-02 | **Formato e firma**: su Play si carica un **AAB** (profilo EAS `production`, `buildType: app-bundle`), con **Play App Signing**. Gli APK (profilo `preview`) servono solo per i test; per installarli sopra la versione di Play senza perdere i dati servirebbe la stessa firma, quindi sul tablet di lavoro si usa **solo** la versione di Play. | Must |
| RNF-DIS-03 | **Scheda dello store**: nome, descrizione breve e lunga, screenshot per tablet e telefono, icona e grafica, categoria (*Medicina* o *Business*), classificazione dei contenuti, **URL della privacy policy**, contatto di supporto. | Must |
| RNF-DIS-04 | **Privacy policy pubblica** e modulo **Sicurezza dei dati** (Data safety) di Play: nessun dato raccolto né condiviso dallo sviluppatore, dati cifrati sul dispositivo, backup cifrato sul Google Drive dell'utente, nessuna analytics. | Must |
| RNF-DIS-05 | **Dichiarazione per le app sanitarie** richiesta da Play (Health apps declaration): l'app gestisce dati di salute (cartella clinica) per conto del professionista, non è un dispositivo medico e non fornisce diagnosi. | Must |
| RNF-DIS-06 | **Requisiti tecnici di Play**: livello di API di destinazione richiesto da Google al momento della pubblicazione (gestito dall'SDK Expo), permessi giustificati (fotocamera, notifiche, biometria), nessun permesso di accesso generale ai file. | Must |
| RNF-DIS-07 | **Google OAuth in produzione** per un'app pubblica: schermata di consenso con nome, logo, dominio verificato e privacy policy; client OAuth Android legato all'impronta SHA-1 della **chiave di firma di Play App Signing** (oltre a quella di upload). Lo scope `drive.file` non è sensibile, quindi non dovrebbe servire la verifica di sicurezza (da confermare, T-06). | Must |
| RNF-DIS-08 | **Nessun account e nessun server** anche con la vendita: l'acquisto è gestito da Play; l'app non chiede registrazione e non serve un server di licenze. *(Could)* Verifica della licenza di Play solo se emergono copie non autorizzate. | Must |
| RNF-DIS-09 | **Classificazione normativa**: l'app gestisce agenda, pagamenti e archivio di documenti e **non** fa diagnosi né suggerisce terapie, quindi non dovrebbe essere un dispositivo medico ai sensi del Regolamento (UE) 2017/745. La descrizione sullo store non deve promettere funzioni cliniche. Da verificare prima della pubblicazione (R-29). | Must |
| RNF-DIS-10 | **Assistenza senza accesso ai dati**: lo sviluppatore risponde per email ma non può mai vedere né recuperare i dati; tutto il recupero passa da biometria, sblocco del tablet e backup (RF-ACC-05, RF-BAK). Una pagina di aiuto spiega le procedure. | Must |
| RNF-DIS-11 | **Aggiornamenti** tramite Play, senza perdita di dati (migrazioni, RNF-INT); prima di ogni aggiornamento importante l'app propone un backup. | Must |

## RNF-MAN — Manutenibilità

| ID | Requisito | Priorità |
|---|---|---|
| RNF-MAN-01 | TypeScript `strict`; lint e formattazione automatici; nessun `any` implicito. | Must |
| RNF-MAN-02 | La logica di dominio (layout dei sovrapposti, voci di trattamento, generazione e avanzamento dei piani, rate, ripartizioni, saldi, resoconti e trimestri) è in moduli puri, indipendenti da React Native, coperti da test unitari (obiettivo ≥ 90% delle righe del dominio). | Must |
| RNF-MAN-03 | Test di integrazione sul livello dati (migrazioni, vincoli, backup e ripristino), con un mock dell'API di Drive. | Must |
| RNF-MAN-04 | Versionamento semantico; changelog in italiano per l'utente a ogni rilascio su Play (note di versione). | Should |
| RNF-MAN-05 | Testi dell'interfaccia centralizzati in un unico punto (A-13). | Should |
