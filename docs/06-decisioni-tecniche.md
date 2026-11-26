# 06 — Decisioni tecniche (ADR)

> Stato: bozza v0.4 — 26/11/2026
> Formato: *Contesto → Decisione → Alternative scartate → Conseguenze*. Stati possibili: **Accettata**, **Proposta** (da confermare con uno spike), **Superata**.
> ⚠️ Lo stato delle librerie è stato verificato sul web a novembre 2026, senza installarle: le versioni esatte e la compatibilità con l'SDK Expo vanno confermate nello **spike di M0**.

## Sintesi

| ADR | Tema | Decisione | Stato |
|---|---|---|---|
| ADR-01 | Piattaforma | Expo (managed) + development build + EAS | Accettata |
| ADR-02 | Database e cifratura | expo-sqlite con SQLCipher (`useSQLCipher`) | Proposta (spike) |
| ADR-03 | ORM e migrazioni | Drizzle ORM + drizzle-kit (driver expo) | Proposta (spike) |
| ADR-04 | Calendario e drag & drop | `@super-calendar/native`; fallback `@howljs/calendar-kit` + vista mese custom | Proposta (spike) |
| ADR-05 | Chiavi e autenticazione | Chiave DB casuale in SecureStore; codice (PIN o password) come verificatore Argon2id; biometria come sblocco aggiuntivo; chiave del backup derivata dal codice e conservata | Accettata |
| ADR-06 | Formato del backup | Dump logico JSON versionato, AES-256-GCM, chiave dal codice di accesso con Argon2id | Accettata |
| ADR-07 | Date, valuta, localizzazione | date-fns + locale `it`, Intl per la valuta, importi in centesimi | Accettata |
| ADR-08 | Stato e accesso ai dati nella UI | Query reattive Drizzle (`useLiveQuery`) + Zustand per lo stato UI; dominio puro separato | Proposta |
| ADR-09 | Build, distribuzione, aggiornamenti | APK via EAS; OTA solo per correzioni JS senza migrazioni | Accettata |
| ADR-10 | Export Excel | XLSX mensile (Paziente, Importo) con una libreria JS pura | Proposta |
| ADR-11 | Destinazione del backup | Google Drive API (`drive.file`) dall'app, senza server; automatico dopo lo sblocco; file locale come alternativa | Proposta (spike) |
| ADR-12 | Struttura del codice | Livelli UI → casi d'uso → dominio puro; dati e infrastruttura dietro i casi d'uso; regole di confine in lint | Accettata |
| ADR-13 | Migrazioni | Migratore proprio sul journal di drizzle-kit con `migrateTo(n)` e `PRAGMA user_version` | Proposta (spike) |
| ADR-14 | Riconciliazione degli anticipi | Funzione idempotente `reconcileSeries` eseguita dopo ogni modifica a un ciclo | Accettata |
| ADR-15 | Strategia di test | Jest sul dominio, `node:sqlite` per i dati, Maestro per i test end-to-end | Accettata |

---

## ADR-01 — Expo managed workflow con development build

**Contesto.** Sviluppatore unico, una sola codebase per Android e iOS, tablet e smartphone. Servono moduli nativi (SQLCipher, biometria, secure storage, Reanimated, Storage Access Framework).

**Decisione.** React Native con **Expo** (SDK corrente al momento dell'avvio), **TypeScript strict**, **Expo Router** per la navigazione, **development build** (non Expo Go) fin da subito, perché SQLCipher e alcune librerie native non funzionano in Expo Go. Build e firma con **EAS Build**.

**Alternative scartate.**
- *React Native CLI "bare"*: più controllo, ma più manutenzione nativa (Gradle, Xcode) per una persona sola.
- *Flutter*: scartato perché lo stack React Native/TypeScript è un vincolo di progetto.
- *PWA*: secure storage, biometria e cifratura a riposo affidabili sono limitati; installazione e backup su file sono meno robusti.

**Conseguenze.** Le dipendenze native si aggiungono tramite config plugin; ogni modifica nativa richiede una nuova build (non un OTA). Serve un account Expo/EAS (piano gratuito sufficiente all'inizio).

---

## ADR-02 — expo-sqlite con SQLCipher

**Contesto.** Dati personali e potenzialmente sanitari su un dispositivo mobile: serve la cifratura a riposo (RNF-SEC-03). Si vogliono dipendenze poche e mantenute.

**Decisione.** **expo-sqlite** con il config plugin `["expo-sqlite", { "useSQLCipher": true }]`, attivabile anche per singola piattaforma. La chiave viene impostata all'apertura (`PRAGMA key`) con una chiave casuale da 256 bit, letta da secure storage (ADR-05). Verificato dalla documentazione Expo: l'opzione `useSQLCipher` esiste ed è disattivata di default.

**Da verificare nello spike M0:**
1. il modo corretto di passare la chiave nell'SDK in uso (`PRAGMA key` subito dopo l'apertura, oppure un'opzione di apertura dedicata);
2. che le migrazioni Drizzle girino sulla connessione già sbloccata;
3. il costo di apertura e le prestazioni con il dataset di riferimento (RNF-PERF);
4. `sqlcipher_export` o una copia del DB in chiaro **non** servono (vedi ADR-06).

**Alternative scartate.**
- *op-sqlite* (con SQLCipher): molto veloce e con supporto a SQLCipher, ma è una dipendenza in più e meno integrata con Expo. **Resta il piano B** se lo spike su expo-sqlite fallisce: Drizzle supporta anche op-sqlite.
- *WatermelonDB*: pensato per la sincronizzazione; modello e ORM propri, SQLCipher non immediato.
- *Realm*: deprecato da MongoDB per il mobile.
- *Cifratura applicativa dei singoli campi*: complessa, impedisce ricerche e indici, e lascia comunque in chiaro i metadati.

**Conseguenze.** Il file del DB è illeggibile senza la chiave del dispositivo, quindi il backup di sistema non serve (RNF-SEC-09) e il backup deve essere logico (ADR-06).

---

## ADR-03 — Drizzle ORM con drizzle-kit

**Contesto.** Si vogliono query type-safe con TypeScript strict, migrazioni versionate nel repository e nessuna perdita di dati tra aggiornamenti (RNF-INT).

**Decisione.** **Drizzle ORM** con il driver `expo-sqlite`; **drizzle-kit** (`dialect: 'sqlite'`, `driver: 'expo'`) genera migrazioni SQL incluse nel bundle (Metro configurato per i file `.sql`, oppure `babel-plugin-inline-import`) e applicate all'avvio con `useMigrations` / `migrate` di `drizzle-orm/expo-sqlite/migrator`. Le query reattive usano `useLiveQuery`.

**Regole aggiuntive.** Prima di ogni migrazione si fa un backup locale automatico (RNF-BAK-08). Le migrazioni generate si rivedono a mano: per SQLite drizzle-kit può ricreare le tabelle per alcune modifiche, e quel SQL va controllato. Un test applica tutte le migrazioni a un DB popolato di ogni versione precedente.

**Alternative scartate.**
- *Kysely*: ottimo query builder type-safe, ma senza un sistema di migrazioni integrato altrettanto pronto per Expo.
- *TypeORM*: decoratori e reflection, più pesante, tipi meno rigorosi.
- *Prisma* per React Native: supporto più recente e meno consolidato su Expo con SQLCipher; motore più pesante.
- *SQL scritto a mano*: massimo controllo, ma nessuna sicurezza sui tipi e migrazioni da gestire in proprio.

**Conseguenze.** Lo schema in TypeScript è la fonte unica di verità per i tipi. Va verificata la compatibilità di `useMigrations` con il DB cifrato (spike M0).

---

## ADR-04 — Libreria calendario con drag & drop

**Contesto.** Servono viste giorno, settimana e mese su tablet in orizzontale, la creazione toccando il calendario, il **drag & drop come Must fin da M2** (decisione dell'utente), gli **eventi sovrapposti affiancati** come in Google Calendar (D-03), il ridimensionamento (Should), le prestazioni a 60 fps, l'italiano e la settimana da lunedì. Il drag & drop scritto da zero è la parte più rischiosa dell'MVP.

**Decisione (proposta).** Candidata principale **`@super-calendar/native`**. Secondo la documentazione (versioni 2.x, novembre 2026) offre viste mese, settimana, giorno, 3 giorni e agenda, è guidata da gesture e virtualizzata, e permette drag per selezionare, creare e spostare: per orario nelle viste giorno e settimana, per giorni interi nella vista mese. Dalla 2.7 supporta anche il ridimensionamento trascinando il bordo. Dipendenze: Reanimated 4, Gesture Handler, react-native-worklets, `@legendapp/list`, date-fns, React 19 e React Native ≥ 0.85, coerenti con un SDK Expo recente. Esiste anche una guida di migrazione da `@howljs/calendar-kit`.

**Fallback.** **`@howljs/calendar-kit`** (2.x): più diffusa e collaudata, con drag per creare (`allowDragToCreate`) e per modificare (`allowDragToEdit`, con `dragStep`) nelle viste a griglia oraria. **Non ha una vista mese**, che andrebbe realizzata a parte (componente custom leggero o `react-native-calendars` per la griglia del mese, senza drag tra i giorni → RF-CAL-09 CA3 resta Should).

**Criteri dello spike (M0, massimo 3 giorni).** Si prova la candidata principale e, se fallisce, il fallback:
1. drag & drop fluido con 50 eventi su un tablet Android reale;
2. aggancio dello spostamento a 15 o 30 minuti e possibilità di annullare uno spostamento;
3. **eventi sovrapposti affiancati** in colonne, ciascuno toccabile e trascinabile (con 2 e 3 eventi nello stesso orario);
4. localizzazione italiana e settimana da lunedì;
5. layout del blocco personalizzabile (icone di stato, colore del trattamento);
6. stato di manutenzione: ultimo rilascio, issue aperte, licenza MIT o compatibile, numero di maintainer.

**Alternative scartate.**
- *react-native-big-calendar*: semplice, ma il drag & drop è limitato e meno fluido.
- *react-native-calendars* (Wix) con Timeline: ottima per la vista mese e i selettori, ma la timeline non ha un vero drag & drop.
- *Calendario tutto custom* (Reanimated + Gesture Handler): massimo controllo, ma richiede settimane di lavoro e porta il rischio maggiore nella prima milestone. Resta l'ultima risorsa, limitata alla sola vista settimana.

**Conseguenze.** Il calendario sta dietro un **adattatore** interno (`CalendarView` con props di dominio: eventi, `onSlotPress`, `onMove(id, start, end)`, `onResize`), così cambiare libreria non tocca il resto dell'app. Se la libreria non affianca bene gli eventi sovrapposti, il calcolo delle colonne si fa nel dominio e si passa alla libreria come layout. Rischio R-04 in [07](07-rischi-e-domande-aperte.md).

---

## ADR-05 — Gestione di chiavi, codice di accesso e biometria

**Contesto.** Servono la cifratura del DB (RNF-SEC-03), **più metodi di sblocco** (PIN, password, biometria), il backup cifrato con il codice di accesso (decisione dell'utente), un backup **automatico** che non può chiedere il codice ogni volta e un cambio del codice che non richieda di ricifrare tutto.

**Decisione.**
1. **Chiave del DB (DEK)**: 32 byte casuali (`expo-crypto`) generati al primo avvio e salvati in **expo-secure-store** (Android Keystore / iOS Keychain, opzione "solo questo dispositivo"). Non dipende dal codice di accesso.
2. **Codice di accesso** (PIN ≥ 6 cifre *o* password ≥ 8 caratteri, a scelta dell'utente, confermato T-07): salvato solo come verificatore = `Argon2id(codice, salt_v)`, insieme a salt e parametri, in secure storage. Al momento dello sblocco si confronta in tempo costante.
3. **Biometria**: `expo-local-authentication`. Se la biometria riesce, l'app legge la chiave del DB dal secure storage. Una variante più forte, da valutare nello spike, lega la lettura della chiave all'autenticazione biometrica (`requireAuthentication` di SecureStore), al prezzo di gestire l'invalidazione della chiave quando cambiano le impronte.
4. **Chiave del backup (BK)** = `Argon2id(codice, salt_b)` (con un salt diverso da quello del verificatore), calcolata quando il codice viene impostato o cambiato e salvata in secure storage. Il backup automatico la usa senza chiedere il codice (RNF-BAK-10). Cambiare il codice ricalcola verificatore e BK, aumenta `key_generation` e lancia subito un nuovo backup (RF-ACC-04).
5. Libreria Argon2: da scegliere nello spike, privilegiando un'implementazione nativa (con JSI) per i tempi su un tablet di fascia media. Se non ce n'è una affidabile, **scrypt** (es. `@noble/hashes`, in JS puro e verificato) con parametri calibrati.

**Alternative scartate.**
- *Chiave del DB derivata dal PIN*: cambiare il PIN costringerebbe a ricifrare il DB (`PRAGMA rekey`) e un PIN corto renderebbe il DB vulnerabile alla forza bruta se il file venisse estratto.
- *Solo biometria*: non tutti i dispositivi la supportano, e serve comunque un fattore di recupero.
- *PIN e password attivi insieme*: più complesso da spiegare (quale dei due cifra il backup?). Si sceglie un solo codice; la biometria si aggiunge.
- *Chiedere il codice a ogni backup*: incompatibile con il backup automatico.

**Conseguenze.** Se il secure storage viene cancellato (es. reinstallazione o reset delle credenziali di sistema), il DB locale è illeggibile e **l'unico recupero è il backup**: è un comportamento voluto, da spiegare all'utente (R-02). La BK salvata sul dispositivo ha la stessa protezione della chiave del DB: chi può leggere il secure storage può già leggere il DB.

---

## ADR-06 — Strategia di backup

**Contesto.** Il backup deve sopravvivere a reinstallazione e cambio di dispositivo (anche Android → iOS), essere cifrato e ripristinabile con versioni più recenti dell'app. La chiave è il codice di accesso (decisione dell'utente). La destinazione è trattata in ADR-11.

**Decisione.** **Backup logico**:
- **Contenuto**: un JSON con `{ format_version, schema_version, app_version, created_at, tables: { patient: [...], ... }, settings, counts, sha256 }`, compresso (gzip/deflate in JS).
- **Cifratura**: AES-256-GCM con la chiave del backup (ADR-05) = `Argon2id(codice, salt_b 16B)`, calibrata per circa 1 s (in alternativa scrypt), nonce casuale da 12 byte per ogni file.
- **File `.kbak`**: intestazione in chiaro (`KINESISBK`, versione del formato, parametri della KDF, `salt_b`, nonce), poi il testo cifrato e il tag di autenticazione.
- **Ripristino**: decifratura → controllo di checksum e conteggi → import in un DB temporaneo **con lo schema della versione del backup** (si ricrea applicando le migrazioni fino a `schema_version`) → migrazioni successive → controlli di integrità (chiavi esterne, ripartizioni dei pagamenti) → sostituzione atomica.

**Alternative scartate.**
- *Copia del file SQLCipher*: legata alla chiave del dispositivo; per portarla altrove andrebbe ricifrata (`sqlcipher_export` con una chiave derivata dal codice), e resta legata al formato fisico. Il dump logico è più portabile e più facile da verificare.
- *Backup automatico Android / iCloud*: non controllabile, e il DB cifrato con la chiave del dispositivo non sarebbe ripristinabile.
- *Passphrase separata o chiave di recupero*: proposte e scartate dall'utente a favore del codice di accesso (rischio documentato in RNF-BAK-03 e R-01; ridotto se si usa una password).

**Conseguenze.** Serve un archivio di backup di test per ogni `schema_version` (RNF-BAK-09). Il backup non è incrementale, ma con meno di 5 MB non è un problema. La sicurezza del backup è limitata dall'entropia del codice: con un PIN è bassa, con una password è buona.

---

## ADR-07 — Date, valuta e localizzazione

**Decisione.** **date-fns** (con `date-fns-tz` o `@date-fns/tz` per Europe/Rome) e locale `it`, `weekStartsOn: 1`. Gli importi sono interi in centesimi, formattati con `Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })` (Hermes supporta Intl; da verificare sul dispositivo nello spike). Il parsing degli importi accetta `45`, `45,5` e `1.234,50`. Le stringhe dell'interfaccia stanno in un unico modulo (A-13).
**Alternative scartate.** *Day.js*: valido, ma date-fns è già una dipendenza della libreria calendario candidata. *Luxon*: più pesante. *Temporal*: supporto non ancora affidabile su Hermes.

---

## ADR-08 — Stato e accesso ai dati

**Decisione (proposta).** Il DB è la fonte di verità. Le schermate leggono con **query reattive Drizzle** (`useLiveQuery`) su repository tipizzati. Lo stato puramente UI (vista corrente, data selezionata, bozze dei moduli) sta in **Zustand**. La logica di dominio (layout dei sovrapposti, contatori dei cicli, ripartizioni e anticipi, saldi, resoconti) vive in funzioni **pure** testate con Jest/Vitest, senza dipendere da React Native (RNF-MAN-02). Moduli con react-hook-form + zod.
**Alternative scartate.** *Redux Toolkit*: troppo cerimoniale per un'app con una sola fonte locale. *TanStack Query*: pensato per dati remoti; qui aggiunge poco rispetto alle query reattive.

---

## ADR-09 — Build, distribuzione e aggiornamenti

**Decisione.** Due profili EAS: `development` (dev client) e `preview` (APK firmato installabile, `buildType: "apk"`); `production` (AAB) solo se in futuro si passerà al Play Store. Installazione diretta dell'APK sul tablet (download tramite link EAS, oppure trasferimento via USB o Drive). Il **keystore** è gestito da EAS, con una copia esportata e custodita offline (RNF-COMP-02). `versionCode` incrementato a ogni build.
**EAS Update (OTA)**: ammesso solo per correzioni JS **senza** nuove migrazioni né modifiche native, con `runtimeVersion` legata alla versione dello schema (`policy: fingerprint`, oppure `appVersion` con lo schema incluso). Di default nell'MVP si **distribuiscono solo APK**: è più semplice e prevedibile.
**Conseguenze.** Su Android va permessa l'installazione da origini sconosciute per il canale scelto; la procedura va spiegata alla fisioterapista una volta. Prima di ogni aggiornamento si consiglia un backup (l'app ne propone uno se l'ultimo ha più di 24 ore).

---

## ADR-10 — Export Excel

**Decisione (proposta).** **XLSX** (Must, confermato: "va bene un file Excel"; un solo foglio con i pagamenti del mese, colonne Paziente e Importo, D-22) generato con una libreria JS pura che non richieda Node (es. SheetJS Community Edition, distribuita dal suo CDN ufficiale, oppure ExcelJS se funziona su Hermes, oppure una libreria leggera di sola scrittura); da valutare in M6 per peso del bundle, licenza e supporto al formato valuta. Basta una libreria di sola scrittura. Condivisione con `expo-sharing`. Niente CSV (D-22).
**Alternative scartate.** *Generazione di file su un server*: fuori dai vincoli. *Solo CSV*: dà problemi con date e importi quando lo si apre in Excel in italiano.

---

## ADR-11 — Backup su Google Drive

**Contesto.** L'utente vuole che il backup vada **su Google Drive in automatico**, ogni settimana o ogni mese. Vincolo: nessun server nostro.

**Decisione (proposta, spike in M0).**
- **Accesso**: `@react-native-google-signin/google-signin` (richiede una development build) con lo scope **`https://www.googleapis.com/auth/drive.file`**, che dà accesso solo ai file creati dall'app. Si chiede l'autorizzazione offline per ottenere token rinnovabili.
- **Chiamate**: Drive API v3 direttamente dall'app (`fetch` con il token di accesso): creazione della cartella "Kinesis Backup", caricamento *resumable*, elenco dei file, download, eliminazione delle copie in eccesso. Il controllo di integrità usa il campo `md5Checksum` restituito da Drive.
- **Quando**: dopo lo sblocco, se il backup è scaduto (RNF-BAK-11). In più, *(Could)* un task in background con `expo-background-task`, senza contarci.
- **Progetto Google Cloud**: un client OAuth Android legato al nome del pacchetto e all'impronta SHA-1 del **keystore di firma EAS** (e uno iOS in seguito). La schermata di consenso va **pubblicata in produzione**: in stato "Testing" le autorizzazioni scadono dopo 7 giorni. Da verificare se `drive.file` è classificato come scope non sensibile e quindi non richiede la verifica di Google (T-06).
- **Alternativa locale**: esportazione su file tramite Storage Access Framework (`expo-file-system`) e ripristino con `expo-document-picker` (RF-BAK-03 CA2).

**Da verificare nello spike:** (1) dopo una reinstallazione, con lo stesso client OAuth, l'app vede ancora i file `drive.file` creati in precedenza (atteso: sì; in caso contrario si usa il Google Picker per aprirli); (2) i token si rinnovano per mesi senza intervento; (3) il caricamento funziona con una rete instabile.

**Alternative scartate.**
- *`drive.appdata` (cartella nascosta dell'app)*: i file non sono visibili all'utente, che non può scaricarli a mano, e vengono cancellati se l'utente revoca l'accesso. `drive.file` è più trasparente.
- *Scope `drive` completo*: eccessivo e soggetto a verifica obbligatoria.
- *Solo condivisione manuale verso Drive*: non permette il backup automatico richiesto.
- *Un nostro server che inoltra a Drive*: viola il vincolo "nessun backend".

**Conseguenze.** L'app ha bisogno di rete solo per il backup (RNF-SEC-08) e per aprire WhatsApp. La notifica locale dei promemoria (RF-PRO-04) usa `expo-notifications` in sola modalità locale, senza push. Va mantenuto un progetto Google Cloud (gratuito). Se cambia il keystore di firma, il login Google smette di funzionare finché non si aggiorna l'impronta SHA-1 (R-08). Google conserva solo file cifrati (RNF-PRI-01).

---

## ADR-12 — Architettura a livelli

**Contesto.** Le regole di dominio (righe multiple, cicli, anticipi, saldi) sono la parte più soggetta a errori e devono essere testabili senza dispositivo. Lo sviluppatore è uno solo.
**Decisione.** Livelli `app` (route) → `features` (UI) → `application` (casi d'uso con transazioni) → `domain` (funzioni pure). `data` e `infra` stanno sotto i casi d'uso. Le letture reattive vanno direttamente dalla UI ai repository; tutte le scritture passano dai casi d'uso. I confini sono verificati in CI con regole ESLint. Dettagli in [09-architettura.md](09-architettura.md#3-container-e-livelli-c4-livello-2).
**Alternative scartate.** *Logica nei componenti e negli hook*: più rapida all'inizio, ma regole duplicate e difficili da testare. *Clean architecture completa con interfacce per ogni repository*: troppa cerimonia per un solo sviluppatore; si usano interfacce solo dove serve sostituire l'implementazione (Drive, orologio, keyring).
**Conseguenze.** Un po' di codice "di passaggio" in più nei casi d'uso, in cambio di un dominio testabile al 90%.

## ADR-13 — Migratore proprio

**Contesto.** Il ripristino di un backup creato con uno schema precedente deve ricreare *quello* schema, importare i dati e poi migrare fino all'ultimo (RF-BAK-04 CA5). `useMigrations` di Drizzle applica sempre tutte le migrazioni.
**Decisione.** Un piccolo migratore che legge `drizzle/meta/_journal.json` e i file SQL inclusi nel bundle e applica le migrazioni una per transazione, con `migrateTo(n)`. La versione si salva in `PRAGMA user_version`. Le migrazioni restano generate da drizzle-kit.
**Alternative scartate.** *Trasformazioni del JSON del backup versione per versione*: un secondo sistema di migrazione da mantenere in parallelo. *Ripristino possibile solo con la stessa versione dell'app*: inaccettabile per un utente non tecnico.
**Conseguenze.** I file di migrazione rilasciati sono immutabili (controllo in CI). Va verificato nello spike A che Drizzle non richieda la propria tabella `__drizzle_migrations` per funzionare.

## ADR-14 — Riconciliazione idempotente degli anticipi

**Contesto.** L'anticipo di un ciclo deve coprire in automatico le sedute del ciclo in ordine di data, e restare corretto dopo inserimenti, eliminazioni, cambi di prezzo, aumenti di N, nuove sedute condivise da due cicli e annullamenti.
**Decisione.** Le ripartizioni dei pagamenti legati a un ciclo **non** si aggiornano evento per evento. Dopo ogni modifica che tocca un ciclo, `reconcileSeries(seriesId)` ricalcola la copertura attesa (funzione pura `planSeriesAdvance`) e applica la differenza nella stessa transazione. I pagamenti liberi e i "Segna pagato" restano ripartizioni esplicite.
**Conseguenze.** Un solo algoritmo da testare in modo esaustivo (anche con test *property-based*). Costo trascurabile: un ciclo ha poche decine di righe.

## ADR-15 — Strategia di test

**Decisione.** Jest (`jest-expo`) per il dominio e per i componenti; test di integrazione del livello dati con `node:sqlite` (integrato in Node, nessuna compilazione nativa) e lo stesso schema e le stesse migrazioni (SQLCipher si verifica solo sul dispositivo); Maestro per i flussi end-to-end su emulatore e tablet; una checklist manuale per drag & drop, Drive e reinstallazione. Dettagli in [09-architettura.md §13](09-architettura.md#13-strategia-di-test).
**Alternative scartate.** *Detox*: più potente ma più oneroso da configurare e mantenere con Expo. *Solo test manuali*: non sostenibile con migrazioni e ripartizioni.
