# 04 — Modello dati

> Stato: bozza v0.6 — 11/12/2026. Novità v0.5: **piani di trattamento** (nell'interfaccia "**percorsi**") con righe e rate, **cartella clinica** con documenti cifrati, indice dei blob per il backup incrementale. Novità v0.6 dai [mockup](10-revisione-mockup.md): anagrafica estesa, tipo e stato della prestazione, documenti con più file, generazione delle sedute riga dopo riga.
> Nomi di tabelle e colonne in inglese (`snake_case`), perché finiranno nel codice; tra parentesi il nome italiano dell'entità (es. `document` = **Documento**).
> È un modello **logico**: tipi e indici definitivi si fissano nello schema Drizzle (`src/data/schema`). Lo schema scritto in M0 è ancora quello della v0.4 e va aggiornato (§3.15) prima del primo rilascio.

## 1. Convenzioni

| Convenzione | Regola |
|---|---|
| Chiavi primarie | `id TEXT` con UUID v7. |
| Timestamp | `created_at` e `updated_at` (istante UTC in ISO 8601) su ogni tabella. |
| Istanti | `*_at` = istante UTC. |
| Date di calendario | `*_on` = data locale `AAAA-MM-GG`. |
| Importi | `*_cents INTEGER`, centesimi di euro, ≥ 0. |
| Archiviazione | `archived_at` / `deleted_at` nullo = attivo. |
| Enum | `TEXT` con vincolo `CHECK`; i valori si estendono con una migrazione. |
| Segreti | Le chiavi dei documenti stanno **solo** nel DB cifrato (SQLCipher), mai in chiaro su file o nei log. |

## 2. Diagramma ER

```mermaid
erDiagram
    PATIENT ||--o{ APPOINTMENT : "ha"
    PATIENT ||--o{ PAYMENT : "versa"
    PATIENT ||--o{ TREATMENT_PLAN : "segue"
    PATIENT ||--o{ DOCUMENT : "cartella clinica"
    TREATMENT_PLAN ||--|{ PLAN_LINE : "si compone di"
    TREATMENT_PLAN ||--o{ PLAN_INSTALLMENT : "rate"
    TREATMENT_PLAN ||--o{ PLAN_CHANGE : "storico"
    TREATMENT_PLAN |o--o{ PAYMENT : "anticipi e rate"
    TREATMENT_PLAN |o--o{ DOCUMENT : "collegati"
    TREATMENT_TYPE ||--o{ PLAN_LINE : "prestazione"
    TREATMENT_TYPE ||--o{ APPOINTMENT_ITEM : "prestazione"
    APPOINTMENT ||--|{ APPOINTMENT_ITEM : "contiene"
    PLAN_LINE |o--o{ APPOINTMENT_ITEM : "conta come seduta"
    PAYMENT ||--o{ PAYMENT_ALLOCATION : "si ripartisce in"
    APPOINTMENT_ITEM ||--o{ PAYMENT_ALLOCATION : "è coperta da"
    DOCUMENT ||--|{ DOCUMENT_FILE : "pagine o foto"
    DOCUMENT ||--o{ DOCUMENT_EVENT : "registro accessi"

    PATIENT {
        text id PK
        text first_name
        text last_name
        text phone_e164
        text email
        text tax_code
        text birth_on
        text address
        text prescribing_doctor
        text privacy_consent_on
        text admin_notes
        text search_key
        text archived_at
    }
    TREATMENT_TYPE {
        text id PK
        text name
        text kind
        int price_cents
        int usual_duration_min
        text color
        int is_active
        int plan_eligible
        text archived_at
    }
    TREATMENT_PLAN {
        text id PK
        text patient_id FK
        text title
        text start_on
        int weekly_frequency
        text payment_mode
        int installment_count
        text installment_cadence
        text schedule_rule
        text status
        text closed_at
        text notes
    }
    PLAN_LINE {
        text id PK
        text plan_id FK
        text treatment_type_id FK
        int sessions_count
        int agreed_price_cents
        int duration_min
        int position
    }
    PLAN_INSTALLMENT {
        text id PK
        text plan_id FK
        int number
        text due_on
        int amount_cents
        text cancelled_at
    }
    PLAN_CHANGE {
        text id PK
        text plan_id FK
        text plan_line_id FK
        text field
        text old_value
        text new_value
        text changed_at
    }
    APPOINTMENT {
        text id PK
        text patient_id FK
        text start_at
        text end_at
        text status
        text notes
        text source
        text reminder_opened_at
    }
    APPOINTMENT_ITEM {
        text id PK
        text appointment_id FK
        text treatment_type_id FK
        text plan_line_id FK
        int due_cents
        int position
    }
    PAYMENT {
        text id PK
        text patient_id FK
        text plan_id FK
        int amount_cents
        text paid_on
        text method
        text kind
        text notes
    }
    PAYMENT_ALLOCATION {
        text id PK
        text payment_id FK
        text appointment_item_id FK
        int amount_cents
    }
    DOCUMENT {
        text id PK
        text patient_id FK
        text plan_id FK
        text kind
        text title
        text document_on
        int files_count
        int total_size_bytes
        text source
        text notes
        text deleted_at
    }
    DOCUMENT_FILE {
        text id PK
        text document_id FK
        int position
        text mime_type
        int size_bytes
        int page_count
        text vault_file
        text content_key
        text content_nonce
        text content_sha256
        text thumb_file
        text thumb_nonce
    }
    DOCUMENT_EVENT {
        text id PK
        text document_id FK
        text patient_id FK
        text action
        text at
    }
    BACKUP_BLOB {
        text sha256 PK
        text drive_file_id
        int size_bytes
        text uploaded_at
    }
    BACKUP_LOG {
        text id PK
        text created_at
        text kind
        text destination
        text remote_file_id
        int schema_version
        int documents_count
        int size_bytes
        int key_generation
        text status
    }
    SETTING {
        text key PK
        text value
    }
    CALENDAR_CLOSURE {
        text id PK
        text start_on
        text end_on
        text label
    }
```

## 3. Entità

### 3.1 `patient` — Paziente
Come la v0.4 — nome\*, cognome\*, telefono E.164, email, codice fiscale (non esportato), note **amministrative** (nessuna informazione clinica), `search_key`, `last_used_at`, `archived_at` — più i campi del tab *Dati anagrafici* del mockup:

| Campo | Tipo | Note |
|---|---|---|
| birth_on | data | Data di nascita. |
| address | text | Indirizzo (una riga libera). |
| prescribing_doctor | text | Medico prescrittore (dato di un terzo, collegato alla salute: RNF-PRI-02). |
| privacy_consent_on | data | Data in cui il paziente ha firmato il consenso / l'informativa; il modulo firmato si allega come documento di tipo `consent`. |

### 3.2 `treatment_type` — Prestazione (listino)
Nome, `price_cents` (prezzo per appuntamento), `usual_duration_min`, colore, ordine, `archived_at`, più dal mockup:

| Campo | Tipo | Note |
|---|---|---|
| kind | enum | `visit` (Visita), `session` (Seduta), `check` (Controllo), `online` (Online). |
| is_active | bool | Interruttore *Attiva*: una prestazione disattiva non si propone nei nuovi appuntamenti ma resta nello storico (diverso dall'archiviazione, che la toglie dal listino). |
| plan_eligible | bool | "Proponibile in un percorso". |

Il conteggio "questo mese" della tabella Prestazioni si calcola dalle voci degli appuntamenti.

### 3.3 `treatment_plan` — PianoTrattamento
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| patient_id | fk | ✔ | |
| title | text | ✔ | Es. "Riabilitazione spalla dx". Dato sanitario: non compare in export, notifiche o WhatsApp. |
| start_on | data | ✔ | |
| weekly_frequency | int | ✔ | Sedute a settimana, da 1 a 7. |
| payment_mode | enum | ✔ | `per_session` (a seduta), `upfront` (anticipato), `installments` (a rate). Modificabile solo senza pagamenti (A-37). |
| installment_count | int | | Solo per `installments`: numero di rate, ≥ 2. |
| installment_cadence | text | | Solo per `installments`: `monthly` oppure `weeks:N`. |
| schedule_rule | JSON | | Ultimo schema usato per generare le sedute: `{"slots":[{"weekday":1,"time":"18:00"},{"weekday":4,"time":"18:00"}]}`. Serve per "Genera le successive" (RF-PIA-02 CA4). |
| status | enum | ✔ | `active`, `completed`, `interrupted`. |
| closed_at | istante | | |
| notes | text | | |

### 3.4 `plan_line` — RigaPiano
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| plan_id | fk | ✔ | Eliminazione in cascata solo se la riga non ha sedute né pagamenti (controllo nel caso d'uso). |
| treatment_type_id | fk | ✔ | Prestazione. Unica per piano: indice unico `(plan_id, treatment_type_id)`. |
| sessions_count | int | ✔ | Numero di sedute previste, ≥ 1. Si può sempre aumentare; si riduce solo fino a svolte + prenotate. |
| agreed_price_cents | int | ✔ | **Prezzo concordato per seduta** (⚠️ A-34), salvato nella riga: non segue il listino. |
| duration_min | int | ✔ | Durata della seduta per questa prestazione (proposta dal listino). |
| position | int | ✔ | Ordine di visualizzazione. |

**Totale della riga** = `sessions_count × agreed_price_cents` (calcolato).

### 3.5 `plan_installment` — RataPiano *(entità aggiunta: serve per la modalità a rate)*
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| plan_id | fk | ✔ | |
| number | int | ✔ | 1, 2, … (unico per piano). |
| due_on | data | ✔ | Scadenza. |
| amount_cents | int | ✔ | > 0. La somma delle rate non annullate = totale del piano (vincolo controllato dal caso d'uso a ogni modifica del piano). |
| cancelled_at | istante | | Rata annullata (piano interrotto o ricalcolato, RF-PIA-07 CA4 e RF-PIA-08). |

Lo **stato** della rata (*pagata*, *parziale*, *da pagare*, *scaduta*) non si salva: si calcola (§4).

### 3.6 `plan_change` — Storico del piano (Should)
Una riga per ogni modifica: `field` (`sessions_count`, `agreed_price_cents`, `payment_mode`, `status`, `line_added`), valore precedente e nuovo (testo), `plan_line_id` se la modifica riguarda una riga. Sostituisce `series_count_change`.

### 3.7 `appointment` — Appuntamento / Seduta
Invariata: paziente, `start_at`, `end_at`, `status` (`scheduled` / `done`; disdette e assenze si eliminano), note, `source` (`staff`, `plan`: generato da un piano, `import`), `reminder_opened_at`. Sovrapposizioni ammesse.

### 3.8 `appointment_item` — Voce della seduta
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| appointment_id | fk | ✔ | Cascata con l'appuntamento. |
| treatment_type_id | fk | ✔ | |
| plan_line_id | fk | | **Riga del piano** in cui questa voce conta come seduta (prima `series_id`). La stessa riga non compare due volte nella stessa seduta: indice unico `(appointment_id, plan_line_id)`. |
| due_cents | int | ✔ | Prezzo della voce. Per le voci di un piano è copiato dal **prezzo concordato** della riga al momento della creazione; modificabile (RF-PAG-07). |
| position | int | ✔ | |

Vincolo: la voce e la riga del piano appartengono allo **stesso paziente** e alla **stessa prestazione** (controllo nel caso d'uso).

### 3.9 `payment` — Pagamento / Incasso
Come la v0.4, con `plan_id` al posto di `series_id`: valorizzato per **anticipi e rate** di un piano (RF-PAG-05). `method`: `cash` (Contanti), `card` (Carta / POS), `bank_transfer` (Bonifico, C-02); `kind`: `payment` / `refund`.

### 3.10 `payment_allocation` — Ripartizione
Come la v0.4. Se `payment.plan_id` è valorizzato, la voce coperta deve appartenere a una riga **di quel piano**.

### 3.11 `document` — Documento (cartella clinica)
Un documento è un'unità della cartella con **uno o più file** (es. "RMN – immagini · 12 foto", dal mockup).
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| patient_id | fk | ✔ | |
| plan_id | fk | | Collegamento facoltativo a un percorso. |
| kind | enum | ✔ | `report` (Referto), `image` (Immagine), `prescription` (Prescrizione), `consent` (Consenso). Confermato dal mockup. |
| title | text | ✔ | Massimo 120 caratteri; proposto dal nome del file. |
| document_on | data | ✔ | Data del documento (non di inserimento). |
| files_count, total_size_bytes | int | ✔ | Calcolati dai file, salvati per l'elenco ("12 foto", "1,2 MB"). |
| source | enum | ✔ | `file`, `camera`. |
| notes | text | | Massimo 500 caratteri. |
| deleted_at | istante | | Documento nel **cestino** (RF-DOC-06); dopo 30 giorni file e righe vengono eliminati. |

Indici: `(patient_id, document_on)`, `(patient_id, kind)`, `(plan_id)`, `(deleted_at)`.

### 3.11b `document_file` — File di un documento
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| document_id | fk | ✔ | Cascata con il documento. |
| position | int | ✔ | Ordine delle pagine o delle foto. |
| mime_type | enum | ✔ | `application/pdf`, `image/jpeg`, `image/png`. |
| size_bytes | int | ✔ | Dimensione in chiaro. |
| page_count | int | | Per i PDF. |
| vault_file | text | ✔ | Nome casuale del file cifrato in `vault/` (es. `8f3c…e1.bin`); non rivela nulla. |
| content_key | text | ✔ | **Chiave AES-256 del file** (32 byte in esadecimale), casuale per ogni file. Protetta solo dal DB cifrato. |
| content_nonce | text | ✔ | Nonce GCM. |
| content_sha256 | text | ✔ | Hash del **file cifrato**: identifica il blob nel backup incrementale e ne verifica l'integrità. |
| thumb_file, thumb_nonce | text | | Miniatura cifrata con la stessa chiave e un nonce diverso (per il primo file basta quella del documento). |

Indici: `(document_id, position)`, unico `(vault_file)`.

### 3.12 `document_event` — Registro degli accessi (Could)
`document_id` (che diventa nullo se il documento viene eliminato definitivamente), `patient_id`, `action` (`added`, `opened`, `shared`, `exported`, `deleted`, `restored`, `purged`), `at`. Non contiene né il contenuto né il titolo del documento.

### 3.13 `backup_blob` — Documenti già caricati su Drive
Indice locale dei file cifrati presenti in `Kinesis Backup/allegati`: `sha256` (chiave), `drive_file_id`, dimensione, data di caricamento. Serve al backup incrementale (RNF-BAK-13). Non va nel backup: se si perde, si ricostruisce elencando la cartella su Drive.

### 3.14 `setting`, `backup_log`, `calendar_closure`
Come la v0.4. In `backup_log` si aggiunge `documents_count`. Nuove chiavi di `setting`: `document_trash_days` (default 30), `installment_reminder_template` (Should).

### 3.14b Appuntamenti esterni / convenzionati — **non stanno nel database**
Promemoria in calendario di sedute gestite in un **altro gestionale** (pazienti convenzionati): non fanno parte dei dati di Kinesis. Stanno in un piccolo file cifrato a parte (`document/external/external.bin`, AES-256-GCM con chiave ricavata via HKDF da quella del database, leggibile solo ad app sbloccata). Per ogni appuntamento: `id`, inizio, fine, nota (al massimo 40 caratteri, solo iniziali) e, per i cicli, id del ciclo, numero e totale della seduta. Nessun collegamento ad anagrafica, pagamenti o percorsi; nessuna tabella dei cicli. La numerazione resta quella della creazione ("Seduta 3 di 10" anche se 1 e 2 non ci sono più). Ogni appuntamento si elimina definitivamente quando passa l'ora di fine (pulizia allo sblocco e ogni 15 minuti); quando non ne resta nessuno il file si elimina. Mai in rendicontazione, statistiche, pagamenti, esportazioni, anagrafica, log o **backup**. La migrazione 0001 aveva creato la tabella `external_appointment`, la 0002 la elimina; le tabelle del backup non sono cambiate, quindi i backup dello schema 1 restano ripristinabili (`OLDEST_RESTORABLE_SCHEMA`).

### 3.15 Modifiche rispetto alla v0.4 (da riportare nello schema Drizzle)
| v0.4 | v0.5 |
|---|---|
| `session_series` (ciclo: una prestazione, N sedute) | `treatment_plan` + `plan_line` (più prestazioni, ognuna con N sedute e prezzo concordato) |
| `series_count_change` | `plan_change` |
| `appointment_item.series_id` | `appointment_item.plan_line_id` |
| `payment.series_id` | `payment.plan_id` |
| — | `plan_installment`, `document`, `document_file`, `document_event`, `backup_blob` |
| `patient` | + `birth_on`, `address`, `prescribing_doctor`, `privacy_consent_on` (v0.6) |
| `treatment_type` | + `kind`, `is_active`, `plan_eligible` (v0.6) |
| `payment.method` | + `bank_transfer` (v0.7, C-02) |
| `setting` | + `practice_type` (tipo di studio), `person_term` (`patients` / `clients` / `assisted`) (v0.7, C-05) |
| `appointment.source`: `staff`, `import` | + `plan` |

La migrazione `0000_init` non è ancora rilasciata (`drizzle/released.json` è vuoto): si può rigenerare invece di aggiungere una migrazione.

## 4. Valori calcolati (mai salvati)

| Valore | Formula |
|---|---|
| Prezzo della seduta `due(a)` | Σ `due_cents` delle voci |
| `residual(i)` | `due_cents(i) − Σ ripartizioni della voce` |
| **Totale del piano** | Σ righe `sessions_count × agreed_price_cents` |
| **Pagato sul piano** | Σ pagamenti con `plan_id` del piano (− rimborsi) **+** Σ ripartizioni di pagamenti senza piano sulle voci del piano (pagamenti "a seduta") |
| **Disponibile sul piano** | Σ `unallocated(p)` dei pagamenti con `plan_id` del piano |
| **Avanzamento sedute** | voci del piano in sedute `done` / Σ `sessions_count` |
| **Avanzamento importo** | pagato sul piano / totale del piano |
| Riga: svolte · prenotate · da prenotare | voci della riga in sedute `done` · in sedute `scheduled` · `max(0, sessions_count − svolte − prenotate)` |
| Numero della seduta | Posizione per `start_at` tra le voci della riga |
| **Copertura delle rate** | Si scorrono le rate non annullate per `due_on` e si coprono con il **pagato sul piano**: *pagata* se coperta del tutto, *parziale* se in parte, altrimenti *scaduta* se `due_on` < oggi, oppure *da pagare* |
| **Da incassare** (paziente) | (a) Σ `residual` delle voci **senza piano** o di piani **a seduta**, comprese le sedute future (D-04b); (b) per i piani **anticipati**: totale del piano − pagato sul piano (scaduto dalla data di inizio); (c) per i piani **a rate**: Σ rate non coperte, divise in **scadute** e **future**. Le voci dei piani (b) e (c) non si contano una per una, per non contarle due volte. |
| Visite in un periodo | Appuntamenti `done` con `start_at` nel periodo (una seduta con più voci = una visita, D-21) |
| Incassato in un periodo | Σ pagamenti con `paid_on` nel periodo |
| **Trimestre** di una data | T1 = mesi 1–3, T2 = 4–6, T3 = 7–9, T4 = 10–12, sui confini **locali** Europe/Rome |

## 5. Regole di business

### 5.1 Incassato e da incassare
- **Incassato (criterio di cassa)**: Σ pagamenti con `paid_on` nel periodo, compresi anticipi e rate. È la base dei resoconti (settimana, mese, **trimestre**, anno) e dell'export.
- **Da incassare**: vedi §4. Eliminare una seduta futura di un piano **a seduta** riduce il da incassare; eliminarla da un piano **anticipato** o **a rate** non lo cambia (conta il totale concordato), ma la quota torna disponibile sul piano.
- L'uso di un importo disponibile sul piano o di un credito **non** è un nuovo incasso.

### 5.2 Sovrapposizioni
Ammesse (D-03); vale anche per le sedute generate dai piani. Le anteprime (sedute del piano, ciclo esterno) le segnalano contando sia gli appuntamenti normali sia quelli esterni.

### 5.3 Stati
`scheduled` ↔ `done`; disdetta e assenza = eliminazione (§5.6).

### 5.4 Ripartizione dei pagamenti di un piano (`reconcilePlan`)
Dopo ogni modifica che tocca un piano (nuova seduta, eliminazione, cambio prezzo, nuovo pagamento, modifica delle righe) il caso d'uso esegue `reconcilePlan(planId)`, che è **idempotente** (ADR-14):
1. prende le voci del piano con residuo, in ordine di `start_at` (comprese le future);
2. le copre con l'importo **disponibile** dei pagamenti del piano, in ordine di `paid_on`;
3. applica la differenza rispetto alle ripartizioni esistenti.
I pagamenti **senza piano** ("Segna pagato" su una seduta a seduta) restano ripartizioni esplicite e non vengono toccati.

### 5.5 Generazione delle sedute di un piano (`generatePlanSessions`, funzione pura)
Input: piano con righe, data di partenza, slot settimanali (`weekday` + orario, tanti quanti `weekly_frequency`), numero massimo di sedute da generare (tutte o le prossime k).
1. Per ogni riga si calcola quante sedute restano da prenotare.
2. Si scorrono i giorni dalla data di partenza; per ogni giorno che corrisponde a uno slot si crea un appuntamento con **una sola voce**: la **prima riga, in ordine di `position`, che ha ancora sedute da prenotare** (A-36 rivista con il mockup), con `due_cents` = prezzo concordato e durata = `duration_min` della riga.
3. Ci si ferma quando nessuna riga ha più sedute da prenotare, o quando si arriva al limite k.
3b. **Fine prevista** (mostrata nel modulo): data dell'ultimo appuntamento così calcolato; in prima approssimazione `start_on` + ⌈totale appuntamenti ÷ `weekly_frequency`⌉ settimane.
4. Il risultato è un'**anteprima**; l'utente può spostare o togliere singole date prima della transazione unica di salvataggio.
5. Gli istanti si calcolano in ora locale Europe/Rome: una seduta alle 18:00 resta alle 18:00 anche dopo il cambio dell'ora legale.

### 5.6 Eliminazione e riduzioni
| Caso | Effetto |
|---|---|
| Eliminazione di una seduta | Voci e ripartizioni eliminate; le quote dei pagamenti di un piano tornano disponibili sul piano, quelle dei pagamenti senza piano diventano credito del paziente; poi `reconcilePlan`. |
| Prezzo di una voce o della riga ridotto sotto il pagato | Ripartizioni in eccesso ridotte; quota disponibile sul piano o credito. |
| Riduzione di `sessions_count` | Consentita solo fino a svolte + prenotate. |
| Cambio del totale di un piano a rate | Proposta di ricalcolare le rate non coperte (RF-PIA-07 CA4); le rate già coperte non cambiano. |
| Piano interrotto | Rate future annullate (`cancelled_at`); importo disponibile → credito, se l'utente lo sceglie (⚠️ A-39). |
| Paziente | Eliminazione fisica solo senza storico (niente appuntamenti, pagamenti, piani né **documenti**); altrimenti archiviazione. |
| Documento | `deleted_at` (cestino) → dopo 30 giorni eliminazione definitiva di tutti i suoi file cifrati, delle miniature e delle righe; evento `purged`. |
| File di un documento | Si può togliere un file da un documento con più file; l'ultimo file non si toglie (si elimina il documento). |

### 5.7 Ciclo di vita di un file della cartella clinica
1. **Acquisizione**: i byte (dal selettore o dalla fotocamera) si leggono in memoria; le immagini si ridimensionano e si ripuliscono dai metadati.
2. **Cifratura**: chiave casuale da 32 byte e nonce casuale; AES-256-GCM; si calcola `content_sha256` sul file cifrato.
3. **Scrittura**: ogni file va prima in `vault/tmp/` e poi viene rinominato in `vault/<nome casuale>.bin`; le righe `document` e `document_file` si inseriscono dopo, in un'unica transazione. Se l'inserimento fallisce, i file vengono cancellati.
4. **Pulizia all'avvio**: i file di `vault/` che nessuna riga cita (orfani) vengono cancellati; le righe il cui file manca vengono segnalate come "documento danneggiato", da recuperare dal backup.
5. **Visualizzazione**: decifratura in memoria, o in un file temporaneo nella cache privata, cancellato alla chiusura e al blocco.

### 5.8 Date, trimestri e fuso orario
Istanti in UTC, calcolati con Europe/Rome; settimana da lunedì a domenica; **trimestri dell'anno solare** (§4) con confini locali, usati da resoconti, filtri ed export.

## 6. Predisposizione per evoluzioni future (non MVP)

| Evoluzione | Cosa la rende possibile già oggi |
|---|---|
| Note cliniche testuali / diario | Tabella separata `clinical_note` collegata a paziente e piano; stesse regole di privacy della cartella. |
| Tipi di documento personalizzati | `kind` è un enum estendibile; servirebbe una tabella di tipi. |
| Firma del consenso sul tablet | Documento di tipo `consent` generato dall'app (PDF con firma), salvato come gli altri. |
| Sincronizzazione o più dispositivi | UUID v7, `updated_at`; documenti identificati dall'hash. |
| Ricevute e fatture | Entità `fiscal_document` collegata a `payment`. |
