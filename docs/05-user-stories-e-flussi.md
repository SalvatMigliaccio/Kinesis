# 05 — User story e flussi

> Stato: bozza v0.4 — 26/11/2026 · Formato: *Come fisioterapista, voglio … così che …*. Ogni story rimanda ai requisiti di [02](02-requisiti-funzionali.md).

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
| US-09 | Voglio creare un ciclo di N sedute per un paziente e vedere quante ne ha fatte, quante sono prenotate e quante deve ancora prenotare, così da non perdere il conto. | RF-CIC-01…03 | Must |
| US-10 | Voglio aggiungere una, due o più sedute a un ciclo quando serve, così da adattarmi all'andamento del paziente. | RF-CIC-04 | Must |
| US-11 | Voglio segnare una seduta come svolta, ed eliminare dal calendario quelle disdette o saltate, così che agenda e conteggio delle visite siano corretti. | RF-CAL-11, RF-CAL-15 | Must |
| US-12 | Voglio segnare pagata una seduta con un tocco, indicando contanti o carta, così da registrare l'incasso a fine seduta. | RF-PAG-01…02 | Must |
| US-13 | Voglio registrare un pagamento anticipato su un ciclo e vedere le sedute coperte man mano, così da gestire chi paga tutto all'inizio. | RF-PAG-05 | Must |
| US-14 | Voglio un resoconto settimanale e uno mensile con il numero di visite e il totale incassato, anche paziente per paziente, così da tenere sotto controllo l'attività. | RF-REP-01…02 | Must |
| US-15 | Voglio il resoconto di un singolo paziente (visite, versato, da incassare, cicli), così da potergli rispondere con sicurezza. | RF-REP-03, RF-SCH-01 | Must |
| US-16 | Voglio l'elenco di chi deve ancora pagare, così da sollecitare i pagamenti. | RF-REP-04 | Must |
| US-17 | Voglio esportare un file Excel con i pagamenti del mese (nome del paziente e importo) da mandare al commercialista, così da non doverlo compilare a mano. | RF-REP-06 | Must |
| US-18 | Voglio mandare il giorno prima un promemoria WhatsApp già scritto a ogni paziente di domani, così da ridurre le assenze senza invii automatici. | RF-PRO-01…04 | Must |
| US-19 | Voglio che l'app faccia da sola il backup su Google Drive ogni settimana (o mese), così da non perdere i dati se il tablet si rompe. | RF-BAK-01…02, RF-BAK-05 | Must |
| US-20 | Voglio ripristinare tutto da Drive su un tablet nuovo, così da continuare a lavorare senza perdere lo storico. | RF-BAK-04 | Must |
| US-21 | Voglio fare screenshot dell'agenda, così da condividerla quando serve. | RF-ACC-03 CA4 | Must |
| US-22 | Voglio archiviare i pazienti che non vengono più, così che non intralcino la ricerca senza perdere lo storico. | RF-PAZ-03 | Must |
| US-23 | Voglio mettere due trattamenti (di due cicli diversi) nello stesso appuntamento, così che la seduta conti in entrambi i cicli. | RF-CAL-17 | Must |
| US-24 | Voglio vedere quanto mi devono, comprese le sedute già prenotate, così da sapere cosa incasserò. | RF-REP-04, RF-SCH-01 | Must |

## 2. Mappa di navigazione

Layout per tablet in orizzontale: **barra laterale** a sinistra, **contenuto** al centro, **pannello di dettaglio** a destra. Su smartphone, barra di navigazione in basso e dettaglio a schermo intero.

```mermaid
flowchart LR
    Lock[Sblocco: biometria / PIN / password] --> Cal

    subgraph Nav[Barra di navigazione]
        Cal[Calendario]
        Paz[Pazienti]
        Res[Resoconti]
        Tratt[Trattamenti]
        Imp[Impostazioni]
    end

    Cal --> CalG[Vista giorno]
    Cal --> CalS[Vista settimana]
    Cal --> CalM[Vista mese]
    CalG & CalS --> DetApp[Dettaglio appuntamento]
    CalG & CalS & CalM --> NewApp[Nuovo appuntamento: paziente, durata, prezzo, ciclo]
    CalM --> CalG
    NewApp --> NewPazQuick[Nuovo paziente rapido]
    NewApp --> NewCiclo
    DetApp --> Pag[Pagamento]
    DetApp --> WA([WhatsApp esterno])
    DetApp --> Scheda
    DetApp --> Ciclo[Dettaglio ciclo]

    Paz --> Scheda[Scheda / resoconto paziente]
    Paz --> NewPaz[Nuovo / modifica paziente]
    Scheda --> NewApp
    Scheda --> NewCiclo[Nuovo ciclo]
    Scheda --> Ciclo
    Ciclo --> Anticipo[Registra anticipo]
    Ciclo --> PiuSedute[Aumenta sedute]

    Res --> ResSett[Settimanale]
    Res --> ResMese[Mensile]
    Res --> ResAnno[Annuale]
    Res --> DaInc[Da incassare]
    Res --> Export[Export Excel]
    ResSett & ResMese --> Scheda
    DaInc --> Pag

    Tratt --> TrattEdit[Nuovo / modifica trattamento]

    Imp --> ImpCal[Visualizzazione calendario]
    Imp --> ImpSic[Sicurezza e sblocco]
    Imp --> ImpBak[Backup Google Drive e ripristino]
    Imp --> ImpWA[Testo promemoria]
    Imp --> Prom[Promemoria di domani]
```

## 3. Flussi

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
    I --> J[Compila i trattamenti: nome e prezzo]
    J --> K[Collega Google Drive per il backup automatico]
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
    D --> H[Proposti: trattamento, durata, prezzo dal listino, ciclo attivo, entrambi se i cicli attivi sono 2]
    H --> H2{Cambiare durata, prezzo o ciclo?}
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

### F-05 — Ciclo di sedute
```mermaid
flowchart TD
    A[Scheda paziente o nuovo appuntamento: Nuovo ciclo] --> B[Trattamento, N sedute previste, data inizio]
    B --> C[Ciclo attivo: 0 svolte, 0 prenotate, N da prenotare]
    C --> D[La fisioterapista crea appuntamenti nel calendario]
    D --> E[Ciclo proposto già selezionato]
    E --> F[Avanzamento aggiornato: Seduta k di N]
    F --> G{Svolte + prenotate = N?}
    G -- No --> D
    G -- Sì --> H[Ciclo tutto prenotato]
    H --> I{Servono altre sedute?}
    I -- Sì --> J[Aumenta N di 1, 2 o n] --> D
    I -- No --> K{Svolte = N?}
    K -- Sì --> L[Ciclo completato: chiudi]
    L --> M{Anticipo rimasto?}
    M -- Sì --> N2[Diventa credito del paziente]
```

### F-06 — Seduta svolta e pagamento
```mermaid
flowchart TD
    A[Tocco sull'appuntamento] --> B[Dettaglio]
    B --> C[Tocco su Svolto]
    C --> D{Coperta da anticipo del ciclo?}
    D -- Sì --> E[Già pagata: nessuna azione]
    D -- No --> F[Tocco su Segna pagato]
    F --> G{Credito disponibile?}
    G -- Sì --> H[Proposta: usa il credito] --> I
    G -- No --> I["Registrato: residuo, oggi, ultimo metodo — Annulla · Modifica"]
    I -- Modifica --> J[Modulo: importo, data, Contanti o Carta, altre sedute]
    B --> X[Disdetta o assenza: Elimina]
    X --> Y[Le quote pagate tornano ad anticipo o credito]
```

### F-06b — Anticipo del ciclo
```mermaid
flowchart TD
    A[Dettaglio ciclo: Registra anticipo] --> B["Importo proposto: totale previsto meno già pagato"]
    B --> C[Data di incasso e metodo: Contanti o Carta]
    C --> D[Salva: il pagamento è legato al ciclo]
    D --> E[Copre in ordine di data le sedute del ciclo già associate]
    E --> F[Il resto rimane come anticipo disponibile]
    F --> G[Ogni nuova seduta associata viene coperta in automatico]
```

### F-07 — Resoconti ed export Excel
```mermaid
flowchart TD
    A[Resoconti] --> B{Settimana o mese?}
    B --> C[Visite svolte, totale incassato, da incassare, contanti e carta]
    C --> D[Tabella per paziente: visite, incassato, media]
    D --> E[Tocco su un paziente: resoconto del paziente]
    C --> F[Confronto con il periodo precedente]
    A --> G[Esporta Excel]
    G --> H[Scelta del mese]
    H --> I[File xlsx: Paziente e Importo dei pagamenti del mese, più il totale]
    I --> J[Avviso: il file non è cifrato]
    J --> K[Condivisione: email, WhatsApp, Drive]
```

### F-08 — Backup automatico su Google Drive
```mermaid
flowchart TD
    A[Sblocco riuscito] --> B{Backup scaduto per la frequenza scelta?}
    B -- No --> Z[Uso normale]
    B -- Sì --> C{Drive collegato e rete disponibile?}
    C -- No rete --> R[Riprova al prossimo sblocco] --> Z
    C -- Drive scollegato o token scaduto --> W[Avviso: Ricollega Google Drive] --> Z
    C -- Sì --> D[Dump JSON delle tabelle + versione dello schema]
    D --> E[AES-256-GCM con la chiave del backup dal secure storage]
    E --> F[Caricamento resumable nella cartella Kinesis Backup]
    F --> G{Checksum uguale?}
    G -- No --> R
    G -- Sì --> H[Salva l'esito e cancella le copie oltre le ultime K]
    H --> Z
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
            App-->>U: riepilogo con data e numero di pazienti, appuntamenti, pagamenti
            U->>App: conferma
            App->>DB: DB temporaneo con nuova chiave, import, migrazioni, controlli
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
