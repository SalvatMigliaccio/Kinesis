# 05 — User story e flussi

> Stato: bozza v0.7 — 11/12/2026 (navigazione e Home dai mockup; app per singoli professionisti) · Formato: *Come fisioterapista, voglio … così che …*. Ogni story rimanda ai requisiti di [02](02-requisiti-funzionali.md).

## 1. User story

| ID | User story | RF | Priorità |
|---|---|---|---|
| US-01 | Come fisioterapista voglio sbloccare l'app con l'impronta, un PIN o una password, così che nessuno in studio possa vedere i dati dei pazienti. | RF-ACC-01…04 | Must |
| US-02 | Voglio compilare io la pagina dei trattamenti con il loro prezzo, così che il prezzo venga proposto da solo quando prenoto. | RF-IMP-04 | Must |
| US-03 | Voglio cambiare il prezzo di una singola seduta direttamente nell'evento, così da gestire sconti o casi particolari. | RF-PAG-07, RF-CAL-05 | Must |
| US-04 | Voglio trovare un paziente scrivendo poche lettere, così da essere veloce tra una seduta e l'altra. | RF-PAZ-04 | Must |
| US-05 | Voglio toccare il calendario e scegliere paziente e durata, come in Google Calendar, anche per un paziente nuovo, così da prenotare mentre il paziente è davanti a me. | RF-CAL-05, RF-PAZ-05 | Must |
| US-06 | Voglio vedere giorno, settimana e mese in orizzontale sul tablet, così da capire subito com'è organizzata l'agenda. | RF-CAL-01…04 | Must |
| US-07 | Voglio spostare un appuntamento trascinandolo, così da riorganizzare l'agenda in un attimo. | RF-CAL-09, RF-CAL-10 | Must |
| US-08 | Voglio poter mettere due pazienti nello stesso orario e vederli affiancati, perché a volte uno fa un trattamento che non richiede la mia presenza. | RF-CAL-06 | Must |
| US-09 | Voglio creare un piano di trattamento con una o più prestazioni, ognuna con il suo numero di sedute e il prezzo concordato, così da avere chiaro il programma e il costo totale. | RF-PIA-01 | Must |
| US-10 | Voglio aggiungere una, due o più sedute a una riga del piano quando serve, così da adattarmi all'andamento del paziente. | RF-PIA-05 | Must |
| US-11 | Voglio segnare una seduta come svolta, ed eliminare dal calendario quelle disdette o saltate, così che agenda e conteggio delle visite siano corretti. | RF-CAL-11, RF-CAL-15 | Must |
| US-12 | Voglio segnare pagata una seduta con un tocco, indicando contanti o carta, così da registrare l'incasso a fine seduta. | RF-PAG-01…02 | Must |
| US-13 | Voglio scegliere se un piano si paga a seduta, in anticipo o a rate, e registrare anticipi e rate sul piano, così da gestire ogni accordo con il paziente. | RF-PIA-06, RF-PIA-07, RF-PAG-05 | Must |
| US-14 | Voglio un resoconto settimanale e uno mensile con il numero di visite e il totale incassato, anche paziente per paziente, così da tenere sotto controllo l'attività. | RF-REP-01…02 | Must |
| US-15 | Voglio il resoconto di un singolo paziente (visite, versato, da incassare, piani), così da potergli rispondere con sicurezza. | RF-REP-03, RF-SCH-01 | Must |
| US-16 | Voglio l'elenco di chi deve ancora pagare, così da sollecitare i pagamenti. | RF-REP-04 | Must |
| US-17 | Voglio esportare gli incassi del mese, del trimestre o dell'anno in Excel, CSV o PDF (nome del paziente e importo) da mandare al commercialista, così da non doverlo compilare a mano. | RF-REP-06 | Must |
| US-18 | Voglio mandare il giorno prima un promemoria WhatsApp già scritto a ogni paziente di domani, così da ridurre le assenze senza invii automatici. | RF-PRO-01…04 | Must |
| US-19 | Voglio che l'app faccia da sola il backup su Google Drive ogni settimana (o mese), così da non perdere i dati se il tablet si rompe. | RF-BAK-01…02, RF-BAK-05 | Must |
| US-20 | Voglio ripristinare tutto da Drive su un tablet nuovo, così da continuare a lavorare senza perdere lo storico. | RF-BAK-04 | Must |
| US-21 | Voglio fare screenshot dell'agenda, così da condividerla quando serve. | RF-ACC-03 CA4 | Must |
| US-22 | Voglio archiviare i pazienti che non vengono più, così che non intralcino la ricerca senza perdere lo storico. | RF-PAZ-03 | Must |
| US-23 | Voglio mettere due prestazioni (di due piani o due righe diverse) nello stesso appuntamento, così che la seduta conti in entrambe. | RF-CAL-17 | Must |
| US-24 | Voglio vedere quanto mi devono, comprese le sedute già prenotate e le rate scadute, così da sapere cosa incasserò. | RF-REP-04, RF-SCH-01 | Must |
| US-25 | Voglio che il piano generi da solo gli appuntamenti nei giorni e negli orari scelti, così da non inserirli uno per uno. | RF-PIA-02 | Must |
| US-26 | Voglio vedere l'avanzamento del piano (sedute svolte e importo pagato rispetto al totale), così da sapere a che punto è il paziente. | RF-PIA-04 | Must |
| US-27 | Voglio fotografare un referto o una prescrizione con il tablet e salvarlo nella cartella del paziente, così da non perdere i documenti cartacei. | RF-DOC-02, RF-DOC-03 | Must |
| US-28 | Voglio allegare PDF e immagini ricevuti dal paziente (via WhatsApp o email) alla sua cartella, così da avere tutto in un posto. | RF-DOC-01 | Must |
| US-29 | Voglio aprire i documenti di un paziente durante la seduta, senza che altri pazienti possano vederli o che restino copie nella galleria. | RF-DOC-04, RF-DOC-05, RNF-SEC-13/14 | Must |
| US-30 | Voglio i resoconti e l'export anche per trimestre (T1–T4), così da avere i dati pronti per le scadenze trimestrali. | RF-REP-10, RF-REP-06 | Must |
| US-31 | Voglio che anche i documenti siano nel backup cifrato, così da non perderli se il tablet si rompe. | RF-BAK-02 CA3b, RNF-BAK-13 | Must |

## 2. Mappa di navigazione

Layout per tablet in orizzontale (mockup): **menu laterale** da 240 px con il pulsante principale "Nuovo appuntamento", le voci **Home, Calendario, Pazienti, Prestazioni, Report incassi** e, in basso, lo stato del backup; **contenuto** al centro, **pannello di dettaglio** a destra. Su smartphone, barra in basso con le stesse 5 voci e il pulsante "+". Le Impostazioni sono raggiungibili dal menu (A-49).

```mermaid
flowchart LR
    Lock[Sblocco: biometria / PIN / password] --> Home

    subgraph Nav[Menu laterale o barra in basso]
        Home[Home]
        Cal[Calendario]
        Paz[Pazienti]
        Res[Resoconti]
        Tratt[Prestazioni]
        Imp[Impostazioni]
    end

    Cal --> CalG[Vista giorno]
    Cal --> CalS[Vista settimana]
    Cal --> CalM[Vista mese]
    CalG & CalS --> DetApp[Dettaglio appuntamento]
    CalG & CalS & CalM --> NewApp[Nuovo appuntamento: paziente, durata, prezzo, riga di piano]
    CalM --> CalG
    NewApp --> NewPazQuick[Nuovo paziente rapido]
    NewApp --> NewPiano
    DetApp --> Pag[Pagamento]
    DetApp --> WA([WhatsApp esterno])
    DetApp --> Scheda
    DetApp --> Piano[Dettaglio percorso]

    Paz --> Scheda[Scheda / resoconto paziente]
    Paz --> NewPaz[Nuovo / modifica paziente]
    Scheda --> NewApp
    Scheda --> NewPiano[Nuovo percorso: righe, appuntamenti a settimana, pagamento]
    Scheda --> Piano
    Scheda --> Cartella[Cartella clinica]
    NewPiano --> Genera[Genera appuntamenti + anteprima]
    Piano --> Genera
    Piano --> PagPiano[Registra anticipo o rata]
    Piano --> PiuSedute[Aumenta sedute o righe]
    Cartella --> AddDoc[Aggiungi: file o fotocamera]
    Cartella --> Viewer[Visualizzatore protetto]

    Res --> ResSett[Settimanale]
    Res --> ResMese[Mensile]
    Res --> ResTrim[Trimestrale T1-T4]
    Res --> ResAnno[Annuale]
    Res --> DaInc[Da incassare]
    Res --> Export[Export Excel]
    ResSett & ResMese & ResTrim --> Scheda
    DaInc --> Pag

    Tratt --> TrattEdit[Nuova / modifica prestazione: tipo, durata, prezzo, colore, percorso]
    Home --> Prox[Prossimo appuntamento: WhatsApp, scheda]
    Home --> AgOggi[Agenda di oggi]
    Home --> IncMese[Incassi del mese]
    Prox --> Scheda
    AgOggi --> DetApp

    Imp --> ImpCal[Visualizzazione calendario]
    Imp --> ImpSic[Sicurezza e sblocco]
    Imp --> ImpBak[Backup Google Drive e ripristino]
    Imp --> ImpWA[Testo promemoria]
    Imp --> Prom[Promemoria di domani]
```

## 3. Flussi

### F-00 — Home
```mermaid
flowchart TD
    A[Sblocco riuscito] --> B[Home: saluto, data, ora, N appuntamenti oggi]
    B --> C[Prossimo appuntamento tra X minuti]
    C --> C1[Promemoria WhatsApp]
    C --> C2[Apri scheda paziente]
    B --> D[Agenda di oggi con stati: Pagato, Da incassare, Prossimo, Programmato]
    D --> D1[Tocco: dettaglio appuntamento]
    D --> D2[Apri calendario]
    B --> E[Incassi del mese: incassato, da incassare, confronto con il mese prima]
    B --> F[Menu: ultimo backup, Esegui backup ora]
```

### F-01 — Primo avvio
```mermaid
flowchart TD
    A[Avvio app] --> B{Database esistente?}
    B -- Sì --> L[Sblocco]
    B -- No --> C[Benvenuto]
    C --> D{Nuova configurazione o ripristino?}
    D -- Ripristina --> R[F-09 Ripristino]
    D -- Nuova --> E{PIN o password?}
    E --> F[Inserisci e conferma il codice]
    F -- Troppo corto o banale --> F
    F -- OK --> G[Avviso: il codice cifra anche i backup e non si recupera]
    G --> H{Biometria disponibile?}
    H -- Sì --> I[Attiva impronta / volto?]
    H -- No --> J
    I --> J0[Tipo di studio: Fisioterapia, Medico, Psicologia, Nutrizione, Osteopatia, Altro]
    J0 --> J1[Pazienti, Clienti o Assistiti]
    J1 --> J[Prestazioni proposte dal modello: completa i prezzi]
    J --> K[Collega Google Drive per salvare i backup]
    K -- Più tardi --> M
    K -- Collega --> M[Calendario di oggi]
```

### F-02 — Sblocco e blocco automatico
```mermaid
sequenceDiagram
    actor U as Fisioterapista
    participant App
    participant SS as Secure storage
    participant DB as SQLCipher DB
    U->>App: apre l'app
    App->>U: richiesta biometrica, se attiva
    alt biometria ok
        U-->>App: impronta / volto
    else annullata, fallita o non attiva
        U->>App: inserisce PIN o password
        App->>SS: legge il verificatore
        App->>App: KDF del codice uguale al verificatore?
    end
    App->>SS: legge la chiave del DB
    App->>DB: apre con la chiave
    App->>U: calendario di oggi
    App->>App: backup scaduto? Allora F-08 in sottofondo
    Note over App: inattività ≥ timeout o background > 30 s
    App->>DB: chiude la connessione
    App->>U: schermata di sblocco
```

### F-03 — Nuovo appuntamento dal calendario (≤ 3 tocchi)
```mermaid
flowchart TD
    A[Tocco su un punto del calendario] --> B[Pannello: data e ora dal punto toccato]
    B --> C{Paziente tra i recenti?}
    C -- Sì --> D[Tocco sul paziente]
    C -- No --> E[Scrive nella ricerca]
    E --> F{Trovato?}
    F -- Sì --> D
    F -- No --> G[Nuovo paziente: nome, cognome, telefono]
    G --> D
    D --> H[Proposti: prestazione, durata, prezzo concordato e riga del piano attivo, tutte le righe se sono più di una]
    H --> H2{Cambiare durata, prezzo o riga?}
    H2 -- Sì --> H3[Modifica nel pannello o aggiungi un trattamento] --> I
    H2 -- No --> I[Tocco su Salva]
    I --> N[Evento nel calendario, affiancato se sovrapposto]
```

### F-04 — Drag & drop
```mermaid
sequenceDiagram
    actor U as Fisioterapista
    participant UI as Calendario
    participant DB
    U->>UI: tocco prolungato sull'appuntamento
    UI-->>U: feedback aptico, blocco sollevato
    loop durante il trascinamento
        U->>UI: muove il dito
        UI-->>U: anteprima della nuova posizione agganciata alla griglia
    end
    U->>UI: rilascio
    UI->>DB: aggiorna start_at e end_at
    DB-->>UI: ok
    UI-->>U: ricalcola le colonne dei sovrapposti e mostra "Spostato a mar 25, 10:30 — Annulla"
```

### F-05 — Piano di trattamento e generazione delle sedute
```mermaid
flowchart TD
    A[Scheda paziente, tab Percorsi: Nuovo percorso] --> B[Nome del percorso, inizio, appuntamenti a settimana]
    B --> C[Righe: prestazione, appuntamenti, prezzo unitario, in ordine]
    C --> D{Modalità di pagamento}
    D -- A seduta --> F
    D -- Anticipato --> F
    D -- A rate --> E[Numero di rate e cadenza, importi e scadenze proposti]
    E --> F[Riepilogo: totale appuntamenti, totale del percorso, fine prevista]
    F --> G[Salva percorso]
    G --> H{Interruttore: crea gli appuntamenti in calendario?}
    H -- Più tardi --> Z[Piano attivo: tutte le sedute da prenotare]
    H -- Sì --> I[Giorni e orari, da quale data, tutte o prossime k sedute]
    I --> J[Anteprima: date con una prestazione ciascuna, righe in ordine, altri appuntamenti nello stesso orario]
    J --> K{Spostare o togliere date?}
    K -- Sì --> J
    K -- No --> L[Conferma: transazione unica]
    L --> M[Sedute in calendario con prezzo concordato]
    M --> N[Avanzamento: sedute svolte e importo pagato rispetto al totale]
    N --> O{Servono altre sedute?}
    O -- Sì --> P[Aumenta la riga e genera le successive] --> J
    O -- No --> Q{Tutte svolte?}
    Q -- Sì --> R[Piano completato: chiudi]
```

### F-06 — Seduta svolta e pagamento
```mermaid
flowchart TD
    A[Tocco sull'appuntamento] --> B[Dettaglio]
    B --> C[Tocco su Svolto]
    C --> D{Piano anticipato o a rate?}
    D -- Sì --> E[Coperta dai pagamenti del piano: nessuna azione]
    D -- No --> F[Tocco su Segna pagato]
    F --> G{Credito disponibile?}
    G -- Sì --> H[Proposta: usa il credito] --> I
    G -- No --> I["Registrato: residuo, oggi, ultimo metodo — Annulla · Modifica"]
    I -- Modifica --> J[Modulo: importo, data, Contanti o Carta, altre sedute]
    B --> X[Disdetta o assenza: Elimina]
    X --> Y[Le quote pagate tornano al piano o al credito]
```

### F-06b — Pagamenti del piano: anticipo e rate
```mermaid
flowchart TD
    A[Dettaglio piano] --> B{Modalità}
    B -- Anticipato --> C[Registra anticipo: importo proposto = totale meno pagato]
    B -- A rate --> D[Registra rata: importo della prima rata non coperta]
    C & D --> E[Data di incasso e metodo: Contanti o Carta]
    E --> F[Salva: pagamento legato al piano]
    F --> G[reconcilePlan: copre le voci del piano in ordine di data]
    G --> H[Il resto resta disponibile sul piano]
    H --> I[Nuove sedute del piano coperte in automatico]
    D --> J[Stato rate aggiornato: pagata, parziale, da pagare, scaduta]
```

### F-07 — Resoconti ed export Excel
```mermaid
flowchart TD
    A[Resoconti] --> B{Settimana, mese, trimestre o anno?}
    B --> C[Visite svolte, totale incassato, da incassare, contanti e carta]
    C --> D[Tabella per paziente: visite, incassato, media]
    D --> E[Tocco su un paziente: resoconto del paziente]
    C --> F[Confronto con il periodo precedente]
    A --> G[Esporta Excel]
    G --> H{Mese, trimestre T1-T4 o anno?}
    H --> H2{Tutti i pazienti o uno solo?}
    H2 --> H3{Excel, CSV o PDF?}
    H3 --> I[Riepilogo e nome del file incassi_periodo: Paziente e Importo, subtotali mensili, totale]
    I --> J[Avviso: il file non è cifrato]
    J --> K[Condivisione: email, WhatsApp, Drive]
```

### F-08 — Salvataggio del backup su Google Drive (documenti compresi)
> v0.10 (C-12): il backup su Drive parte solo dal pulsante; nessun backup automatico.
```mermaid
flowchart TD
    A[Tocco su Salva su Google Drive] --> C{Drive collegato e rete disponibile?}
    C -- No rete --> R[Messaggio: nessuna connessione]
    C -- Drive scollegato o token scaduto --> W[Messaggio: Ricollega Google Drive]
    C -- Sì --> Q{Spazio libero su Drive sufficiente?}
    Q -- No --> W2[Avviso: spazio Drive insufficiente]
    Q -- Sì --> D1[Documenti nuovi: hash non presenti in backup_blob]
    D1 --> D2[Carica solo quei file cifrati in allegati]
    D2 --> D[Dump JSON delle tabelle, chiavi dei documenti comprese]
    D --> E[AES-256-GCM con la chiave del backup dal secure storage]
    E --> F[Carica il manifesto per ultimo]
    F --> G{Checksum uguale?}
    G -- No --> R2[Messaggio: salvataggio non riuscito, riprova]
    G -- Sì --> H[Salva l'esito, tiene le ultime K copie, cancella i documenti non più citati]
```

### F-09 — Ripristino su un nuovo dispositivo
```mermaid
sequenceDiagram
    actor U as Fisioterapista
    participant App as App appena installata
    participant G as Google Drive
    participant DB as Nuovo DB SQLCipher
    U->>App: Ripristina da backup
    alt da Google Drive
        App->>G: accesso Google, elenco della cartella Kinesis Backup
        G-->>App: backup con data e dimensione
        U->>App: sceglie il backup
        App->>G: scarica il file
    else da file
        U->>App: sceglie il file .kbak
    end
    App->>App: legge l'intestazione: versioni, KDF, salt
    alt schema del backup più recente dell'app
        App-->>U: Aggiorna l'app per ripristinare questo backup
    else compatibile
        U->>App: codice di accesso valido al momento del backup
        App->>App: KDF e decifratura AES-GCM
        alt codice errato o file corrotto
            App-->>U: errore, nessuna modifica
        else ok
            App-->>U: riepilogo con data, pazienti, appuntamenti, pagamenti, documenti e MB da scaricare
            U->>App: conferma
            App->>G: scarica i documenti citati nel manifesto, verifica gli hash
            App->>DB: DB temporaneo con nuova chiave, import, migrazioni, controlli
            App->>App: vault temporaneo con i documenti scaricati
            App->>App: sostituzione atomica, il codice diventa quello del backup
            App-->>U: calendario di oggi e proposta di attivare la biometria
        end
    end
```

### F-10 — Promemoria WhatsApp
```mermaid
flowchart TD
    N0[Notifica alle 18: domani hai N appuntamenti] --> A
    A[Promemoria di domani o dettaglio appuntamento] --> B{Il paziente ha un telefono?}
    B -- No --> C[Pulsante disattivato: Aggiungi un numero]
    B -- Sì --> D[Testo dal template: nome, giorno, data, ora]
    D --> E["Apre https://wa.me/39…?text=…"]
    E --> F{WhatsApp disponibile?}
    F -- Sì --> G[Chat aperta: l'utente preme Invia]
    F -- No --> H[Proposta: copia il testo]
    G --> I[Spunta promemoria aperto]
    I --> J[Prossimo paziente di domani] --> B
```

### F-11 — Aggiunta di un documento alla cartella clinica
```mermaid
flowchart TD
    A[Scheda paziente: Cartella clinica] --> B[Aggiungi documento]
    B --> C{Fonte}
    C -- Fotocamera --> D[Fotocamera nell'app, niente galleria]
    D --> E[Ritaglia e ruota, altra pagina o conferma]
    C -- File --> F[Selettore di sistema: PDF o immagini]
    F --> G{Più di 25 MB?}
    G -- Sì --> X[Messaggio: file troppo grande]
    G -- No --> H
    E --> H[Immagini: ridimensiona e rimuove EXIF e GPS]
    H --> I[Tipo: Referto, Immagine, Prescrizione, Consenso]
    I --> J[Titolo e data proposti, piano facoltativo]
    J --> K[Cifra con chiave casuale AES-256-GCM]
    K --> L[Scrive il file in vault, poi la riga nel DB in transazione]
    L --> M[Documento nella cartella, con miniatura cifrata]
```

### F-12 — Consultazione di un documento
```mermaid
sequenceDiagram
    actor U as Fisioterapista
    participant UI as Visualizzatore
    participant DB as DB cifrato
    participant V as Vault
    U->>UI: tocco sul documento
    UI->>UI: attiva il blocco degli screenshot
    UI->>DB: legge chiave e nonce del documento
    UI->>V: legge il file cifrato
    UI->>UI: decifra in memoria e mostra immagine o PDF
    opt Condividi
        U->>UI: Condividi
        UI-->>U: avviso: il file uscirà non cifrato
        UI->>UI: file temporaneo in cache, poi menu di condivisione
        UI->>UI: cancella il file temporaneo
    end
    Note over UI: chiusura del visualizzatore o blocco dell'app
    UI->>UI: rilascia i dati decifrati e disattiva il blocco degli screenshot
```
