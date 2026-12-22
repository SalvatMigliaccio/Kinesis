# 09 — Architettura

> Stato: bozza v0.4 — 11/12/2026 (recupero con lo sblocco del tablet; distribuzione su Google Play) · Base: requisiti v0.6 (mockup in [docs/mockup](mockup/)) (piani di trattamento, cartella clinica, trimestri) ([02](02-requisiti-funzionali.md), [03](03-requisiti-non-funzionali.md)), modello dati ([04](04-modello-dati.md)), ADR ([06](06-decisioni-tecniche.md)).
> Le parti marcate **🧪 spike** dipendono dagli spike di M0 ([08](08-roadmap.md)); le assunzioni nuove sono marcate **⚠️ AR-xx**.

## 1. Obiettivi e vincoli che guidano l'architettura

| Driver | Conseguenza architetturale | Rif. |
|---|---|---|
| Un solo sviluppatore, una sola codebase | Expo managed con development build; poche dipendenze, tutte mantenute; nessun backend. | ADR-01 |
| Dati solo sul dispositivo, cifrati | SQLite con SQLCipher; chiavi in secure storage; unica uscita di rete verso Google Drive (backup cifrato). | ADR-02, ADR-05, ADR-11 |
| Nessuna perdita di dati | Migrazioni versionate con un migratore proprio; backup automatico prima di ogni migrazione; ripristino atomico. | RNF-INT, RNF-BAK |
| Regole di dominio non banali (piani, anticipi e rate, voci multiple, saldi) | **Dominio puro** separato da UI e DB, testato in isolamento. | RNF-MAN-02 |
| Dati sanitari in file (cartella clinica) | **Vault** di file cifrati con chiave per file; nessun file in chiaro fuori dall'app; backup incrementale dei blob. | RNF-SEC-13/14, ADR-16/17 |
| Calendario fluido con drag & drop e sovrapposizioni | Libreria dietro un **adattatore**; layout dei sovrapposti calcolato nel dominio; caricamento a finestra. | ADR-04, RNF-PERF |
| Azioni frequenti in ≤ 2–3 tocchi | Layout master-detail su tablet; azioni rapide con "Annulla" invece di conferme. | RNF-USA-02 |

## 2. Contesto (C4 livello 1)

```mermaid
flowchart LR
    F([Professionista: fisioterapista, medico, psicologo…]) -->|usa| APP[App Kinesis<br/>tablet Android, poi iOS]
    APP -->|backup cifrato .kbak<br/>OAuth + Drive API v3| GD[(Google Drive<br/>account della fisioterapista)]
    APP -->|link wa.me con testo precompilato| WA[WhatsApp]
    APP -->|file xlsx tramite condivisione di sistema| SH[Email, WhatsApp, Drive]
    SH --> COMM([Commercialista])
    WA --> PAZ([Pazienti])
    APP -->|notifiche locali| OS[Sistema operativo]
```

I pazienti e il commercialista **non** usano l'app: ricevono solo messaggi o file inviati dalla fisioterapista.

## 3. Container e livelli (C4 livello 2)

Un'unica app React Native. Al suo interno i moduli sono organizzati a livelli, con dipendenze **solo verso il basso**.

```mermaid
flowchart TB
    subgraph UI[Livello UI]
        R[Route Expo Router<br/>src/app]
        FE[Feature UI<br/>src/features/*]
        DS[Design system<br/>src/ui]
    end
    subgraph APPL[Livello applicazione]
        UC[Casi d'uso<br/>src/application]
    end
    subgraph DOM[Dominio puro]
        D[Regole e calcoli<br/>src/domain]
    end
    subgraph DATA[Dati]
        REP[Repository + query reattive<br/>src/data/repositories]
        SCH[Schema Drizzle + migrazioni<br/>src/data/schema, drizzle/]
        DB[(SQLite + SQLCipher)]
    end
    subgraph INFRA[Infrastruttura]
        SEC[Sicurezza: chiavi, KDF, AES-GCM<br/>src/infra/security]
        BK[Backup e Google Drive<br/>src/infra/backup, src/infra/drive]
        OSI[Notifiche, WhatsApp, file, orologio<br/>src/infra/platform]
    end

    R --> FE --> DS
    FE --> UC
    FE -->|letture reattive| REP
    UC --> D
    UC --> REP
    UC --> SEC
    UC --> BK
    UC --> OSI
    REP --> SCH --> DB
    BK --> SEC
    BK --> REP
```

**Regole di dipendenza** (verificate con una regola di lint, es. `eslint-plugin-boundaries` o `import/no-restricted-paths`):

| Modulo | Può importare | Non può importare |
|---|---|---|
| `domain` | Solo se stesso (e `date-fns`) | React, React Native, Expo, Drizzle, `data`, `infra` |
| `data` | `domain` (tipi), Drizzle | `features`, `application`, React |
| `infra` | `domain` (tipi), moduli Expo e nativi | `features` |
| `application` | `domain`, `data`, `infra` | `features`, componenti React |
| `features` | `application`, `data` (solo hook di lettura), `ui`, `domain` (tipi e formattazione) | SQL diretto, `infra` (passa dai casi d'uso) |
| `app` (route) | `features` | tutto il resto |

**Letture e scritture:** le **letture** vanno dalla UI ai repository tramite hook reattivi; le **scritture** passano sempre da un **caso d'uso**, che apre la transazione, applica le regole di dominio e scrive. Così le regole (riconciliazione degli anticipi, contatori, avvisi) non si possono saltare.

## 4. Stack tecnologico

| Ambito | Scelta | Note |
|---|---|---|
| Piattaforma | **Expo SDK 58** (React Native 0.88, React 19.3, TypeScript 6), SDK stabile all'avvio di M0 (AR-01) | New Architecture; Hermes. |
| Linguaggio | TypeScript `strict` | Più `noUncheckedIndexedAccess` ed `exactOptionalPropertyTypes`. |
| Navigazione | Expo Router (file-based) | Layout responsive tablet / telefono. |
| DB | `expo-sqlite` con `useSQLCipher: true` 🧪 | Piano B: `op-sqlite` (ADR-02). |
| ORM | Drizzle ORM + drizzle-kit (`driver: 'expo'`) 🧪 | Migrazioni SQL generate e tenute nel repo. |
| Calendario | `@super-calendar/native` 🧪 (fallback `@howljs/calendar-kit`) | Dietro l'adattatore `CalendarView`. |
| Gesti e animazioni | react-native-gesture-handler, Reanimated 4, react-native-worklets | Richiesti dalla libreria calendario. |
| Stato UI | Zustand | Solo stato effimero e preferenze di vista. |
| Moduli | react-hook-form + zod | Gli schemi zod sono condivisi con la validazione dei casi d'uso. |
| Date | date-fns + `@date-fns/tz` (Europe/Rome), locale `it` | `weekStartsOn: 1`. |
| Denaro | Interi in centesimi, `Intl.NumberFormat('it-IT')` | Modulo `domain/money`. |
| Secure storage | `expo-secure-store` | Chiavi, verificatore, token. |
| Biometria | `expo-local-authentication` | |
| Crittografia | `react-native-quick-crypto` (AES-256-GCM, scrypt, random) 🧪; Argon2id nativo se disponibile e affidabile, altrimenti scrypt (ADR-05) | Piano B in JS puro: `@noble/ciphers` + `@noble/hashes`. |
| Compressione | `fflate` (gzip in JS) | Backup < 5 MB. |
| Google | `@react-native-google-signin/google-signin` + Drive API v3 via `fetch` 🧪 | Scope `drive.file`. |
| File | `expo-file-system` (API `File`/`Directory`/`Paths`, anche Storage Access Framework), `expo-sharing`, `expo-document-picker` | |
| Cartella clinica | `expo-camera` (scatto nell'app), `expo-image-manipulator` (ridimensionamento e ricodifica), `expo-image` (visualizzazione), visualizzatore PDF interno: `react-native-pdf` oppure WebView con pdf.js 🧪 spike F; `expo-print` per unire più foto in un PDF (Should) | ADR-18 |
| Notifiche | `expo-notifications`, solo **locali** | Promemoria serale e avviso di backup. |
| Background | `expo-background-task` (aiuto facoltativo per il backup) | Non affidabile per definizione (RNF-BAK-11). |
| Export incassi | XLSX con SheetJS Community Edition (dal CDN ufficiale) 🧪, CSV scritto in proprio, PDF con `expo-print` da un modello HTML (C-03, ADR-10) | M7 |
| Icone | `@expo/vector-icons` | |
| Test | Jest (`jest-expo`), React Native Testing Library, `node:sqlite` (integrato in Node) per i test dei dati, Maestro per i test end-to-end | §13. |
| Qualità | ESLint, Prettier, `tsc --noEmit`, regole di confine tra moduli | CI su GitHub Actions. |
| Build | EAS Build (`development`, `preview` APK di test, `production` AAB per Google Play) + `eas submit` | OTA disattivato di default (ADR-09, ADR-19). |

## 5. Struttura del repository

```text
kinesis/
├─ app.config.ts              # config Expo: plugin sqlite (SQLCipher), google-signin, notifications…
├─ eas.json                   # profili development / preview
├─ drizzle.config.ts
├─ drizzle/                   # migrazioni SQL generate + meta/_journal.json (MAI modificate dopo il rilascio)
├─ src/
│  ├─ app/                    # route Expo Router (sottili)
│  │  ├─ _layout.tsx          # provider, gate di sblocco, gate di migrazione
│  │  ├─ (lock)/              # primo avvio, sblocco, ripristino iniziale
│  │  └─ (main)/              # calendario, pazienti, resoconti, trattamenti, impostazioni
│  ├─ features/
│  │  ├─ calendar/            # viste, adattatore CalendarView, pannelli nuovo/dettaglio
│  │  ├─ patients/            # elenco, ricerca, scheda/resoconto
│  │  ├─ treatments/          # listino
│  │  ├─ plans/               # piani di trattamento, generazione, avanzamento, anticipi e rate
│  │  ├─ records/             # cartella clinica: elenco, acquisizione, visualizzatore protetto
│  │  ├─ payments/            # segna pagato, modulo pagamento, credito
│  │  ├─ reports/             # settimanale, mensile, trimestrale, annuale, da incassare, export
│  │  ├─ reminders/           # promemoria di domani
│  │  ├─ backup/              # stato, impostazioni Drive, ripristino
│  │  ├─ security/            # schermate di sblocco e configurazione del codice
│  │  └─ settings/
│  ├─ application/            # casi d'uso (comandi), uno per file
│  ├─ domain/                 # tipi e funzioni pure (nessun import da RN/Expo/DB)
│  ├─ data/
│  │  ├─ schema/              # tabelle Drizzle
│  │  ├─ db.ts                # apertura connessione cifrata, PRAGMA
│  │  ├─ migrator.ts          # migratore proprio basato sul journal di drizzle-kit
│  │  └─ repositories/        # query e hook reattivi per area
│  ├─ infra/
│  │  ├─ security/            # keyring, kdf, aead, biometria
│  │  ├─ backup/              # serializer, formato .kbak, scheduler
│  │  ├─ drive/               # client Google Drive
│  │  └─ platform/            # notifiche, whatsapp, file/export, clock
│  ├─ ui/                     # design system: token, componenti base, layout responsive
│  └─ i18n/it.ts              # tutti i testi dell'interfaccia
├─ test/
│  ├─ fixtures/               # generatore del dataset di 5 anni, backup di esempio per ogni schema
│  └─ integration/            # test del livello dati su node:sqlite
└─ e2e/                       # flussi Maestro
```

## 6. Dominio (`src/domain`)

Funzioni **pure e deterministiche**: ricevono dati e restituiscono risultati, senza leggere orologio, DB o piattaforma (l'ora corrente si passa come parametro).

| Modulo | Responsabilità | RF |
|---|---|---|
| `money` | Centesimi; parsing di `45`, `45,5` e `1.234,50`; formattazione in euro. | RF-PAG-02 |
| `time` | Fuso Europe/Rome; confini locali di giorno, settimana (da lunedì), mese e **trimestre**; conversione UTC ↔ locale; "domani" e "prossimo giorno mostrato". | RNF-INT-06 |
| `calendarLayout` | Dati gli eventi di un giorno, calcola gruppi di sovrapposizione, colonne e larghezze (algoritmo a colonne di Google Calendar); applica la larghezza minima e il "+N" oltre 3. | RF-CAL-06 |
| `appointment` | Prezzo della seduta (Σ voci); stato di pagamento; validazioni (fine > inizio, ≥ 1 voce, una riga di piano al massimo una volta per seduta, voce e riga con la stessa prestazione e lo stesso paziente). | RF-CAL-05, RF-CAL-17 |
| `plans` | Totale del piano e delle righe; avanzamento (sedute svolte / totali, pagato / totale); numero della seduta per riga; regole di modifica (aumento e riduzione delle sedute, cambio della modalità solo senza pagamenti); **`generatePlanSessions`** (date e voci dalla frequenza settimanale e dagli slot, ora legale compresa, anteprima). | RF-PIA-01…05, RF-PIA-08 |
| `installments` | Proposta delle rate (importi uguali, resto sull'ultima, cadenza mensile o ogni N settimane); copertura e stato delle rate (pagata, parziale, da pagare, scaduta); ricalcolo delle rate non coperte. | RF-PIA-07 |
| `allocation` | **Motore di ripartizione**: `planCoverage` (pagamenti del piano → voci del piano per data), `planMarkPaid` (copertura di una seduta), `planFreePayment` (FIFO), `planPriceReduction` (riduzione delle quote in eccesso). Restituisce **un piano** (ripartizioni da creare, modificare o eliminare), che il caso d'uso applica. | RF-PAG-01…08 |
| `balances` | Totale versato, da incassare (voci a seduta già svolte / future; piani anticipati; rate scadute / future), credito, disponibile sui piani. | RF-SCH-01, RF-REP-04 |
| `reports` | Definizioni dei resoconti (visite = appuntamenti `done`, incassato per `paid_on`), **periodi** settimana, mese, trimestre (T1–T4) e anno con i loro confini locali e i periodi di confronto; aggregazione di righe già filtrate dal DB. | RF-REP-01…05, RF-REP-10 |
| `documents` | Regole dei documenti (tipi, campi obbligatori, dimensione massima, MIME ammessi); titolo e data proposti; scadenza del cestino. | RF-DOC-01…06 |
| `patients` | Normalizzazione per la ricerca (minuscole, senza accenti, parole in qualsiasi ordine); validazione del codice fiscale (con omocodia); normalizzazione E.164. | RF-PAZ |
| `reminders` | Composizione del testo dal template (`{nome}`, `{giorno}`, `{data}`, `{ora}`); URL `wa.me`. | RF-PRO-01 |
| `security` | Regole sul codice (lunghezza, PIN banali, lista di password comuni); calcolo del ritardo dopo i tentativi errati. | RF-ACC-01/02 |

**Riconciliazione dei pagamenti del piano** (decisione chiave, ADR-14): invece di gestire a mano ogni caso (nuova seduta generata o associata, eliminazione, cambio prezzo, aumento di sedute, riga aggiunta, nuovo anticipo o rata), dopo *ogni* modifica che tocca un piano il caso d'uso chiama `reconcilePlan(planId)`. La funzione è **idempotente**: legge pagamenti e voci del piano, calcola con `planCoverage` la copertura attesa (voci in ordine di data, pagamenti in ordine di incasso) e applica la differenza. Lo stato delle rate si deriva dalla stessa copertura. È un unico punto da testare, con molti casi.

## 7. Livello dati (`src/data`)

### 7.1 Connessione e PRAGMA
- Una **sola connessione**, aperta dopo lo sblocco con la chiave del DB: `PRAGMA key` 🧪, poi `foreign_keys = ON`, `journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout`.
- Al blocco (RF-ACC-03) la connessione viene **chiusa** e l'albero dell'interfaccia sotto il gate viene smontato; la chiave in memoria viene rilasciata.

### 7.2 Migrazioni
- drizzle-kit genera i file SQL in `drizzle/`; i file già rilasciati **non si modificano mai** (controllo in CI: hash dei file rilasciati).
- **Migratore proprio** (`migrator.ts`, ⚠️ AR-02): legge `meta/_journal.json` e applica le migrazioni in ordine dentro una transazione per ciascuna. Registra la versione in `PRAGMA user_version` (= indice dell'ultima migrazione). Supporta `migrateTo(n)`, necessario al ripristino di backup di versioni precedenti (§9.4). Rispetto a `useMigrations` di Drizzle aggiunge proprio il controllo sulla versione di arrivo.
- Prima di migrare, se `user_version` < ultima disponibile, viene creato un **backup locale pre-migrazione** (RNF-BAK-08).

### 7.3 Repository e query reattive
- Un repository per area (`appointments`, `patients`, `plans`, `payments`, `documents`, `reports`, `settings`, `backupLog`, `backupBlobs`).
- Letture reattive con `useLiveQuery` di Drizzle, che si aggiornano quando cambiano le tabelle interessate. Le query del calendario caricano **solo la finestra visibile ± 1 periodo** (RNF-PERF-06).
- Le query dei resoconti sono **aggregazioni SQL** (`GROUP BY` per paziente, settimana o mese) sui confini locali convertiti in UTC dal modulo `time`. Le definizioni (cosa è una visita, cosa è incassato) sono quelle del dominio, verificate dai test di integrazione con un dataset di controllo.
- Ricerca pazienti: `search_key` normalizzato + `LIKE` per ogni parola, con indice; obiettivo < 100 ms su 2.000 pazienti. Se non basta, FTS5 🧪 (da verificare che sia incluso nella build SQLCipher).

### 7.4 Transazioni dei casi d'uso
Ogni comando segue lo schema: **leggi → pianifica (dominio) → scrivi (in una transazione) → effetti collaterali dopo il commit** (es. rischedulare le notifiche).

```mermaid
sequenceDiagram
    participant UI as Feature UI
    participant UC as Caso d'uso
    participant DOM as Dominio
    participant DB as Repository / DB
    participant FX as Effetti (notifiche)
    UI->>UC: deleteAppointment(id)
    UC->>DB: BEGIN, legge seduta, righe, ripartizioni
    UC->>DB: elimina righe, ripartizioni e appuntamento
    UC->>DOM: reconcilePlan per ogni piano coinvolto
    DOM-->>UC: piano di ripartizioni
    UC->>DB: applica il piano, COMMIT
    UC->>FX: rischedula i promemoria di domani
    UC-->>UI: esito + dati per l'Annulla
```

**Annulla (5 secondi):** il caso d'uso restituisce uno *snapshot inverso* (le righe eliminate o i valori precedenti), che il comando `undo` riapplica in una nuova transazione, seguita da una nuova riconciliazione. Non c'è bisogno di eliminazioni logiche per gli appuntamenti.

## 8. Sicurezza

### 8.1 Gerarchia delle chiavi

```mermaid
flowchart TB
    C[Codice di accesso<br/>PIN o password, mai salvato] -->|Argon2id/scrypt + salt_v| V[Verificatore<br/>secure storage]
    C -->|Argon2id/scrypt + salt_b| BK[Chiave del backup<br/>secure storage]
    R[Generatore casuale] --> DEK[Chiave del DB 256 bit<br/>secure storage]
    DEK --> DB[(SQLCipher DB)]
    BK --> F[File .kbak<br/>AES-256-GCM]
    BIO[Biometria] -.->|sblocca la lettura| DEK
    G[Token Google<br/>gestiti da google-signin] --> DRIVE[(Drive)]
    F --> DRIVE
```

- **Recupero dell'accesso (v0.3, ADR-20)**: niente codice di recupero. Il caso d'uso `resetCodeWithDeviceAuth` chiede la biometria o la credenziale del dispositivo (`LocalAuthentication.authenticateAsync` con `disableDeviceFallback: false`), crea un backup locale di sicurezza, imposta il nuovo codice (nuovo verificatore e nuova chiave del backup, `key_generation + 1`) e lancia un backup su Drive; `wipeAndImport` cancella DB, vault e chiavi e apre l'importazione. La chiave del DB non cambia.
- **`keyring`** (`infra/security`): unico modulo che legge e scrive il secure storage. Le voci sono `db_key`, `code_verifier` (con salt e parametri), `backup_key` (con `salt_b`, parametri e `key_generation`).
- **Cambio del codice** (RF-ACC-04): verifica del codice attuale → nuovo verificatore → nuova `backup_key` con un nuovo `salt_b` → `key_generation + 1` → backup immediato. La chiave del DB non cambia.
- **Primo ripristino**: dopo la decifratura con il codice inserito, verificatore e `backup_key` si ricalcolano da quel codice, così il codice del backup diventa quello dell'app (RF-BAK-04 CA6). Viene generata una nuova chiave del DB.

### 8.2 Gate di sblocco e blocco automatico
- `_layout.tsx` monta un **LockGate**. Se lo stato è `locked`, mostra solo le route `(lock)` e nessun dato.
- **LockManager** (store Zustand + listener):
  - tiene un timer di inattività azzerato da un *touch capture* sulla vista radice (`onStartShouldSetResponderCapture`);
  - su `AppState` → `background` salva l'ora; al ritorno, se sono passati più di 30 secondi, blocca;
  - al blocco salva le **bozze dei moduli** aperti (in memoria, nello store dedicato) per ripristinarle dopo lo sblocco (RF-ACC-03 CA3), poi chiude il DB.
- Tentativi errati: contatore e ora del prossimo tentativo salvati in secure storage, così non si azzerano riavviando l'app.

### 8.3 Altre misure
Niente `FLAG_SECURE` (screenshot consentiti); `allowBackup=false`; nessun SDK di analytics; log locali senza dati personali (§12); file temporanei di export e backup nella cache, cancellati dopo l'uso e all'avvio.

## 8b. Cartella clinica (vault dei documenti)

```mermaid
flowchart LR
    CAM[expo-camera<br/>scatto nell'app] --> PROC
    PICK[expo-document-picker<br/>PDF e immagini] --> PROC
    PROC[Elaborazione<br/>ridimensiona, ricodifica, via EXIF] --> ENC[AES-256-GCM<br/>chiave casuale per file]
    ENC --> VAULT[(vault/<br/>file cifrati con nome casuale)]
    ENC --> ROW[(DB SQLCipher<br/>riga document con chiave e nonce)]
    VAULT --> VIEW[Visualizzatore interno<br/>immagini e PDF in memoria]
    ROW --> VIEW
    VAULT --> BLOB[Backup: blob per hash<br/>caricati una volta]
    ROW --> MAN[Backup: manifesto cifrato]
```

- **`infra/documents`** (`vault`, `vaultStorage`, `vaultCipher`, `media`): scrittura in due tempi (temporaneo → rinomina → riga nel DB), lettura e decifratura, eliminazione, **pulizia all'avvio** (orfani e righe con file mancante), elenco dei blob per il backup.
- **`application/documents`**: casi d'uso `addDocument`, `updateDocument`, `trashDocument`, `restoreDocument`, `purgeTrash`, `shareDocument`, `exportPatientRecord`; ognuno registra l'evento in `document_event` (Could).
- **Protezione delle schermate**: un hook `useSecureScreen()` attiva `FLAG_SECURE` (Android) e la copertura in background (iOS) solo mentre una schermata della cartella è montata (RNF-SEC-06, A-43). Il `SessionGate` chiude il visualizzatore e rilascia i dati decifrati al blocco.
- **Memoria**: i file fino a 25 MB si cifrano e decifrano in un'unica passata con l'AES-GCM nativo di `expo-crypto`.
- **App esterne**: mentre è aperto il selettore di file o il menu di condivisione, il blocco in background aspetta il tempo di inattività invece dei 30 secondi (`session.duringExternalActivity`), altrimenti scegliere un file da Drive farebbe perdere il lavoro.

## 9. Backup e ripristino


> **v0.2 (documenti):** il backup diventa **manifesto + blob** (ADR-17). `runBackup` carica prima i blob mancanti (confronto con `backup_blob`, upload *resumable*, ripresa dopo un'interruzione), poi il manifesto; la pulizia elimina i manifesti oltre K e i blob non più citati. `restoreBackup` scarica i blob citati dal manifesto, ne verifica l'hash e li copia nel vault accanto a quelli attuali; dopo la sostituzione delle righe i file non più citati si cancellano (§9.4, ADR-17). **Oggi** è realizzato il backup su file; la parte Drive riusa lo stesso elenco di blob.

### 9.1 Componenti
| Componente | Responsabilità |
|---|---|
| `backup/serializer` | Dump di tutte le tabelle in JSON `{format_version, schema_version, app_version, created_at, counts, tables}` + SHA-256; e il percorso inverso. |
| `backup/kbak` | Formato del file: intestazione (`KINESISBK`, versione, parametri della KDF, `salt_b`, `key_generation`, nonce) + payload gzip cifrato AES-256-GCM. L'intestazione è inclusa nei dati autenticati (AAD), quindi non si può alterare. |
| `drive/client` | Token (google-signin), cartella "Kinesis Backup" (creata una volta, ID salvato), caricamento *resumable*, elenco, download, eliminazione, `md5Checksum`. Tentativi ripetuti con backoff; errori tipizzati (`offline`, `auth_expired`, `quota`, `unknown`). |
| `domain/backup` | ~~Scheduler del backup automatico~~ (C-12: il backup su Drive è solo manuale). Calcola lo stato dell'indicatore (verde < 7 giorni, giallo < 14, rosso oltre o mai) dall'ultimo backup salvato fuori dal tablet. |
| `application/runBackup` | Orchestrazione, avviata dal pulsante "Salva su Google Drive": snapshot → serializza → cifra → carica → verifica → `backup_log` → pulizia delle copie oltre K. |
| `application/restoreBackup` | Pipeline di ripristino (§9.4). |

### 9.2 Coerenza dello snapshot
Il dump viene letto **in un'unica transazione di lettura** (snapshot WAL), quindi è coerente anche se nel frattempo l'utente lavora. La cifratura e il caricamento avvengono dopo, fuori dalla transazione.

### 9.3 Salvataggio su Drive (manuale, C-12)
Il backup su Drive parte **solo** dal pulsante "Salva su Google Drive": niente esecuzione dopo lo sblocco né task in background. Il flusso è F-08 (05): controllo di rete, collegamento e spazio → blob mancanti → manifesto cifrato con la `backup_key` → verifica dell'`md5Checksum` → `backup_log` → pulizia delle copie oltre K. A ricordare il backup è l'avviso in Home (RF-BAK-05).

### 9.4 Ripristino
1. Ottieni il file (Drive o file locale) → leggi l'intestazione → rifiuta se `schema_version` > versione dell'app.
2. Deriva la chiave dal codice inserito → decifra (AES-GCM fallisce se il codice è errato o il file corrotto) → decomprimi → verifica SHA-256 e conteggi.
3. Crea un **DB temporaneo** cifrato con una nuova chiave → `migrateTo(schema_version)` → inserisci le tabelle in ordine di dipendenza → `migrateTo(ultima)` → `PRAGMA foreign_key_check` e controlli di dominio (somme delle ripartizioni).
4. Dalle impostazioni: backup di sicurezza dei dati attuali → chiudi il DB → **sostituisci il file** (rename atomico) → aggiorna `db_key`, verificatore e `backup_key` → riapri.

## 10. Calendario

### 10.1 Componenti
```mermaid
flowchart LR
    CS[CalendarScreen] --> ST[(calendarStore<br/>vista, data ancora)]
    CS --> Q[useAppointmentsInRange<br/>finestra ± 1 periodo]
    Q --> VM[Mapper → CalendarEvent<br/>colore della prima riga, badge 2×, stato, €]
    VM --> LAY[domain/calendarLayout<br/>colonne dei sovrapposti]
    LAY --> AD[CalendarView<br/>adattatore]
    AD --> LIB[Libreria calendario]
    AD -->|onSlotPress / onMove / onResize / onEventPress| CS
    CS --> NP[Pannello nuovo appuntamento]
    CS --> DP[Pannello dettaglio]
    CS -->|moveAppointment| UC[Casi d'uso]
```

- **Contratto dell'adattatore** (indipendente dalla libreria): `events`, `view` (`day` / `week` / `month`), `anchorDate`, `visibleHours`, `visibleWeekdays`, `gridMinutes`, callback `onSlotPress(start)`, `onEventPress(id)`, `onMove(id, newStart)`, `onResize(id, newEnd)`, `onRangeChange(range)`. Se la libreria affianca già bene i sovrapposti si usa il suo layout, altrimenti quello del dominio. 🧪
- **Drag & drop**: l'adattatore gestisce l'anteprima sul thread UI (Reanimated); al rilascio chiama `onMove`, la UI aggiorna in modo **ottimistico** e mostra "Annulla"; in caso di errore ripristina la posizione.
- **Vista mese**: una query aggregata (conteggio per giorno + i primi 3 nomi), non il caricamento di tutti gli eventi.

### 10.2 Pannello nuovo appuntamento
Su tablet è un pannello laterale, su telefono un bottom sheet. Stato del modulo in react-hook-form con le righe di trattamento (`useFieldArray`). Le proposte (trattamento recente, prezzo dal listino, righe dei piani attivi del paziente con il prezzo concordato, "aggiungi anche la seconda riga") vengono da una query `usePatientBookingContext(patientId)`. Il salvataggio chiama `createAppointment`, che in una transazione crea appuntamento e righe ed esegue `reconcilePlan` sui piani coinvolti.

## 11. Navigazione, layout e altri moduli

### 11.1 Route
| Route | Schermata | Note |
|---|---|---|
| `(lock)/welcome`, `(lock)/setup-code`, `(lock)/restore`, `(lock)/unlock` | Primo avvio, codice, ripristino, sblocco | Unica parte accessibile da bloccata. |
| `(main)/index` | **Home** (mockup `Main`): prossimo appuntamento, agenda di oggi, incassi del mese, stato del backup | Schermata iniziale dopo lo sblocco (RF-HOM-01). |
| `(main)/calendar` | Calendario (giorno, settimana, mese) | Dettaglio nel pannello destro su tablet. |
| `(main)/patients`, `(main)/patients/[id]` | Elenco, scheda e resoconto | Master-detail su tablet. |
| `(main)/plans/[id]` | Dettaglio del piano: righe, avanzamento, generazione delle sedute, anticipi e rate | |
| `(main)/plans/new` | Nuovo piano (righe, frequenza, modalità di pagamento, rate) | |
| `(main)/patients/[id]/records` | Cartella clinica del paziente | Blocco degli screenshot (RNF-SEC-06) |
| `(main)/patients/[id]/records/[docId]` | Visualizzatore protetto | Blocco degli screenshot |
| `(main)/capture` | Fotocamera per i documenti (modale) | Nessun salvataggio in galleria |
| `(main)/reports/{week,month,year,due}` | Resoconti e da incassare | |
| `(main)/reports/export` | Export Excel mensile | |
| `(main)/reminders` | Promemoria di domani | Aperta anche dalla notifica (deep link). |
| `(main)/treatments` | Listino | |
| `(main)/settings/{calendar,security,backup,reminders}` | Impostazioni | |

### 11.2 Layout responsive
Breakpoint sulla larghezza: < 600 dp → telefono (tab in basso, dettaglio a schermo intero); 600–900 dp → tablet verticale (barra laterale compatta); > 900 dp → **tablet orizzontale** (barra laterale, contenuto e pannello di dettaglio affiancati). Un componente `ResponsiveShell` decide il layout; le feature forniscono "lista", "dettaglio" e "pannello".

### 11.3 Promemoria e notifiche
- `reminders`: query degli appuntamenti `scheduled` del prossimo giorno mostrato; apertura di `wa.me` con `Linking.openURL`; spunta `reminder_opened_at`.
- **Notifiche locali**: al posto di una notifica giornaliera fissa, l'app programma le notifiche dei **prossimi 7 giorni** con il conteggio reale ("Domani hai 6 appuntamenti"), saltando i giorni senza appuntamenti. Le ricalcola (con debounce) dopo ogni modifica al calendario e a ogni apertura. ⚠️ AR-03
- Avviso di backup scaduto: banner nell'app (Must); notifica locale (Could).

### 11.4 Export Excel
`exportMonthlyPayments(month)`: query dei pagamenti con `paid_on` nel mese (cognome, nome, importo), ordinati per data; costruzione del foglio con celle numeriche in formato euro e riga del totale; scrittura in cache; condivisione con `expo-sharing`; pulizia del file.

## 12. Errori, log e osservabilità
- I casi d'uso restituiscono `Result<T, DomainError>` con codici tipizzati (es. `PLAN_LINE_BELOW_USED`, `DRIVE_AUTH_EXPIRED`). La UI li traduce in messaggi italiani da `i18n/it.ts`.
- Un ErrorBoundary globale mostra "Si è verificato un errore" con "Riprova" e non perde i dati, perché sono già nel DB.
- **Log locale** a buffer circolare (ultime 500 righe, solo eventi tecnici: nessun nome, telefono o importo), consultabile da Impostazioni → Info, per l'assistenza. Nessun invio remoto (RNF-SEC-07/08).

## 13. Strategia di test

| Livello | Strumento | Cosa copre | Obiettivo |
|---|---|---|---|
| Unit (dominio) | Jest | `allocation`/`reconcilePlan`, `plans`, `installments`, `generatePlanSessions` (ora legale, righe che finiscono in tempi diversi), `calendarLayout`, `time` (ora legale, confini di settimana e mese), `money`, `patients`, `reminders`, regole sul codice | ≥ 90% delle righe del dominio; test a tabella e *property-based* (`fast-check`) per ripartizioni e layout. |
| Integrazione (dati) | Jest + `node:sqlite` (tramite un adattatore per il driver Drizzle sincrono) + Drizzle (stesso schema e stesse migrazioni SQL) | Migrazioni da ogni versione, vincoli, query dei resoconti su un dataset di controllo, casi d'uso completi con transazioni, serializer del backup (andata e ritorno) | Ogni caso d'uso ha almeno un test. SQLCipher non è presente in Node: la cifratura si verifica nei test sul dispositivo. ⚠️ AR-04 |
| Componenti | React Native Testing Library | Pannello nuovo appuntamento, modulo pagamento, schermata di sblocco | Flussi principali e stati di errore. |
| End-to-end | Maestro su emulatore e tablet reale | Configurazione → sblocco → nuovo paziente → appuntamento → svolto → segna pagato → resoconto; piano a rate con generazione delle sedute; documento da fotocamera e riapertura; eliminazione con Annulla | Prima di ogni rilascio (APK di test e build per Google Play). |
| Manuali (checklist) | Tablet reale | Drag & drop a 60 fps, backup e ripristino reali su Drive, reinstallazione, cambio del codice, biometria | Prima di ogni milestone. |
| Prestazioni | Script con dataset sintetico di 5 anni | Budget di RNF-PERF | M2, M6, M7. |

## 14. Build, CI e rilascio
- **CI (GitHub Actions)** su ogni push: `tsc --noEmit`, ESLint (con le regole di confine), Prettier, test unit e di integrazione, controllo che le migrazioni già rilasciate non siano cambiate.
- **Build**: `eas build --profile preview --platform android` per gli APK di test; `eas build --profile production` + `eas submit` per Google Play (traccia interna, poi produzione), da un tag `vX.Y.Z`. `versionCode` automatico; `runtimeVersion` con policy `fingerprint`.
- **Rilascio**: changelog in italiano; prima di installare un aggiornamento, l'app propone un backup se l'ultimo ha più di 24 ore (ADR-09).
- **Segreti**: nessun segreto nel repo. Il client ID OAuth non è un segreto, ma sta comunque in `app.config.ts` tramite variabili d'ambiente EAS. Il keystore resta in EAS, con una copia offline (R-08).

## 15. Prestazioni: come si rispettano i budget

| Budget (RNF-PERF) | Leva |
|---|---|
| Avvio < 2 s fino allo sblocco | Il DB si apre solo dopo lo sblocco; splash minimale; caricamento pigro delle route pesanti (resoconti, export). |
| Cambio di settimana < 300 ms | Finestra ± 1 periodo già in memoria; query indicizzate su `start_at`; mapper e layout memoizzati. |
| Drag & drop a 60 fps | Anteprima su Reanimated (thread UI); scrittura nel DB solo al rilascio. |
| Ricerca < 100 ms | `search_key` indicizzato; debounce di 100 ms; limite di 50 risultati. |
| Resoconti < 1 s | Aggregazioni SQL; indici su `paid_on` e `start_at`; nessun calcolo su tutto lo storico lato JS. |

## 16. Piano degli spike di M0 (criteri di uscita)

| Spike | Domanda | Esce con successo se… | Altrimenti |
|---|---|---|---|
| A — Dati | expo-sqlite + SQLCipher + Drizzle + migratore proprio funzionano insieme? | DB cifrato (non leggibile senza chiave), migrazioni applicate, `useLiveQuery` reattivo, 10.000 appuntamenti senza degradi. | op-sqlite (ADR-02). |
| B — Calendario | La libreria regge drag & drop e sovrapposti? | Criteri ADR-04 su un tablet reale, compresi 3 eventi affiancati. | Fallback calendar-kit + vista mese custom. |
| C — Crittografia | KDF e AES-GCM con prestazioni accettabili? | KDF ≈ 1 s con parametri robusti; AES-GCM di 5 MB < 1 s; vettori di test superati. | Libreria in JS puro con parametri ridotti (documentati). |
| D — Google Drive | `drive.file` funziona per mesi, anche dopo una reinstallazione? | Caricamento e download; rinnovo del token; file visibili dopo la reinstallazione con lo stesso client; app OAuth in produzione senza verifica onerosa. | Google Picker per riaprire i file; nel caso peggiore backup solo su file (RF-BAK-03). |
| E — Background | Il job di backup gira con il dispositivo bloccato? | Lettura della chiave con `AFTER_FIRST_UNLOCK` ed esecuzione documentata. | Solo backup dopo lo sblocco (già sufficiente). |
| F — Documenti *(prima di M6)* | Fotocamera, ricodifica e visualizzatore PDF interno rispettano RNF-SEC-14? | Criteri ADR-18: niente nella galleria, EXIF assenti, PDF di 10 MB < 2 s, nessun file in chiaro in cache, `FLAG_SECURE` per schermata. | `expo-image-picker`; WebView con pdf.js al posto di `react-native-pdf`. |
| G — Backup incrementale *(in M3)* | Il formato manifesto + blob regge 2 GB di documenti? | 2.000 blob caricati e ripresi dopo un'interruzione; un secondo backup carica solo i nuovi; ripristino completo verificato con gli hash. | Caricamento in lotti e notifica di avanzamento; nel caso peggiore, documenti esclusi dal backup automatico e solo manuali. |

## 17. Assunzioni architetturali e decisioni aperte

| ID | Assunzione / decisione | Verifica |
|---|---|---|
| AR-01 | ~~Expo SDK 57~~ → **Expo SDK 58** (RN 0.88): la più recente all'avvio di M0. | ✔ Risolta (T-01) |
| AR-02 | Migratore proprio sopra il journal di drizzle-kit, per poter migrare fino a una versione precisa (necessario al ripristino). | Spike A |
| AR-03 | Notifiche dei promemoria programmate per i prossimi 7 giorni e ricalcolate, invece di un unico trigger giornaliero. | M5 |
| AR-04 | I test di integrazione girano su `node:sqlite` (SQLite senza cifratura, nessun modulo nativo da compilare) con le stesse migrazioni; le differenze tra SQLite e SQLCipher sono trascurabili per lo SQL usato. | Spike A |
| AR-05 | Nessuna libreria UI completa (es. Paper): un design system minimo interno, per controllo e leggerezza. | M1 |
| T-02 | Custodia del keystore e dell'account EAS. | Prima di M0 |
| T-06 | Proprietario del progetto Google Cloud (consigliato un account dedicato all'app). | Spike D |
| T-08 | Soglia dell'avviso di backup scaduto (frequenza + 3 giorni). | M3 |
