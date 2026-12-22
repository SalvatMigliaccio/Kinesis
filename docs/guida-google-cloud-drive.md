# Guida — Progetto Google Cloud per il backup su Google Drive

> Stato: 22/12/2026 — **progetto creato**: Drive API attiva, `drive.file` tra gli ambiti non sensibili, client Android (EAS) e client Web creati, app in test. ID client Web in `app.json` → `extra.googleWebClientId`. Prossimo passo: pubblicazione in produzione (passo 8) quando le prove sul tablet funzionano.
>
> Da fare **una volta sola**, dallo sviluppatore. Serve a registrare l'app Kinesis presso Google; ogni utente poi collega **il proprio** account Google e salva i backup nel **proprio** Drive (C-12, C-13, ADR-11). Il progetto non dà accesso ai dati degli utenti.
>
> I nomi dei menu vengono dalle pagine di aiuto di Google (console "Google Auth Platform") e possono cambiare leggermente nell'interfaccia: se una voce non c'è con lo stesso nome, cerca quella con il significato più vicino.

## Valori di Kinesis da usare

| Voce | Valore |
|---|---|
| Nome dell'app (consenso Google) | `Kinesis` (provvisorio: nome definitivo da decidere, D-50) |
| Nome del pacchetto Android | `app.kinesis.gestionale` (da `app.json`) |
| Permesso (scope) | `https://www.googleapis.com/auth/drive.file` — solo i file creati dall'app |
| API da attivare | Google Drive API |
| Tipo di utenti | Esterno (External) |

> ⚠️ Il **nome del pacchetto** non si può cambiare dopo la pubblicazione su Google Play. Se pensi di cambiarlo (insieme al nome dell'app), conviene deciderlo prima del passo 6: i client OAuth sono legati a quel nome.

## 0. Prima di iniziare

1. **Un account Google dedicato all'app** (es. `kinesis.app@gmail.com`), non quello personale: la sua email compare agli utenti come contatto dello sviluppatore e resta il proprietario del progetto.
2. **Accesso a EAS** e almeno una build (va bene quella di sviluppo), così EAS genera la chiave di firma Android:
   ```powershell
   npx eas-cli@latest login
   ```
   ```powershell
   npx eas-cli@latest build --profile development --platform android
   ```
3. Tieni a portata di mano un posto dove annotare due valori: **SHA-1** della chiave di firma e **ID client Web** (passi 6 e 7).

## 1. Crea il progetto

1. Apri <https://console.cloud.google.com> con l'account dedicato e accetta i termini.
2. In alto, apri il **selettore dei progetti** → **Nuovo progetto**.
3. Nome: `Kinesis`. Organizzazione: nessuna. → **Crea**, poi selezionalo.

## 2. Attiva la Google Drive API

1. Menu ☰ → **API e servizi** → **Libreria**.
2. Cerca **Google Drive API** → aprila → **Abilita**.

È gratuita; i limiti di utilizzo sono ampiamente sufficienti per un backup ogni tanto.

## 3. Branding (la schermata che vede l'utente)

Menu ☰ → **Google Auth Platform** (oppure *API e servizi → Schermata consenso OAuth*). Se è la prima volta, ti chiede di **iniziare la configurazione**: compila e prosegui.

Nella sezione **Branding**:

| Campo | Cosa mettere |
|---|---|
| Nome dell'app | `Kinesis` |
| Email per l'assistenza utenti | l'email dell'account dedicato |
| Logo | **lascialo vuoto** per ora (un logo richiede la verifica del brand) |
| Home page, Informativa privacy, Termini | vedi il riquadro qui sotto |
| Domini autorizzati | il dominio del sito, se ce l'hai |
| Contatti dello sviluppatore | l'email dell'account dedicato |

> **Sito e informativa privacy.** Per mostrare il **nome** "Kinesis" (e il logo) a tutti gli utenti, Google chiede la *verifica del brand*: una home page su un **dominio di tua proprietà** che descrive l'app, e un'**informativa privacy** collegata dalla home page e dalla schermata di consenso, che spieghi come si usano i dati Google. Un link alla scheda di Google Play non vale come home page.
> - Senza verifica del brand l'accesso **funziona lo stesso**: la schermata mostra il dominio invece del nome.
> - Il sito e l'informativa servono comunque anche per Google Play (ADR-19). Il testo dell'informativa lo posso preparare io (dati solo sul tablet, backup cifrato nel Drive dell'utente, nessun server).
> - Si può fare anche dopo: per iniziare a provare non serve.

## 4. Audience (chi può usare l'app)

1. Sezione **Audience** → tipo di utenti **Esterno** (*External*).
   - Non scegliere *Personale/Interno*: vale solo per il tuo account e non si può più cambiare in Esterno.
2. Finché l'app è **in test**, aggiungi gli **utenti di test** (massimo 100): il tuo account e quello della fisioterapista per le prove.
   - In test le autorizzazioni **scadono dopo 7 giorni**: bisognerà ricollegare Drive ogni settimana. Va bene per le prove, non per l'uso reale (passo 8).

## 5. Data Access (il permesso su Drive)

1. Sezione **Data Access** → **Aggiungi o rimuovi ambiti** (*Add or remove scopes*).
2. Cerca e spunta `.../auth/drive.file` ("vedere, modificare, creare ed eliminare solo i file di Google Drive che usi con questa app") → **Aggiorna** → **Salva**.
   - Se non compare, controlla di aver attivato la Drive API (passo 2) oppure usa **Aggiungi ambiti manualmente** e incolla `https://www.googleapis.com/auth/drive.file`.
3. **Annota in quale gruppo finisce** (*Non sensibili*, *Sensibili* o *Con restrizioni*). Ci aspettiamo **non sensibili**: in quel caso non serve la verifica dell'app da parte di Google. Se risultasse *sensibile*, fermati e dimmelo prima di pubblicare.

> Non aggiungere altri ambiti (niente `drive` completo, niente contatti o calendario): più permessi chiedi, più Google controlla e più l'utente si insospettisce.

## 6. Client Android (uno per ogni chiave di firma)

Il client Android lega il progetto all'app tramite **nome del pacchetto** e **impronta SHA-1** della chiave con cui l'app è firmata. Serve un client per **ogni** chiave.

### 6a. Chiave di EAS (build di sviluppo e APK di prova)

1. Leggi la SHA-1:
   ```powershell
   npx eas-cli@latest credentials -p android
   ```
   Scegli il profilo (`development`), poi **Keystore** → mostra i dettagli: copia la riga **SHA1** (formato `AB:CD:…`, 20 coppie).
2. Nella console → sezione **Clients** → **Crea client** → tipo **Android**:
   - Nome: `Kinesis Android (EAS)`
   - Nome del pacchetto: `app.kinesis.gestionale`
   - Impronta certificato SHA-1: quella appena copiata
   - → **Crea**.

### 6b. Chiave di Google Play (quando l'app sarà su Play)

Con la firma gestita da Google Play, gli utenti installano l'app firmata da **Google**, non da EAS: serve un secondo client.

1. Play Console → la tua app → **Configurazione** (*Setup*) → **Integrità app / Firma dell'app** (*App signing*) → copia lo **SHA-1** sotto *Certificato della chiave di firma dell'app*.
2. Console Google Cloud → **Clients** → **Crea client** → **Android**, nome `Kinesis Android (Google Play)`, stesso pacchetto, questo SHA-1.

> Se una SHA-1 manca o è sbagliata, l'accesso Google fallisce con l'errore `DEVELOPER_ERROR` (codice 10). È il problema più comune: R-08 nel registro dei rischi.

## 7. Client Web (serve alla libreria di accesso)

La libreria che useremo (`@react-native-google-signin/google-signin`) chiede anche un **ID client di tipo Web** nella configurazione. Non è un sito: è solo un identificativo.

1. **Clients** → **Crea client** → tipo **Applicazione web**.
2. Nome: `Kinesis (configurazione app)`. **Non** aggiungere origini né URI di reindirizzamento. → **Crea**.
3. Copia l'**ID client** (finisce con `.apps.googleusercontent.com`).
   - Google mostra anche un **client secret**: **non serve, non copiarlo e non mandarlo a nessuno**. L'app non lo usa.

## 8. Pubblicazione in produzione

Quando le prove funzionano e l'informativa privacy è online:

1. Sezione **Audience** → **Pubblica app** (*Publish app*) → conferma.
2. Con il solo ambito `drive.file` (non sensibile) la pubblicazione è immediata e le autorizzazioni **non scadono più dopo 7 giorni**.
3. Facoltativo: **Branding** → **Verifica il brand** (controllo automatico, di solito pochi minuti) → **Pubblica il branding**, per mostrare nome e logo.

## 9. Cosa mandarmi

| Cosa | Esempio | È segreto? |
|---|---|---|
| ID client **Web** | `1234567890-abc…apps.googleusercontent.com` | No: finisce nella configurazione dell'app |
| Conferma che il client Android **EAS** esiste, con la sua SHA-1 | `AB:CD:…` | No |
| Gruppo in cui è finito `drive.file` | *Non sensibili* | — |
| Stato della pubblicazione | *In test* o *In produzione* | — |

**Non mandarmi** password, il *client secret* o file JSON di credenziali: non servono.

## 10. Cosa farò io dopo

1. ✅ Aggiungere la libreria di accesso Google e il suo plugin in `app.json` (richiede una nuova build di sviluppo: non funziona in Expo Go).
2. ✅ "Collega Google Drive" / "Scollega" in Impostazioni → Backup.
3. ✅ "Salva su Google Drive": crea la cartella "Kinesis Backup", carica il backup cifrato, verifica la dimensione su Drive (l'integrità la controllano il tag AES-GCM e gli hash dei documenti al ripristino), tiene le ultime 10 copie.
4. ✅ Ripristino dall'**elenco dei backup su Drive**.
5. Prova sul tablet: collegamento, salvataggio, disinstallazione e reinstallazione, ripristino da Drive (DoD della M3).

## Note da verificare durante le prove

- Se l'ID client Web sia davvero necessario per ottenere il permesso su Drive dal tablet: la documentazione della libreria lo indica per l'`idToken` e l'accesso offline; lo creiamo comunque per non bloccarci.
- Che dopo una reinstallazione l'app veda ancora i backup creati prima (con `drive.file` è atteso di sì, se il client è lo stesso).
- La classificazione di `drive.file` mostrata dalla console (passo 5).
