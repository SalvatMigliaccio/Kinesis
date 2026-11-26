# 02 — Requisiti funzionali

> Stato: bozza v0.4 — 26/11/2026 (aggiornata con le risposte su D-01…D-22 e T-07)
> Priorità **MoSCoW** riferita all'MVP: **Must** (senza questo l'MVP non si rilascia), **Should** (importante, rinviabile di una milestone), **Could** (se avanza tempo), **Won't** (escluso dall'MVP).
> Criteri di accettazione nel formato *Dato / Quando / Allora*. Milestone: vedi [08-roadmap.md](08-roadmap.md).
> Le assunzioni (⚠️ A-xx) sono elencate in [07-rischi-e-domande-aperte.md](07-rischi-e-domande-aperte.md).

## Indice delle aree

| Prefisso | Area |
|---|---|
| RF-ACC | Accesso e blocco |
| RF-IMP | Impostazioni (visualizzazione, listino trattamenti, sicurezza, backup) |
| RF-PAZ | Anagrafica pazienti |
| RF-CAL | Calendario e appuntamenti |
| RF-CIC | Cicli di sedute |
| RF-PAG | Pagamenti |
| RF-SCH | Scheda paziente |
| RF-REP | Resoconti (settimana, mese, paziente) ed export Excel |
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

### RF-IMP-03 — Giorni di chiusura (solo promemoria visivo)
**Priorità:** Could · **Milestone:** M7
- **CA1** Si possono segnare giorni o periodi di chiusura (es. "Ferie") che il calendario mostra in grigio. Non impediscono di creare appuntamenti.

### RF-IMP-04 — Pagina Trattamenti (listino)
**Priorità:** Must · **Milestone:** M1
La fisioterapista compila lei stessa una pagina con tutti i trattamenti che offre. Per ciascuno indica: **nome**, **prezzo** (€), durata abituale (proposta alla creazione dell'appuntamento) e **colore** (da una palette accessibile). Un trattamento può essere attivo o archiviato.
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

### RF-IMP-08 — Impostazioni del backup su Google Drive
**Priorità:** Must · **Milestone:** M3
Account Google collegato (con la possibilità di scollegarlo), **frequenza** del backup automatico (settimanale, il default, oppure mensile), numero di copie da conservare su Drive (default 10), pulsante "Esegui backup ora", data ed esito dell'ultimo backup. Vedi RF-BAK.

---

## RF-PAZ — Anagrafica pazienti

### RF-PAZ-01 — Creazione paziente
**Priorità:** Must · **Milestone:** M1
Campi: **nome\***, **cognome\***, telefono, email, codice fiscale, note amministrative (testo libero). \* = obbligatorio.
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
- **trattamento** (preselezionato sull'ultimo usato per quel paziente); con "+ Aggiungi trattamento" si possono inserire **più trattamenti nella stessa seduta** (es. due cicli diversi, RF-CAL-17), ognuno con il suo prezzo e il suo ciclo;
- **durata**, con scelte rapide (30, 45, 60, 90 minuti) e un valore libero; la durata proposta è quella abituale del trattamento;
- data e ora d'inizio (dal punto toccato, modificabili);
- **prezzo** di ogni trattamento, precompilato dal listino e **modificabile direttamente qui** (D-04); il prezzo della seduta è la somma;
- **ciclo** di ogni trattamento, proposto se il paziente ne ha uno attivo (RF-CIC-02);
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
- **CA1** Toccando un appuntamento si apre il dettaglio; "Modifica" permette di cambiare paziente, trattamenti (aggiungere o togliere righe), data, ora, durata, prezzi, cicli e note.
- **CA2** Cambiare il trattamento **chiede** se aggiornare anche il prezzo e la durata (non li cambia in silenzio).
- **CA3** Se la seduta è già stata pagata (tutta o in parte) e il nuovo prezzo è inferiore a quanto pagato, la differenza torna all'anticipo del ciclo o al credito del paziente (RF-PAG-05, RF-PAG-08), dopo conferma.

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
**Priorità:** Must · **Milestone:** M2 (pagamenti in M4, ciclo e WhatsApp in M5)
Il pannello di dettaglio mostra: paziente (link alla scheda), orario, stato, trattamenti con il loro prezzo e ciclo ("Seduta 4 di 10"), totale, pagato e residuo. Azioni: **Svolto**, **Segna pagato**, **WhatsApp**, **Modifica** ed **Elimina** (anche per disdette e assenze).

### RF-CAL-14 — Segna svolti in blocco
**Priorità:** Should · **Milestone:** M2
- **CA1** Nella vista giorno, l'azione "Segna svolti gli appuntamenti passati" porta a Svolto tutti gli appuntamenti Programmati già terminati in quella giornata, dopo una conferma che ne riporta il numero.

### RF-CAL-15 — Eliminazione di un appuntamento (disdette e assenze)
**Priorità:** Must · **Milestone:** M2
Una seduta disdetta, saltata dal paziente o inserita per errore si elimina dal calendario (D-05, D-20).
- **CA1** L'eliminazione chiede conferma e offre "Annulla" per 5 secondi.
- **CA2** Se la seduta ha già dei pagamenti, l'app lo segnala; le quote tornano all'anticipo del ciclo o al credito del paziente, così nessun incasso va perso.
- **CA3** Il ciclo si aggiorna (una seduta in meno, una da prenotare in più) e, se la seduta era già segnata come svolta, i resoconti contano **una visita in meno**.

### RF-CAL-16 — Indicatore dell'ora corrente
**Priorità:** Could · **Milestone:** M7
Una linea orizzontale indica l'ora attuale nelle viste giorno e settimana.

### RF-CAL-17 — Più trattamenti nella stessa seduta
**Priorità:** Must · **Milestone:** M2 (righe e prezzi) / M5 (cicli)
Un appuntamento può contenere **due o più trattamenti** (es. il paziente segue due cicli e li fa nella stessa seduta, D-19).
- **CA1** Ogni trattamento della seduta ha il suo prezzo (dal listino, modificabile) e, se c'è, il suo ciclo. Il prezzo della seduta è la somma.
- **CA2** Nel calendario il blocco ha il colore del primo trattamento e l'indicatore "2×"; il dettaglio li elenca tutti.
- **CA3** Nei cicli la seduta conta una volta **in ciascun ciclo** coinvolto; nei resoconti conta come **una sola visita** (confermato D-21).
- **CA4** L'anticipo di un ciclo copre solo il trattamento di quel ciclo; "Segna pagato" copre tutta la seduta.

---

## RF-CIC — Cicli di sedute

> Il **ciclo** è il piano di sedute di un paziente: dice **quante sedute deve fare in tutto** e conta quante ne sono già prenotate e svolte. **Non organizza gli orari** (D-16): gli appuntamenti li mette la fisioterapista nel calendario e li associa al ciclo. Il numero di sedute si può **sempre aumentare**. Al ciclo è legato anche il **pagamento anticipato** (RF-PAG-05).

### RF-CIC-01 — Creazione di un ciclo
**Priorità:** Must · **Milestone:** M5
Dati richiesti: paziente, trattamento (proposto per le sedute del ciclo), **numero di sedute previste N** e data di inizio (default oggi); note facoltative. Il ciclo **non ha un prezzo proprio**: ogni seduta ha il suo prezzo (RF-PAG-07). Il totale previsto del ciclo è la somma dei prezzi delle sedute associate, più il prezzo del trattamento moltiplicato per le sedute non ancora prenotate.
- **CA1** Un ciclo si crea dalla scheda paziente oppure dal pannello del nuovo appuntamento ("Nuovo ciclo per questo paziente"). In quest'ultimo caso l'appuntamento diventa la seduta 1.
- **CA2** Un paziente può avere più cicli, anche **contemporaneamente** (es. due trattamenti diversi), e i due cicli possono **condividere la stessa seduta**: un appuntamento con due trattamenti conta una seduta in ciascun ciclo (RF-CAL-17). Confermato (D-19).

### RF-CIC-02 — Associazione degli appuntamenti al ciclo
**Priorità:** Must · **Milestone:** M5
- **CA1** Creando un appuntamento per un paziente con cicli attivi, per ogni trattamento viene **proposto già selezionato** il ciclo attivo dello stesso trattamento. Se il paziente ha due cicli attivi, il pannello propone con un tocco di inserirli entrambi nella seduta. Si può deselezionare con un tocco.
- **CA2** Un appuntamento esistente può essere associato a un ciclo, spostato su un altro o tolto dal ciclo.
- **CA3** Il numero della seduta (es. "Seduta 4 di 10") viene calcolato in base all'ordine di data tra le sedute del ciclo. Le sedute eliminate dal calendario non contano (D-20).

### RF-CIC-03 — Avanzamento del ciclo
**Priorità:** Must · **Milestone:** M5
Per ogni ciclo l'app mostra:
| Valore | Significato |
|---|---|
| **Previste** | N |
| **Svolte** | Sedute del ciclo in stato Svolto |
| **Prenotate** | Sedute del ciclo in stato Programmato |
| **Da prenotare** | N − svolte − prenotate (minimo 0) |
| **Rimanenti** | N − svolte |
- **CA1** L'avanzamento è visibile nella scheda paziente, nel dettaglio dell'appuntamento ("Seduta 4 di 10 · 3 da prenotare") e, se c'è spazio, nel blocco del calendario.
- **CA2** Quando svolte + prenotate = N compare l'indicazione "Ciclo tutto prenotato"; quando svolte = N compare "Ciclo completato", con la proposta di chiuderlo.
- **CA3** Se si associa una seduta oltre N, l'app chiede: "Aumentare il ciclo a N+1 sedute?" (RF-CIC-04).
- **CA4** La scheda paziente segnala i cicli attivi con sedute ancora **da prenotare**, così la fisioterapista sa chi deve ancora fissare appuntamenti.

### RF-CIC-04 — Aumento (o riduzione) del numero di sedute
**Priorità:** Must · **Milestone:** M5
- **CA1** È **sempre** possibile aumentare N di 1, 2 o n sedute, anche su un ciclo completato (che torna attivo).
- **CA2** Si può ridurre N, ma non sotto il numero di sedute già svolte e prenotate.
- **CA3** *(Should)* Ogni modifica di N viene registrata con data, valore precedente e nuovo valore, e lo storico è visibile nel dettaglio del ciclo.

### RF-CIC-05 — Chiusura o interruzione del ciclo
**Priorità:** Must · **Milestone:** M5
- **CA1** "Chiudi ciclo" lo segna come **concluso**; "Interrompi ciclo" lo segna come **interrotto** e propone di eliminare dal calendario le sedute future ancora Programmate (con una conferma che ne riporta il numero).
- **CA2** Se resta un anticipo non utilizzato (RF-PAG-05), alla chiusura diventa **credito** del paziente (RF-PAG-08), con un avviso.
- **CA3** Un ciclo chiuso o interrotto non viene più proposto per i nuovi appuntamenti, ma si può riaprire.

### RF-CIC-06 — Prenotazione ricorrente (aiuto facoltativo)
**Priorità:** Could · **Milestone:** M7
- **CA1** Dal ciclo, "Prenota le prossime sedute" crea k appuntamenti con una regola semplice (es. lunedì e giovedì alle 18:00 dal 1/12), mostrandone prima un'anteprima. Gli altri appuntamenti già presenti negli stessi orari sono indicati a titolo informativo, senza bloccare (RF-CAL-06).

---

## RF-PAG — Pagamenti

> Modello: il **prezzo della seduta** (importo dovuto) sta sull'appuntamento; il **pagamento** è sempre un incasso avvenuto e viene **ripartito** su una o più sedute. "Da incassare" è un valore calcolato, non uno stato salvato (⚠️ A-04). L'app **registra soltanto** come è stato pagato: incassa la fisioterapista, in contanti o con carta tramite il suo POS. L'app non elabora pagamenti.

### RF-PAG-01 — "Segna pagato" rapido
**Priorità:** Must · **Milestone:** M4
- **CA1** Dal dettaglio di una seduta con residuo > 0, il tocco su "Segna pagato" registra subito un pagamento con importo = residuo di tutta la seduta (tutti i trattamenti), data = oggi e metodo = l'ultimo usato (o "Contanti" la prima volta), seguito da un avviso con "Annulla" e "Modifica" (MS-02: 2 tocchi).
- **CA2** Se la seduta appartiene a un ciclo con anticipo disponibile, la seduta risulta già coperta automaticamente (RF-PAG-05) e "Segna pagato" non serve.
- **CA3** Un tocco prolungato su "Segna pagato" (o "Modifica" dall'avviso) apre il modulo completo (RF-PAG-02).

### RF-PAG-02 — Registrazione completa di un pagamento
**Priorità:** Must · **Milestone:** M4
Campi: paziente, importo (€), data di incasso (default oggi, anche passata), **metodo**, note facoltative, sedute coperte.
- **CA1** Il metodo si sceglie tra **Contanti** e **Carta** (D-06). ⚠️ A-22: l'elenco dei metodi è predisposto per aggiungerne altri in futuro senza modificare i dati.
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

### RF-PAG-05 — Pagamento anticipato del ciclo
**Priorità:** Must · **Milestone:** M5
Dal dettaglio di un ciclo (o dalla scheda paziente), "Registra anticipo" registra un pagamento **legato al ciclo**: importo (proposto = totale previsto del ciclo meno quanto già pagato, modificabile), data di incasso e metodo.
- **CA1** L'anticipo copre **automaticamente** le sedute del ciclo in ordine di data, comprese quelle future già prenotate. La parte non ancora utilizzata resta come **anticipo disponibile del ciclo** e copre in automatico le sedute che verranno associate in seguito, anche se il ciclo viene aumentato (RF-CIC-04).
- **CA2** Il dettaglio del ciclo mostra: anticipo versato, già utilizzato, ancora disponibile e quanto manca per coprire tutte le sedute previste.
- **CA3** Se una seduta coperta dall'anticipo viene eliminata, o il suo prezzo diminuisce, la quota torna all'**anticipo del ciclo**. L'anticipo copre solo i trattamenti di quel ciclo, anche in una seduta che ne contiene altri.
- **CA4** Alla chiusura del ciclo l'anticipo rimasto diventa credito del paziente (RF-CIC-05, RF-PAG-08).
- **CA5** Nel calendario le sedute coperte dall'anticipo risultano già pagate.
- **CA6** Nei resoconti l'anticipo conta come incassato nella **data in cui è stato versato**, non nelle date delle sedute (criterio di cassa).

### RF-PAG-06 — Modifica e annullamento di un pagamento
**Priorità:** Must · **Milestone:** M4
- **CA1** Di un pagamento si possono modificare importo, data, metodo, note e ripartizioni.
- **CA2** L'eliminazione chiede conferma; le sedute coperte tornano "da incassare" per la parte corrispondente.

### RF-PAG-07 — Prezzo della seduta modificabile
**Priorità:** Must · **Milestone:** M2 (campo) / M4 (effetti sui pagamenti)
- **CA1** Il prezzo di una singola seduta si modifica direttamente nell'evento del calendario (RF-CAL-05, RF-CAL-08), da 0 € (seduta gratuita) in su, senza modificare il listino (RF-IMP-04).

### RF-PAG-08 — Credito del paziente
**Priorità:** Must · **Milestone:** M4
Un pagamento (o una sua parte) non ripartito e non legato a un ciclo, la quota di una seduta eliminata, oppure l'anticipo rimasto alla chiusura di un ciclo, diventa **credito** del paziente.
- **CA1** La scheda paziente mostra il credito disponibile.
- **CA2** Registrando un nuovo pagamento o segnando pagata una seduta, se c'è credito l'app propone "Usa credito (X €)". L'uso del credito non è un nuovo incasso e quindi non cambia i resoconti.
- **CA3** *(Could)* Un credito può essere segnato come "restituito al paziente", registrando un rimborso con data e metodo.

---

## RF-SCH — Scheda paziente

### RF-SCH-01 — Contenuto della scheda
**Priorità:** Must · **Milestone:** M4 (anagrafica e appuntamenti già in M2; cicli in M5)
- **CA1** Intestazione con nome, telefono (toccandolo si chiama), email, codice fiscale e note amministrative.
- **CA2** Riepilogo: **visite svolte**, **totale versato**, **da incassare** (residui di tutte le sedute in calendario, comprese le **future** già prenotate, D-04b, con il dettaglio "di cui future"), **credito** e anticipi disponibili.
- **CA3** **Cicli** con il loro avanzamento (svolte / prenotate / da prenotare, RF-CIC-03) e l'anticipo.
- **CA4** Elenchi: prossimi appuntamenti, storico degli appuntamenti (con stato e importi), pagamenti (data, importo, metodo, sedute coperte).
- **CA5** Con 300 appuntamenti di un paziente la scheda si apre in meno di 500 ms.

### RF-SCH-02 — Filtro per periodo
**Priorità:** Should · **Milestone:** M4
- **CA1** Filtro per settimana, mese, anno o tutto (default: tutto); i totali si ricalcolano sul periodo scelto (coincide con il resoconto del paziente, RF-REP-03).

### RF-SCH-03 — Azioni rapide dalla scheda
**Priorità:** Should · **Milestone:** M4
Nuovo appuntamento, nuovo ciclo, registra pagamento o anticipo, WhatsApp, chiama, modifica, archivia.

---

## RF-REP — Resoconti, report ed export

> **Visite** = sedute in stato Svolto. Gli importi **incassati** seguono la **data di incasso** (criterio di cassa). L'uso di un anticipo o di un credito non è un nuovo incasso. Regole in [04-modello-dati.md](04-modello-dati.md#5-regole-di-business).
> Le tre viste richieste sono il **resoconto settimanale**, il **resoconto mensile** e il **resoconto del paziente**.

### RF-REP-01 — Resoconto settimanale
**Priorità:** Must · **Milestone:** M6
- **CA1** Selezione della settimana (da lunedì a domenica, con frecce e "questa settimana").
- **CA2** In alto: **numero di visite svolte**, **totale incassato** nella settimana, totale **da incassare** delle sedute della settimana (svolte e prenotate), numero di pazienti visti.
- **CA3** Tabella **per paziente**: visite svolte, totale incassato e da incassare nella settimana, ordinabile.
- **CA4** Confronto con la settimana precedente (visite ed euro, differenza e percentuale).
- **CA5** Ripartizione dell'incassato tra **contanti** e **carta**.

### RF-REP-02 — Resoconto mensile
**Priorità:** Must · **Milestone:** M6
- **CA1** Selezione del mese; gli stessi indicatori di RF-REP-01 calcolati sul mese: visite, **totale accumulato nel mese**, da incassare, pazienti visti, contanti e carta.
- **CA2** Tabella **per singolo paziente**: visite, totale incassato e media per visita; in fondo, la **media per paziente**.
- **CA3** Grafico dell'andamento per settimana dentro il mese.
- **CA4** Confronto con il mese precedente e con lo stesso mese dell'anno precedente.

### RF-REP-03 — Resoconto del paziente
**Priorità:** Must · **Milestone:** M4 (base) / M6 (periodi)
- **CA1** Nella scheda paziente (RF-SCH-01) e dal report mensile si apre il resoconto di un paziente per periodo (settimana, mese, anno, tutto): visite svolte, totale versato, da incassare, credito o anticipo disponibile, cicli con il loro avanzamento.

### RF-REP-04 — Elenco da incassare
**Priorità:** Must · **Milestone:** M4 (base) / M6
- **CA1** Elenco delle sedute con residuo > 0, sia **svolte** sia **prenotate in calendario** (D-04b), raggruppate per paziente e divise in "Già svolte" (con i giorni trascorsi) e "Future".
- **CA2** Il totale complessivo da incassare è sempre visibile in cima, con il dettaglio già svolte / future.
- **CA3** Da ogni riga si può registrare il pagamento o aprire WhatsApp.

### RF-REP-05 — Resoconto annuale
**Priorità:** Should · **Milestone:** M6
- **CA1** I 12 mesi dell'anno con visite e incassato; totale annuo; per paziente: visite, totale e media; confronto con l'anno precedente.

### RF-REP-06 — Export Excel per il commercialista
**Priorità:** Must · **Milestone:** M6
Al commercialista servono **solo i pagamenti del mese**, con nome del paziente e importo (D-10, D-22). Non serve altro.
- **CA1** Si sceglie il **mese** (default: il mese precedente); l'app genera un file **`.xlsx`** con un solo foglio e due colonne: **Paziente** (cognome e nome) e **Importo** (€). C'è una riga per ogni pagamento incassato nel mese (per data di incasso), più il **totale** in fondo. Il nome del file è del tipo `pagamenti-2026-11.xlsx`.
- **CA2** Gli importi sono celle numeriche formattate in euro; le intestazioni sono in italiano.
- **CA3** Il file si condivide con il menu di sistema (email, WhatsApp, Drive). Prima della condivisione l'app avvisa che il file non è cifrato.

### RF-REP-07 — Export CSV
**Priorità:** Won't · **Milestone:** —
Non serve: basta l'Excel (D-22).

### RF-REP-08 — Fatturato di competenza
**Priorità:** Could · **Milestone:** M7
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

### RF-BAK-02 — Backup automatico periodico
**Priorità:** Must · **Milestone:** M3
- **CA1** Con una frequenza **settimanale** (default) o **mensile** (RF-IMP-08), quando il backup è scaduto l'app lo esegue **da sola dopo lo sblocco**, in primo piano e senza bloccare l'uso (con un indicatore discreto). *(Could)* L'app prova anche ad eseguirlo in background, ma non conta su questa possibilità (ADR-11).
- **CA2** Senza rete il backup viene rimandato e ritentato al prossimo sblocco o al ritorno della connessione, senza messaggi ripetuti.
- **CA3** Il file è cifrato con il codice di accesso (RNF-BAK-02) e ha un nome del tipo `kinesis-backup-AAAA-MM-GG-HHmm.kbak`.
- **CA4** Dopo il caricamento l'app verifica che il file su Drive sia integro (confrontando il checksum) prima di registrare il backup come riuscito.
- **CA5** Su Drive si conservano le ultime K copie (default 10); le più vecchie vengono cancellate automaticamente, ma solo dopo un nuovo backup riuscito.

### RF-BAK-03 — Backup manuale
**Priorità:** Must (Drive) / Should (file) · **Milestone:** M3
- **CA1** "Esegui backup ora" crea e carica subito un backup su Drive.
- **CA2** *(Should)* "Esporta backup su file" salva lo stesso file cifrato in una cartella o su una chiavetta USB, tramite il selettore di file di sistema. Serve come copia offline o se Drive non è disponibile.

### RF-BAK-04 — Ripristino completo
**Priorità:** Must · **Milestone:** M3
- **CA1** Si può ripristinare al primo avvio (nuovo dispositivo o reinstallazione) o dalle impostazioni, **da Google Drive** (elenco dei backup con data e dimensione, il più recente in cima) oppure **da file**.
- **CA2** Va inserito il **codice di accesso valido al momento del backup**. Con un codice errato il ripristino fallisce senza modificare nulla.
- **CA3** Prima di sostituire i dati, l'app mostra un riepilogo (data del backup, numero di pazienti, appuntamenti e pagamenti) e chiede conferma. Dalle impostazioni crea prima un backup di sicurezza dei dati attuali.
- **CA4** Il ripristino è atomico: se fallisce a metà, i dati precedenti restano intatti.
- **CA5** Un backup di una versione precedente dell'app si ripristina correttamente (applicando le migrazioni). Uno di una versione **più recente** viene rifiutato, con l'invito ad aggiornare l'app.
- **CA6** Dopo un ripristino al primo avvio, il codice di accesso diventa quello del backup e l'app propone di ricollegare Drive e riattivare la biometria.

### RF-BAK-05 — Avviso di backup scaduto
**Priorità:** Must · **Milestone:** M3
- **CA1** Se l'ultimo backup riuscito è più vecchio della frequenza scelta più 3 giorni di tolleranza (cioè 10 giorni con frequenza settimanale, 33 con mensile), oppure non è mai stato fatto e ci sono dati, all'apertura compare un avviso non bloccante con "Fai backup ora". ⚠️ A-31: l'avviso a 7 giorni della richiesta originale è adattato alla frequenza scelta.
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
| 2. Cicli di sedute, numero di sedute sempre aumentabile, più cicli nella stessa seduta | RF-CIC-01…06, RF-CAL-17 |
| 3. Pagamento per seduta o per più sedute, anticipo legato al ciclo | RF-PAG-01…05 |
| 3. Listino compilato dalla fisioterapista, prezzo modificabile nell'evento, metodo contanti/carta | RF-IMP-04, RF-PAG-02, RF-PAG-07, A-04 |
| 4. Scheda / resoconto paziente | RF-SCH-01…03, RF-REP-03 |
| 5. Resoconto settimanale e mensile (visite, totale, per paziente), da incassare comprese le sedute future | RF-REP-01, RF-REP-02, RF-REP-04, RF-REP-05 |
| 5. Export Excel per il commercialista (pagamenti del mese: nome e importo) | RF-REP-06 |
| 6. Promemoria WhatsApp il giorno prima | RF-PRO-01…04, RF-IMP-05 |
| RNF Sicurezza: PIN, password, biometria, blocco; screenshot consentiti | RF-ACC-01…04, RF-IMP-06, RNF-SEC |
| RNF Backup: Google Drive automatico settimanale o mensile | RF-BAK-01…05, RF-IMP-08, RNF-BAK |
