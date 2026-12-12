# 07 — Rischi, assunzioni e domande aperte

> Stato: bozza v0.9 — 11/12/2026 (vendita solo su Google Play; recupero con lo sblocco del tablet)
> Scala: Probabilità / Impatto = **A**lta, **M**edia, **B**assa.

## 1. Registro dei rischi

| ID | Rischio | P | I | Mitigazione | Riferimenti |
|---|---|---|---|---|---|
| R-01 | **Backup cifrato con il codice di accesso**: con un PIN di 6 cifre, chi ottiene il file `.kbak` (es. da un account Google compromesso) può provare tutte le combinazioni. | M | A | L'app consiglia la password; rifiuto dei codici banali; Argon2id; consiglio di attivare la verifica in due passaggi su Google | RNF-BAK-03, ADR-05/06 |
| R-02 | **Codice dimenticato**: si sceglie un nuovo codice dopo la biometria o lo sblocco del tablet, senza perdere i dati (RF-ACC-05); i backup fatti con il codice vecchio però non si aprono più (R-32). | M | M | Backup immediato dopo la reimpostazione; avviso al primo avvio; reset totale con importazione come ultima strada. | RF-ACC-01, RF-ACC-05 |
| R-03 | **Backup dimenticato** (il salvataggio su Drive è manuale, C-12) e poi il tablet si rompe. | M | A | Avviso in Home dopo 7 giorni senza backup fuori dal tablet, giallo e poi rosso, con il pulsante per salvarlo; app OAuth in produzione per non dover ricollegare l'account. | RF-BAK-03, RF-BAK-05, RNF-BAK-12 |
| R-04 | **Libreria calendario** con drag & drop poco fluido, o che non affianca bene gli eventi sovrapposti. | M | A | Spike in M0; adattatore `CalendarView`; fallback. | ADR-04 |
| R-05 | **SQLCipher + Drizzle + migrazioni** non compatibili con l'SDK Expo in uso. | B | A | Spike in M0; piano B op-sqlite. | ADR-02/03 |
| R-06 | **Migrazione fallita** durante un aggiornamento. | B | A | Transazioni; backup prima della migrazione; test su DB di ogni versione. | RNF-INT, RNF-BAK-08 |
| R-07 | **Aggiornamento OTA incompatibile** con lo schema del DB. | B | A | OTA solo per correzioni JS; di default solo build complete su Google Play. | ADR-09 |
| R-08 | **Chiave di upload persa** o client OAuth non aggiornato con l'impronta della chiave di Play: niente aggiornamenti o login Google che smette di funzionare. | B | A | Chiave di upload in EAS più una copia offline (si può reimpostare con Google); impronte SHA-1 di upload e di firma registrate nel client OAuth. | RNF-COMP-02, RNF-DIS-07 |
| R-09 | **Requisiti di Google** per l'app OAuth più onerosi del previsto. | M | M | Scope `drive.file`; spike in M0 (T-06); alternativa su file / USB. | ADR-11 |
| R-10 | **Eliminare una seduta pagata** per errore fa "sparire" la seduta dallo storico. | M | B | Conferma più "Annulla" per 5 secondi; le quote pagate tornano all'anticipo o al credito (nessun incasso perso). | RF-CAL-15 |
| R-11 | **Sedute con più trattamenti**: calcoli di cicli, anticipi e resoconti più complessi e soggetti a errori. | M | M | Logica nel dominio puro con test dedicati (seduta condivisa da due cicli, anticipo su una sola riga). | RF-CAL-17, §5 di [04](04-modello-dati.md) |
| R-12 | **"Da incassare" gonfiato** dalle sedute future che poi non si svolgono e restano in calendario. | M | B | Dettaglio "già svolte / future"; gli appuntamenti passati ancora Programmati sono evidenziati come "da aggiornare". | RF-REP-04, RF-CAL-11 |
| R-13 | **Dati sanitari impliciti** (nomi dei trattamenti, note). | M | M | Suggerimenti nell'interfaccia; cifratura; testo WhatsApp neutro. | RNF-PRI-03 |
| R-14 | **File Excel non cifrato** condiviso. | A | B | Contiene solo nome e importo; avviso prima della condivisione. | RF-REP-06 |
| R-15 | **Ora legale e confini di settimana e mese**: visite, incassi o "promemoria di domani" attribuiti al giorno sbagliato. | M | M | Calcoli sui confini locali di Europe/Rome; test sulle date di cambio dell'ora. | §5.7 di [04](04-modello-dati.md) |
| R-16 | **Calendario affollato** con molti appuntamenti sovrapposti. | M | M | Larghezza minima dei blocchi, "+N", prova d'uso dopo M2. | RF-CAL-06 |
| R-17 | **Adozione**: la fisioterapista continua a usare la carta. | M | A | Prove d'uso dopo M2 e M4; un periodo di doppio uso. | MS-01…06 |
| R-18 | **Sviluppatore unico** (bus factor). | M | M | Documentazione, ADR, test, keystore documentato. | — |
| R-19 | **Versione iOS** da fare dopo (Google Sign-In, Face ID, account Apple). | M | M | Nessuna API solo Android senza alternativa. | RNF-COMP-03 |
| R-20 | **Dati sanitari espliciti** (cartella clinica): obblighi GDPR più pesanti e danno grave in caso di violazione. | M | A | Cifratura del vault con chiave per file, schermate protette, nessuna copia in chiaro (RNF-SEC-13…16); informativa e registro aggiornati **prima** di caricare documenti reali (M6). | RNF-PRI, ADR-16 |
| R-21 | **File in chiaro lasciati sul dispositivo** (galleria, cache, cartella Download dopo l'importazione). | M | A | Fotocamera nell'app; cache ripulita a chiusura, blocco e avvio; avviso a cancellare l'originale importato; verifica con `adb` nella DoD di M6. | RNF-SEC-10/14, ADR-18 |
| R-22 | **Backup molto più grandi** per gli allegati: quota Drive esaurita (15 GB gratuiti condivisi con Gmail e Foto) o backup lenti con la rete dello studio. | M | A | Backup incrementale dei blob; ridimensionamento delle foto; limite di 25 MB per file; controllo della quota con avviso; stima con la fisioterapista (D-25). | RNF-BAK-13/14, ADR-17 |
| R-23 | **Perdita del DB senza backup**: senza le chiavi per file, i documenti nel vault diventano illeggibili. | B | A | DB e vault salvati e ripristinati sempre insieme; il manifesto contiene le chiavi; test di ripristino completo. | ADR-16/17 |
| R-24 | **Visualizzatore PDF interno** immaturo o lento; tentazione di usare un'app esterna (che riceverebbe il file in chiaro). | M | M | Spike F con due candidati (`react-native-pdf`, WebView con pdf.js); `File.preview()` escluso per scelta. | ADR-18 |
| R-25 | **Complessità dei pagamenti** (a seduta, anticipato, rate, voci condivise tra piani) con errori nei saldi. | M | A | Un solo algoritmo idempotente (`reconcilePlan`) con test *property-based*; stato delle rate calcolato e mai salvato. | ADR-14, §5.4 di [04](04-modello-dati.md) |
| R-26 | **Calendario troppo pieno** dopo la generazione di piani lunghi; sedute generate che poi non si svolgono restano come "da incassare". | M | M | Generazione delle prossime k sedute; anteprima; "appuntamento passato da aggiornare" (RF-CAL-11). | RF-PIA-02 |
| R-27 | **Requisiti dedotti senza il mockup** citato nella richiesta v0.5: campi e schermate dei piani e della cartella potrebbero non coincidere con quanto immaginato. | B | M | Mockup ricevuti e analizzati ([10](10-revisione-mockup.md)); scostamenti decisi. | — |
| R-28 | **App generica per più professioni** (C-05): più modelli, testi e casi da provare; esigenze diverse per professione che allargano lo scope. | M | M | Un solo prodotto con modelli di prestazioni e terminologia configurabile; nessuna funzione specifica per professione nell'MVP; domande D-41…D-43. | RF-IMP-09 |
| R-29 | **Revisione di Google Play o normativa**: rifiuto (dichiarazione sanitaria, descrizione che promette funzioni cliniche) o dubbio che sia un dispositivo medico. | M | A | Descrizione solo gestionale; privacy policy e Sicurezza dei dati chiare; nessuna funzione diagnostica; verifica RNF-DIS-09 prima di M9. | RNF-DIS |
| R-30 | **Chi conosce il PIN del tablet** può reimpostare il codice dell'app e vedere i dati (ADR-20). | M | A | Spiegarlo al primo avvio; consigliare un blocco schermo personale e non condiviso; biometria. | RF-ACC-05, RNF-SEC-17 |
| R-31 | **Assistenza a molti utenti** che lo sviluppatore non può aiutare sui dati (codice dimenticato senza biometria né blocco schermo = solo reset con importazione di un backup). | M | M | Recupero in autonomia (RF-ACC-05), controllo del blocco schermo al primo avvio, pagina di aiuto. | RNF-DIS-10 |
| R-32 | **Backup fatti con un codice dimenticato**: se il tablet si rompe prima di una reimpostazione, i backup non si aprono più. | B | A | Backup immediato dopo ogni reimpostazione; avviso di backup scaduto; consiglio di annotare il codice in un posto sicuro. | RF-ACC-05 CA6 |

## 2. Assunzioni ancora aperte

| ID | Assunzione | Verifica |
|---|---|---|
| A-01 | Un solo dispositivo attivo alla volta; il passaggio avviene tramite backup/ripristino. | — |
| A-04 | "Da incassare" è calcolato e non è uno stato del pagamento. | T-03 |
| A-07 | Fuso orario fisso Europe/Rome. | — |
| A-08 | Telefoni con +39 di default, numeri esteri accettati; promemoria tramite link `wa.me`. | — |
| A-10 | Codice fiscale facoltativo, con validazione non bloccante e non esportato. | — |
| A-11 | Un paziente con storico si archivia, non si cancella. | — |
| A-13 | Solo italiano, testi centralizzati. | — |
| A-18 | PIN banali e password comuni rifiutati. | — |
| A-19 | Codice errato: solo un ritardo crescente. | — |
| A-20 | Griglia di default di 30 minuti. | — |
| A-28 | Calendario mostrato di default dalle 07:00 alle 21:00, da lunedì a sabato. | — |
| A-31 | Avviso di backup scaduto dopo la frequenza + 3 giorni. | T-08 |
| A-34 | ✅ Confermata dal mockup: il prezzo concordato è **unitario** (colonna "Prezzo unitario"). | — |
| A-35 | ❌ Superata: ogni appuntamento ha una sola prestazione, con la durata della sua riga. | — |
| A-36 | ❌ Smentita dal mockup → **rivista**: ogni appuntamento generato ha una prestazione; le righe si prenotano in ordine (RF-PIA-02 CA2). | — |
| A-37 | La modalità di pagamento si cambia solo se il piano non ha ancora pagamenti. | D-36 |
| A-38 | 🟡 Il mockup mostra solo "In 2 rate": N rate con default 2 (C-07). | D-30 |
| A-39 | All'interruzione del piano le rate future si annullano e l'importo pagato non usato diventa credito solo se l'utente lo sceglie. | D-36 |
| A-40 | ✅ Confermata dal mockup: la cartella contiene solo allegati. | D-24 |
| A-41 | Massimo 25 MB per file. | D-25 |
| A-42 | ✅ Confermata dal mockup: quattro tipi di documento. | D-32 |
| A-43 | Screenshot bloccati solo nelle schermate della cartella clinica; consentiti nell'agenda. | D-35 |
| A-44 | Documenti eliminati nel cestino per 30 giorni. | — |
| A-45 | Export trimestrale: righe per pagamento con subtotali per mese e totale. | D-29 |
| A-46 | Stima di volume: circa 2.000 documenti da 1 MB in 5 anni (≈ 2 GB su Drive). | D-25 |
| A-47 | ✅ Confermata dal mockup: "Appuntamenti a settimana" vale per tutto il percorso. | — |
| A-48 | ✅ Confermata dal mockup: "Nome del percorso". | — |
| A-49 | Le Impostazioni (sicurezza, backup, promemoria) restano nel menu laterale sotto le voci principali: il mockup non le mostra. | D-39 |
| A-50 | Nei percorsi con più prestazioni non è prevista l'alternanza automatica (es. tecar e rieducazione a giorni alterni): le righe si prenotano una dopo l'altra. | D-28 |
| A-51 | La sezione si chiama "Cartella clinica" per tutte le professioni; si adattano solo il termine per le persone seguite e le etichette seduta/visita. | D-41 |
| A-52 | L'export per un solo paziente (dal mockup) è Should, non Must. | D-44 |
| A-53 | ~~Codice di recupero~~ → scartato (D-47): il recupero usa la biometria o lo **sblocco del tablet**. | — |
| A-55 | **iOS fuori dall'MVP**: "solo Google Play per Android" è inteso come rinuncia all'App Store per ora (la codebase resta compatibile). | D-51 |
| A-54 | ✅ Confermata (D-48): si importa nell'app il backup creato su un altro dispositivo; un solo profilo per installazione. | — |

### Assunzioni risolte o superate
A-02 (sovrapposizioni → ammesse), A-03 (listino compilato da lei), A-05 (criterio di cassa: decisione nostra, D-11 non rilevante), A-06 (regole di addebito → rimosse: le disdette si eliminano), A-09 (CSV non necessario, D-22), A-12 (blocco dopo 5 minuti: confermato), A-14 (prenotazione dei pazienti: esclusa, l'app è solo per la fisioterapista), A-15 (usa Google Drive), A-16 (nessun modello di tablet specifico), A-17 e A-21 (niente orari di lavoro), A-22 (contanti e carta), A-23 (screenshot consentiti), A-24 (rete solo verso Google), A-25 (informativa fuori dall'ambito dell'app), A-26 (**superata**: il "da incassare" comprende le sedute future), A-29 (più cicli contemporanei: confermato), A-27 (un solo codice più la biometria se supportata: confermato, T-07), A-30 (superata: un'assenza si elimina dal calendario, D-20), A-32 (confermata: una seduta con più trattamenti è una sola visita, D-21), A-33 (superata: al commercialista vanno i pagamenti del mese, D-22).

## 3. Domande per la fisioterapista

### Risolte
| ID | Esito |
|---|---|
| D-01 | Nessun orario di lavoro: il calendario lo gestisce lei. |
| D-02 | Prezzi per trattamento, nella pagina che compila lei. |
| D-03 | Sovrapposizioni ammesse. |
| D-04 / D-04b | Prezzo modificabile nell'evento; anticipi sul ciclo; sedute del ciclo sempre aumentabili; **"da incassare" comprende le sedute future**. |
| D-05 | Le disdette non si gestiscono: la seduta si elimina dal calendario. |
| D-06 / C-02 | Contanti, carta (POS) e bonifico. |
| D-07 | Backup su Google Drive, settimanale o mensile. |
| D-08 | Il modello del tablet non è rilevante. |
| D-09 / D-09b | Numeri reali: promemoria il giorno prima. Testo di default scelto da noi (RF-PRO-01), modificabile nelle impostazioni. |
| D-10 / D-22 / C-03 | Al commercialista servono i **pagamenti** (nome e importo) del mese, del trimestre o dell'anno, in **Excel, CSV o PDF**. |
| D-14 | Si parte da zero: nessuna importazione. |
| D-20 | Un'assenza si elimina dal calendario: una visita in meno. Lo stato "Non presentato" è rimosso. |
| D-11, D-12, D-13, D-16, D-18 | Non rilevanti (l'app è solo per la fisioterapista). |
| D-15 / D-15b | Screenshot consentiti; blocco automatico dopo 5 minuti. |
| D-17 | Più metodi di sblocco: PIN, password, biometria. |
| D-19 | Sì, più cicli contemporanei, anche nello stesso appuntamento. |

### Ancora aperte (v0.5: piani di trattamento, cartella clinica, trimestri)

**Mockup**
- ~~D-37~~ Mockup ricevuti e analizzati in [10](10-revisione-mockup.md); gli scostamenti **C-01…C-10** sono stati decisi l'11/12/2026 (disdette eliminate, contanti/carta/bonifico, export Excel/CSV/PDF per mese/trimestre/anno, nessun orario, app per singoli professionisti, settimana obbligatoria, N rate, Home, prezzo concordato). Resta aperto solo C-08 (dimensione dei pulsanti), con la proposta 48 dp / 44 pt.

**App per singoli professionisti (C-05)**
- **D-41** Per le professioni con regole più severe (es. psicologi, minori) servono funzioni in più, o basta quanto previsto per la fisioterapista?
- ~~D-42~~ Risolta: app **a pagamento, 5–10 €**, venduta **solo su Google Play** (D-45, ADR-19).
- ~~D-43~~ Risolta: ogni professionista **reimposta il codice** da solo e **scarica un backup** da importare nell'app (RF-ACC-05, RF-BAK-03, RF-BAK-04).
- ~~D-45~~ Risolta: **solo Google Play**, per Android.
- ~~D-46~~ Risolta: niente APK per i clienti; gli APK servono solo per i test.
- ~~D-47~~ Risolta: **niente codice di recupero**; con il codice perso si sceglie un nuovo codice dopo la **biometria** o lo **sblocco del tablet**, con un backup immediato, senza perdere i dati (RF-ACC-05).
- ~~D-48~~ Risolta: si importa nell'app il **backup di un altro dispositivo**.
- **D-51** Confermi che la versione per **iPhone e iPad** (App Store) è rinviata a dopo l'MVP? (A-55)
- **D-49** Per vendere l'app ti serve una **partita IVA** o un inquadramento particolare? Da chiedere al tuo commercialista: Apple gestisce l'IVA verso l'acquirente, ma i ricavi sono tuoi.
- **D-50** Prezzo preciso e nome commerciale: **da decidere alla fine** (prima di M9); "Kinesis" andrà verificato come marchio libero nella categoria.
- **D-44** L'export per **un solo paziente** del mockup serve (es. per dare al paziente il riepilogo dei pagamenti), o basta l'export di tutti? (A-52)

**Piani di trattamento**
- ~~D-23~~ Risolta dal mockup: prezzo **unitario** per appuntamento.
- **D-28** Il mockup prenota le prestazioni di un percorso **una dopo l'altra** (prima la valutazione, poi le 10 tecar, poi la rieducazione). Va bene così, o a volte servono **alternate** (es. tecar il lunedì e rieducazione il giovedì) o **nella stessa seduta**?
- **D-31** La frequenza settimanale vale per tutto il piano o può essere diversa per ogni prestazione? Gli orari delle sedute sono di solito sempre gli stessi (es. lunedì e giovedì alle 18)?
- **D-30** Rate: quante rate si fanno di solito, ogni quanto (mensili? ogni 2 settimane?), con quale scadenza (data fissa, o legata alle sedute)? Si chiede un acconto iniziale?
- **D-36** Se un piano anticipato o a rate viene interrotto, cosa succede ai soldi già versati per sedute non fatte: credito per un altro piano, rimborso, o restano a lei? E può capitare di passare da "a seduta" ad "anticipato" a piano già iniziato?
- **D-38** Nell'avanzamento "importo pagato", vanno contate anche le sedute del piano pagate una per una, oppure il piano a seduta non ha bisogno della barra dell'importo?

**Cartella clinica**
- **D-24** Oltre agli allegati, servono **note cliniche** scritte nell'app (anamnesi, valutazioni, diario delle sedute)? (Oggi sono fuori scope.)
- **D-25** Quanti documenti pensa di caricare per paziente, e di che tipo (foto di fogli, PDF di referti, immagini diagnostiche grandi)? Quanto spazio libero ha sul suo Google Drive?
- **D-32** I quattro tipi (referto, immagine, prescrizione, consenso) bastano, o ne servono altri (es. certificato, lettera del medico, esercizi)?
- **D-33** Le capita di dover **inviare** un documento a qualcuno (medico, paziente)? Con quale canale?
- **D-34** I **consensi**: oggi come li raccoglie (moduli cartacei firmati da fotografare? PDF)? Le servirebbe in futuro farli firmare sul tablet?
- **D-35** Va bene che nelle schermate della cartella clinica **non si possano fare screenshot**?

**Privacy (obblighi della titolare, ora inevitabili con i dati sanitari)**
- **D-26** Per quanto tempo intende conservare la documentazione clinica dei pazienti che non vengono più?
- **D-27** Ha già un'informativa privacy per i pazienti e un registro dei trattamenti? Ha un consulente privacy (o l'ordine professionale fornisce modelli) per aggiornarli con la cartella digitale e il backup su Google Drive?

- **D-39** Il mockup non mostra le **Impostazioni** (sicurezza, backup, promemoria): vanno nel menu laterale o in un'icona in alto?
- **D-40** Nel tab *Dati anagrafici* il mockup ha **medico prescrittore** e **data del consenso privacy**: sono campi che compila sempre? Il medico va scelto da un elenco o scritto ogni volta?

**Report**
- **D-29** Per il trimestre il commercialista vuole un unico elenco dei pagamenti con il totale, i subtotali per mese, o un foglio per mese? Il trimestre è quello dell'anno solare (T1 = gennaio–marzo)?

## 4. Domande per lo sviluppatore (decisioni tecniche aperte)

- **T-01** SDK Expo di partenza.
- **T-02** Account EAS e custodia del keystore (serve anche per l'impronta SHA-1 di Google).
- **T-03** Conferma di A-04 (nessuno stato "da incassare" sul pagamento).
- **T-04** Esito degli spike sul calendario (ADR-04) e su SQLCipher + Drizzle (ADR-02/03).
- **T-05** Libreria KDF e calibrazione dei parametri.
- **T-06** Progetto Google Cloud: proprietario (consigliato un account dedicato all'app), classificazione di `drive.file`, pubblicazione in produzione.
- ~~T-07~~ Risolta: un solo codice (PIN o password) più la biometria, se il dispositivo la supporta.
- **T-08** Conferma di A-31: soglia dell'avviso di backup scaduto.
- **T-09** Esito dello spike F (fotocamera, EXIF, visualizzatore PDF, `FLAG_SECURE` per schermata) e scelta tra `react-native-pdf` e WebView con pdf.js.
- **T-10** Esito dello spike G (backup manifesto + blob su Drive con 2 GB) e conferma di `format_version = 2` del backup già in M3.
- **T-11** Aggiornamento dello schema Drizzle e rigenerazione della migrazione `0000_init` (non ancora rilasciata) con le entità della v0.5.
