# 08 — Roadmap MVP

> Stato: bozza v0.7 — 11/12/2026 (app per singoli professionisti; export in tre formati)
> Versione precedente: v0.6 — (piani di trattamento in M5, cartella clinica in M6, trimestri in M7, rifinitura in M8; allineata ai [mockup](10-revisione-mockup.md): Home, scheda a 4 tab, design tokens)
> Ogni milestone termina con un **APK di test** (profilo EAS `preview`) e un changelog; la versione per i clienti si pubblica su **Google Play** in M9. Le stime sono indicative per uno sviluppatore unico part-time e vanno riviste dopo M0.
> Le funzioni di recupero (nuovo codice con biometria o sblocco del tablet, backup scaricabile e importabile) entrano in **M3** con il backup. **Uso con dati reali solo da M3** (dopo il backup su Drive). Da M4 l'app può sostituire l'agenda cartacea. **I documenti clinici solo da M6**, dopo lo spike F e la verifica del backup con allegati.

```mermaid
gantt
    title Roadmap MVP (indicativa)
    dateFormat  YYYY-MM-DD
    axisFormat  %d/%m
    section Fondamenta
    M0 Fondamenta + spike            :m0, 2026-12-01, 21d
    section Funzioni
    M1 Pazienti + trattamenti        :m1, after m0, 14d
    M2 Calendario + drag & drop      :m2, after m1, 28d
    M3 Backup Google Drive           :crit, m3, after m2, 21d
    M4 Pagamenti + scheda paziente   :m4, after m3, 21d
    M5 Piani di trattamento + WhatsApp :m5, after m4, 28d
    M6 Cartella clinica              :crit, m6, after m5, 21d
    M7 Resoconti + trimestri + export :m7, after m6, 14d
    M8 Rifinitura                    :m8, after m7, 14d
    M9 Pubblicazione Google Play     :crit, m9, after m8, 14d
```

## M0 — Fondamenta e spike tecnici (≈ 3 settimane)
**Obiettivo:** eliminare i rischi tecnici maggiori (R-04, R-05, R-09) e avere un'app vuota ma sicura.
- Progetto Expo + TypeScript strict + Expo Router; lint, formattazione e test configurati.
- **Spike A**: expo-sqlite con SQLCipher + Drizzle + migrazioni su un DB cifrato (ADR-02/03).
- **Spike B**: calendario con drag & drop ed **eventi sovrapposti affiancati**, secondo i criteri di ADR-04, su un tablet reale.
- **Spike C**: KDF Argon2id o scrypt, con i tempi misurati sul tablet (ADR-05/06).
- **Spike D**: Google Sign-In con `drive.file`, caricamento e download di un file, rinnovo del token, persistenza dei file dopo una reinstallazione (ADR-11, T-06).
- *(Facoltativo)* **Spike E**: job di backup in background con il dispositivo bloccato.
- *(Nuovo, si può anticipare al termine di M0 o fare in M3)* **Spike G**: formato manifesto + blob con 2.000 file finti da 1 MB su Drive (ADR-17), per fissare subito `format_version = 2` del backup.
- Struttura a livelli, regole di confine, migratore proprio e CI come da [09-architettura.md](09-architettura.md).
- Gestione delle chiavi; configurazione del codice (PIN o password); sblocco con codice e biometria; blocco automatico.
- Pipeline EAS: profili `development` e `preview`, keystore salvato anche offline, impronta SHA-1 registrata su Google Cloud.
- **RF:** RF-ACC-01…04, RF-IMP-06. **RNF:** RNF-SEC-01…05, RNF-SEC-07…09, RNF-SEC-12, RNF-INT-01, RNF-INT-02, RNF-INT-04, RNF-MAN-01.
- **Definition of Done:** l'APK si installa sul tablet della fisioterapista; PIN, password e biometria funzionano; il DB risulta cifrato; un file di prova viene caricato e riletto da Drive; gli ADR-02, 03, 04, 05 e 11 sono confermati o rivisti.

## M1 — Pazienti e trattamenti (≈ 2 settimane)
- **Tema dell'app dai design tokens** (Inter, colori, raggi) e **guscio di navigazione** del mockup (menu laterale, barra in basso su telefono).
- CRUD pazienti con l'anagrafica estesa del mockup, elenco con filtri (Attivi, Archiviati; Saldo aperto in M4), ricerca, archiviazione, validazioni, avviso duplicati.
- **Prestazioni** con tipo, durata, prezzo, colore, attiva, proponibile in un percorso; **tipo di studio** con i modelli di prestazioni e, se c'è tempo, la scelta Pazienti / Clienti / Assistiti (RF-IMP-09).
- **Pagina Trattamenti** (listino compilato dalla fisioterapista); durata della griglia; configurazione guidata al primo avvio.
- **RF:** RF-PAZ-01…04, RF-PAZ-06…08, RF-IMP-02, RF-IMP-04, RF-IMP-09. **RNF:** RNF-USA-11, RNF-MAN-05 (testi centralizzati, necessari per la terminologia).
- **DoD:** ricerca sotto i 100 ms con 2.000 pazienti sintetici; test sulla normalizzazione della ricerca e sul codice fiscale.

## M2 — Calendario completo (≈ 4 settimane)
- Viste giorno, settimana e mese; navigazione; creazione toccando il calendario (paziente, durata, **prezzo modificabile**, **più trattamenti nella stessa seduta**, paziente al volo); modifica; stati (Programmato, Svolto); eliminazione per disdette e assenze; colori; dettaglio con azioni.
- **Sovrapposizioni affiancate**; **drag & drop** (Must) e ridimensionamento (Should); segna svolti in blocco; impostazioni di visualizzazione.
- **Home** (prossimo appuntamento, agenda di oggi) e scheda paziente con la struttura a 4 tab del mockup (anagrafica e appuntamenti).
- **RF:** RF-CAL-01…06, RF-CAL-08…15, RF-CAL-17 (righe e prezzi), RF-PAZ-05, RF-IMP-01, RF-PAG-07 (campo), RF-SCH-01 (parziale), RF-SCH-04, RF-HOM-01 (CA1–CA3, CA5–CA8).
- **DoD:** appuntamento creato in ≤ 3 tocchi (MS-01); drag & drop a 60 fps con 50 eventi, anche sovrapposti; 3 eventi nello stesso orario restano leggibili e toccabili; test sul cambio dell'ora legale.
- ⚠️ Prima prova d'uso con la fisioterapista, **solo con dati di prova**.

## M3 — Backup su Google Drive e ripristino (≈ 3 settimane) — *prerequisito per l'uso reale*
- Collegamento di Drive all'account Google; **"Salva su Google Drive" manuale** (nessun backup automatico, C-12); mantenimento delle ultime K copie; verifica del checksum.
- **Formato manifesto + blob già pronto per i documenti** (ADR-17, spike G), anche se i documenti arrivano in M6: così il formato del backup non cambia più tardi. Controllo della quota Drive.
- Esportazione su file / USB (Should); ripristino **dall'elenco dei backup su Drive** (C-13) o da file, atomico, con migrazioni; avviso di backup scaduto; backup prima delle migrazioni.
- **Recupero dell'accesso**: "Ho dimenticato il codice" (biometria, sblocco del tablet con backup immediato, reset totale + importazione) e controllo del blocco schermo al primo avvio (ADR-20); **"Scarica backup"** su file e importazione da file anche tra Android e iOS.
- **RF:** RF-BAK-01…05, RF-IMP-08, RF-ACC-01 CA5–CA6, RF-ACC-05. **RNF:** RNF-BAK-01…17, RNF-SEC-10, RNF-SEC-17.
- **DoD:** test "backup su Drive → disinstallazione → reinstallazione → ripristino da Drive" sul tablet reale e su un secondo dispositivo; un backup di M2 si ripristina su M3; un codice errato non modifica nulla; "Salva su Google Drive" funziona ancora dopo 2 settimane senza ricollegare l'account (token rinnovati).
- **Stato (22/12/2026):** realizzata la parte Drive. Progetto Google Cloud creato (Drive API, ambito `drive.file` *non sensibile*, app in test); ID client Web in `app.json` (`extra.googleWebClientId`). In Impostazioni → Backup: "Collega Google Drive" / "Scollega", "Salva su Google Drive" con avanzamento (caricamento ripristinabile a pezzi da 8 MiB, ripresa dopo una caduta di rete, controllo della dimensione su Drive, ultimi 10 backup conservati), ripristino dall'elenco su Drive. Nel menu laterale il pulsante del backup salva su Drive quando l'account è collegato. Il file è lo stesso `.kbak` cifrato, documenti compresi (risolve anche i blob su Drive di M6). Restano le prove del DoD sul tablet con una nuova build (la libreria di accesso Google è nativa) e la pubblicazione dell'app Google in produzione (le autorizzazioni in test scadono dopo 7 giorni).
- ✅ **Da qui in poi l'app può contenere dati reali.**

## M4 — Pagamenti e scheda paziente (≈ 3 settimane)
- "Segna pagato" rapido (contanti o carta), modulo completo, pagamenti su più sedute, acconti, credito, modifica e annullamento.
- Scheda paziente con visite, versato e da incassare (comprese le sedute future); resoconto del paziente di base; elenco da incassare di base.
- **RF:** RF-PAG-01…04, RF-PAG-06…08, RF-SCH-01…03, RF-REP-03 (base), RF-REP-04 (base), RF-HOM-01 CA4 (incassi del mese), RF-PAZ-08 (Saldo aperto).
- **DoD:** segna pagato in ≤ 2 tocchi (MS-02); test sulle ripartizioni (FIFO, parziali, eccedenze → credito, eliminazione di una seduta pagata, seduta con due trattamenti); saldi verificati su un dataset di prova.
- ✅ **Sostituzione dell'agenda cartacea** (eventualmente con un periodo di doppio uso).

## M5 — Piani di trattamento e promemoria WhatsApp (≈ 4 settimane)
- **Piani di trattamento**: creazione con righe (prestazione, sedute, prezzo concordato), frequenza settimanale, modalità di pagamento; avanzamento (sedute svolte e importo pagato rispetto al totale); modifica (aumento delle sedute, righe aggiunte, cambio di prezzo); chiusura e interruzione; storico delle modifiche (Should).
- **Generazione degli appuntamenti** con anteprima (tutto il piano o le prossime k sedute; "genera le successive") e associazione manuale delle sedute.
- **Pagamenti del piano**: anticipo e **rate** (proposta, modifica, stato, rate scadute), con `reconcilePlan`.
- Pulsante WhatsApp, testo configurabile, **"Promemoria di domani"** (Must) e notifica locale alle 18:00 (Should); *(Should)* promemoria di una rata scaduta.
- **RF:** RF-PIA-01…08, RF-CAL-17 (piani), RF-PAG-05, RF-PRO-01…04, RF-IMP-05.
- **DoD:** test di `generatePlanSessions` (righe che finiscono in tempi diversi, ora legale, limite k, ripresa dallo schema salvato) e di `reconcilePlan` / rate (*property-based*: mai oltre il pagato, mai oltre il prezzo, risultato indipendente dall'ordine degli eventi); un piano di 2 righe con 10 + 6 sedute, 2 a settimana, a rate in 3 mesi, provato dall'inizio alla fine sul tablet; WhatsApp aperto correttamente su un dispositivo reale.

## M6 — Cartella clinica (≈ 3 settimane)
- **Spike F** all'inizio della milestone: fotocamera nell'app, ricodifica senza EXIF, visualizzatore PDF interno, `FLAG_SECURE` per schermata (ADR-18).
- **Vault cifrato** (ADR-16): aggiunta da file e da fotocamera, classificazione (tipo, titolo, data, piano), elenco con miniature e filtri, visualizzatore protetto, modifica, cestino; condivisione con avviso (Should); acquisizione di più pagine in un PDF (Should).
- **Backup e ripristino con i documenti** (blob incrementali) e pulizia degli orfani all'avvio.
- Aggiornamento di informativa e registro dei trattamenti a cura della titolare (RNF-PRI-04), **prima** di caricare documenti reali.
- **RF:** RF-DOC-01…07, RF-SCH-01 CA3b, RF-BAK-02 CA3b/CA6. **RNF:** RNF-SEC-06, RNF-SEC-13…16, RNF-PRI-01…07, RNF-BAK-13…15, RNF-PERF-07.
- **Stato (21/12/2026):** realizzati vault, fotocamera, importazione, ritaglio, elenco, visualizzatore, cestino, condivisione e backup su file con i documenti. Restano le verifiche del DoD sul dispositivo (serve una nuova build) e i blob su Google Drive (con la parte Drive di M3).
- **DoD:** nessun file in chiaro sul dispositivo fuori dal vault (verifica con `adb` dopo scatto, importazione, visualizzazione e condivisione); EXIF e GPS assenti; backup con 500 documenti, interruzione a metà e ripresa; ripristino completo su un secondo dispositivo con il confronto degli hash; schermate della cartella non catturabili.
- ✅ **Da qui in poi l'app può contenere documenti clinici reali.**

## M7 — Resoconti, trimestri ed export Excel (≈ 2 settimane)
- **Resoconto settimanale**, **mensile** e **trimestrale (T1–T4)** (visite, totale incassato, per paziente, confronti, contanti e carta); resoconto annuale (Should); resoconto del paziente per periodo (con trimestre); elenco completo da incassare con rate scadute; **selettore di periodo comune** (settimana, mese, trimestre, anno).
- **Esportazione degli incassi** in **Excel, CSV o PDF**, per **mese, trimestre o anno**, tutti i pazienti (o uno solo, Should), con riepilogo, nome del file e condivisione.
- **RF:** RF-REP-01…06, RF-REP-10, RF-REP-11, RF-SCH-02.
- **DoD:** totali verificati con un dataset di controllo calcolato a mano, compresi i confini di settimana, mese e trimestre con l'ora legale (ultima domenica di marzo e di ottobre) e un piano con anticipo versato in un trimestre per sedute del successivo; file aperto correttamente in Excel; file di prova inviato al commercialista (D-10, D-29).
- **Stato (22/12/2026):** realizzati resoconto con selettore settimana/mese/trimestre/anno, filtro paziente, confronti, grafico, metodi di pagamento e tabella per paziente; esportazione in Excel, CSV e PDF con subtotali per mese; collegamento "Resoconto" dalla scheda paziente. Totali verificati nei test con i confini dell'ora legale e con un anticipo versato nel trimestre prima delle sedute. Resta da mandare un file di prova al commercialista.
- ✅ **Fine dell'MVP funzionale.**

## M8 — Rifinitura (≈ 2 settimane)
- Prestazioni con il dataset di 5 anni (con 2.000 documenti); accessibilità; tema scuro (Could); indicatore dell'ora corrente; giorni di chiusura visivi (Could).
- Export della cartella del paziente (Should), registro degli accessi ai documenti (Could), anonimizzazione di un paziente (Could), report di competenza (Could), backup anche in background (Could).
- Prova su più tablet e telefoni Android (dimensioni e versioni diverse), in vista di Google Play.
- **RF:** RF-CAL-16, RF-IMP-03, RF-REP-08, RF-DOC-08, RF-DOC-09.
- **DoD:** tutti gli obiettivi RNF-PERF rispettati; checklist di rilascio completata.
- **Stato (22/12/2026):** misurate le prestazioni con un archivio di 5 anni (2.000 pazienti, ~10.500 appuntamenti con pagamenti, 150 percorsi, 2.000 documenti) con `test/perf/dataset.perf.test.ts` (si esegue con `PERF=1 npx jest test/perf`). Su PC: calendario, ricerca, scheda paziente e cartella sotto i 10 ms; "Da incassare" da 160 a 25 ms e resoconti da 150–200 a 20–55 ms, dopo aver caricato i percorsi con una query per tabella invece che percorso per percorso, e con un solo ordinamento alfabetico condiviso; creazione dell'Excel di un anno circa 200 ms. Il test fallisce se una lettura supera un quarto del budget dei requisiti (margine per il tablet). Resta la misura sul tablet reale.

## M9 — Pubblicazione su Google Play (≈ 2 settimane)
- Account sviluppatore Google Play; scheda dello store (testi, screenshot tablet e telefono, icona, categoria, classificazione dei contenuti); **privacy policy** e **pagina di supporto** pubbliche; modulo **Sicurezza dei dati**; **dichiarazione per le app sanitarie**; prezzo una tantum (D-50).
- Build AAB `production` con Play App Signing; test interno e test chiuso con alcuni professionisti; poi produzione.
- Google OAuth in produzione con dominio verificato e impronta SHA-1 della chiave di Play (RNF-DIS-07).
- Pagina di aiuto con le procedure di recupero (codice dimenticato, cambio tablet, backup e importazione).
- Verifica che l'app non rientri tra i dispositivi medici (RNF-DIS-09) e della fiscalità della vendita (D-49).
- **RNF:** RNF-DIS-01…11.
- **DoD:** app approvata da Google Play e acquistabile; aggiornamento da una versione di test a quella di produzione senza perdita di dati; procedure di recupero provate da una persona esterna seguendo solo la pagina di aiuto.

## Dopo l'MVP (backlog)
Versione iOS sull'App Store (la codebase resta compatibile, A-55); altri metodi di pagamento; note cliniche testuali e diario (con la stessa analisi GDPR della cartella); tipi di documento personalizzati; firma dei consensi sul tablet; prenotazione online da parte dei pazienti (richiede un backend: è una rottura dichiarata del vincolo "nessun server").
