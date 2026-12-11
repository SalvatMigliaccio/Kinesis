# Mockup grafici di Kinesis

Mockup delle schermate principali dell'app, da usare come riferimento visivo per l'interfaccia in React Native / Expo.

- Mockup interattivi online (Play per navigare): https://claude.ai/artifact/W98vj4tmzSfVt3St2e7jiY
- `design-tokens.json`: colori, font, raggi, spaziature da riportare nel tema dell'app.
- `sorgenti/`: file sorgente dei mockup (formato `.dc.html` del canvas di Claude). Servono come riferimento per struttura, testi e dati d'esempio; non sono codice da riusare così com'è.

I dati nei mockup (pazienti, importi, appuntamenti) sono inventati.

## Principi

- Stile ispirato a Google Calendar: bianco, celeste chiaro (`#D3E3FD`), celeste scuro (`#0B57D0`). Font Inter.
- Pensata per tablet in orizzontale (menu laterale) e responsive su smartphone (barra di navigazione in basso + pulsante "+").
- Target touch minimi 44 px; azioni frequenti (nuovo appuntamento, segna pagato) in 2-3 tocchi.
- App generica per studi professionali (fisioterapisti, medici, psicologi, nutrizionisti, osteopati…): le prestazioni non sono specifiche di una professione.

## Schermate

| File | Schermata | Contenuto principale |
|---|---|---|
| `Main.dc.html` | Home | Giorno e ora correnti, prossimo appuntamento (promemoria WhatsApp, apri scheda), agenda del giorno con stati, incassi del mese, accesso rapido a Calendario / Pazienti / Prestazioni / Report |
| `Calendario.dc.html` | Calendario | Vista settimana stile Google Calendar (giorno/settimana/mese), colori per prestazione, appuntamenti disdetti tratteggiati, linea dell'ora attuale, slot libero prenotabile |
| `Pazienti.dc.html` | Pazienti | Elenco con ricerca e filtri; scheda con 4 tab: Appuntamenti e pagamenti, Percorsi, Cartella clinica, Dati anagrafici |
| `PazientiCartella.dc.html` | Cartella clinica | Caricamento PDF/immagini o foto dalla fotocamera, filtri per tipo (referti, immagini, prescrizioni, consensi), griglia documenti |
| `PazientiPiano.dc.html` | Nuovo percorso | Righe prestazione × numero appuntamenti × prezzo, totale automatico, frequenza settimanale, modalità di pagamento (a seduta / anticipato / rate), generazione appuntamenti in calendario |
| `Prestazioni.dc.html` | Prestazioni | Modello di partenza per tipo di studio (Fisioterapia, Medico specialista, Psicologia, Nutrizione, Osteopatia, Altro), termine per chi si segue (Pazienti / Clienti / Assistiti), tabella con tipo (Visita, Seduta, Controllo, Online), durata, prezzo; modulo nuova prestazione |
| `Report.dc.html` | Report incassi | Filtri Anno / Trimestre / Mese e per paziente; KPI, grafico mensile cliccabile, metodi di pagamento, classifica per paziente o dettaglio pagamenti del paziente |
| `ReportEsporta.dc.html` | Esporta | Finestra di esportazione: periodo (mese, trimestre, anno), pazienti (tutti o uno), formato (Excel, CSV, PDF), riepilogo e nome file |
| `HomeTelefono.dc.html` | Home smartphone | Versione telefono della Home |

## Note per lo sviluppo

- Il prezzo concordato di un percorso va salvato nella riga del percorso, non letto dal listino: se il listino cambia, i percorsi già concordati non cambiano.
- I report si calcolano dai pagamenti per data di incasso; il trimestre è T1 gen–mar, T2 apr–giu, T3 lug–set, T4 ott–dic.
- Nome del file esportato: `incassi_<periodo>[_<paziente>].<formato>`, es. `incassi_novembre-2026_marco-esposito.xlsx`.
- La cartella clinica contiene dati sanitari (art. 9 GDPR): file cifrati sul dispositivo e inclusi nel backup cifrato.
- I modelli di prestazioni per tipo di studio sono solo un punto di partenza: tutto resta modificabile.
