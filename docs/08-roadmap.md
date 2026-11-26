# 08 — Roadmap MVP

> Stato: bozza v0.4 — 26/11/2026
> Ogni milestone termina con un **APK installabile** (profilo EAS `preview`) e un changelog. Le stime sono indicative per uno sviluppatore unico part-time e vanno riviste dopo M0.
> **Uso con dati reali solo da M3** (dopo il backup su Drive). Da M4 l'app può sostituire l'agenda cartacea.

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
    M5 Cicli + anticipi + WhatsApp   :m5, after m4, 14d
    M6 Resoconti + export Excel      :m6, after m5, 14d
    M7 Rifinitura + preparazione iOS :m7, after m6, 14d
```

## M0 — Fondamenta e spike tecnici (≈ 3 settimane)
**Obiettivo:** eliminare i rischi tecnici maggiori (R-04, R-05, R-09) e avere un'app vuota ma sicura.
- Progetto Expo + TypeScript strict + Expo Router; lint, formattazione e test configurati.
- **Spike A**: expo-sqlite con SQLCipher + Drizzle + migrazioni su un DB cifrato (ADR-02/03).
- **Spike B**: calendario con drag & drop ed **eventi sovrapposti affiancati**, secondo i criteri di ADR-04, su un tablet reale.
- **Spike C**: KDF Argon2id o scrypt, con i tempi misurati sul tablet (ADR-05/06).
- **Spike D**: Google Sign-In con `drive.file`, caricamento e download di un file, rinnovo del token, persistenza dei file dopo una reinstallazione (ADR-11, T-06).
- *(Facoltativo)* **Spike E**: job di backup in background con il dispositivo bloccato.
- Struttura a livelli, regole di confine, migratore proprio e CI come da [09-architettura.md](09-architettura.md).
- Gestione delle chiavi; configurazione del codice (PIN o password); sblocco con codice e biometria; blocco automatico.
- Pipeline EAS: profili `development` e `preview`, keystore salvato anche offline, impronta SHA-1 registrata su Google Cloud.
- **RF:** RF-ACC-01…04, RF-IMP-06. **RNF:** RNF-SEC-01…05, RNF-SEC-07…09, RNF-SEC-12, RNF-INT-01, RNF-INT-02, RNF-INT-04, RNF-MAN-01.
- **Definition of Done:** l'APK si installa sul tablet della fisioterapista; PIN, password e biometria funzionano; il DB risulta cifrato; un file di prova viene caricato e riletto da Drive; gli ADR-02, 03, 04, 05 e 11 sono confermati o rivisti.

## M1 — Pazienti e trattamenti (≈ 2 settimane)
- CRUD pazienti, ricerca, archiviazione, validazioni, avviso duplicati.
- **Pagina Trattamenti** (listino compilato dalla fisioterapista); durata della griglia; configurazione guidata al primo avvio.
- **RF:** RF-PAZ-01…04, RF-PAZ-06…07, RF-IMP-02, RF-IMP-04.
- **DoD:** ricerca sotto i 100 ms con 2.000 pazienti sintetici; test sulla normalizzazione della ricerca e sul codice fiscale.

## M2 — Calendario completo (≈ 4 settimane)
- Viste giorno, settimana e mese; navigazione; creazione toccando il calendario (paziente, durata, **prezzo modificabile**, **più trattamenti nella stessa seduta**, paziente al volo); modifica; stati (Programmato, Svolto); eliminazione per disdette e assenze; colori; dettaglio con azioni.
- **Sovrapposizioni affiancate**; **drag & drop** (Must) e ridimensionamento (Should); segna svolti in blocco; impostazioni di visualizzazione.
- Scheda paziente, versione con anagrafica e appuntamenti.
- **RF:** RF-CAL-01…06, RF-CAL-08…15, RF-CAL-17 (righe e prezzi), RF-PAZ-05, RF-IMP-01, RF-PAG-07 (campo), RF-SCH-01 (parziale).
- **DoD:** appuntamento creato in ≤ 3 tocchi (MS-01); drag & drop a 60 fps con 50 eventi, anche sovrapposti; 3 eventi nello stesso orario restano leggibili e toccabili; test sul cambio dell'ora legale.
- ⚠️ Prima prova d'uso con la fisioterapista, **solo con dati di prova**.

## M3 — Backup su Google Drive e ripristino (≈ 3 settimane) — *prerequisito per l'uso reale*
- Collegamento di Drive; backup automatico settimanale o mensile dopo lo sblocco; backup manuale; mantenimento delle ultime K copie; verifica del checksum.
- Esportazione su file / USB (Should); ripristino da Drive o da file, atomico, con migrazioni; avviso di backup scaduto; backup prima delle migrazioni.
- **RF:** RF-BAK-01…05, RF-IMP-08, RF-ACC-01 CA5. **RNF:** RNF-BAK-01…12, RNF-SEC-10.
- **DoD:** test "backup su Drive → disinstallazione → reinstallazione → ripristino da Drive" sul tablet reale e su un secondo dispositivo; un backup di M2 si ripristina su M3; un codice errato non modifica nulla; il backup automatico funziona dopo 2 settimane senza intervento (token rinnovati).
- ✅ **Da qui in poi l'app può contenere dati reali.**

## M4 — Pagamenti e scheda paziente (≈ 3 settimane)
- "Segna pagato" rapido (contanti o carta), modulo completo, pagamenti su più sedute, acconti, credito, modifica e annullamento.
- Scheda paziente con visite, versato e da incassare (comprese le sedute future); resoconto del paziente di base; elenco da incassare di base.
- **RF:** RF-PAG-01…04, RF-PAG-06…08, RF-SCH-01…03, RF-REP-03 (base), RF-REP-04 (base).
- **DoD:** segna pagato in ≤ 2 tocchi (MS-02); test sulle ripartizioni (FIFO, parziali, eccedenze → credito, eliminazione di una seduta pagata, seduta con due trattamenti); saldi verificati su un dataset di prova.
- ✅ **Sostituzione dell'agenda cartacea** (eventualmente con un periodo di doppio uso).

## M5 — Cicli, anticipi e promemoria WhatsApp (≈ 2 settimane)
- Creazione dei cicli, associazione degli appuntamenti (proposta automatica), avanzamento (svolte, prenotate, da prenotare), **aumento delle sedute**, chiusura e interruzione.
- **Anticipo del ciclo** con copertura automatica delle sedute.
- Pulsante WhatsApp, testo configurabile, **"Promemoria di domani"** (Must) e notifica locale alle 18:00 (Should).
- **RF:** RF-CIC-01…05, RF-CAL-17 (cicli), RF-PAG-05, RF-PRO-01…04, RF-IMP-05.
- **DoD:** test sui contatori del ciclo (eliminazioni, aumento e riduzione di N, seduta condivisa da due cicli) e sull'anticipo (copertura in ordine di data, solo sulle righe del proprio ciclo, eliminazione → l'anticipo torna disponibile, chiusura → credito); WhatsApp aperto correttamente su un dispositivo reale.

## M6 — Resoconti ed export Excel (≈ 2 settimane)
- **Resoconto settimanale** e **mensile** (visite, totale incassato, per paziente, confronti, contanti e carta); resoconto annuale (Should); resoconto del paziente per periodo; elenco completo da incassare.
- **Export Excel mensile** per il commercialista (Paziente, Importo, totale).
- **RF:** RF-REP-01…06.
- **DoD:** totali verificati con un dataset di controllo calcolato a mano, compresi i confini di settimana e mese con l'ora legale; file aperto correttamente in Excel; file di prova (Paziente e Importo) inviato al commercialista (D-10).
- ✅ **Fine dell'MVP funzionale.**

## M7 — Rifinitura e preparazione iOS (≈ 2 settimane)
- Prestazioni con il dataset di 5 anni; accessibilità; tema scuro (Could); indicatore dell'ora corrente; giorni di chiusura visivi (Could).
- Anonimizzazione di un paziente (Could); prenotazione ricorrente dal ciclo (Could); report di competenza (Could); backup anche in background (Could).
- Build iOS di prova, con verifica di Google Sign-In, file e Face ID.
- **RF:** RF-CAL-16, RF-CIC-06, RF-IMP-03, RF-REP-08.
- **DoD:** tutti gli obiettivi RNF-PERF rispettati; checklist di rilascio completata.

## Dopo l'MVP (backlog)
Versione iOS in produzione; altri metodi di pagamento; note cliniche (con un'analisi GDPR dedicata); prenotazione online da parte dei pazienti (richiede un backend: è una rottura dichiarata del vincolo "nessun server").
