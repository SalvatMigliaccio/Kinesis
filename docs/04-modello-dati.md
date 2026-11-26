# 04 — Modello dati

> Stato: bozza v0.4 — 26/11/2026. Novità della v0.3–0.4: più trattamenti (e più cicli) nella stessa seduta; solo gli stati Programmato e Svolto (disdette e assenze si eliminano); "da incassare" che comprende anche le sedute future.
> Nomi di tabelle e colonne in inglese (`snake_case`), perché finiranno nel codice; descrizioni in italiano.
> È un modello **logico**: tipi e indici definitivi si fissano nell'architettura e nello schema Drizzle.

## 1. Convenzioni

| Convenzione | Regola |
|---|---|
| Chiavi primarie | `id TEXT` con UUID v7 (ordinabili nel tempo, generabili ovunque, ⚠️ A-14). |
| Timestamp | `created_at` e `updated_at` (istante UTC in ISO 8601) su ogni tabella. |
| Istanti | `*_at` = istante UTC (es. `start_at`). |
| Date di calendario | `*_on` = data locale `AAAA-MM-GG` (es. `paid_on`). |
| Importi | `*_cents INTEGER`, centesimi di euro, ≥ 0. |
| Archiviazione | `archived_at` nullo = attivo. |
| Enum | `TEXT` con vincolo `CHECK`; i valori si possono estendere con una migrazione. |

## 2. Diagramma ER

```mermaid
erDiagram
    PATIENT ||--o{ APPOINTMENT : "ha"
    PATIENT ||--o{ PAYMENT : "versa"
    PATIENT ||--o{ SESSION_SERIES : "segue"
    APPOINTMENT ||--|{ APPOINTMENT_ITEM : "contiene"
    TREATMENT_TYPE ||--o{ APPOINTMENT_ITEM : "classifica"
    TREATMENT_TYPE ||--o{ SESSION_SERIES : "proposto per"
    SESSION_SERIES |o--o{ APPOINTMENT_ITEM : "conta"
    SESSION_SERIES |o--o{ PAYMENT : "riceve anticipi"
    SESSION_SERIES ||--o{ SERIES_COUNT_CHANGE : "storico di N"
    PAYMENT ||--o{ PAYMENT_ALLOCATION : "si ripartisce in"
    APPOINTMENT_ITEM ||--o{ PAYMENT_ALLOCATION : "è coperta da"

    PATIENT {
        text id PK
        text first_name
        text last_name
        text phone_e164
        text email
        text tax_code
        text admin_notes
        text search_key
        text last_used_at
        text archived_at
    }
    TREATMENT_TYPE {
        text id PK
        text name
        int price_cents
        int usual_duration_min
        text color
        int sort_order
        text archived_at
    }
    APPOINTMENT {
        text id PK
        text patient_id FK
        text start_at
        text end_at
        text status
        text notes
        text source
        text status_changed_at
        text reminder_opened_at
    }
    APPOINTMENT_ITEM {
        text id PK
        text appointment_id FK
        text treatment_type_id FK
        text series_id FK
        int due_cents
        int position
    }
    SESSION_SERIES {
        text id PK
        text patient_id FK
        text treatment_type_id FK
        int planned_count
        text start_on
        text status
        text closed_at
        text notes
    }
    SERIES_COUNT_CHANGE {
        text id PK
        text series_id FK
        int old_count
        int new_count
        text changed_at
    }
    PAYMENT {
        text id PK
        text patient_id FK
        text series_id FK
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
    CALENDAR_CLOSURE {
        text id PK
        text start_on
        text end_on
        text label
    }
    SETTING {
        text key PK
        text value
    }
    BACKUP_LOG {
        text id PK
        text created_at
        text kind
        text destination
        text remote_file_id
        int schema_version
        int size_bytes
        text key_generation
        text status
    }
```

## 3. Entità

### 3.1 `patient` — Paziente
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| first_name, last_name | text | ✔ | Senza spazi iniziali e finali; non vuoti. |
| phone_e164 | text | | Es. `+393401234567`. I numeri sono reali e servono per i promemoria WhatsApp (A-08). |
| email | text | | |
| tax_code | text | | Codice fiscale in maiuscolo; validazione non bloccante (A-10). **Non** esportato (il commercialista vuole solo nome e importo, D-10). |
| admin_notes | text | | Massimo 1.000 caratteri; **nessuna informazione clinica**. |
| search_key | text | ✔ | Calcolato: `lower(unaccent(last_name first_name phone tax_code))`, per la ricerca. |
| last_used_at | text | | Per mettere in cima i "recenti". |
| archived_at | text | | |

### 3.2 `treatment_type` — Trattamento (listino)
Compilato dalla fisioterapista nella pagina Trattamenti (RF-IMP-04); all'inizio è vuoto.
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| name | text | ✔ | Unico tra i trattamenti attivi. |
| price_cents | int | ✔ | Prezzo di listino (≥ 0), proposto nelle nuove sedute. |
| usual_duration_min | int | ✔ | Durata proposta (multiplo di 5, tra 5 e 240). |
| color | text | ✔ | Codice di una palette predefinita accessibile. |
| sort_order | int | ✔ | |
| archived_at | text | | |

### 3.3 `appointment` — Appuntamento / Seduta (l'evento nel calendario)
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| patient_id | fk | ✔ | |
| start_at, end_at | istante | ✔ | `end_at > start_at`. **Sovrapposizioni ammesse** (D-03). |
| status | enum | ✔ | `scheduled` (Programmato), `done` (Svolto). Disdette e assenze **non sono stati**: la seduta si elimina (D-05, D-20). |
| notes | text | | Note brevi amministrative. |
| source | enum | ✔ | `staff` (default); valori futuri `patient_booking`, `import` (A-14). |
| status_changed_at | istante | | |
| reminder_opened_at | istante | | Ultima apertura di WhatsApp per questo appuntamento (RF-PRO-03). |

Indici: `(start_at)`, `(patient_id, start_at)`, `(status, start_at)`.

### 3.4 `appointment_item` — Trattamento nella seduta (riga)
Una seduta contiene **uno o più trattamenti** (D-19: due cicli possono rientrare nello stesso appuntamento). Nel caso comune la riga è una sola.
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| appointment_id | fk | ✔ | Eliminazione in cascata con l'appuntamento (vedi §5.5 per i pagamenti). |
| treatment_type_id | fk | ✔ | |
| series_id | fk | | Ciclo in cui questa riga conta come seduta. Lo stesso ciclo non può comparire due volte nella stessa seduta. |
| due_cents | int | ✔ | **Prezzo** di questo trattamento in questa seduta: proposto dal listino e modificabile nell'evento (≥ 0). |
| position | int | ✔ | Ordine di visualizzazione; la prima riga decide il colore del blocco nel calendario. |

Indici: `(appointment_id)`, `(series_id)`, unico `(appointment_id, series_id)` quando `series_id` non è nullo.
**Prezzo della seduta** = Σ `due_cents` delle sue righe (calcolato, §4).

### 3.5 `session_series` — Ciclo di sedute
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| patient_id | fk | ✔ | |
| treatment_type_id | fk | ✔ | Trattamento proposto per le righe del ciclo. |
| planned_count | int | ✔ | **N sedute previste**, ≥ 1. Si può sempre aumentare; ridurre solo fino a svolte + prenotate. |
| start_on | data | ✔ | |
| status | enum | ✔ | `active` (attivo), `completed` (concluso), `interrupted` (interrotto). |
| closed_at | istante | | |
| notes | text | | |

Un paziente può avere più cicli attivi contemporaneamente (D-19). `series_count_change` conserva lo storico delle modifiche di N (Should). Il ciclo non contiene regole di orario (D-16).

### 3.6 `payment` — Pagamento / Incasso
| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| patient_id | fk | ✔ | |
| series_id | fk | | Valorizzato per un **anticipo del ciclo** (RF-PAG-05). |
| amount_cents | int | ✔ | > 0. |
| paid_on | data | ✔ | Data di incasso: base dei resoconti e dell'export. |
| method | enum | ✔ | `cash` (Contanti), `card` (Carta); estendibile. |
| kind | enum | ✔ | `payment` (default) oppure `refund` (rimborso di un credito, Could), che vale come importo negativo. |
| notes | text | | |

Il pagamento **non** ha uno stato "pagato / da incassare" (A-04): ogni riga è denaro incassato.

### 3.7 `payment_allocation` — Ripartizione
Collega un pagamento alle **righe** delle sedute che copre.
- `amount_cents` > 0.
- Σ ripartizioni di un pagamento ≤ `payment.amount_cents`.
- Σ ripartizioni di una riga ≤ `appointment_item.due_cents`.
- Pagamento e riga appartengono allo stesso paziente. Se `payment.series_id` è valorizzato, la riga deve appartenere **a quel ciclo**: l'anticipo di un ciclo copre solo i trattamenti di quel ciclo, anche quando la seduta ne contiene altri.
- Indici: `(payment_id)`, `(appointment_item_id)`.

### 3.8 `calendar_closure` — Giorni di chiusura (Could)
Promemoria visivo: `start_on`, `end_on`, `label`. Non vincola niente.

### 3.9 `setting` — Impostazioni (chiave → valore JSON)
`grid_minutes`, `visible_hours`, `visible_weekdays`, `calendar_last_view`, `lock_timeout_min` (default 5, confermato), `biometric_enabled`, `access_code_kind` (`pin` / `password`), `whatsapp_template`, `reminder_notification_time` (es. `18:00`, RF-PRO-04), `last_payment_method`, `backup_frequency` (`weekly` / `monthly`), `backup_keep_count`, `backup_drive_folder_id`, `backup_last_success_at`, `backup_snooze_until`.
I **segreti non stanno qui** ma in secure storage: chiave del DB, verificatore del codice, chiave del backup e token Google (ADR-05, ADR-11).

### 3.10 `backup_log` — Storico dei backup
`kind` (`auto`, `manual`, `pre_migration`, `pre_restore`), `destination` (`drive`, `file`, `local`), `remote_file_id`, versione dello schema, dimensione, `key_generation` (aumenta a ogni cambio del codice) ed esito.

### 3.11 Modifiche rispetto alle versioni precedenti
- **v0.2**: rimossi `working_hours`, `series_rule` e `calendar_exception` (D-01, D-16).
- **v0.3**: trattamento, ciclo e prezzo spostati da `appointment` ad `appointment_item`, con le ripartizioni sulle righe (D-19); rimosso lo stato `cancelled` e il campo `due_cents_before_status_change` (D-05).
- **v0.4**: rimosso lo stato `no_show` (D-20); rimossa l'impostazione `export_include_date` (D-22).

## 4. Valori calcolati (mai salvati)

| Valore | Formula |
|---|---|
| **Prezzo della seduta** `due(a)` | Σ `due_cents` delle righe di *a* |
| `allocated(i)` | Σ ripartizioni della riga *i* |
| `residual(i)` | `due_cents(i) − allocated(i)`; per la seduta: Σ dei residui delle righe |
| Stato di pagamento della seduta | `due = 0` → **Nulla da pagare**; residuo 0 → **Pagata**; parzialmente coperta → **Parziale**; altrimenti **Non pagata** |
| `unallocated(p)` | `amount_cents(p) − Σ ripartizioni del pagamento p` |
| **Anticipo disponibile del ciclo** *s* | Σ `unallocated(p)` dei pagamenti con `series_id = s` (cicli `active`) |
| **Credito** del paziente | Σ `unallocated(p)` dei pagamenti senza ciclo o legati a cicli chiusi − Σ rimborsi |
| **Totale versato** | Σ pagamenti `payment` − Σ rimborsi |
| **Da incassare** | Σ dei residui di **tutte** le sedute in calendario: svolte e **prenotate future** (D-04b). Mostrato con il dettaglio "già svolte" / "future". |
| **Visite** in un periodo | Numero di **appuntamenti** `done` con `start_at` nel periodo. Una seduta con due trattamenti conta **una visita** (confermato D-21). |
| **Incassato** in un periodo | Σ `amount_cents` (con i rimborsi negativi) con `paid_on` nel periodo |
| Ciclo: **svolte** | Righe del ciclo in sedute `done` |
| Ciclo: **prenotate** | Righe del ciclo in sedute `scheduled` |
| Ciclo: **da prenotare** | `max(0, planned_count − svolte − prenotate)` |
| Ciclo: **numero della seduta** | Posizione per `start_at` tra le righe del ciclo |
| Ciclo: **totale previsto** | Σ `due_cents` delle righe del ciclo + `da prenotare × price_cents` del trattamento |

## 5. Regole di business

### 5.1 Incassato e da incassare
- **Incassato (criterio di cassa)**: Σ dei pagamenti con `paid_on` nel periodo. È la base dei resoconti e dell'export al commercialista (decisione nostra; D-11 non rilevante per l'utente).
- **Da incassare**: comprende le sedute future già in calendario (D-04b). Cancellare una seduta futura dal calendario riduce quindi il "da incassare".
- Esempio: un anticipo di 400 € versato il 28/11 per un ciclo di sedute di dicembre e gennaio vale come incassato **a novembre**; le visite contano nei mesi in cui vengono svolte.
- L'uso di un anticipo o di un credito **non** è un nuovo incasso.

### 5.2 Sovrapposizioni
**Ammesse** (D-03). Nessun controllo nel livello dati; l'interfaccia calcola le colonne per affiancare i blocchi che si sovrappongono nello stesso giorno.

### 5.3 Stati
| Transizione | Effetto |
|---|---|
| `scheduled` → `done` | Nessun effetto sui prezzi. |
| `done` → `scheduled` | Correzione: nessun effetto sui prezzi. |
| Disdetta o assenza | Non è uno stato: la seduta **si elimina** (§5.5), e quindi conta una visita in meno. |

### 5.4 Ripartizione automatica
1. **Anticipo del ciclo**: copre le righe del ciclo con residuo > 0, **in ordine di data** (comprese le future), quando si registra l'anticipo e ogni volta che una nuova riga viene associata al ciclo.
2. **"Segna pagato"** su una seduta: copre il residuo di tutte le sue righe (prima quelle senza anticipo).
3. **Pagamento libero**: parte dalle righe più vecchie con residuo > 0; l'utente può includere sedute future; il resto diventa credito.
4. **Credito**: viene proposto, non applicato in automatico.

### 5.5 Eliminazione e riduzioni di prezzo
| Caso | Effetto |
|---|---|
| Eliminazione di una seduta (disdetta, assenza o errore) | Righe e ripartizioni vengono eliminate; le quote pagate tornano all'**anticipo del ciclo** (se il pagamento è legato a un ciclo) o al **credito** del paziente. Nessun incasso viene perso. Il ciclo ha una prenotata in meno. Si chiede conferma solo se la seduta aveva pagamenti. |
| Prezzo di una riga ridotto sotto l'importo già pagato | Le ripartizioni in eccesso vengono ridotte (dalla più recente); la differenza torna all'anticipo o al credito, con un avviso. |
| Paziente | Eliminazione fisica solo senza storico; altrimenti archiviazione. |
| Trattamento | Eliminazione solo se mai usato; altrimenti archiviazione. |
| Ciclo | Eliminazione solo senza righe né pagamenti; altrimenti chiusura o interruzione. |
| Pagamento | Sempre, con conferma; le ripartizioni vengono eliminate in cascata. |

### 5.6 Cicli
- Aumentare N è sempre ammesso, anche su un ciclo `completed`, che torna `active`. Ridurlo è ammesso solo fino a svolte + prenotate.
- Associare una riga oltre N fa proporre l'aumento di N (non è bloccato).
- Due cicli possono contare la stessa seduta, tramite due righe distinte (D-19).
- Alla chiusura o all'interruzione l'anticipo disponibile diventa credito.

### 5.7 Date e fuso orario
Gli istanti si salvano in UTC e si calcolano con il fuso Europe/Rome; la settimana va da lunedì a domenica. I resoconti settimanali e mensili e la lista "Promemoria di domani" usano i confini locali.

## 6. Predisposizione per evoluzioni future (non MVP)

| Evoluzione | Cosa la rende possibile già oggi |
|---|---|
| Sincronizzazione o più dispositivi | UUID v7 e `updated_at` ovunque. |
| Pacchetti a prezzo forfettario | Possibili come `session_series.package_price_cents`, sopra l'anticipo del ciclo. |
| Note cliniche | Tabella separata, eventualmente con cifratura aggiuntiva. |
| Ricevute e fatture | Entità `fiscal_document` collegata a `payment`. |
| Altri metodi di pagamento | Nuovo valore dell'enum `method`. |
| Prenotazione da parte dei pazienti | **Esclusa** (l'app è solo per la fisioterapista); restano solo UUID e `source`, che non costano nulla. |
