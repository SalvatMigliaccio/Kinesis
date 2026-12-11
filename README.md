# Kinesis

Gestionale per singoli professionisti (fisioterapisti, medici, psicologi, nutrizionisti, osteopati…): agenda, pazienti, percorsi, cartella clinica e incassi. App Expo / React Native, dati solo sul dispositivo, cifrati con SQLCipher; backup cifrato su Google Drive.

- Requisiti e architettura: [`docs/`](docs/) (da [01](docs/01-visione-e-scope.md) a [10](docs/10-revisione-mockup.md)); mockup grafici in [`docs/mockup/`](docs/mockup/)
- Stato attuale: **M0, fondamenta e spike** ([08-roadmap.md](docs/08-roadmap.md))

## Comandi

```sh
npm install
npm run check          # typecheck + lint + formattazione + test
npm test               # Jest: dominio, casi d'uso, migrazioni (node:sqlite)
npm run db:generate    # nuova migrazione da src/data/schema (mai modificare quelle rilasciate)
npx expo start --dev-client
```

Serve Node ≥ 22.13 (per `node:sqlite` nei test).

## Anteprima nel browser (solo sviluppo)

```sh
npm run web:preview   # poi apri http://localhost:8082
```

Avvia Expo sulla porta 8081 e un proxy sulla 8082 che aggiunge gli header COOP/COEP richiesti da `expo-sqlite` sul web. Serve per vedere le schermate al volo, anche dal browser di VS Code. **Limiti:** i dati restano nel browser **non cifrati** (niente SQLCipher), il codice di accesso finisce nel `localStorage`, la biometria non c'è e il calendario può comportarsi diversamente da Android. Usa solo dati di prova; per cifratura, biometria e prestazioni serve la development build.

## Build (EAS)

L'app usa moduli nativi (SQLCipher, secure storage, biometria), quindi **non funziona in Expo Go**: serve una development build.

```sh
npx eas-cli@latest login                                     # account Expo (una volta)
npx eas-cli@latest init                                      # collega il progetto, aggiunge projectId
npx eas-cli@latest build --profile development --platform android   # APK di sviluppo
npx eas-cli@latest build --profile preview --platform android       # APK installabile
```

Alla prima build EAS genera il **keystore di firma**: scaricane subito una copia (`eas credentials`) e conservala offline (R-08). Senza lo stesso keystore gli aggiornamenti non si installano e il login Google smette di funzionare.

Prima di ogni APK da distribuire: `node scripts/check-migrations.mjs --release`, che registra le migrazioni come rilasciate e quindi immutabili.

## Struttura

| Cartella          | Contenuto                                            |
| ----------------- | ---------------------------------------------------- |
| `src/app`         | Route Expo Router (sottili)                          |
| `src/features`    | Schermate e componenti per area                      |
| `src/application` | Casi d'uso e sessione (le scritture passano da qui)  |
| `src/domain`      | Regole pure, senza React né DB                       |
| `src/data`        | Schema Drizzle, connessione cifrata, migratore       |
| `src/infra`       | Secure storage, crittografia, biometria, piattaforma |
| `drizzle/`        | Migrazioni SQL generate                              |
| `test/`           | Test di integrazione e strumenti di test             |

I confini tra livelli sono verificati da ESLint (`import/no-restricted-paths`).

## Checklist spike M0 (su tablet reale, development build)

| Spike                   | Come provarlo                                                                                                                         | Esito atteso                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **A — DB cifrato**      | Diagnostica → "Info database", "Crea dataset di 5 anni", "Query di una settimana", "Ricerca paziente"                                 | `cipherVersion` valorizzato; settimana < 300 ms; ricerca < 100 ms                               |
| **A — cifratura reale** | `adb pull` del file `kinesis.db` e apertura con un client SQLite                                                                      | Il file non si apre senza chiave                                                                |
| **B — Calendario**      | "Spike calendario": trascinare eventi, toccare celle vuote, i tre eventi sovrapposti del martedì alle 10, viste giorno/settimana/mese | Fluido, aggancio a 30 minuti, sovrapposti affiancati e toccabili, italiano, lunedì primo giorno |
| **C — Crittografia**    | Diagnostica → i pulsanti "KDF …" e "AES-256-GCM su 5 MB"                                                                              | Scegliere i parametri KDF più robusti che restano ≈ 1 s; AES < 1 s                              |
| **Sblocco**             | Primo avvio (PIN o password), blocco manuale, background > 30 s, biometria, 5 errori                                                  | Comportamenti di RF-ACC-01…03                                                                   |
| **D — Google Drive**    | Da fare: serve prima il progetto Google Cloud (T-06)                                                                                  | —                                                                                               |

Annota i risultati in `docs/08-roadmap.md` (sezione M0) e aggiorna lo stato degli ADR 02–05.
