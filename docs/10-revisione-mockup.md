# 10 — Revisione dei mockup

> Stato: v0.2 — 11/12/2026 (decisioni sugli scostamenti in §4) · Fonte: [`docs/mockup/`](mockup/) (README, `design-tokens.json`, 9 schermate `.dc.html`) dallo zip `kinesis-mockup.zip`.
> Scopo: confrontare i mockup con i requisiti v0.5. Il risultato si divide in tre parti: **assunzioni confermate o smentite**, **novità** già riportate nei documenti, **scostamenti** da decisioni prese in precedenza, che **non** ho applicato e che vanno confermati (C-01…C-10).

## 1. Schermate esaminate

| Mockup | Cosa mostra |
|---|---|
| `Main` (Home tablet) | Saluto e riepilogo del giorno, prossimo appuntamento con conto alla rovescia, WhatsApp e scheda; agenda di oggi con stati; incassi del mese con confronto; accessi rapidi; nel menu laterale l'ultimo backup ed "Esegui backup ora". |
| `HomeTelefono` | La stessa Home su smartphone, con la barra in basso a 5 voci (Home, Calendario, Pazienti, Prestazioni, Report). |
| `Calendario` | Settimana lun–sab dalle 8 alle 19, colori per prestazione con legenda, **appuntamento disdetto tratteggiato e barrato**, "Slot libero", viste Giorno/Settimana/Mese, linea dell'ora attuale. |
| `Pazienti` | Elenco con ricerca e filtri **Attivi / Saldo aperto / Archiviati**; scheda con intestazione (percorso in corso, prossima seduta, versato sul percorso, documenti) e **4 tab**: *Appuntamenti e pagamenti*, *Percorsi*, *Cartella clinica*, *Dati anagrafici*. |
| `PazientiPiano` | Modulo **Nuovo percorso**: nome, inizio, appuntamenti a settimana (1×, 2×, 3×), righe prestazione × appuntamenti × **prezzo unitario** = totale, "Aggiungi prestazione", pagamento (*A seduta*, *Anticipato*, *In 2 rate*), interruttore "Crea gli appuntamenti in calendario" con il numero di appuntamenti e la **fine prevista**. |
| `PazientiCartella` | "Scatta foto", "Carica PDF o immagine", filtri per tipo con conteggio, griglia dei documenti (nome, data, tipo, dimensione), **documenti composti da più immagini** ("RMN – immagini · 12 foto"), nota "cifrati, restano sul dispositivo, inclusi nel backup". |
| `Prestazioni` | **Modelli per tipo di studio** (Fisioterapia, Medico specialista, Psicologia, Nutrizione, Osteopatia, Altro); come chiamare chi si segue (**Pazienti / Clienti / Assistiti**); **orari dello studio e slot di 15 minuti**; tabella prestazione / **tipo** (Visita, Seduta, Controllo, Online) / durata / prezzo / **numero nel mese** / **attiva**; modulo nuova prestazione con colore e "**Proponibile in un percorso**" (es. "10 appuntamenti a € 540, −10%"). |
| `Report` | Filtri **Anno / Trimestre / Mese** e **per paziente**; indicatori (incassato, media mensile, media per paziente, sedute pagate, media per seduta, da incassare); grafico mese per mese da toccare per filtrare; ripartizione per metodo (**contanti, bonifico, carta**); classifica per paziente o dettaglio di un paziente. |
| `ReportEsporta` | Esportazione: periodo (**mese, trimestre, anno**), **tutti i pazienti o uno solo**, formato (**Excel, CSV, PDF**), riepilogo e nome del file `incassi_<periodo>[_<paziente>].<formato>`. |

## 2. Assunzioni della v0.5 verificate con i mockup

| Assunzione | Esito | Dettaglio dal mockup |
|---|---|---|
| A-34 Prezzo concordato **per seduta** | ✅ Confermata | Colonna "Prezzo unitario"; totale = appuntamenti × prezzo. Il README ribadisce: prezzo salvato nella riga, non letto dal listino. |
| A-35 Durata = somma delle righe | ❌ Superata | Ogni appuntamento ha **una sola prestazione** (vedi A-36). |
| A-36 Ogni seduta generata comprende tutte le righe | ❌ **Smentita** | "17 appuntamenti, 2 a settimana, fine prevista…": gli appuntamenti sono Σ delle sedute delle righe, **uno per prestazione**, e le righe si consumano **in ordine** (nella scheda: *Prima valutazione* 1/1 svolta, *Tecarterapia* 3/10, *Rieducazione* 0/5). Nuova regola in RF-PIA-02 e in §5.5 di [04](04-modello-dati.md). |
| A-38 Rate di importo uguale | 🟡 In parte | Il mockup offre solo "**In 2 rate**". Il modello resta a N rate, con **2 come default** (C-07). |
| A-40 Cartella solo con allegati | ✅ Confermata | Il tab mostra solo documenti. |
| A-42 Quattro tipi di documento | ✅ Confermata | Referti, Immagini, Prescrizioni, Consensi. |
| A-46 Volume dei documenti | 🟡 Da stimare | Dati d'esempio: 6 documenti per paziente, da 180 KB a 2,4 MB, più un gruppo di 12 foto. |
| A-47 Frequenza del piano, non della riga | ✅ Confermata | "Appuntamenti a settimana" unico per il percorso. |
| A-48 Il piano ha un titolo | ✅ Confermata | "Nome del percorso" (es. "Ciclo riabilitativo · novembre 2026"). |
| Report trimestrali T1–T4 | ✅ Confermati | Anche nel README: T1 gen–mar, T2 apr–giu, T3 lug–set, T4 ott–dic. |
| Screenshot e privacy della cartella | — | Non mostrato. A-43 resta aperta (D-35). |

## 3. Novità dei mockup, riportate nei documenti

| ID | Novità | Dove |
|---|---|---|
| N-01 | **Terminologia dell'interfaccia: "Percorso"** al posto di "Piano di trattamento" (nel codice resta `treatment_plan`). | 01, 02 RF-PIA |
| N-02 | **Home** come schermata iniziale (tablet e telefono): prossimo appuntamento, agenda del giorno con stati, incassi del mese, stato del backup. | 02 RF-HOM, 05, 08 |
| N-03 | **Navigazione**: Home, Calendario, Pazienti, Prestazioni, Report incassi; pulsante principale "Nuovo appuntamento"; su telefono barra a 5 voci e pulsante "+". Le Impostazioni non compaiono nel mockup: restano raggiungibili dal menu laterale, sotto le voci principali (A-49). | 05 |
| N-04 | **Elenco pazienti** con filtri *Attivi / Saldo aperto / Archiviati* e, per ognuno, prossima o ultima seduta e saldo aperto. | 02 RF-PAZ-08 |
| N-05 | **Scheda paziente a 4 tab** con intestazione di riepilogo. | 02 RF-SCH-04 |
| N-06 | **Anagrafica estesa**: data di nascita, indirizzo, medico prescrittore, data del consenso privacy firmato. | 02 RF-PAZ-01, 03 RNF-PRI-02, 04 |
| N-07 | **Documenti composti da più immagini** (un "documento" = una o più pagine o foto). | 02 RF-DOC-02/03, 04 `document_file` |
| N-08 | **Prestazione con tipo** (Visita, Seduta, Controllo, Online), stato attiva/disattiva, numero nel mese, "proponibile in un percorso". | 02 RF-IMP-04, 04 |
| N-09 | **Report**: indicatori del periodo, grafico mensile che filtra, filtro per paziente, dettaglio dei pagamenti di un paziente. | 02 RF-REP-11 |
| N-10 | **Design tokens** (Inter, celeste `#D3E3FD`, blu `#0B57D0`, raggi 12–28, colori di stato) da usare nel tema dell'app. | 03 RNF-USA-11 |
| N-11 | **Fine prevista** del percorso calcolata durante la creazione. | 02 RF-PIA-01 |

## 4. Scostamenti da decisioni già prese — decisi l'11/12/2026

| ID | Decisione | Effetto sui documenti |
|---|---|---|
| C-01 | **Un appuntamento disdetto si toglie dal calendario** ("così è tutto più chiaro"). Nessuno stato *Disdetto*: il tratteggio del mockup non si adotta. | Invariati RF-CAL-11 e RF-CAL-15 |
| C-02 | **Carta e bonifico vanno bene entrambi**: metodi Contanti, Carta (POS), Bonifico. | RF-PAG-02, `payment.method` |
| C-03 | **Excel, CSV e PDF**, per **anno, mese o trimestre**. | RF-REP-06 (RF-REP-07 assorbito), ADR-10 |
| C-04 | **Nessun orario di lavoro**, più semplice da gestire. | RF-IMP-09 CA4; invariati RF-IMP-01/02 |
| C-05 | **App generica per singoli professionisti.** | 01, RF-IMP-04 CA0, RF-IMP-09, RNF-PRI |
| C-06 | **Resoconto settimanale obbligatorio.** | RF-REP-01, RF-REP-11 CA1 |
| C-07 | **N rate configurabili.** | Invariato RF-PIA-07 (default 2) |
| C-08 | Non discusso: resta la proposta (48 dp su Android, 44 pt su iOS). | RNF-USA-03 |
| C-09 | **Home come prima schermata.** | RF-HOM-01 |
| C-10 | **Prezzo concordato** riga per riga nel percorso; niente prezzo scontato nel listino. | RF-IMP-04 CA0b, `treatment_type` |

Tabella originale degli scostamenti, per riferimento:

| ID | Il mockup mostra… | …ma era stato deciso | Proposta |
|---|---|---|---|
| **C-01** | Stato **Disdetto** visibile in calendario (tratteggiato e barrato) e tra i token di stato. | D-05 / D-20: disdette e assenze **si eliminano** dal calendario. | Tenere l'eliminazione. Se serve vedere le disdette, reintrodurre lo stato *Disdetto* (non occupa e non si paga). |
| **C-02** | Metodo di pagamento **Bonifico** (storico e report). | D-06: solo **contanti o carta**. | Se la fisioterapista accetta bonifici, aggiungerlo: l'elenco dei metodi è già estendibile (A-22). |
| **C-03** | Export in **Excel, CSV o PDF**, per **anno** e per **un solo paziente**, file `incassi_<periodo>[_<paziente>]`. | D-22: al commercialista serve **solo Excel**, pagamenti del mese (ora anche del trimestre), nient'altro; file `pagamenti-…`. | Adottare la finestra del mockup (periodo, pazienti, formato) se sono utili anche per lei, oltre che per il commercialista; altrimenti restare a Excel mese/trimestre. |
| **C-04** | **Orari dello studio** (lun–ven 8–19, sab 9–13) e **slot di 15 minuti**. | D-01: **nessun orario di lavoro**, lo gestisce lei; griglia di default 30 minuti (A-20). | Usare gli orari solo come **fascia visibile del calendario** (RF-IMP-01), senza vincoli; griglia di default a 15 minuti se lo conferma. |
| **C-05** | App **generica per studi professionali**: modelli per fisioterapisti, medici, psicologi, nutrizionisti, osteopati; "Pazienti / Clienti / Assistiti". | Visione (01): app **per una sola fisioterapista**. | È un cambio di prodotto: più codice, testi e test, e una privacy diversa per ogni professione. Proposta: MVP per lei, con i modelli di prestazioni come semplice "punto di partenza" (Could) e la terminologia rinviata al post-MVP. |
| **C-06** | Report **senza vista settimanale** (solo anno, trimestre, mese). | RF-REP-01 resoconto **settimanale** Must (richiesto da te). | Tenere la settimana nel selettore di periodo; il mockup probabilmente la omette solo per spazio. |
| **C-07** | Solo **"In 2 rate"**. | RF-PIA-07: N rate con cadenza configurabile. | N rate con default 2; se 2 bastano sempre, si semplifica il modulo. |
| **C-08** | Target touch di **44 px**. | RNF-USA-03: **48 dp** (linea guida Android). | 48 dp su Android, 44 pt su iOS. |
| **C-09** | **Home** come prima schermata. | Finora la prima schermata era il calendario. | Adottare la Home (N-02); il calendario resta a un tocco. |
| **C-10** | "**Proponibile in un percorso**" con un prezzo scontato (es. 10 a € 540). | Il prezzo si concorda riga per riga nel percorso. | Aggiungere al listino un **prezzo per percorso** facoltativo, proposto nelle righe (Could). |

### Decisioni successive — 12/12/2026

| ID | Decisione | Effetto sui documenti |
|---|---|---|
| C-11 | **Pagamenti solo come registro**: l'app annota gli incassi avvenuti (contanti, carta col POS della professionista, bonifico) e calcola saldi e residui. **Non è un'app di pagamento**: niente elaborazione di pagamenti, POS integrati, pagamenti online o link di pagamento. | RF-PAG (già così), 01 §6 |
| C-12 | **Google Drive solo manuale**: l'utente collega l'app al suo account Google e salva il backup con "Salva su Google Drive". Nessun backup automatico né frequenza. | RF-BAK-02 (CA1/CA2 Won't), RF-BAK-03, RF-BAK-05, RF-IMP-08, RNF-BAK-10/11/12, ADR-11, F-08, R-03, M3 |
| C-13 | **Ripristino dall'elenco dei backup su Drive** dentro l'app (oltre all'importazione da file). | RF-BAK-04 CA1, ADR-11, M3 |
| C-15 | **Il paziente può continuare con le stesse prestazioni** (19/12/2026): nel nuovo appuntamento si propongono le prestazioni dei percorsi in corso (una o più) e la seduta conta nel percorso; una riga completa si allunga da sola; a ciclo finito "Aggiungi sedute" o "Nuovo ciclo". | RF-PIA-03 CA1, RF-PIA-04 CA3, RF-PIA-05 CA6 |
| C-14 | **Chiusure settimanali, festivi e periodi a discrezione del professionista** (19/12/2026): giorni chiusi in grigio nel calendario, festivi nazionali disattivabili uno per uno, avviso ma nessun blocco sugli appuntamenti. | RF-IMP-03 (da Could/M8 a Should/M4) |

## 5. Elementi presenti nei requisiti ma assenti dai mockup

Non sono contraddizioni, ma conviene verificarli in un giro successivo di mockup: generazione con **anteprima** e scelta di giorni e orari (RF-PIA-02 CA1–CA4), **registrazione di anticipo e rate** e stato delle rate (RF-PIA-07), **visualizzatore protetto** dei documenti (RF-DOC-05), **cestino** (RF-DOC-06), **Impostazioni** (sicurezza, backup, promemoria), **Promemoria di domani** (RF-PRO-03), **elenco da incassare** (RF-REP-04), **sblocco e primo avvio** (RF-ACC).
