# 01 — Visione e scope

> Progetto: **Kinesis** (nome di lavoro) — gestionale per **singoli professionisti** che lavorano da soli (fisioterapisti, medici, psicologi, nutrizionisti, osteopati…). Il primo utente di riferimento è una fisioterapista: negli esempi di questi documenti "la fisioterapista" sta per "il professionista".
> Stato documento: bozza v0.9 — 11/12/2026 (vendita solo su Google Play a 5–10 €)
> Convenzione: i punti marcati **⚠️ ASSUNZIONE A-xx** sono ipotesi non ancora confermate. L'elenco completo è in [07-rischi-e-domande-aperte.md](07-rischi-e-domande-aperte.md).

## 1. Problema

Un professionista che lavora da solo (nel caso di partenza, una fisioterapista) oggi gestisce **a mano** agenda, pazienti e incassi. Da questo derivano:

- difficoltà a vedere a colpo d'occhio gli slot liberi e a pianificare i trattamenti (quante sedute, a che prezzo concordato, come vengono pagate);
- referti, prescrizioni e consensi dei pazienti su carta o sparsi nella galleria del telefono;
- difficoltà a sapere quante sedute di un ciclo ha fatto o deve ancora fare ogni paziente;
- nessuna visione affidabile di quanto ha incassato e di quanto le devono i pazienti;
- lavoro manuale per preparare i dati per il commercialista;
- promemoria ai pazienti scritti ogni volta da zero.

## 2. Obiettivo

Un'app per **tablet e smartphone Android**, **venduta su Google Play** (acquisto una tantum, 5–10 €), con una codebase che resta compatibile con iOS per il futuro, che permetta di:

1. gestire l'agenda in modo simile a Google Calendar (si tocca il calendario, si scelgono paziente e durata), ottimizzata per il tablet in orizzontale;
2. tenere l'anagrafica amministrativa dei pazienti;
3. registrare gli incassi (l'app **non** elabora pagamenti) e sapere sempre quanto resta da incassare;
4. produrre resoconti settimanali, mensili, trimestrali, annuali e per paziente, ed esportare gli incassi in Excel, CSV o PDF per il commercialista;
5. inviare promemoria tramite WhatsApp con un tocco, senza invii automatici.

Tutti i dati restano **sul dispositivo**, cifrati e protetti da PIN o password e biometria. Non esiste un server nostro: l'unica copia esterna è il **backup cifrato** che la fisioterapista salva, con un tocco, sul **suo Google Drive** (collegando l'app al suo account Google) oppure su un file (C-12).

## 3. Utente e contesto d'uso

| Aspetto | Descrizione |
|---|---|
| Utente | **Un solo professionista per installazione** (C-05: app generica per singoli professionisti): fisioterapista, medico, psicologo, nutrizionista, osteopata o altro. **L'app è solo sua**: pazienti o clienti non la usano e non vi accedono in nessun modo. Nessuno studio con più professionisti o segreteria. |
| Adattamento alla professione | Al primo avvio si sceglie il **tipo di studio**, che propone un elenco di prestazioni di partenza (tutto modificabile) e come chiamare le persone seguite: **Pazienti**, **Clienti** o **Assistiti** (RF-IMP-09). |
| Competenza tecnica | Utente di smartphone, non tecnica. Usa WhatsApp e Google Drive. ⚠️ **ASSUNZIONE A-15**: usa già Google Drive o un'alternativa per i file. |
| Dispositivo | Tablet Android, usato soprattutto **in orizzontale**, in studio. Nessun modello specifico (D-08): l'app deve funzionare su qualsiasi tablet Android recente supportato da Expo. |
| Momento d'uso | Tra una seduta e l'altra, spesso con poco tempo e talvolta con il paziente presente: le azioni frequenti devono essere rapide e non mostrare dati di altri pazienti più del necessario. |
| Distribuzione | **Google Play**, a pagamento. Nessun account, nessun server, nessun abbonamento (RNF-DIS). iOS fuori dall'MVP. |
| Assistenza | Ogni professionista è autonomo: se dimentica il codice ne sceglie uno nuovo dopo la biometria o lo sblocco del tablet, senza perdere i dati; sposta i dati scaricando un backup e importandolo su un altro dispositivo (RF-ACC-05, RF-BAK-03, RF-BAK-04). Lo sviluppatore non ha mai accesso ai dati. |
| Connettività | Non garantita: l'app deve funzionare sempre senza rete. La rete serve solo per il backup su Google Drive e per aprire WhatsApp. |

## 4. Metriche di successo (MVP)

| ID | Metrica | Target |
|---|---|---|
| MS-01 | Tocchi per creare un appuntamento per un paziente esistente da uno slot libero | ≤ 3 (slot → paziente → conferma) |
| MS-02 | Tocchi per segnare pagata una seduta svolta | ≤ 2 |
| MS-03 | Tempo per aprire l'app (sblocco biometrico) e vedere la giornata | < 3 s |
| MS-04 | Giorni senza un backup salvato fuori dal tablet (Drive o file) | ≤ 7 (avviso in Home dopo 7 giorni) |
| MS-05 | Perdita di dati dopo un aggiornamento dell'app | 0 |
| MS-06 | Abbandono dell'agenda cartacea | Entro 1 mese dal rilascio di M4 |

## 5. Scope MVP

**Incluso:**

- Anagrafica pazienti: creazione, modifica, archiviazione, ricerca rapida, creazione al volo dal calendario.
- Calendario stile Google Calendar: viste giorno, settimana e mese; creazione toccando il calendario con scelta di paziente, trattamento e durata; **appuntamenti sovrapposti ammessi** (mostrati affiancati); **drag & drop** per spostare e ridimensionare; stati e colori. Nessun orario di lavoro da configurare.
- Pagina **Trattamenti** (listino) compilata dalla fisioterapista: nome, prezzo, durata abituale, colore.
- **Prezzo modificabile** nella singola seduta.
- **Piani di trattamento** (sostituiscono i cicli): righe con prestazione, numero di sedute e **prezzo concordato**; frequenza settimanale; modalità di pagamento **a seduta, anticipata o a rate**; **generazione degli appuntamenti** in calendario; avanzamento in sedute svolte e importo pagato rispetto al totale; sedute sempre aumentabili.
- **Cartella clinica** del paziente: allegati PDF e immagini da file o fotocamera, classificati per tipo (referto, immagine, prescrizione, consenso), **cifrati** sul dispositivo e inclusi nel backup.
- Registrazione dei pagamenti per seduta (un pagamento può coprire più sedute; una seduta può essere saldata in più volte), metodo **contanti o carta**.
- Scheda e resoconto del paziente con storico, visite, totale versato e da incassare.
- **Resoconti settimanale, mensile, trimestrale (T1–T4) e annuale** (visite svolte, totale incassato, dettaglio per paziente), elenco da incassare (comprese le sedute future e le rate scadute), **export Excel** per il commercialista (pagamenti del mese o del trimestre: nome e importo).
- **Promemoria WhatsApp del giorno prima**, con una lista degli appuntamenti di domani.
- Promemoria via WhatsApp con un messaggio precompilato.
- Sicurezza: sblocco con **PIN o password** e **biometria**, blocco automatico, database cifrato. Screenshot consentiti.
- **Backup cifrato su Google Drive** salvato **a mano** dopo aver collegato l'account Google (nessun backup automatico, C-12), **documenti della cartella compresi** (incrementale); backup su file; ripristino completo anche su un nuovo dispositivo, scegliendo il backup dall'**elenco di quelli su Drive** (C-13) o da un file; avviso di backup scaduto.

## 6. Fuori scope (MVP)

- Account, login online, qualsiasi backend o server.
- Sincronizzazione cloud o tra dispositivi (Google Drive serve **solo** per il backup; il cambio dispositivo avviene tramite ripristino).
- Orari di lavoro, disponibilità, sedi o visite a domicilio (D-01, D-16).
- Area pazienti e **prenotazione autonoma** da parte dei pazienti: l'app è **solo per la fisioterapista**.
- ~~Cartella clinica~~ → **in scope dalla v0.5**, limitata agli **allegati**. Restano fuori: diario clinico e note cliniche testuali, valutazioni strutturate, firma dei consensi sul tablet (D-24).
- Fatturazione elettronica, ricevute, invio al Sistema Tessera Sanitaria, numerazione di documenti fiscali.
- Pacchetti a prezzo forfettario **slegato dalle sedute**: dalla v0.5 il prezzo si concorda **per riga del piano** (sedute × prezzo concordato) e il pagamento può essere anticipato o a rate.
- Importazione di dati esistenti: si parte da zero (D-14).
- Pagamenti online o integrazione con POS.
- Notifiche push o invii automatici ai pazienti.
- Più professionisti, più sale o più sedi come risorse distinte.
- Interfaccia in lingue diverse dall'italiano.

## 7. Glossario

| Termine | Definizione |
|---|---|
| **Paziente** | Persona che riceve trattamenti. Esiste solo come anagrafica amministrativa gestita dalla professionista. |
| **Appuntamento / Seduta** | Uno slot in agenda assegnato a un paziente per un tipo di trattamento. In questo documento i due termini sono sinonimi. |
| **Trattamento (listino)** | Voce compilata dalla fisioterapista (es. "Seduta fisioterapia", "Massoterapia") con prezzo, durata abituale e colore. |
| **Percorso (piano di trattamento)** | Nell'interfaccia si chiama **Percorso** (mockup). Programma di terapia di un paziente: una o più **righe**, una frequenza settimanale e una modalità di pagamento. Può generare gli appuntamenti. Sostituisce il "ciclo di sedute" della v0.4. |
| **Riga del percorso** | Una prestazione del percorso con il suo **numero di appuntamenti** e il suo **prezzo unitario concordato**. Il numero si può sempre aumentare. Le righe si prenotano in ordine. |
| **Home** | Schermata iniziale: prossimo appuntamento, agenda di oggi, incassi del mese, stato del backup. |
| **Prestazione** | Voce del listino (Visita, Seduta, Controllo, Online) con durata, prezzo e colore. |
| **Modalità di pagamento** | *A seduta* (ogni seduta si paga a sé), *anticipata* (il piano si paga prima) o *a rate* (il totale del piano si divide in rate con scadenza). |
| **Rata** | Quota del totale di un piano con una data di scadenza; è *pagata*, *parziale*, *da pagare* o *scaduta*. |
| **Cartella clinica** | Insieme dei documenti allegati a un paziente. |
| **Documento** | File PDF o immagine della cartella clinica, di tipo *referto*, *immagine*, *prescrizione* o *consenso*, conservato cifrato. |
| **Trimestre** | T1 gennaio–marzo, T2 aprile–giugno, T3 luglio–settembre, T4 ottobre–dicembre. |
| **Visita** | Seduta in stato Svolto; è l'unità contata nei resoconti. |
| **Stato dell'appuntamento** | *Programmato* o *Svolto*. Una seduta disdetta o saltata si **elimina** dal calendario. |
| **Voce della seduta** | Una seduta può contenere più prestazioni, ognuna con il suo prezzo e, se c'è, la sua riga di piano (es. due piani fatti nello stesso appuntamento). |
| **Prezzo della seduta (importo dovuto)** | Quanto il paziente deve per una seduta. Viene proposto dal listino ed è modificabile nell'evento. Dipende dallo stato (vedi le regole in 04). |
| **Pagamento / Incasso** | Registrazione di denaro effettivamente ricevuto, con data di incasso, importo e metodo. L'app non elabora pagamenti. |
| **Allocazione** | Quota di un pagamento attribuita a una seduta specifica. Un pagamento può essere allocato su più sedute. |
| **Saldo da incassare** | Prezzo meno quanto già pagato, per seduta o per paziente. Comprende anche le sedute **future** già in calendario. |
| **Fatturato (competenza)** | Somma degli importi dovuti per le sedute, calcolata sulla data della seduta. |
| **Incassato (cassa)** | Somma dei pagamenti, calcolata sulla data di incasso. È la base dei report MVP. |
| **Slot / riga della griglia** | Intervallo di tempo del calendario, di durata configurabile (es. 30 minuti); serve solo per visualizzare e agganciare gli orari. |
| **Archiviazione** | Disattivazione di un paziente o di un tipo di trattamento: resta nello storico ma è nascosto dalle liste operative. |
| **Backup** | File cifrato con tutti i dati dell'app, salvato a mano su Google Drive (o esportato su file) e ripristinabile su qualsiasi dispositivo. |
| **Codice di accesso** | PIN (≥ 6 cifre) o password (≥ 8 caratteri) che sblocca l'app e cifra i backup. La biometria è un modo aggiuntivo di sbloccare l'app. |
