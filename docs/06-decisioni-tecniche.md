# 06 — Decisioni tecniche (ADR)

> Stato: bozza v0.9 — 11/12/2026 (ADR-19: vendita su Google Play; ADR-20: recupero con lo sblocco del tablet)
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
| ADR-06 | Formato del backup | Manifesto logico JSON versionato, AES-256-GCM, chiave dal codice di accesso; i documenti come blob separati (ADR-17) | Accettata |
| ADR-07 | Date, valuta, localizzazione | date-fns + locale `it`, Intl per la valuta, importi in centesimi | Accettata |
| ADR-08 | Stato e accesso ai dati nella UI | Query reattive Drizzle (`useLiveQuery`) + Zustand per lo stato UI; dominio puro separato | Proposta |
| ADR-09 | Build, distribuzione, aggiornamenti | APK via EAS per i test, AAB su Google Play per la distribuzione (ADR-19); OTA solo per correzioni JS senza migrazioni | Accettata |
| ADR-10 | Export degli incassi | XLSX, CSV e PDF per mese, trimestre o anno (Paziente, Importo) | Proposta |
| ADR-11 | Destinazione del backup | Google Drive API (`drive.file`) dall'app, senza server; **salvataggio manuale** (C-12) e ripristino dall'elenco su Drive; file locale come alternativa | Proposta (spike) |
| ADR-12 | Struttura del codice | Livelli UI → casi d'uso → dominio puro; dati e infrastruttura dietro i casi d'uso; regole di confine in lint | Accettata |
| ADR-13 | Migrazioni | Migratore proprio sul journal di drizzle-kit con `migrateTo(n)` e `PRAGMA user_version` | Proposta (spike) |
| ADR-14 | Riconciliazione dei pagamenti del piano | Funzione idempotente `reconcilePlan` eseguita dopo ogni modifica a un piano (prima `reconcileSeries` sui cicli) | Accettata |
| ADR-15 | Strategia di test | Jest sul dominio, `node:sqlite` per i dati, Maestro per i test end-to-end | Accettata |
| ADR-16 | Cifratura dei documenti | Vault di file AES-256-GCM con chiave casuale per file custodita nel DB cifrato | Accettata |
| ADR-17 | Backup con documenti | Manifesto + blob cifrati indirizzati per hash, caricati una sola volta (incrementale) | Proposta (spike G) |
| ADR-18 | Acquisizione e visualizzazione | `expo-camera` nell'app, `expo-image-manipulator` per ridimensionare, visualizzatore PDF interno all'app | Proposta (spike F) |
| ADR-19 | Distribuzione e vendita | Solo Google Play, app a pagamento una tantum (5–10 €); iOS fuori dall'MVP; APK solo per i test | Accettata |
| ADR-20 | Recupero dell'accesso | Nuovo codice dopo la biometria o lo **sblocco del tablet** (credenziale del dispositivo), con backup immediato; reset totale + importazione; niente codice di recupero | Accettata |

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

**Decisione.** **Drizzle ORM** con il driver `expo-sqlite`; **drizzle-kit** (`dialect: 'sqlite'`, `driver: 'expo'`) genera migrazioni SQL incluse nel bundle (i file `.sql` diventano moduli tramite un trasformatore Metro e uno Jest, `scripts/*-sql-transformer.js`: a differenza di `babel-plugin-inline-import` la cache si invalida quando una migrazione cambia) e applicate all'avvio dal migratore proprio (ADR-13). Le query reattive usano `useLiveQuery`.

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

**Aggiornamento 22/12/2026 — derivazione nativa.** Sul telefono lo sblocco restava fermo: scrypt (N = 2^15, 32 MB) in JavaScript con Hermes è troppo lento, e Expo non offre una derivazione di chiave nativa. Da ora le chiavi dal codice (verificatore e chiave del backup) si derivano con **PBKDF2-HMAC-SHA256, 600.000 iterazioni** (raccomandazione OWASP), eseguito dal sistema tramite un piccolo modulo nativo locale, `modules/kinesis-kdf` (Kotlin con `SecretKeyFactory`, Swift con CommonCrypto); nell'anteprima web si usa WebCrypto e nei test `@noble`. La password passata a PBKDF2 è l'esadecimale dei byte UTF-8 del codice (normalizzato NFC), così il risultato è identico su ogni piattaforma, anche con lettere accentate.
- I codici creati prima restano validi: dopo il primo sblocco riuscito verificatore e chiave del backup si rifanno con i nuovi parametri, in background e con la stessa generazione.
- I backup già fatti portano i loro parametri nell'intestazione e si aprono ancora, con scrypt in JavaScript: il ripristino di un backup vecchio può richiedere più tempo.
- PBKDF2 non è *memory-hard* come scrypt: contro un attacco a forza bruta conta soprattutto la lunghezza del codice (password consigliata, PIN almeno di 6 cifre e non banale, blocco dopo 5 errori).

## ADR-06 — Strategia di backup

**Contesto.** Il backup deve sopravvivere a reinstallazione e cambio di dispositivo, essere cifrato e ripristinabile con versioni più recenti dell'app. La chiave è il codice di accesso (decisione dell'utente). La destinazione è trattata in ADR-11.

**Decisione.** **Backup logico**:
- **Contenuto**: un JSON con `{ format_version, schema_version, app_version, created_at, tables: { patient: [...], ... }, settings, counts, sha256 }`, compresso (gzip/deflate in JS).
- **Cifratura**: AES-256-GCM con la chiave del backup (ADR-05) = `Argon2id(codice, salt_b 16B)`, calibrata per circa 1 s (in alternativa scrypt), nonce casuale da 12 byte per ogni file.
- **File `.kbak`**: intestazione in chiaro (`KINESISBK`, versione del formato, parametri della KDF, `salt_b`, nonce), poi il testo cifrato e il tag di autenticazione.
- **Ripristino**: decifratura → controllo di checksum e conteggi → import in un DB temporaneo **con lo schema della versione del backup** (si ricrea applicando le migrazioni fino a `schema_version`) → migrazioni successive → controlli di integrità (chiavi esterne, ripartizioni dei pagamenti) → sostituzione atomica.

**Alternative scartate.**
- *Copia del file SQLCipher*: legata alla chiave del dispositivo; per portarla altrove andrebbe ricifrata (`sqlcipher_export` con una chiave derivata dal codice), e resta legata al formato fisico. Il dump logico è più portabile e più facile da verificare.
- *Backup automatico Android / iCloud*: non controllabile, e il DB cifrato con la chiave del dispositivo non sarebbe ripristinabile.
- *Passphrase separata o chiave di recupero*: proposte e scartate dall'utente a favore del codice di accesso (rischio documentato in RNF-BAK-03 e R-01; ridotto se si usa una password).

**Aggiornamento v0.5.** Il dump diventa il **manifesto** del backup: contiene anche le righe di `document`, quindi le chiavi dei file, e i documenti viaggiano a parte come blob (ADR-17).

**Conseguenze.** Serve un archivio di backup di test per ogni `schema_version` (RNF-BAK-09). Il manifesto non è incrementale, ma con meno di 5 MB non è un problema; i documenti invece sì (ADR-17). La sicurezza del backup è limitata dall'entropia del codice: con un PIN è bassa, con una password è buona.

---

## ADR-07 — Date, valuta e localizzazione

**Decisione.** **date-fns** (con `date-fns-tz` o `@date-fns/tz` per Europe/Rome) e locale `it`, `weekStartsOn: 1`. Gli importi sono interi in centesimi, formattati con `Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })` (Hermes supporta Intl; da verificare sul dispositivo nello spike). Il parsing degli importi accetta `45`, `45,5` e `1.234,50`. Le stringhe dell'interfaccia stanno in un unico modulo (A-13).
**Alternative scartate.** *Day.js*: valido, ma date-fns è già una dipendenza della libreria calendario candidata. *Luxon*: più pesante. *Temporal*: supporto non ancora affidabile su Hermes.

---

## ADR-08 — Stato e accesso ai dati

**Decisione (proposta).** Il DB è la fonte di verità. Le schermate leggono con **query reattive Drizzle** (`useLiveQuery`) su repository tipizzati. Lo stato puramente UI (vista corrente, data selezionata, bozze dei moduli) sta in **Zustand**. La logica di dominio (layout dei sovrapposti, generazione e avanzamento dei piani, rate, ripartizioni, saldi, resoconti) vive in funzioni **pure** testate con Jest/Vitest, senza dipendere da React Native (RNF-MAN-02). Moduli con react-hook-form + zod.
**Alternative scartate.** *Redux Toolkit*: troppo cerimoniale per un'app con una sola fonte locale. *TanStack Query*: pensato per dati remoti; qui aggiunge poco rispetto alle query reattive.

---

## ADR-09 — Build, distribuzione e aggiornamenti

**Decisione.** Due profili EAS: `development` (dev client) e `preview` (APK firmato installabile, `buildType: "apk"`); `production` (AAB) per **Google Play** (ADR-19). Installazione diretta dell'APK sul tablet (download tramite link EAS, oppure trasferimento via USB o Drive). Il **keystore** è gestito da EAS, con una copia esportata e custodita offline (RNF-COMP-02). `versionCode` incrementato a ogni build.
**EAS Update (OTA)**: ammesso solo per correzioni JS **senza** nuove migrazioni né modifiche native, con `runtimeVersion` legata alla versione dello schema (`policy: fingerprint`, oppure `appVersion` con lo schema incluso). Di default nell'MVP si **distribuiscono solo build complete** (AAB su Google Play): è più semplice e prevedibile.
**Conseguenze.** Su Android va permessa l'installazione da origini sconosciute per il canale scelto; la procedura va spiegata alla fisioterapista una volta. Prima di ogni aggiornamento si consiglia un backup (l'app ne propone uno se l'ultimo ha più di 24 ore).

---

## ADR-10 — Export Excel

**Aggiornamento v0.7 (C-03).** Tre formati per mese, trimestre o anno, stesso contenuto (Paziente, Importo, subtotali e totale): **CSV** scritto in proprio (UTF-8 con BOM, `;`, RFC 4180); **PDF** con `expo-print` (`printToFileAsync` da un modello HTML della tabella, impaginato A4); **XLSX** come sotto. Nome del file `incassi_<periodo>[_<paziente>].<formato>`.

**Decisione (proposta).** **XLSX** (Must, confermato: "va bene un file Excel"; un solo foglio con i pagamenti del periodo, colonne Paziente e Importo, RF-REP-06) generato con una libreria JS pura che non richieda Node (es. SheetJS Community Edition, distribuita dal suo CDN ufficiale, oppure ExcelJS se funziona su Hermes, oppure una libreria leggera di sola scrittura); da valutare in M6 per peso del bundle, licenza e supporto al formato valuta. Basta una libreria di sola scrittura. Condivisione con `expo-sharing`.
**Alternative scartate.** *Generazione di file su un server*: fuori dai vincoli. *Solo CSV*: dà problemi con date e importi quando lo si apre in Excel in italiano.

---

## ADR-11 — Backup su Google Drive

**Contesto.** L'utente vuole poter **salvare il backup sul proprio Google Drive** collegando l'app al suo account Google. ~~In automatico, ogni settimana o ogni mese~~: **v0.10 (C-12)**, il salvataggio è solo manuale, con un pulsante; il ripristino sceglie dall'elenco dei backup su Drive (C-13). Vincolo: nessun server nostro.

**Decisione (proposta, spike in M0).**
- **Accesso**: `@react-native-google-signin/google-signin` (richiede una development build) con lo scope **`https://www.googleapis.com/auth/drive.file`**, che dà accesso solo ai file creati dall'app. Si chiede l'autorizzazione offline per ottenere token rinnovabili.
- **Chiamate**: Drive API v3 direttamente dall'app (`fetch` con il token di accesso): creazione della cartella "Kinesis Backup", caricamento *resumable*, elenco dei file, download, eliminazione delle copie in eccesso. Il controllo di integrità usa il campo `md5Checksum` restituito da Drive.
- **Quando**: solo quando l'utente tocca "Salva su Google Drive" (C-12). Niente backup dopo lo sblocco né task in background.
- **Progetto Google Cloud**: un client OAuth Android legato al nome del pacchetto e all'impronta SHA-1 del **keystore di firma EAS** (e uno iOS in seguito). La schermata di consenso va **pubblicata in produzione**: in stato "Testing" le autorizzazioni scadono dopo 7 giorni. Da verificare se `drive.file` è classificato come scope non sensibile e quindi non richiede la verifica di Google (T-06).
- **Alternativa locale**: esportazione su file tramite Storage Access Framework (`expo-file-system`) e ripristino con `expo-document-picker` (RF-BAK-03 CA2).

**Da verificare nello spike:** (1) dopo una reinstallazione, con lo stesso client OAuth, l'app vede ancora i file `drive.file` creati in precedenza (atteso: sì; in caso contrario si usa il Google Picker per aprirli); (2) i token si rinnovano per mesi senza intervento; (3) il caricamento funziona con una rete instabile.

**Alternative scartate.**
- *`drive.appdata` (cartella nascosta dell'app)*: i file non sono visibili all'utente, che non può scaricarli a mano, e vengono cancellati se l'utente revoca l'accesso. `drive.file` è più trasparente.
- *Scope `drive` completo*: eccessivo e soggetto a verifica obbligatoria.
- *Solo condivisione manuale verso Drive* (foglio di condivisione di Android): resta disponibile con "Scarica backup", ma non permette di elencare i backup dentro l'app per il ripristino (C-13).
- *Un nostro server che inoltra a Drive*: viola il vincolo "nessun backend".

**Conseguenze.** L'app ha bisogno di rete solo per il backup (RNF-SEC-08) e per aprire WhatsApp. La notifica locale dei promemoria (RF-PRO-04) usa `expo-notifications` in sola modalità locale, senza push. Va mantenuto un progetto Google Cloud (gratuito). Se cambia il keystore di firma, il login Google smette di funzionare finché non si aggiorna l'impronta SHA-1 (R-08). Google conserva solo file cifrati (RNF-PRI-01).

---

## ADR-12 — Architettura a livelli

**Contesto.** Le regole di dominio (voci multiple, piani, anticipi e rate, saldi) sono la parte più soggetta a errori e devono essere testabili senza dispositivo. Lo sviluppatore è uno solo.
**Decisione.** Livelli `app` (route) → `features` (UI) → `application` (casi d'uso con transazioni) → `domain` (funzioni pure). `data` e `infra` stanno sotto i casi d'uso. Le letture reattive vanno direttamente dalla UI ai repository; tutte le scritture passano dai casi d'uso. I confini sono verificati in CI con regole ESLint. Dettagli in [09-architettura.md](09-architettura.md#3-container-e-livelli-c4-livello-2).
**Alternative scartate.** *Logica nei componenti e negli hook*: più rapida all'inizio, ma regole duplicate e difficili da testare. *Clean architecture completa con interfacce per ogni repository*: troppa cerimonia per un solo sviluppatore; si usano interfacce solo dove serve sostituire l'implementazione (Drive, orologio, keyring).
**Conseguenze.** Un po' di codice "di passaggio" in più nei casi d'uso, in cambio di un dominio testabile al 90%.

## ADR-13 — Migratore proprio

**Contesto.** Il ripristino di un backup creato con uno schema precedente deve ricreare *quello* schema, importare i dati e poi migrare fino all'ultimo (RF-BAK-04 CA5). `useMigrations` di Drizzle applica sempre tutte le migrazioni.
**Decisione.** Un piccolo migratore che legge `drizzle/meta/_journal.json` e i file SQL inclusi nel bundle e applica le migrazioni una per transazione, con `migrateTo(n)`. La versione si salva in `PRAGMA user_version`. Le migrazioni restano generate da drizzle-kit.
**Alternative scartate.** *Trasformazioni del JSON del backup versione per versione*: un secondo sistema di migrazione da mantenere in parallelo. *Ripristino possibile solo con la stessa versione dell'app*: inaccettabile per un utente non tecnico.
**Conseguenze.** I file di migrazione rilasciati sono immutabili (controllo in CI). Va verificato nello spike A che Drizzle non richieda la propria tabella `__drizzle_migrations` per funzionare.

## ADR-14 — Riconciliazione idempotente dei pagamenti del piano

**Contesto.** Anticipi e rate di un piano devono coprire in automatico le voci del piano in ordine di data, e restare corretti dopo inserimenti, generazioni, eliminazioni, cambi di prezzo, aumenti di sedute, righe aggiunte, voci condivise tra due piani e annullamenti. (v0.4: stesso problema sull'anticipo del ciclo.)
**Decisione.** Le ripartizioni dei pagamenti legati a un piano **non** si aggiornano evento per evento. Dopo ogni modifica che tocca un piano, `reconcilePlan(planId)` ricalcola la copertura attesa (funzione pura `planCoverage`) e applica la differenza nella stessa transazione. Lo **stato delle rate** non si salva: si calcola dalla stessa copertura (§4 del modello dati). I pagamenti senza piano e i "Segna pagato" restano ripartizioni esplicite.
**Conseguenze.** Un solo algoritmo da testare in modo esaustivo (anche con test *property-based*: la somma coperta non supera mai il pagato, nessuna voce oltre il suo prezzo, risultato indipendente dall'ordine degli eventi). Costo trascurabile: un piano ha poche decine di voci.

## ADR-15 — Strategia di test

**Decisione.** Jest (`jest-expo`) per il dominio e per i componenti; test di integrazione del livello dati con `node:sqlite` (integrato in Node, nessuna compilazione nativa) e lo stesso schema e le stesse migrazioni (SQLCipher si verifica solo sul dispositivo); Maestro per i flussi end-to-end su emulatore e tablet; una checklist manuale per drag & drop, Drive e reinstallazione. Dettagli in [09-architettura.md §13](09-architettura.md#13-strategia-di-test).
**Alternative scartate.** *Detox*: più potente ma più oneroso da configurare e mantenere con Expo. *Solo test manuali*: non sostenibile con migrazioni e ripartizioni.

---

## ADR-16 — Cifratura dei documenti della cartella clinica

**Contesto.** I documenti sono dati sanitari (art. 9) e possono pesare decine di MB. SQLCipher cifra il DB, ma salvare i file come BLOB nel DB lo farebbe crescere molto, renderebbe lenti backup e `VACUUM` e impedirebbe il backup incrementale.
**Decisione.**
- I file stanno nello spazio privato dell'app, `Paths.document/vault/`, con nomi casuali; le miniature accanto, con un altro nome casuale.
- Ogni documento ha una **chiave AES-256 casuale** e un nonce; si cifra con **AES-256-GCM**, così l'integrità è verificata a ogni apertura. Chiave e nonce stanno **solo** nella riga `document` del DB cifrato.
- Lettura e scrittura con l'API `File` di `expo-file-system` (`bytes()` / `write(Uint8Array)`). La cifratura dei documenti è **nativa**, con le funzioni AES-GCM di `expo-crypto` (SDK 58), in un'unica passata fino a 25 MB: niente `react-native-quick-crypto` (21/12/2026). Resta `@noble` per il manifesto del backup e per i test, che verificano lo stesso formato.
- Scrittura in due tempi (file temporaneo, rinomina, poi riga nel DB) e pulizia degli orfani all'avvio (§5.7 del modello dati).
**Alternative scartate.**
- *File come BLOB in SQLCipher*: DB enorme, backup non incrementale, memoria alta in lettura.
- *Un'unica chiave per tutti i file in secure storage*: se trapela, tutti i file sono esposti; con la chiave per file, bisogna avere anche il DB.
- *File in chiaro nella sandbox dell'app*: la sandbox protegge solo da altre app, non da un'estrazione del dispositivo o da un backup.
**Conseguenze.** Perdere il DB significa perdere anche l'accesso ai file: DB e vault vanno sempre salvati e ripristinati insieme (ADR-17).

## ADR-17 — Backup con documenti: manifesto e blob

**Contesto.** Con 2.000 documenti il backup supera facilmente 1 GB. Ricaricare tutto ogni settimana su Drive non è sostenibile (tempo, batteria, rete dello studio, quota).
**Decisione (proposta, spike G).**
- Il backup è fatto da un **manifesto** `.kbak` (ADR-06: dump cifrato con la chiave del backup, comprese le chiavi dei documenti) e dai **blob**: i file del vault **così come sono**, già cifrati, chiamati con l'hash SHA-256 del loro contenuto e messi in `Kinesis Backup/allegati/`.
- **Incrementale**: si caricano solo i blob che non risultano in `backup_blob` (indice locale, ricostruibile elencando la cartella). Il manifesto si carica **per ultimo**, così un backup interrotto non lascia mai un manifesto che cita blob mancanti.
- **Pulizia**: dopo un backup riuscito si cancellano i manifesti oltre i K conservati e i blob che nessun manifesto conservato cita.
- **Ripristino**: manifesto → copia dei blob nel vault con verifica dell'hash → copia di sicurezza dei dati attuali → sostituzione delle righe in un'unica transazione → pulizia dei file non più citati. I nomi sono casuali, quindi file vecchi e nuovi convivono senza bisogno di un vault temporaneo: se un passo fallisce, i dati attuali restano intatti.
- **Export su file** (USB, "Scarica backup"): un unico `.kbak`, cioè il manifesto cifrato seguito dai file del vault uno dopo l'altro, nell'ordine e con le dimensioni elencate nel manifesto (campo `blobs`). Rispetto allo ZIP previsto all'inizio non serve una libreria in più e si scrive e si legge un documento alla volta, senza tenere in memoria l'intero backup. L'intestazione indica dove finisce il manifesto (`bodyLength`).
- **Quota**: prima del caricamento `about.get` con `storageQuota`; avviso se lo spazio non basta.
**Alternative scartate.**
- *Un unico file cifrato con tutto dentro*: semplice, ma ogni backup ricarica tutto.
- *Ricifrare i blob con la chiave del backup*: inutile, perché le chiavi dei file sono già dentro il manifesto cifrato, e impedirebbe il caricamento una sola volta.
**Conseguenze.** Chi ottiene un blob non può leggerlo senza manifesto e codice di accesso. Il formato del backup passa a `format_version = 2`: da definire subito in M3, così il passaggio non diventa una migrazione del formato.

## ADR-18 — Acquisizione e visualizzazione dei documenti

**Contesto.** Le foto non devono finire nella galleria e i file non devono uscire in chiaro verso altre app (RNF-SEC-14). Dalla documentazione SDK 58: `ImagePicker.launchCameraAsync` non dice se la foto venga salvata nella galleria; `File.preview()` di `expo-file-system` apre il file in un'**app esterna** (Android) o in Quick Look (iOS); per l'Excel e i PDF di Expo non esiste un visualizzatore interno.
**Decisione (proposta, spike F).**
- **Fotocamera**: `expo-camera` (`CameraView` e scatto dentro l'app), con il file scattato letto, cifrato e cancellato subito dalla cache. `expo-image-picker` resta l'alternativa se lo spike conferma che non scrive nella galleria.
- **Elaborazione**: `expo-image-manipulator` (`ImageManipulator.manipulate(...).resize(...).renderAsync()` e `saveAsync({ format: JPEG, compress: 0.8 })`). La ricodifica dovrebbe eliminare gli EXIF, ma la documentazione non lo dice: **va verificato nello spike**; altrimenti si rimuovono i blocchi EXIF a mano prima della cifratura.
- **Importazione**: `expo-document-picker` (PDF e immagini), con copia nella cache e cifratura immediata.
- **Immagini**: visualizzatore interno (`expo-image` con zoom tramite gesture).
- **PDF**: visualizzatore **interno**. Candidati: `react-native-pdf` (nativo, richiede config plugin e development build) oppure una WebView con pdf.js incluso nel bundle e il PDF passato in memoria. **Non** si usa `File.preview()`, che consegnerebbe il file in chiaro a un'altra app.
- **Multipagina da fotocamera** (Should): unione delle foto in un PDF con `expo-print` (`printToFileAsync` da HTML con le immagini), poi cifratura e cancellazione del file temporaneo.
**Criteri dello spike F.** Nessun file nella galleria né in cartelle condivise dopo lo scatto; EXIF e GPS assenti nel file salvato; apertura di un PDF di 10 MB in meno di 2 s; nessun file in chiaro rimasto in cache dopo la chiusura; `FLAG_SECURE` attivabile solo sulle schermate della cartella.
**Conseguenze.** Uno o due moduli nativi in più (`expo-camera`, eventualmente `react-native-pdf`); il visualizzatore PDF interno è il punto più incerto.

**Esito (21/12/2026).**
- **Fotocamera** `expo-camera` in una finestra a schermo intero, più scatti di seguito; il file temporaneo si cancella appena letto. **Elaborazione** con `expo-image-manipulator` (decodifica già ridotta a 2.500 px, JPEG 80%, miniatura da 360 px); in più l'app toglie comunque dai JPEG i blocchi EXIF, XMP, IPTC e i commenti.
- **PDF**: scelta la WebView con **pdf.js** (`assets/pdf/viewer.html`, generato da `npm run build:pdf-viewer` con decodificatori delle scansioni e font inclusi). Una Content Security Policy vieta ogni accesso alla rete e il documento passa solo in memoria, quindi non serve nessun file in chiaro, a differenza di `react-native-pdf`. La stessa pagina si prova nell'anteprima web.
- **Screenshot**: `expo-screen-capture` attivo solo con la cartella aperta; i Modal di React Native ereditano `FLAG_SECURE`.
- **Cartelle temporanee** dei moduli (`DocumentPicker`, `Camera`, `ImageManipulator`) e della condivisione: svuotate a ogni avvio, sblocco e blocco.
- **Rinviato** (Should): unione delle foto in un solo PDF; le foto restano pagine di un unico documento.
- **Da verificare sul tablet** con la nuova build: niente in galleria né in cache (`adb`), screenshot bloccati, tempi con un PDF da 10 MB.

## ADR-19 — Distribuzione e vendita

**Contesto.** L'app diventa un prodotto per singoli professionisti, venduto a 5–10 €. Il tablet di riferimento è Android: l'11/12/2026 si decide di vendere **solo su Google Play** (D-45). Vincoli: nessun backend, sviluppatore unico, nessun accesso ai dati degli utenti.
**Decisione.**
- **Google Play**, app **a pagamento con acquisto una tantum**: AAB costruito con EAS (`eas build -p android --profile production`) e caricato con `eas submit`; tracce di test interno e chiuso prima della produzione. **Play App Signing**: la chiave di firma la custodisce Google, la chiave di upload resta in EAS e in una copia offline.
- **APK** solo per test (profilo `preview`) e per le prove sul tablet di sviluppo; non si distribuisce ai clienti.
- **iOS fuori dall'MVP** (⚠️ A-55): la codebase resta compatibile, quindi una versione per l'App Store resta possibile più avanti.
- **Nessun account e nessun server di licenze**: la licenza è l'acquisto su Play. *(Could)* Verifica della licenza di Play solo se emergono copie non autorizzate.
- **Materiali obbligatori**: privacy policy pubblica, pagina di supporto, modulo Sicurezza dei dati, dichiarazione per le app sanitarie, schermata di consenso Google con dominio verificato (RNF-DIS-03…07).
**Alternative scartate.** *Abbonamento*: gestione degli acquisti e valore continuativo da giustificare. *App gratuita con acquisto in-app*: più lavoro (Play Billing) senza vantaggi per un prezzo una tantum. *APK venduto fuori dallo store*: nessun controllo delle copie, pagamenti e IVA da gestire a mano, aggiornamenti manuali. *App Store nell'MVP*: un secondo store da mantenere (account Apple, revisioni, test iOS) per un tablet di riferimento che è Android.
**Conseguenze.** Gli aggiornamenti arrivano da Play; i dati non si perdono grazie alle migrazioni (RNF-INT). Il client OAuth di Google va registrato con l'impronta SHA-1 della chiave di firma di Play. La fiscalità della vendita va verificata con il commercialista (D-49).

## ADR-20 — Recupero dell'accesso senza server

**Contesto.** Con molti professionisti, "ho dimenticato il codice" sarà la richiesta di assistenza più frequente (D-43). Non c'è un server che possa reimpostarlo. Un codice di recupero da custodire è stato scartato dall'utente (D-47: perderlo non risolve nulla); la richiesta è che **anche con il codice perso si possano salvare i dati e ripartire con un nuovo codice**.
**Decisione.**
1. La **chiave del DB** è già casuale e sta nel secure storage del dispositivo (ADR-05): il codice protegge l'accesso all'app, non la cifratura del DB. Quindi un'autenticazione forte alternativa basta per scegliere un nuovo codice **senza perdere i dati**.
2. **Autenticazioni ammesse** per reimpostare il codice (RF-ACC-05): la **biometria** dell'app, oppure la **credenziale del dispositivo** (PIN, sequenza o password del tablet) tramite `LocalAuthentication.authenticateAsync` con il fallback del dispositivo attivo (`disableDeviceFallback: false`).
3. Dopo l'autenticazione: backup di sicurezza locale (con la proposta di scaricarlo), scelta del nuovo codice, nuovo verificatore e nuova chiave del backup (`key_generation + 1`), backup immediato su Drive.
4. **Reset totale**: cancella DB, vault e chiavi e apre l'importazione di un backup (si apre con il codice del momento in cui è stato fatto).
5. Al primo avvio l'app verifica che il tablet abbia un **blocco schermo** e, se manca, consiglia di attivarlo.
**Alternative scartate.** *Codice di recupero*: scartato dall'utente. *Reset fatto dallo sviluppatore*: impossibile senza server e contrario al principio di non accedere ai dati. *Domande di sicurezza*: entropia troppo bassa. *Backup senza alcuna autenticazione*: chiunque prenda il tablet potrebbe esportare tutti i dati.
**Conseguenze.**
- Chi conosce il **PIN del tablet** può reimpostare il codice dell'app e vedere i dati: la protezione dell'app non è più forte di quella del tablet. Va spiegato al primo avvio (R-30): il PIN del tablet non va condiviso.
- I backup fatti **prima** della reimpostazione restano apribili solo con il codice vecchio: se il tablet si rompe **e** il codice è stato dimenticato prima di una reimpostazione, quei backup sono persi (R-02). Il backup immediato dopo ogni reimpostazione riduce il problema.
- Il backup resta cifrato con una chiave derivata dal codice, quindi R-01 (PIN corto) resta: l'app continua a consigliare la password.
