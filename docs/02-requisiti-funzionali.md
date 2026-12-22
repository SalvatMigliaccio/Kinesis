# 02 — Requisiti funzionali

> Stato: bozza v0.10 — 12/12/2026 (backup su Google Drive solo manuale, ripristino dall'elenco dei backup su Drive: C-12, C-13; pagamenti solo come registro: C-11)
> v0.9 — 11/12/2026 (vendita solo su Google Play; recupero del codice con lo sblocco del tablet; backup scaricabile e importabile da un altro dispositivo)
> Priorità **MoSCoW** riferita all'MVP: **Must** (senza questo l'MVP non si rilascia), **Should** (importante, rinviabile di una milestone), **Could** (se avanza tempo), **Won't** (escluso dall'MVP).
> Criteri di accettazione nel formato *Dato / Quando / Allora*. Milestone: vedi [08-roadmap.md](08-roadmap.md).
> Le assunzioni (⚠️ A-xx) sono elencate in [07-rischi-e-domande-aperte.md](07-rischi-e-domande-aperte.md).

## Indice delle aree

| Prefisso | Area |
|---|---|
| RF-ACC | Accesso e blocco |
| RF-HOM | Home (dai mockup) |
| RF-IMP | Impostazioni (visualizzazione, listino trattamenti, sicurezza, backup) |
| RF-PAZ | Anagrafica pazienti |
| RF-CAL | Calendario e appuntamenti |
| RF-PIA | Percorsi (piani di trattamento; sostituisce RF-CIC) |
| RF-PAG | Pagamenti |
| RF-SCH | Scheda paziente |
| RF-DOC | Cartella clinica (allegati) |
| RF-REP | Resoconti (settimana, mese, trimestre, paziente) ed export Excel |
| RF-PRO | Promemoria WhatsApp |
| RF-BAK | Backup e ripristino |

---

## RF-ACC — Accesso e blocco

### RF-ACC-01 — Configurazione al primo avvio e metodi di sblocco
**Priorità:** Must · **Milestone:** M0
Al primo avvio l'utente sceglie il proprio **codice di accesso**:
- **PIN** numerico di almeno 6 cifre, **oppure**
- **password** di almeno 8 caratteri, con almeno una lettera e un numero.

In aggiunta può attivare lo **sblocco biometrico** (impronta o volto), se il dispositivo lo supporta. Una schermata spiega che **il codice di accesso cifra anche i backup**: se viene dimenticato, i backup non si possono più aprire. L'app consiglia la password, perché rende i backup più robusti (R-01). **Confermato (T-07):** è attivo un solo codice alla volta (PIN *o* password); la biometria, se il dispositivo la supporta, si aggiunge al codice e non lo sostituisce.
- **CA1** Un PIN di meno di 6 cifre o una password di meno di 8 caratteri vengono rifiutati con un messaggio chiaro.
- **CA2** I PIN banali (es. `000000`, `123456`) e le password molto comuni (da una lista inclusa nell'app) vengono rifiutati. ⚠️ A-18
- **CA3** Il codice va inserito due volte; se le due versioni non coincidono, l'inserimento si ripete.
- **CA4** Dato un dispositivo con biometria registrata, quando l'utente la attiva, allora dallo sblocco successivo l'app propone subito la biometria.
- **CA5** In alternativa alla configurazione, il primo avvio offre "Ripristina da backup" (RF-BAK-04).
- **CA6** Dopo la scelta del codice, l'app controlla che il **tablet abbia un blocco schermo** (PIN, sequenza o password) e, se manca, spiega che serve per recuperare l'accesso in caso di codice dimenticato (RF-ACC-05 CA2).

### RF-ACC-02 — Sblocco
**Priorità:** Must · **Milestone:** M0
- **CA1** Dato che l'app è bloccata, quando la biometria riesce, allora si apre l'ultima schermata usata (o il calendario di oggi).
- **CA2** Quando la biometria fallisce o viene annullata, è sempre possibile inserire il codice: tastierino numerico per il PIN, tastiera completa per la password.
- **CA3** Dopo 5 tentativi errati consecutivi, l'app impone un'attesa crescente (30 s, 1 min, 5 min, …). Nessuna cancellazione automatica dei dati. ⚠️ A-19
- **CA4** Se la biometria del dispositivo cambia (es. viene registrata una nuova impronta), l'app richiede il codice e chiede se riattivare la biometria.

### RF-ACC-03 — Blocco automatico
**Priorità:** Must · **Milestone:** M0
- **CA1** Dato un tempo di inattività configurato (default 5 minuti, confermato D-15b), quando trascorre senza interazioni, allora l'app si blocca.
- **CA2** Quando l'app passa in background per più di 30 secondi, al ritorno è bloccata.
- **CA3** Un modulo in compilazione non viene perso con il blocco: dopo lo sblocco ricompare con i dati inseriti.
- **CA4** Gli **screenshot sono consentiti** (servono per condividere l'agenda; decisione D-15). *(Could)* Nell'anteprima delle app recenti il contenuto è nascosto, dove il sistema lo permette senza bloccare gli screenshot (RNF-SEC-06).

### RF-ACC-04 — Cambio del codice o del metodo di sblocco
**Priorità:** Must · **Milestone:** M0
- **CA1** Per cambiare il codice serve quello attuale. È possibile passare da PIN a password e viceversa, e attivare o disattivare la biometria.
- **CA2** Dopo il cambio, l'app esegue subito un nuovo backup su Google Drive con il nuovo codice (se Drive è collegato) e avvisa che i backup **precedenti** si aprono ancora solo con il codice vecchio. Nell'elenco dei backup quelli precedenti al cambio sono indicati come tali.

### RF-ACC-05 — Codice dimenticato: nuovo codice senza perdere i dati
**Priorità:** Must · **Milestone:** M3
Con l'app venduta a più professionisti serve un modo per ripartire da soli (D-43). Non esiste un server: **nessuno**, nemmeno lo sviluppatore, può reimpostare il codice al posto dell'utente. Decisione dell'11/12/2026 (D-47): **niente codice di recupero da custodire**; anche con il codice perso si deve poter **salvare i dati e ripartire con un nuovo codice** ("fare un backup e un nuovo account").
Nella schermata di sblocco, "Ho dimenticato il codice" propone, nell'ordine:
- **CA1** **Con la biometria dell'app** (se attiva): impronta o volto, poi un nuovo codice.
- **CA2** **Con lo sblocco del tablet**: l'app chiede il **PIN, la sequenza o la password del dispositivo** (richiesta di sistema). Se l'autenticazione riesce, l'app:
  1. crea subito un **backup di sicurezza** locale e propone di **scaricarlo** (RF-BAK-03 CA2);
  2. fa scegliere un **nuovo codice** (PIN o password) e, se si vuole, riattiva la biometria;
  3. ricalcola verificatore e chiave del backup e fa un nuovo backup su Drive.
  I dati restano tutti: per l'utente è come "fare un backup e un nuovo account", ma in un solo passaggio.
- **CA3** **Ripartire da un backup**: "Cancella i dati di questo dispositivo e importa un backup". L'app chiede di scrivere `CANCELLA` per confermare, elimina database, documenti e chiavi, poi apre l'importazione (RF-BAK-04), che chiede il **codice valido quando il backup è stato fatto**.
- **CA4** Se il tablet **non ha un blocco schermo**, CA2 non è disponibile: per questo al primo avvio l'app controlla se il dispositivo ha un blocco schermo e, se manca, consiglia di attivarlo (RF-ACC-01 CA6).
- **CA5** Ogni reimpostazione è annotata nel registro locale (data e metodo); i tentativi falliti seguono le attese crescenti di RF-ACC-02 CA3.
- **CA6** Limite da spiegare all'utente: i backup creati **prima** del nuovo codice si aprono solo con il **codice vecchio**. Per questo, subito dopo la reimpostazione, l'app crea un backup nuovo (CA2 punto 3) e lo indica come "da usare d'ora in poi".

### RF-ACC-06 — Codice di recupero
**Priorità:** Won't · **Milestone:** —
Scartato (D-47): un codice in più da custodire, e perderlo non risolve nulla. Il recupero passa dallo **sblocco del tablet** (RF-ACC-05 CA2).

---

## RF-HOM — Home (dai mockup `Main` e `HomeTelefono`)

### RF-HOM-01 — Home come schermata iniziale
**Priorità:** Must · **Milestone:** M2 (agenda) / M4 (incassi)
Dopo lo sblocco si apre la **Home** (C-09); il calendario resta a un tocco.
- **CA1** In alto: saluto, giorno, data e ora correnti, e la frase "Oggi hai N appuntamenti, M ancora da svolgere".
- **CA2** **Prossimo appuntamento**, con il tempo che manca ("tra 29 minuti"): orario, paziente, prestazione, posizione nel percorso ("seduta 4 di 10"), prezzo; pulsanti **Promemoria WhatsApp** e **Apri scheda paziente**.
- **CA3** **Agenda di oggi**: orario, paziente, prestazione e durata, stato (*Pagato*, *Da incassare*, *Prossimo*, *Programmato*) e prezzo; "Apri calendario →".
- **CA4** **Incassi del mese**: incassato, da incassare, variazione percentuale rispetto al mese precedente.
- **CA5** Accessi rapidi a Calendario, Pazienti, Prestazioni e Report.
- **CA6** Su tablet il menu laterale mostra in basso l'**ultimo backup** ("28 novembre · 2 giorni fa") con "Esegui backup ora" (RF-BAK-03, RF-BAK-05).
- **CA7** Su telefono la Home è una colonna unica, con la barra in basso a 5 voci (Home, Calendario, Pazienti, Prestazioni, Report) e il pulsante "+" per un nuovo appuntamento.
- **CA8** La Home si aggiorna da sola (ora e "tra N minuti") almeno ogni 30 secondi.

---

## RF-IMP — Impostazioni

> **Decisione (D-01):** l'app **non** gestisce orari di lavoro né disponibilità. È la fisioterapista a decidere dove mettere gli appuntamenti, come in Google Calendar. Le impostazioni del calendario riguardano solo la visualizzazione.

### RF-IMP-01 — Visualizzazione del calendario
**Priorità:** Should · **Milestone:** M2
- **CA1** Si possono scegliere l'ora di inizio e di fine mostrate nella vista giorno e settimana (default 07:00–21:00, ⚠️ A-28); scorrendo si vedono comunque tutte le 24 ore.
- **CA2** Si può scegliere quali giorni mostrare nella vista settimana (default: da lunedì a sabato, ⚠️ A-28).

### RF-IMP-02 — Durata della griglia
**Priorità:** Must · **Milestone:** M1
Valori disponibili: 15, 20, 30, 45 o 60 minuti (default 30, ⚠️ A-20). Determina le righe della griglia, la durata proposta toccando uno slot e il passo del drag & drop.

### RF-IMP-03 — Chiusure dello studio (promemoria visivo)
**Priorità:** Should · **Milestone:** M4 (anticipato su richiesta, C-14)
Le chiusure sono **a discrezione del professionista** e non impediscono di creare appuntamenti (D-01).
- **CA1** Si possono segnare **periodi** di chiusura (es. "Ferie", "Santo patrono"), anche di un solo giorno, con una descrizione facoltativa. Il calendario li mostra in grigio.
- **CA2** **Chiusura settimanale**: si scelgono i giorni della settimana in cui lo studio è sempre chiuso (default nessuno).
- **CA3** **Festivi nazionali** italiani (Capodanno, Epifania, Pasqua, Pasquetta, 25 aprile, 1° maggio, 2 giugno, Ferragosto, Ognissanti, Immacolata, Natale, Santo Stefano), con Pasqua calcolata per ogni anno: tutti attivi di default, ognuno disattivabile.
- **CA4** Nelle viste giorno e settimana una fascia indica il motivo della chiusura (es. "Studio chiuso: Natale"); nelle viste settimana e mese il giorno è in grigio.
- **CA5** Creando o spostando un appuntamento in un giorno chiuso compare solo un **avviso**: si può salvare lo stesso.
- **CA6** Periodi e impostazioni fanno parte del backup.

### RF-IMP-04 — Pagina Trattamenti (listino)
**Priorità:** Must · **Milestone:** M1
La fisioterapista compila lei stessa la pagina **Prestazioni** (mockup `Prestazioni`) con tutto ciò che offre. Per ciascuna indica: **nome**, **tipo** (*Visita*, *Seduta*, *Controllo*, *Online*), **prezzo per appuntamento** (€), **durata** (30′, 45′, 60′, 90′ o libera, proposta alla creazione dell'appuntamento), **colore nel calendario** (da una palette accessibile) e se è **proponibile in un percorso**. Una prestazione si può disattivare (interruttore *Attiva*) o archiviare. La tabella mostra anche quante volte è stata erogata nel mese corrente.
- **CA0** Al primo avvio (e poi da Prestazioni → "Tipo di studio") si sceglie un **modello di partenza**: *Fisioterapia*, *Medico specialista*, *Psicologia*, *Nutrizione*, *Osteopatia* o *Altro / personalizzato*. Il modello inserisce un elenco di prestazioni tipiche con tipo, durata e un prezzo d'esempio da compilare; tutto resta modificabile e cambiare modello in seguito **non** cancella le prestazioni esistenti (C-05, RF-IMP-09).
- **CA0b** Non c'è un prezzo scontato per i percorsi nel listino: il prezzo si **concorda riga per riga** nel percorso (C-10).
- **CA1** Al primo avvio la configurazione guidata porta alla pagina Trattamenti, con la lista vuota e un pulsante "Aggiungi trattamento". La lista si può completare anche in seguito.
- **CA2** Se non esiste nessun trattamento, creando un appuntamento l'app propone di crearne uno al volo (nome e prezzo).
- **CA3** Un trattamento usato in almeno un appuntamento non si cancella: si archivia.
- **CA4** Cambiare il prezzo di un trattamento **non** modifica il prezzo delle sedute già inserite.
- **CA5** Un trattamento archiviato non compare tra le scelte per i nuovi appuntamenti, ma resta visibile nello storico.
- **CA6** Il nome di un trattamento non dovrebbe contenere informazioni cliniche: l'app lo suggerisce (RNF-PRI-03).

### RF-IMP-05 — Testo del promemoria WhatsApp
**Priorità:** Should · **Milestone:** M5
Il testo del messaggio è modificabile e supporta i segnaposto `{nome}`, `{giorno}`, `{data}` e `{ora}`. Un'anteprima mostra il risultato con dati di esempio.

### RF-IMP-06 — Impostazioni di sicurezza
**Priorità:** Must · **Milestone:** M0
Tempo di blocco automatico (1, 2, 5, 10 o 15 minuti), biometria attiva o no, cambio del codice o del metodo (RF-ACC-04).

### RF-IMP-07 — Regole di addebito per disdette e assenze
**Priorità:** Won't · **Milestone:** —
Rimosso (D-05, D-20): una seduta disdetta, o a cui il paziente non si è presentato, viene semplicemente **eliminata** dal calendario (RF-CAL-15).

### RF-IMP-09 — Tipo di studio e terminologia
**Priorità:** Must (tipo di studio) / Should (terminologia) · **Milestone:** M1
App generica per singoli professionisti (C-05).
- **CA1** Il primo avvio chiede il **tipo di studio** (RF-IMP-04 CA0) dopo la configurazione del codice.
- **CA2** *(Should)* Si sceglie come chiamare le persone seguite: **Pazienti** (default), **Clienti** o **Assistiti**. La scelta cambia le etichette dell'interfaccia (menu, scheda, ricerca, report, testo del promemoria), non i dati.
- **CA3** Anche le etichette legate alla professione si adattano dove serve (es. "seduta" o "visita" secondo il tipo della prestazione); la **Cartella clinica** mantiene questo nome per tutte le professioni. ⚠️ A-51
- **CA4** Gli orari dello studio mostrati nel mockup **non** vengono gestiti: nessun orario di lavoro né slot vincolanti (C-04, D-01). La griglia del calendario resta configurabile solo per la visualizzazione (RF-IMP-01, RF-IMP-02).

### RF-IMP-10 — Profilo del professionista
**Priorità:** Should · **Milestone:** M1
- **CA1** Dati del profilo: nome e cognome, nome dello studio (facoltativo), professione / tipo di studio (RF-IMP-09), recapito facoltativo. Si usano nell'intestazione dei PDF esportati (RF-REP-06) e, se l'utente lo sceglie, come firma del promemoria WhatsApp.
- **CA2** Il profilo fa parte del backup: importando un backup su un nuovo dispositivo il profilo viene ripristinato insieme ai dati.

### RF-IMP-08 — Impostazioni del backup su Google Drive
**Priorità:** Must · **Milestone:** M3
Account Google collegato (con la possibilità di scollegarlo), pulsante **"Salva su Google Drive"**, numero di copie da conservare su Drive (default 10), data ed esito dell'ultimo backup. Nessuna frequenza: il backup non è automatico (C-12). Vedi RF-BAK.

---

## RF-PAZ — Anagrafica pazienti

### RF-PAZ-01 — Creazione paziente
**Priorità:** Must · **Milestone:** M1
Campi: **nome\***, **cognome\***, telefono, email, codice fiscale, **data di nascita**, **indirizzo**, **medico prescrittore**, **data del consenso privacy firmato**, note amministrative (testo libero). \* = obbligatorio. I campi in grassetto arrivano dal mockup (tab *Dati anagrafici*); il consenso firmato può essere allegato come documento di tipo Consenso (RF-DOC-03).
- **CA1** Senza nome o cognome il salvataggio è bloccato e il campo mancante viene evidenziato.
- **CA2** Il telefono viene salvato in formato internazionale; se manca il prefisso viene usato +39 (⚠️ A-08).
- **CA3** Sotto le note amministrative è sempre visibile l'avviso "Non inserire informazioni cliniche".

### RF-PAZ-02 — Modifica paziente
**Priorità:** Must · **Milestone:** M1
- **CA1** Tutti i campi di RF-PAZ-01 sono modificabili; le modifiche si riflettono subito nel calendario e nei report.

### RF-PAZ-03 — Archiviazione e cancellazione
**Priorità:** Must · **Milestone:** M1
- **CA1** Un paziente **con storico** (almeno un appuntamento o un pagamento) non può essere cancellato: può solo essere archiviato. ⚠️ A-11
- **CA2** Un paziente **senza storico** può essere cancellato definitivamente, dopo una conferma.
- **CA3** Un paziente archiviato non compare nella ricerca di default né nella scelta per un nuovo appuntamento, ma resta visibile nello storico, nei report e con il filtro "Mostra archiviati".
- **CA4** Archiviare un paziente che ha appuntamenti futuri programmati richiede una conferma e offre di disdirli.
- **CA5** Un paziente archiviato può essere riattivato.

### RF-PAZ-04 — Ricerca rapida
**Priorità:** Must · **Milestone:** M1
- **CA1** La ricerca filtra mentre si scrive, per nome, cognome, telefono (anche parziale) e codice fiscale.
- **CA2** La ricerca non distingue maiuscole e minuscole, né lettere accentate e non (es. "nicolo" trova "Nicolò").
- **CA3** "Mario Ros" trova "Rossi Mario" (le parole valgono in qualsiasi ordine).
- **CA4** Con 2.000 pazienti i risultati compaiono in meno di 100 ms (RNF-PERF-03).
- **CA5** In cima ai risultati compaiono i pazienti usati più di recente.

### RF-PAZ-05 — Creazione al volo dal calendario
**Priorità:** Must · **Milestone:** M2
- **CA1** Nel modulo del nuovo appuntamento, se la ricerca non trova nessuno, il pulsante "Nuovo paziente «testo cercato»" apre un modulo ridotto (nome, cognome, telefono) già precompilato con quanto scritto.
- **CA2** Dopo il salvataggio il paziente risulta già selezionato nell'appuntamento, senza perdere gli altri dati inseriti.

### RF-PAZ-06 — Validazione dei dati
**Priorità:** Should · **Milestone:** M1
- **CA1** Il codice fiscale viene controllato (formato e carattere di controllo, inclusi i casi di omocodia). Se non è valido compare un avviso, ma il salvataggio è consentito. ⚠️ A-10
- **CA2** Un'email in formato non valido mostra un avviso.

### RF-PAZ-08 — Elenco con filtri
**Priorità:** Must · **Milestone:** M1 (saldo in M4)
- **CA1** L'elenco mostra per ogni paziente le iniziali, il nome e la **prossima** seduta (o l'**ultima**, se non ce ne sono di future); se c'è un saldo aperto, l'importo.
- **CA2** Filtri **Attivi** (default, con il loro numero), **Saldo aperto** (da incassare > 0, RF-REP-04) e **Archiviati**.
- **CA3** Su tablet elenco e scheda stanno affiancati (master-detail).

### RF-PAZ-07 — Avviso duplicati
**Priorità:** Should · **Milestone:** M1
- **CA1** Al salvataggio, se esiste già un paziente con lo stesso nome e cognome, telefono o codice fiscale, l'app chiede conferma e mostra il possibile duplicato.

---

## RF-CAL — Calendario e appuntamenti

> Funziona come **Google Calendar**: si tocca un punto del calendario, si sceglie il paziente e la durata, e l'evento compare. Nessun vincolo di orari di lavoro (D-01). **Le sovrapposizioni sono ammesse** (D-03).

### RF-CAL-01 — Vista giorno
**Priorità:** Must · **Milestone:** M2
Griglia oraria con righe della durata scelta (RF-IMP-02) e gli appuntamenti come blocchi con nome del paziente, trattamento e orario.
- **CA1** All'apertura la vista scorre automaticamente sull'ora corrente (se è oggi) o sull'inizio della fascia visibile (RF-IMP-01).
- **CA2** Si può scorrere su tutte le 24 ore.

### RF-CAL-02 — Vista settimana
**Priorità:** Must · **Milestone:** M2
- **CA1** La settimana va da **lunedì** a domenica. Le intestazioni riportano il giorno in italiano (es. "lun 24"). I giorni mostrati si possono scegliere (RF-IMP-01).
- **CA2** In orizzontale su un tablet da 10" un blocco da 30 minuti mostra almeno il cognome del paziente in modo leggibile, anche quando è affiancato ad un altro (RF-CAL-06).

### RF-CAL-03 — Vista mese
**Priorità:** Must · **Milestone:** M2
- **CA1** Per ogni giorno è visibile il numero di appuntamenti, con un'anteprima compatta (fino a 3 nomi, poi "+N").
- **CA2** Toccando un giorno si apre la vista giorno di quella data; con un tocco prolungato si crea un appuntamento in quel giorno.

### RF-CAL-04 — Navigazione
**Priorità:** Must · **Milestone:** M2
- **CA1** Pulsanti "Oggi", precedente e successivo; swipe orizzontale per cambiare giorno, settimana o mese.
- **CA2** Toccando il titolo si apre un selettore di data in italiano, con la settimana che parte da lunedì.
- **CA3** La vista scelta (giorno, settimana o mese) viene ricordata tra una sessione e l'altra.

### RF-CAL-05 — Creazione di un appuntamento dal calendario
**Priorità:** Must · **Milestone:** M2
Toccando un punto del calendario (libero o già occupato) si apre un pannello con:
- **paziente** (ricerca, con i recenti in cima, e creazione al volo, RF-PAZ-05);
- **trattamento** (preselezionato sull'ultimo usato per quel paziente); con "+ Aggiungi trattamento" si possono inserire **più trattamenti nella stessa seduta** (es. due piani o due righe diverse, RF-CAL-17), ognuno con il suo prezzo e la sua riga di piano;
- **durata**, con scelte rapide (30, 45, 60, 90 minuti) e un valore libero; la durata proposta è quella abituale del trattamento;
- data e ora d'inizio (dal punto toccato, modificabili);
- **prezzo** di ogni trattamento, precompilato dal listino e **modificabile direttamente qui** (D-04); il prezzo della seduta è la somma;
- **riga di piano** di ogni trattamento, proposta se il paziente ha un piano attivo, con il suo prezzo concordato (RF-PIA-03);
- note brevi.
- **CA1** Per un paziente tra i recenti, la creazione richiede al massimo 3 tocchi: punto del calendario → paziente → "Salva" (MS-01).
- **CA2** Modificare il prezzo nel pannello cambia solo quella seduta, non il listino.
- **CA3** *(Should)* Con un tocco prolungato e un trascinamento verticale si crea un appuntamento della durata trascinata.

### RF-CAL-06 — Appuntamenti sovrapposti
**Priorità:** Must · **Milestone:** M2
Più appuntamenti possono occupare lo stesso orario, anche in parte (es. un paziente fa un trattamento che non richiede assistenza mentre la fisioterapista ne segue un altro). Decisione D-03; ⚠️ A-02 superata.
- **CA1** Gli appuntamenti sovrapposti sono mostrati **affiancati** in colonne nello stesso giorno, come in Google Calendar. Ognuno resta toccabile e trascinabile (larghezza minima garantita; oltre 3 sovrapposti compare un indicatore "+N" che apre l'elenco).
- **CA2** Creare o spostare un appuntamento su un orario già occupato è consentito, **senza blocchi né conferme**.
- **CA3** *(Could)* Nel dettaglio dell'appuntamento un'indicazione discreta mostra gli altri pazienti presenti nello stesso orario.

### RF-CAL-07 — Appuntamenti fuori orario
**Priorità:** Won't · **Milestone:** —
Rimosso: l'app non gestisce orari di lavoro (D-01), quindi non esiste un "fuori orario". Resta qui solo per tracciabilità.

### RF-CAL-08 — Modifica di un appuntamento
**Priorità:** Must · **Milestone:** M2
- **CA1** Toccando un appuntamento si apre il dettaglio; "Modifica" permette di cambiare paziente, trattamenti (aggiungere o togliere voci), data, ora, durata, prezzi, righe di piano e note.
- **CA2** Cambiare il trattamento **chiede** se aggiornare anche il prezzo e la durata (non li cambia in silenzio).
- **CA3** Se la seduta è già stata pagata (tutta o in parte) e il nuovo prezzo è inferiore a quanto pagato, la differenza torna al piano (anticipo o rate) o al credito del paziente (RF-PAG-05, RF-PAG-08), dopo conferma.

### RF-CAL-09 — Spostamento con drag & drop
**Priorità:** Must · **Milestone:** M2
- **CA1** Nelle viste giorno e settimana, con un tocco prolungato l'appuntamento si "solleva" (feedback aptico) e si può trascinare. Il rilascio aggancia l'orario alla griglia, al passo della durata delle righe.
- **CA2** Nella vista settimana il trascinamento può cambiare sia l'orario sia il giorno.
- **CA3** *(Should)* Nella vista mese il trascinamento sposta l'appuntamento su un altro giorno mantenendo l'orario.
- **CA4** Dopo il rilascio compare un avviso "Spostato a mar 25, 10:30 — Annulla" per circa 5 secondi.
- **CA5** Gli appuntamenti Svolti non si trascinano (prevenzione degli errori); per spostarli si usa la modifica.
- **CA6** Il trascinamento è fluido (60 fps sul tablet di riferimento) con 50 appuntamenti in settimana, anche sovrapposti (RNF-PERF-02).

### RF-CAL-10 — Ridimensionamento con trascinamento
**Priorità:** Should · **Milestone:** M2
- **CA1** Trascinando il bordo inferiore di un appuntamento selezionato se ne cambia la durata, a passi pari alla durata delle righe.

### RF-CAL-11 — Stati e transizioni
**Priorità:** Must · **Milestone:** M2
Gli stati sono due: **Programmato** e **Svolto**. **"Disdetto" e "Non presentato" non esistono** (D-05, D-20): una seduta disdetta o saltata si elimina dal calendario (RF-CAL-15), e quindi conta una visita in meno.

```mermaid
stateDiagram-v2
    [*] --> Programmato
    Programmato --> Svolto
    Svolto --> Programmato: correzione
```

- **CA1** Ogni transizione si fa con un tocco dal dettaglio dell'appuntamento.
- **CA3** Un appuntamento passato ancora in stato Programmato è evidenziato come "da aggiornare".

### RF-CAL-12 — Colori e leggibilità
**Priorità:** Must · **Milestone:** M2
- **CA1** Il colore di riempimento corrisponde al trattamento; lo stato è indicato da stile e icona: Svolto (spunta), Da incassare (icona €), più trattamenti (indicatore "2×").
- **CA2** Lo stato non dipende solo dal colore (accessibilità, RNF-USA-04).

### RF-CAL-13 — Dettaglio con azioni rapide
**Priorità:** Must · **Milestone:** M2 (pagamenti in M4, piani e WhatsApp in M5)
Il pannello di dettaglio mostra: paziente (link alla scheda), orario, stato, trattamenti con il loro prezzo e la riga di piano ("Seduta 4 di 10"), totale, pagato e residuo. Azioni: **Svolto**, **Segna pagato**, **WhatsApp**, **Modifica** ed **Elimina** (anche per disdette e assenze).

### RF-CAL-14 — Segna svolti in blocco
**Priorità:** Should · **Milestone:** M2
- **CA1** Nella vista giorno, l'azione "Segna svolti gli appuntamenti passati" porta a Svolto tutti gli appuntamenti Programmati già terminati in quella giornata, dopo una conferma che ne riporta il numero.

### RF-CAL-15 — Eliminazione di un appuntamento (disdette e assenze)
**Priorità:** Must · **Milestone:** M2
Una seduta disdetta, saltata dal paziente o inserita per errore si elimina dal calendario (D-05, D-20).
- **CA1** L'eliminazione chiede conferma e offre "Annulla" per 5 secondi.
- **CA2** Se la seduta ha già dei pagamenti, l'app lo segnala; le quote tornano al piano (anticipo o rate) o al credito del paziente, così nessun incasso va perso.
- **CA3** Il piano si aggiorna (una seduta in meno, una da prenotare in più) e, se la seduta era già segnata come svolta, i resoconti contano **una visita in meno**.

### RF-CAL-16 — Indicatore dell'ora corrente
**Priorità:** Could · **Milestone:** M8
Una linea orizzontale indica l'ora attuale nelle viste giorno e settimana.

### RF-CAL-17 — Più trattamenti nella stessa seduta
**Priorità:** Must · **Milestone:** M2 (voci e prezzi) / M5 (piani)
Un appuntamento può contenere **due o più trattamenti** (es. il paziente segue due piani, o un piano con due righe, e li fa nella stessa seduta, D-19).
- **CA1** Ogni trattamento della seduta ha il suo prezzo (dal listino o dal piano, modificabile) e, se c'è, la sua riga di piano. Il prezzo della seduta è la somma.
- **CA2** Nel calendario il blocco ha il colore del primo trattamento e l'indicatore "2×"; il dettaglio li elenca tutti.
- **CA3** Nei piani la seduta conta una volta **in ciascuna riga** coinvolta; nei resoconti conta come **una sola visita** (confermato D-21).
- **CA4** I pagamenti di un piano (anticipo o rate) coprono solo le voci di quel piano; "Segna pagato" copre le voci della seduta pagabili a seduta.

---

## RF-PIA — Percorsi (piani di trattamento)

> **Novità v0.5.** Il **piano di trattamento** sostituisce il "ciclo di sedute" della v0.4. Un piano appartiene a un paziente e ha **una o più righe**; ogni riga è una prestazione del listino con il suo **numero di sedute** e il suo **prezzo concordato** (salvato nella riga). Il piano ha una **frequenza settimanale**, una **modalità di pagamento** (a seduta, anticipato, a rate) e può **generare gli appuntamenti** in calendario.
> Restano valide le regole della v0.4 sui cicli: le sedute si possono **sempre aumentare**, due piani (o due righe) possono **condividere la stessa seduta**, e una seduta eliminata dal calendario non conta.
> **Mockup (v0.6):** nell'interfaccia il piano si chiama **Percorso** ("Nuovo percorso", "Nome del percorso", "Appuntamenti a settimana", "Prezzo unitario", "Salva percorso"); nel codice resta `treatment_plan`. Il mockup conferma A-34, A-47 e A-48 e smentisce A-36: **ogni appuntamento ha una sola prestazione** e le righe si prenotano **in ordine** (vedi [10](10-revisione-mockup.md)).

### RF-PIA-01 — Creazione di un piano
**Priorità:** Must · **Milestone:** M5
Dati del piano: paziente, titolo (es. "Riabilitazione spalla dx"), data di inizio, **frequenza settimanale** (sedute a settimana, da 1 a 7), **modalità di pagamento**, note facoltative.
Ogni **riga** contiene: **prestazione** (dal listino, RF-IMP-04), **numero di sedute**, **prezzo concordato** per seduta (proposto dal listino e modificabile; ⚠️ A-34: è il prezzo **unitario**, il totale della riga è sedute × prezzo) e durata della seduta (proposta dal listino).
- **CA1** Un piano ha almeno una riga; la stessa prestazione non può comparire in due righe dello stesso piano.
- **CA2** Il riepilogo in fondo al modulo mostra in tempo reale: **totale appuntamenti**, **totale del percorso** (Σ appuntamenti × prezzo unitario), la **fine prevista** (appuntamenti ÷ appuntamenti a settimana, dalla data di inizio) e, per la modalità a rate, l'importo di ogni rata.
- **CA2b** Ogni riga ha i pulsanti − / + per il numero di appuntamenti e si può togliere; "Aggiungi prestazione" aggiunge una riga. La frequenza si sceglie con 1×, 2× o 3× a settimana (valori più alti con un campo libero).
- **CA3** Il prezzo concordato è salvato nella riga: cambiare il listino in seguito **non** cambia il piano.
- **CA4** Un piano si crea dalla scheda paziente oppure dal pannello di un nuovo appuntamento ("Nuovo piano per questo paziente").
- **CA5** Un paziente può avere più piani attivi contemporaneamente (confermato D-19).

### RF-PIA-02 — Generazione degli appuntamenti
**Priorità:** Must · **Milestone:** M5
Da un piano, "Genera appuntamenti" crea in calendario le sedute del piano a partire da una data, rispettando la frequenza settimanale.
- **CA0** Nel modulo del percorso l'interruttore **"Crea gli appuntamenti in calendario"** (attivo di default) avvia la generazione al salvataggio; si può anche generare più tardi dal dettaglio del percorso.
- **CA1** L'utente sceglie i **giorni della settimana** (tanti quanti la frequenza, es. lun e gio) e per ciascuno l'**orario**; la durata di ogni appuntamento è quella della sua riga.
- **CA2** Ogni appuntamento generato contiene **una sola prestazione**. Le righe si prenotano **nell'ordine del percorso**: prima tutte le sedute della riga 1, poi quelle della riga 2, e così via (es. Prima valutazione ×1, Tecarterapia ×10, Rieducazione ×6 → 17 appuntamenti: il 1° di valutazione, dal 2° all'11° di tecar, dal 12° al 17° di rieducazione). L'ordine delle righe si cambia trascinandole. (A-36 rivista con il mockup; ⚠️ A-50: l'alternanza delle prestazioni, es. tecar e rieducazione a giorni alterni, non è prevista.) Più prestazioni nella stessa seduta restano possibili a mano (RF-CAL-17).
- **CA3** Prima di salvare compare l'**anteprima** con l'elenco delle date; per ogni data sono indicati, solo a titolo informativo, gli altri appuntamenti già presenti nello stesso orario (le sovrapposizioni sono ammesse, RF-CAL-06). Ogni data dell'anteprima si può spostare o togliere.
- **CA4** Si può generare **tutto il piano** oppure solo **le prossime k sedute** (es. le prossime 2 settimane), per non riempire troppo il calendario. "Genera le successive" riprende dallo stesso schema settimanale, salvato nel piano.
- **CA5** Gli appuntamenti generati sono normali appuntamenti: si spostano, si modificano e si eliminano singolarmente. Il prezzo di ogni voce è il **prezzo concordato** della riga.
- **CA6** La generazione avviene in un'unica transazione: o tutte le sedute, o nessuna.
- **CA7** Si possono anche associare al piano appuntamenti creati a mano dal calendario: il pannello del nuovo appuntamento propone le righe dei piani attivi del paziente (RF-PIA-03).

### RF-PIA-03 — Associazione manuale degli appuntamenti
**Priorità:** Must · **Milestone:** M5
- **CA1** Creando un appuntamento per un paziente con piani attivi, per ogni prestazione viene proposta già selezionata la riga corrispondente del piano attivo, con il prezzo concordato. Se il paziente ha più righe o più piani attivi, il pannello propone con un tocco di inserirle tutte nella seduta.
- **CA2** Un appuntamento esistente può essere associato a una riga di piano, spostato su un'altra o tolto dal piano.
- **CA3** Il numero della seduta (es. "Seduta 4 di 10") si calcola per riga, in ordine di data; le sedute eliminate non contano (D-20).

### RF-PIA-04 — Avanzamento del piano
**Priorità:** Must · **Milestone:** M5
Per ogni piano e per ogni riga l'app mostra:
| Valore | Significato |
|---|---|
| **Sedute svolte / totali** | Sedute in stato Svolto rispetto a Σ sedute delle righe (es. 7/16) |
| **Prenotate** | Sedute in stato Programmato |
| **Da prenotare** | Totali − svolte − prenotate (minimo 0) |
| **Pagato / totale** | Importo pagato sul piano rispetto al totale del piano (es. 270 € / 720 €) |
| **Da incassare** | Totale del piano − pagato; per la modalità a rate, diviso in **rate scadute** e **rate future** |
- **CA1** L'avanzamento compare con due barre (sedute e importo) nella scheda paziente, nel dettaglio del piano e nel dettaglio di ogni appuntamento del piano ("Seduta 4 di 10").
- **CA2** Quando tutte le sedute sono prenotate compare "Piano tutto prenotato"; quando sono tutte svolte, "Piano completato", con la proposta di chiuderlo.
- **CA3** Se si associa una seduta oltre il numero previsto, la riga **si allunga da sola** a N+1 sedute (la seduta conta sempre nel percorso); il modulo lo segnala prima del salvataggio e la modifica finisce nello storico del piano (C-15, RF-PIA-05).
- **CA4** La scheda paziente segnala i piani attivi con sedute **da prenotare** e, per i piani a rate, le **rate scadute**.

### RF-PIA-05 — Modifica del piano
**Priorità:** Must · **Milestone:** M5
- **CA1** Il numero di sedute di una riga si può **sempre aumentare** (anche a piano completato, che torna attivo) e ridurre fino a svolte + prenotate.
- **CA2** Si possono aggiungere righe a un piano attivo; una riga con sedute svolte o prenotate non si elimina, si può solo ridurre. L'ultima riga non si toglie.
- **CA3** Cambiare il prezzo concordato di una riga chiede se applicarlo anche alle sedute **future non pagate** già in calendario; le sedute svolte mantengono il prezzo che avevano.
- **CA4** Cambiare la modalità di pagamento è consentito solo se il piano **e le sue sedute** non hanno ancora pagamenti; altrimenti l'app spiega perché non si può. ⚠️ A-37
- **CA5** *(Should)* Ogni modifica a sedute, prezzi e modalità viene registrata con data, valore precedente e nuovo valore, e lo storico è visibile nel dettaglio del piano.
- **CA6** **Nuovo ciclo** (C-15): a ciclo finito, o quando serve, "Nuovo ciclo" crea un nuovo percorso per lo stesso paziente con le stesse righe (prestazioni, sedute, prezzi concordati), la stessa modalità di pagamento (per le rate: stesso numero e stessa cadenza, dalla nuova data di inizio) e lo stesso schema settimanale, pronto per generare le sedute. In alternativa, "Aggiungi sedute" (+1, +5, +10) allunga una riga del percorso esistente.

### RF-PIA-06 — Modalità di pagamento del piano
**Priorità:** Must · **Milestone:** M5
| Modalità | Comportamento |
|---|---|
| **A seduta** | Come oggi: ogni seduta si paga quando si vuole ("Segna pagato", RF-PAG-01). Il piano somma quanto pagato sulle sue sedute. |
| **Anticipato** | Il paziente paga in anticipo l'intero piano (o una parte). Il pagamento si registra sul piano e **copre automaticamente** le sedute in ordine di data (RF-PAG-05). |
| **A rate** | Il totale del piano si divide in **N rate** con scadenze (RF-PIA-07). I pagamenti si registrano sul piano e coprono le sedute in ordine di data, come l'anticipo. |
- **CA1** Per i piani **anticipati** e **a rate**, "Segna pagato" non compare sulle singole sedute: si registra un pagamento sul piano.
- **CA2** Per i piani **a seduta**, il pulsante "Registra anticipo" resta comunque disponibile (un anticipo occasionale).

### RF-PIA-07 — Rate
**Priorità:** Must · **Milestone:** M5
- **CA1** Per la modalità a rate si indicano il **numero di rate** e la **cadenza** (mensile di default, oppure ogni N settimane) con la data della prima rata; l'app propone importi uguali (con l'eventuale resto di centesimi sull'ultima rata) e le date. Importi e date restano modificabili, purché la somma sia uguale al totale del piano. ⚠️ A-38
- **CA2** Ogni rata ha uno stato **calcolato**: *pagata*, *parzialmente pagata*, *da pagare*, *scaduta* (data superata e non coperta). I pagamenti sul piano coprono le rate in ordine di scadenza.
- **CA3** Dal dettaglio del piano, "Registra rata" propone l'importo della prima rata non coperta, con data di oggi e l'ultimo metodo usato (2 tocchi, come "Segna pagato").
- **CA4** Se il totale del piano cambia (sedute aggiunte o tolte, prezzo modificato), l'app propone di ricalcolare le rate **non ancora pagate**: quelle pagate restano uguali, il resto si divide in parti uguali sulle altre; se sono tutte pagate si aggiunge una rata un mese dopo l'ultima. La proposta si può ritoccare prima di salvare.
- **CA5** Nell'elenco da incassare (RF-REP-04) e nella scheda paziente compaiono le **rate scadute**; *(Should)* il pulsante WhatsApp della rata apre un promemoria di pagamento con un testo modificabile.

### RF-PIA-08 — Chiusura o interruzione del piano
**Priorità:** Must · **Milestone:** M5
- **CA1** "Chiudi piano" lo segna come **concluso**; "Interrompi piano" lo segna come **interrotto** e propone di eliminare le sedute future ancora Programmate, con una conferma che ne indica il numero.
- **CA2** Se resta un importo pagato e non utilizzato da sedute svolte, l'app lo mostra e propone di trasformarlo in **credito** del paziente (RF-PAG-08). Le rate non ancora scadute vengono annullate. ⚠️ A-39
- **CA2b** Le sedute rimaste di un piano chiuso e non ancora coperte tornano **da incassare una per una** ("Segna pagato"); riaprendo il piano, quanto pagato così conta nel piano.
- **CA3** Un piano chiuso o interrotto non viene più proposto per i nuovi appuntamenti, ma si può riaprire.

---

## RF-PAG — Pagamenti

> Modello: il **prezzo della seduta** (importo dovuto) sta sull'appuntamento; il **pagamento** è sempre un incasso avvenuto e viene **ripartito** su una o più sedute. "Da incassare" è un valore calcolato, non uno stato salvato (⚠️ A-04). L'app **registra soltanto** come è stato pagato: incassa la fisioterapista, in contanti o con carta tramite il suo POS. L'app non elabora pagamenti.

### RF-PAG-01 — "Segna pagato" rapido
**Priorità:** Must · **Milestone:** M4
- **CA1** Dal dettaglio di una seduta con residuo > 0, il tocco su "Segna pagato" registra subito un pagamento con importo = residuo di tutta la seduta (tutti i trattamenti), data = oggi e metodo = l'ultimo usato (o "Contanti" la prima volta), seguito da un avviso con "Annulla" e "Modifica" (MS-02: 2 tocchi).
- **CA2** Le voci che appartengono a un piano **anticipato** o **a rate** non si pagano dalla seduta: sono coperte dai pagamenti del piano (RF-PAG-05, RF-PIA-06). Se tutte le voci sono di quel tipo, "Segna pagato" non compare e il dettaglio mostra lo stato del piano.
- **CA3** Un tocco prolungato su "Segna pagato" (o "Modifica" dall'avviso) apre il modulo completo (RF-PAG-02).

### RF-PAG-02 — Registrazione completa di un pagamento
**Priorità:** Must · **Milestone:** M4
Campi: paziente, importo (€), data di incasso (default oggi, anche passata), **metodo**, note facoltative, sedute coperte.
- **CA1** Il metodo si sceglie tra **Contanti**, **Carta (POS)** e **Bonifico** (C-02: carta e bonifico vanno bene entrambi). L'elenco dei metodi è predisposto per aggiungerne altri senza modificare i dati.
- **CA2** Gli importi si inseriscono e si mostrano in formato italiano (`1.234,50 €`) e si salvano in centesimi (RNF-INT-05).
- **CA3** L'importo deve essere maggiore di 0.

### RF-PAG-03 — Pagamento su più sedute
**Priorità:** Must · **Milestone:** M4
- **CA1** Nel modulo vengono proposte tutte le sedute del paziente con residuo > 0, dalla più vecchia; l'importo viene ripartito automaticamente a partire da quella, modificabile seduta per seduta.
- **CA2** La somma delle ripartizioni non può superare l'importo del pagamento, e la quota su una seduta non può superarne il residuo.

### RF-PAG-04 — Pagamento parziale (acconto)
**Priorità:** Must · **Milestone:** M4
- **CA1** Un pagamento inferiore al residuo lascia la seduta "parzialmente pagata" e il residuo viene mostrato.
- **CA2** Una seduta può essere saldata con più pagamenti in date e con metodi diversi.

### RF-PAG-05 — Pagamenti sul piano (anticipo e rate)
**Priorità:** Must · **Milestone:** M5
Dal dettaglio di un piano (o dalla scheda paziente), "Registra anticipo" o "Registra rata" registra un pagamento **legato al piano**: importo (proposto: totale del piano meno quanto già pagato per l'anticipo; importo della prima rata non coperta per le rate), data di incasso e metodo.
- **CA1** I pagamenti del piano coprono **automaticamente** le voci del piano in ordine di data, comprese quelle future già prenotate. La parte non ancora utilizzata resta come **disponibile sul piano** e copre in automatico le sedute che verranno aggiunte o generate in seguito.
- **CA2** Il dettaglio del piano mostra: pagato, già utilizzato da sedute, ancora disponibile, quanto manca al totale e, per le rate, lo stato di ogni rata (RF-PIA-07).
- **CA3** Se una seduta coperta da un pagamento del piano viene eliminata, o il suo prezzo diminuisce, la quota torna **disponibile sul piano**.
- **CA4** Alla chiusura del piano l'importo disponibile si può trasformare in credito del paziente (RF-PIA-08, RF-PAG-08).
- **CA5** Nel calendario le sedute coperte risultano già pagate.
- **CA6** Nei resoconti anticipi e rate contano come incassato nella **data in cui sono stati versati**, non nelle date delle sedute (criterio di cassa).

### RF-PAG-06 — Modifica e annullamento di un pagamento
**Priorità:** Must · **Milestone:** M4
- **CA1** Di un pagamento si possono modificare importo, data, metodo, note e ripartizioni. Per un incasso su un piano le ripartizioni si ricalcolano da sole; l'importo non può scendere sotto la parte già usata come credito altrove.
- **CA2** L'eliminazione chiede conferma; le sedute coperte tornano "da incassare" per la parte corrispondente.

### RF-PAG-07 — Prezzo della seduta modificabile
**Priorità:** Must · **Milestone:** M2 (campo) / M4 (effetti sui pagamenti)
- **CA1** Il prezzo di una singola seduta si modifica direttamente nell'evento del calendario (RF-CAL-05, RF-CAL-08), da 0 € (seduta gratuita) in su, senza modificare il listino (RF-IMP-04).

### RF-PAG-08 — Credito del paziente
**Priorità:** Must · **Milestone:** M4
Un pagamento (o una sua parte) non ripartito e non legato a un piano, la quota di una seduta eliminata, oppure l'importo rimasto alla chiusura di un piano (se l'utente lo sceglie), diventa **credito** del paziente.
- **CA1** La scheda paziente mostra il credito disponibile.
- **CA2** Registrando un nuovo pagamento o segnando pagata una seduta, se c'è credito l'app propone "Usa credito (X €)". L'uso del credito non è un nuovo incasso e quindi non cambia i resoconti.
- **CA3** *(Could)* Un credito può essere segnato come "restituito al paziente", registrando un rimborso con data e metodo.

---

## RF-SCH — Scheda paziente

### RF-SCH-01 — Contenuto della scheda
**Priorità:** Must · **Milestone:** M4 (anagrafica e appuntamenti già in M2; piani in M5; cartella clinica in M6)
- **CA1** Intestazione con nome, telefono (toccandolo si chiama), email, codice fiscale e note amministrative.
- **CA2** Riepilogo: **visite svolte**, **totale versato**, **da incassare** (residui di tutte le sedute in calendario, comprese le **future** già prenotate, D-04b, con il dettaglio "di cui future"), **credito** e importi disponibili sui piani.
- **CA3** **Piani di trattamento** con il loro avanzamento (sedute svolte / totali, pagato / totale, rate scadute, RF-PIA-04).
- **CA3b** Sezione **Cartella clinica** con i documenti del paziente (RF-DOC-04).
- **CA4** Elenchi: prossimi appuntamenti, storico degli appuntamenti (con stato e importi), pagamenti (data, importo, metodo, sedute coperte).
- **CA5** Con 300 appuntamenti di un paziente la scheda si apre in meno di 500 ms.

### RF-SCH-02 — Filtro per periodo
**Priorità:** Should · **Milestone:** M4
- **CA1** Filtro per settimana, mese, **trimestre**, anno o tutto (default: tutto); i totali si ricalcolano sul periodo scelto (coincide con il resoconto del paziente, RF-REP-03).

### RF-SCH-04 — Struttura della scheda (dal mockup)
**Priorità:** Must · **Milestone:** M2 (struttura) / M4–M6 (contenuti)
- **CA1** **Intestazione**: iniziali, nome, telefono, "Paziente dal …", pulsanti **WhatsApp** e **Modifica**; riquadri con *Percorso in corso* (appuntamenti svolti su totali), *Prossima seduta*, *Versato sul percorso* (pagato / totale), *Documenti in cartella*.
- **CA2** **Quattro tab**: *Appuntamenti e pagamenti* (data, prestazione, stato, metodo di pagamento, importo), *Percorsi* (elenco con righe, avanzamento e "Nuovo percorso"), *Cartella clinica* (RF-DOC-04), *Dati anagrafici* (RF-PAZ-01).
- **CA3** Il tab scelto resta selezionato quando si passa da un paziente all'altro.

### RF-SCH-03 — Azioni rapide dalla scheda
**Priorità:** Should · **Milestone:** M4
Nuovo appuntamento, nuovo piano, registra pagamento, anticipo o rata, aggiungi documento (file o fotocamera), WhatsApp, chiama, modifica, archivia.

---

## RF-DOC — Cartella clinica

> **Novità v0.5.** Ogni paziente ha una **cartella clinica** con **allegati** (PDF e immagini) acquisiti da file o fotocamera e classificati per **tipo**. Da questa versione l'app tratta **dati relativi alla salute** (art. 9 GDPR): requisiti di sicurezza e analisi in [03](03-requisiti-non-funzionali.md#rnf-pri--privacy-e-gdpr).
> Nell'MVP la cartella contiene **solo allegati**: niente diario clinico o note cliniche testuali (⚠️ A-40, D-24).

### RF-DOC-01 — Aggiunta di un documento da file
**Priorità:** Must · **Milestone:** M6
- **CA1** Dalla scheda paziente → Cartella clinica, "Aggiungi documento" → "Da file" apre il selettore di sistema (archivio del tablet, Drive, download) e accetta **PDF** e **immagini** (JPEG, PNG, HEIC/HEIF convertite in JPEG). Si possono scegliere più file insieme.
- **CA1b** Più foto scelte insieme diventano un unico documento, più PDF documenti separati; un interruttore permette di cambiare. Il tipo si riconosce dal contenuto del file, non dal nome.
- **CA2** Dimensione massima per file: 25 MB (⚠️ A-41); un file più grande viene rifiutato con un messaggio chiaro.
- **CA3** Dopo l'importazione l'app conserva **solo la copia cifrata** nel proprio spazio privato (RNF-SEC-13). Il file originale nel selettore non viene toccato: l'app ricorda che, se è un documento sensibile, conviene cancellarlo dall'archivio del tablet.

### RF-DOC-02 — Acquisizione da fotocamera
**Priorità:** Must · **Milestone:** M6
- **CA1** "Aggiungi documento" → "Fotocamera" apre la fotocamera **dentro l'app**. La foto **non** viene salvata nella galleria del tablet.
- **CA2** Dopo lo scatto si può ritagliare e ruotare la foto, scattarne un'altra o confermare.
- **CA3** Si possono scattare o caricare **più pagine o foto** di seguito e salvarle come **un unico documento** (es. "RMN – immagini · 12 foto", mockup `PazientiCartella`). *(Should)* Le foto di un referto di più pagine si possono anche unire in un solo PDF.
- **CA4** Le immagini vengono ridimensionate (lato lungo ≤ 2.500 px, JPEG di qualità ≈ 80%) e ripulite dai metadati EXIF, compresa la posizione GPS (RNF-PRI-07).

### RF-DOC-03 — Classificazione del documento
**Priorità:** Must · **Milestone:** M6
Ogni documento ha:
| Campo | Obbligatorio | Note |
|---|---|---|
| **Tipo** | ✔ | **Referto**, **Immagine**, **Prescrizione**, **Consenso** (⚠️ A-42: elenco fisso nell'MVP) |
| **Titolo** | ✔ | Proposto dal nome del file o "Foto del gg/mm/aaaa", modificabile |
| **Data del documento** | ✔ | Data del referto o della prescrizione (default oggi), distinta dalla data di inserimento |
| Piano di trattamento | | Collegamento facoltativo a un piano del paziente |
| Note brevi | | Massimo 500 caratteri |
- **CA1** Il tipo si sceglie con un tocco su quattro pulsanti; titolo e data sono già proposti, quindi il salvataggio richiede al massimo 2 tocchi dopo l'acquisizione.

### RF-DOC-04 — Elenco della cartella
**Priorità:** Must · **Milestone:** M6
- **CA1** La scheda paziente ha una sezione **Cartella clinica** con i documenti in ordine di data del documento (dal più recente), con miniatura, tipo, titolo e data.
- **CA2** Filtri per tipo e per piano di trattamento; ricerca nel titolo.
- **CA3** Il numero di documenti per tipo è visibile in testa alla sezione.
- **CA4** Le miniature sono cifrate come i documenti e vengono decifrate solo in memoria.

### RF-DOC-05 — Visualizzazione
**Priorità:** Must · **Milestone:** M6
- **CA1** Le immagini si aprono **dentro l'app** a schermo intero, con zoom e scorrimento tra i documenti del paziente.
- **CA2** I PDF si aprono **dentro l'app**, con scorrimento delle pagine e zoom (ADR-18).
- **CA3** Il file decifrato esiste solo in memoria, o in un file temporaneo nella cache privata dell'app che viene cancellato alla chiusura del visualizzatore, al blocco dell'app e all'avvio (RNF-SEC-14).
- **CA4** Le schermate della cartella clinica **impediscono gli screenshot** e nascondono il contenuto nell'anteprima delle app recenti (RNF-SEC-06). ⚠️ A-43: gli screenshot dell'agenda restano consentiti (D-15).

### RF-DOC-06 — Modifica ed eliminazione
**Priorità:** Must · **Milestone:** M6
- **CA1** Tipo, titolo, data, piano e note sono modificabili.
- **CA2** L'eliminazione chiede conferma e cancella il file cifrato e la miniatura. *(Should)* Per 30 giorni il documento resta nel "Cestino" della cartella, da cui si può recuperare; poi viene cancellato definitivamente. ⚠️ A-44
- **CA3** I documenti di un paziente archiviato restano nella sua cartella e nei backup.

### RF-DOC-07 — Condivisione di un documento
**Priorità:** Should · **Milestone:** M6
- **CA1** "Condividi" (es. per inviare un referto al medico) decifra il documento in un file temporaneo e apre il menu di condivisione di sistema, dopo un avviso esplicito: *"Il documento uscirà dall'app non cifrato"*.
- **CA2** Il file temporaneo viene cancellato al termine della condivisione o al successivo avvio.

### RF-DOC-08 — Esportazione della cartella del paziente
**Priorità:** Should · **Milestone:** M8
- **CA1** Dalla scheda paziente, "Esporta cartella" crea un archivio ZIP con i documenti in chiaro (nominati per data, tipo e titolo) e un indice in PDF, per rispondere a una richiesta del paziente (diritto di accesso e portabilità, art. 15 e 20 GDPR). L'app avvisa che il file non è cifrato.

### RF-DOC-09 — Registro degli accessi
**Priorità:** Could · **Milestone:** M8
- **CA1** L'app registra localmente quando un documento viene aggiunto, aperto, condiviso, esportato o eliminato (data, ora, documento, azione), e il registro è consultabile dalla cartella del paziente. Il registro è incluso nel backup.

---

## RF-REP — Resoconti, report ed export

> **Visite** = sedute in stato Svolto. Gli importi **incassati** seguono la **data di incasso** (criterio di cassa). L'uso di un anticipo o di un credito non è un nuovo incasso. Regole in [04-modello-dati.md](04-modello-dati.md#5-regole-di-business).
> Le viste richieste sono il **resoconto settimanale**, **mensile**, **trimestrale** (v0.5) e il **resoconto del paziente**.
> **Trimestri** dell'anno solare: **T1** gennaio–marzo, **T2** aprile–giugno, **T3** luglio–settembre, **T4** ottobre–dicembre (confini locali Europe/Rome).
> **Selettore del periodo** comune a tutti i resoconti e alla scheda paziente: Settimana · Mese · **Trimestre** · Anno, con frecce avanti/indietro e "periodo corrente".

### RF-REP-01 — Resoconto settimanale
**Priorità:** Must · **Milestone:** M7
- **CA1** Selezione della settimana (da lunedì a domenica, con frecce e "questa settimana").
- **CA2** In alto: **numero di visite svolte**, **totale incassato** nella settimana, totale **da incassare** delle sedute della settimana (svolte e prenotate), numero di pazienti visti.
- **CA3** Tabella **per paziente**: visite svolte, totale incassato e da incassare nella settimana, ordinabile.
- **CA4** Confronto con la settimana precedente (visite ed euro, differenza e percentuale).
- **CA5** Ripartizione dell'incassato tra **contanti** e **carta**.

### RF-REP-02 — Resoconto mensile
**Priorità:** Must · **Milestone:** M7
- **CA1** Selezione del mese; gli stessi indicatori di RF-REP-01 calcolati sul mese: visite, **totale accumulato nel mese**, da incassare, pazienti visti, contanti e carta.
- **CA2** Tabella **per singolo paziente**: visite, totale incassato e media per visita; in fondo, la **media per paziente**.
- **CA3** Grafico dell'andamento per settimana dentro il mese.
- **CA4** Confronto con il mese precedente e con lo stesso mese dell'anno precedente.

### RF-REP-03 — Resoconto del paziente
**Priorità:** Must · **Milestone:** M4 (base) / M7 (periodi)
- **CA1** Nella scheda paziente (RF-SCH-01) e dai resoconti si apre il resoconto di un paziente per periodo (settimana, mese, trimestre, anno, tutto): visite svolte, totale versato, da incassare, credito e importi disponibili sui piani, piani con il loro avanzamento.

### RF-REP-04 — Elenco da incassare
**Priorità:** Must · **Milestone:** M4 (base) / M7
- **CA1** Elenco delle sedute con residuo > 0, sia **svolte** sia **prenotate in calendario** (D-04b), raggruppate per paziente e divise in "Già svolte" (con i giorni trascorsi) e "Future". Per i piani **anticipati** e **a rate** compare una riga per piano (totale − pagato), con in evidenza le **rate scadute** (RF-PIA-07), invece delle singole sedute.
- **CA1b** Filtro per periodo (mese, trimestre, anno) sulla data della seduta, della scadenza della rata o, per i piani anticipati, dell'inizio del piano.
- **CA2** Il totale complessivo da incassare è sempre visibile in cima, con il dettaglio già svolte / future.
- **CA3** Da ogni riga si può registrare il pagamento o aprire WhatsApp.

### RF-REP-10 — Resoconto trimestrale
**Priorità:** Must · **Milestone:** M7
- **CA1** Selezione del trimestre (**T1–T4** e anno, con frecce e "trimestre corrente"); gli stessi indicatori del resoconto mensile (RF-REP-02): visite, **totale incassato nel trimestre**, da incassare, pazienti visti, contanti e carta.
- **CA2** Tabella **per singolo paziente**: visite, totale incassato e media per visita; in fondo, la media per paziente.
- **CA3** Ripartizione **per mese** dentro il trimestre (tre colonne o tre barre).
- **CA4** Confronto con il trimestre precedente e con lo stesso trimestre dell'anno precedente.

### RF-REP-11 — Report incassi: indicatori, grafico e filtro per paziente (dal mockup)
**Priorità:** Must · **Milestone:** M7
- **CA1** Selettore del periodo **Settimana / Mese / Trimestre / Anno** (la settimana resta obbligatoria, C-06) e filtro **Paziente** (tutti o uno), con "Azzera filtri".
- **CA2** **Indicatori** del periodo: incassato (riquadro principale), media mensile (anno e trimestre) o sedute pagate (mese), media per paziente con il numero di pazienti, **da incassare**. Con un paziente selezionato: versato, sedute pagate, media per seduta, da incassare.
- **CA3** **Grafico mese per mese** dell'anno; toccando un mese il report passa a quel mese; i mesi del trimestre selezionato sono evidenziati.
- **CA4** **Come hanno pagato**: ripartizione dell'incassato per metodo, in percentuale e in euro.
- **CA5** Tabella laterale: **classifica per paziente** (sedute, importo; un tocco filtra su quel paziente) oppure, con un paziente selezionato, il **dettaglio** dei suoi pagamenti (per mese o per data, con prestazione e metodo).

### RF-REP-05 — Resoconto annuale
**Priorità:** Should · **Milestone:** M7
- **CA1** I 12 mesi dell'anno con visite e incassato; totale annuo; per paziente: visite, totale e media; confronto con l'anno precedente.

### RF-REP-06 — Esportazione degli incassi (Excel, CSV, PDF)
**Priorità:** Must · **Milestone:** M7
Finestra **Esporta incassi** (mockup `ReportEsporta`). Al commercialista servono i **pagamenti** del periodo con nome del paziente e importo (D-10); dalla v0.7 il periodo può essere **mese, trimestre o anno** e il formato **Excel, CSV o PDF** (C-03).
- **CA1** **Periodo**: *Un mese* (elenco dei mesi), *Un trimestre* (T1–T4) o *Anno intero*; di default quello selezionato nel report.
- **CA2** *(Should, ⚠️ A-52)* **Pazienti**: *Tutti i pazienti* (default) oppure *Un solo paziente*, come nel mockup.
- **CA3** **Formato**: **Excel (`.xlsx`)**, **CSV** o **PDF**. Contenuto uguale nei tre formati: una riga per ogni pagamento incassato nel periodo (per data di incasso, compresi anticipi e rate dei percorsi) con le colonne **Paziente** (cognome e nome) e **Importo** (€), e il **totale** in fondo. ⚠️ A-45: per trimestre e anno, i **subtotali per mese** prima del totale (D-29).
- **CA4** Excel: importi come celle numeriche in euro. CSV: UTF-8 con BOM, separatore `;` e virgola decimale (compatibile con Excel in italiano). PDF: una tabella impaginata A4 con intestazione (nome dello studio, periodo, data di creazione) e numeri di pagina.
- **CA5** Prima di esportare la finestra mostra un **riepilogo** (periodo, pazienti, numero di pagamenti, totale) e il **nome del file**: `incassi_<periodo>[_<paziente>].<formato>`, es. `incassi_novembre-2026.xlsx`, `incassi_t4-2026.pdf`, `incassi_2026.csv`.
- **CA6** A esportazione finita compare "File pronto" con **Condividi** (menu di sistema: email, WhatsApp, Drive). Prima della condivisione l'app avvisa che il file non è cifrato.
- **CA7** L'export **non** contiene mai dati della cartella clinica né il nome dei percorsi.
- **Aggiornamento (22/12/2026, richiesta dell'utente):** l'Excel ha tre fogli. **Riepilogo**: totale incassato, numero di pagamenti, pazienti e prestazioni; tabelle accorpate per paziente (un paziente compare una volta sola), per settimana (mese) o per mese (trimestre e anno) e per metodo; tre grafici nativi (barre per paziente, colonne per periodo, torta per metodo). **Incassi**: una riga per prestazione pagata con data di incasso, paziente, prestazione, data e ora della seduta, metodo e importo (date e ore come valori Excel, con filtro e totale delle righe visibili); la parte non ripartita di un pagamento è una riga «Anticipo». **Per paziente**: le righe raggruppate (richiudibili) sotto il totale di ogni paziente. Il CSV ha le stesse colonne del foglio Incassi; il PDF ha il riepilogo per paziente e poi il dettaglio con data e ora. Il nome del trattamento compare come «Prestazione»; il nome del percorso no (CA7).
- **Nota tecnica (22/12/2026):** Excel e PDF si generano dentro l'app, senza moduli nativi né rete (Excel come Office Open XML compresso con `fflate`, PDF A4 con il carattere standard Helvetica); i rimborsi, quando ci saranno, contano in negativo.

### RF-REP-07 — Export CSV
**Priorità:** — · **Milestone:** —
Assorbito da RF-REP-06 (formato CSV, C-03).

### RF-REP-08 — Fatturato di competenza
**Priorità:** Could · **Milestone:** M8
Totale dei prezzi delle sedute del periodo (per data della seduta), confrontato con l'incassato.

### RF-REP-09 — Statistiche di presenza
**Priorità:** Won't · **Milestone:** —
Non misurabili: disdette e assenze si eliminano dal calendario (D-20).

---

## RF-PRO — Promemoria WhatsApp

### RF-PRO-01 — Apertura di WhatsApp con messaggio precompilato
**Priorità:** Must · **Milestone:** M5
- **CA1** Dal dettaglio dell'appuntamento, il pulsante "WhatsApp" apre la chat del paziente con un testo precompilato. Testo di default (D-09b): *"Buongiorno {nome}, le ricordo l'appuntamento di {giorno} {data} alle {ora}. Se non riesce a venire mi avvisi, grazie! A presto."* Esempio: *"Buongiorno Mario, le ricordo l'appuntamento di martedì 25 novembre alle 10:30. …"*. Data e ora sono in italiano (⚠️ A-08: link `wa.me`).
- **CA2** L'app **non** invia nulla da sola: l'utente preme "Invia" in WhatsApp.
- **CA3** Se WhatsApp non è installato, il link si apre nel browser; se fallisce anche quello, l'app propone di copiare il testo.

### RF-PRO-02 — Numero mancante
**Priorità:** Must · **Milestone:** M5
- **CA1** Se il paziente non ha un telefono, il pulsante è disattivato e indica "Aggiungi un numero" (con un collegamento alla modifica del paziente).

### RF-PRO-03 — Promemoria del giorno prima
**Priorità:** Must · **Milestone:** M5
I pazienti hanno numeri reali: la fisioterapista invia il promemoria il giorno prima della seduta.
- **CA1** La schermata "Promemoria di domani" elenca gli appuntamenti programmati del giorno successivo, ciascuno con il pulsante WhatsApp, e permette di passare da un paziente al successivo con un tocco.
- **CA2** Dopo il tocco, l'appuntamento viene segnato come "promemoria aperto" (spunta), così si vede a chi manca ancora. L'app non può sapere se il messaggio è stato davvero inviato.
- **CA3** Dal venerdì (o dall'ultimo giorno mostrato nel calendario) la schermata propone anche il giorno successivo mostrato (es. lunedì).

### RF-PRO-04 — Notifica locale "invia i promemoria"
**Priorità:** Should · **Milestone:** M5
- **CA1** Ogni giorno a un orario configurabile (default 18:00), se domani ci sono appuntamenti, l'app mostra **alla fisioterapista** una notifica locale ("Domani hai 6 appuntamenti: invia i promemoria") che apre la schermata di RF-PRO-03. Non parte nessun invio ai pazienti.

---

## RF-BAK — Backup e ripristino

> **Decisione:** destinazione principale **Google Drive**, con backup **automatico** settimanale o mensile. L'app comunica direttamente con Google Drive: non c'è un server nostro (ADR-11). Requisiti di sicurezza in [03](03-requisiti-non-funzionali.md#rnf-bak--backup-e-ripristino), decisione tecnica in [06, ADR-06 e ADR-11](06-decisioni-tecniche.md).

### RF-BAK-01 — Collegamento a Google Drive
**Priorità:** Must · **Milestone:** M3
- **CA1** Da Impostazioni → Backup, "Collega Google Drive" avvia l'accesso con un account Google e chiede **solo** il permesso di gestire i file creati dall'app (non l'accesso a tutto il Drive).
- **CA2** I backup vengono salvati in una cartella **"Kinesis Backup"** visibile nel Drive dell'utente.
- **CA3** Si può scollegare l'account: i backup già presenti su Drive restano dove sono.
- **CA4** Se l'autorizzazione scade o viene revocata, l'app mostra "Ricollega Google Drive" (RF-BAK-05).

### RF-BAK-02 — Salvataggio del backup su Google Drive
**Priorità:** Must · **Milestone:** M3
> **v0.10 (C-12):** il backup su Drive **non è automatico**: lo salva l'utente con "Salva su Google Drive" (RF-BAK-03 CA1). I vecchi CA1 (backup periodico dopo lo sblocco) e CA2 (riprova senza rete) passano a **Won't**; a ricordare il backup resta l'avviso di RF-BAK-05.
- **CA2** Senza rete o con l'autorizzazione Google scaduta, il salvataggio fallisce con un messaggio chiaro ("Nessuna connessione", "Ricollega Google Drive") e non lascia file parziali.
- **CA3** Il file è cifrato con il codice di accesso (RNF-BAK-02) e ha un nome del tipo `kinesis-backup-AAAA-MM-GG-HHmm.kbak`.
- **CA3b** Il backup comprende **tutti i documenti della cartella clinica** (RF-DOC), già cifrati. Su Drive i documenti si caricano **una sola volta** (backup incrementale, ADR-17): un backup successivo carica solo i documenti nuovi, quindi resta veloce anche con molti allegati.
- **CA4** Dopo il caricamento l'app verifica che il file su Drive sia integro (confrontando il checksum) prima di registrare il backup come riuscito.
- **CA5** Su Drive si conservano le ultime K copie (default 10); le più vecchie vengono cancellate automaticamente, ma solo dopo un nuovo backup riuscito. Un documento su Drive si cancella solo quando non è più presente in nessuna delle copie conservate.
- **CA6** Prima del caricamento l'app controlla lo spazio libero su Drive; se non basta, avvisa e non cancella nulla.

### RF-BAK-03 — Backup manuale
**Priorità:** Must · **Milestone:** M3
- **CA1** **"Salva su Google Drive"** crea e carica subito un backup su Drive (solo con l'account collegato, RF-BAK-01), mostrando l'avanzamento; al termine conferma data e dimensione.
- **CA2** **"Scarica backup"** (D-43) crea un **unico file cifrato** `kinesis-backup-AAAA-MM-GG.kbak` con dati e documenti e lo consegna al sistema: su Android si salva in Download, in una cartella, su una chiavetta USB o su Drive; su iOS in File o iCloud Drive; si può anche inviare per email. Funziona senza Google Drive collegato.
- **CA3** Prima del download l'app mostra la dimensione stimata e ricorda che il file si apre solo con il **codice di accesso attuale**.

### RF-BAK-04 — Ripristino completo
**Priorità:** Must · **Milestone:** M3
- **CA1** Si può ripristinare al primo avvio (nuovo dispositivo o reinstallazione), dalle impostazioni o dopo una reimpostazione (RF-ACC-05 CA3), **da Google Drive** scegliendo dall'**elenco dei backup** salvati dall'app (data e dimensione, il più recente in cima; confermato C-13) oppure **importando un file** `.kbak` scaricato (RF-BAK-03 CA2), anche creato su un **altro dispositivo** (confermato D-48: si importa nell'app il backup di un altro dispositivo; un solo profilo per installazione).
- **CA2** Va inserito il **codice di accesso valido al momento del backup**. Con un codice errato il ripristino fallisce senza modificare nulla.
- **CA3** Prima di sostituire i dati, l'app mostra un riepilogo (data del backup, numero di pazienti, appuntamenti, pagamenti e documenti, dimensione da scaricare) e chiede conferma. Dalle impostazioni crea prima un backup di sicurezza dei dati attuali.
- **CA4** Il ripristino è atomico: se fallisce a metà (anche durante il download dei documenti), i dati precedenti restano intatti. Ogni documento scaricato viene verificato con il suo checksum.
- **CA5** Un backup di una versione precedente dell'app si ripristina correttamente (applicando le migrazioni). Uno di una versione **più recente** viene rifiutato, con l'invito ad aggiornare l'app.
- **CA6** Dopo un ripristino al primo avvio, il codice di accesso diventa quello del backup e l'app propone di ricollegare Drive e riattivare la biometria.

### RF-BAK-05 — Avviso di backup scaduto
**Priorità:** Must · **Milestone:** M3
- **CA1** Se l'ultimo backup salvato fuori dal tablet (Drive o file) ha più di **7 giorni**, oppure non è mai stato fatto, la Home mostra un avviso non bloccante con il pulsante per salvarlo (giallo fino a 14 giorni, rosso oltre). Poiché il backup non è automatico (C-12), è questo avviso a ricordarlo.
- **CA2** Se Drive è scollegato o l'autorizzazione è scaduta, l'avviso lo dice esplicitamente ("Ricollega Google Drive").
- **CA3** Un indicatore nelle impostazioni (verde, giallo o rosso) mostra lo stato del backup.

---

## Tabella di tracciabilità (richiesta originale e risposte → requisiti)

| Richiesta | Requisiti |
|---|---|
| 1. Anagrafica pazienti: creazione, modifica, archiviazione, ricerca | RF-PAZ-01…07 |
| 2. Viste giorno, settimana e mese per tablet | RF-CAL-01…04 |
| 2. Tocco sul calendario → appuntamento con paziente e durata, paziente al volo | RF-CAL-05, RF-PAZ-05 |
| 2. Orari di lavoro e giorni non lavorativi → **non gestiti** (D-01) | RF-IMP-01 (solo visualizzazione), RF-IMP-03 (Could), RF-CAL-07 (Won't) |
| 2. Sovrapposizioni → **ammesse** (D-03) | RF-CAL-06 |
| 2. Spostamento, modifica, drag & drop | RF-CAL-08…10 |
| 2. Stati (Programmato, Svolto; disdetta e assenza = eliminazione) e colori | RF-CAL-11, RF-CAL-12, RF-CAL-15 |
| 2. ~~Cicli di sedute~~ → **Piani di trattamento** (v0.5): righe con prestazione, sedute e prezzo concordato, frequenza settimanale, generazione degli appuntamenti, avanzamento | RF-PIA-01…08, RF-CAL-17 |
| 3. Pagamento a seduta, anticipato o a rate (v0.5) | RF-PAG-01…05, RF-PIA-06, RF-PIA-07 |
| 3. Listino compilato dalla fisioterapista, prezzo modificabile nell'evento, metodo contanti/carta | RF-IMP-04, RF-PAG-02, RF-PAG-07, A-04 |
| 4. Scheda / resoconto paziente | RF-SCH-01…03, RF-REP-03 |
| 5. Resoconto settimanale e mensile (visite, totale, per paziente), da incassare comprese le sedute future | RF-REP-01, RF-REP-02, RF-REP-04, RF-REP-05 |
| 5. Export degli incassi in **Excel, CSV o PDF**, per **mese, trimestre o anno** (C-03) | RF-REP-06 |
| 5. Periodo trimestrale T1–T4 in filtri, resoconti ed export (v0.5) | RF-REP-10, RF-REP-03, RF-REP-04, RF-REP-06, RF-SCH-02 |
| **Cartella clinica**: allegati PDF e immagini da file o fotocamera, tipizzati, cifrati, inclusi nel backup (v0.5) | RF-DOC-01…09, RF-BAK-02 CA3b, RNF-SEC-13/14, RNF-PRI |
| 6. Promemoria WhatsApp il giorno prima | RF-PRO-01…04, RF-IMP-05 |
| RNF Sicurezza: PIN, password, biometria, blocco; screenshot consentiti | RF-ACC-01…04, RF-IMP-06, RNF-SEC |
| RNF Backup: Google Drive ~~automatico settimanale o mensile~~ → **salvataggio manuale** su Drive con account collegato e ripristino dall'elenco (C-12, C-13) | RF-BAK-01…05, RF-IMP-08, RNF-BAK |
| **Mockup v0.6**: Home, scheda a 4 tab, elenco con filtri, anagrafica estesa, prestazioni con tipo, documenti multi-immagine, report con grafico e filtro paziente | RF-HOM-01, RF-SCH-04, RF-PAZ-08, RF-PAZ-01, RF-IMP-04, RF-DOC-02, RF-REP-11 — scostamenti in [10](10-revisione-mockup.md) |
| **Decisioni v0.7** sugli scostamenti: disdette eliminate (C-01), bonifico ammesso (C-02), export Excel/CSV/PDF (C-03), nessun orario (C-04), app per singoli professionisti (C-05), settimana obbligatoria (C-06), N rate (C-07), Home (C-09), prezzo concordato (C-10) | RF-CAL-15, RF-PAG-02, RF-REP-06, RF-IMP-09, RF-REP-01, RF-PIA-07, RF-HOM-01, RF-IMP-04 |
| **Decisioni v0.9**: nuovo codice con lo sblocco del tablet (niente codice di recupero), backup scaricabile e importabile da un altro dispositivo; vendita solo su Google Play | RF-ACC-05, RF-ACC-06 (Won't), RF-BAK-03, RF-BAK-04, RF-IMP-10, RNF-DIS |
