/** Tutti i testi dell'interfaccia (A-13). */
import type { PersonTerm } from '../data/repositories/settings';
import type { AccessCodeProblem } from '../domain/security';

export const it = {
  app: { name: 'Kinesis' },
  lock: {
    title: 'Kinesis è bloccata',
    enterPin: 'Inserisci il PIN',
    enterPassword: 'Inserisci la password',
    unlock: 'Sblocca',
    useBiometrics: 'Usa impronta o volto',
    biometricsPrompt: 'Sblocca Kinesis',
    wrongCode: 'Codice errato.',
    blockedFor: (seconds: number) => `Troppi tentativi. Riprova tra ${seconds} secondi.`,
  },
  setup: {
    title: 'Benvenuta in Kinesis',
    intro:
      'Scegli il codice che proteggerà l’app. Lo stesso codice cifra anche i backup: se lo dimentichi, i backup non si potranno più aprire.',
    chooseKind: 'Tipo di codice',
    pin: 'PIN (almeno 6 cifre)',
    password: 'Password (consigliata)',
    code: 'Codice',
    confirm: 'Ripeti il codice',
    mismatch: 'I due codici non coincidono.',
    save: 'Continua',
    biometricsNote: 'Dopo potrai sbloccare l’app anche con impronta o volto.',
  },
  codeProblems: {
    pin_too_short: 'Il PIN deve avere almeno 6 cifre.',
    pin_not_numeric: 'Il PIN può contenere solo cifre.',
    pin_too_simple: 'PIN troppo semplice: evita cifre ripetute o in sequenza.',
    password_too_short: 'La password deve avere almeno 8 caratteri.',
    password_needs_letter_and_digit: 'La password deve contenere lettere e numeri.',
    password_too_common: 'Password troppo comune: scegline un’altra.',
  } satisfies Record<AccessCodeProblem, string>,
  error: {
    title: 'Si è verificato un errore',
    retry: 'Riprova',
  },
  webPreview: {
    banner:
      'Anteprima web di sviluppo: dati salvati nel browser NON cifrati, niente biometria. Usare solo dati di prova.',
  },
  home: {
    calendarSpike: 'Spike calendario (B)',
    diagnostics: 'Diagnostica (spike A e C)',
    lockNow: 'Blocca ora',
    greeting: (hour: number) =>
      hour < 13 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera',
    comingSoon:
      'Agenda di oggi, prossimo appuntamento e incassi del mese arrivano con calendario e pagamenti (M2 e M4).',
    counts: (patients: number, treatments: number) =>
      `${patients} ${patients === 1 ? 'paziente attivo' : 'pazienti attivi'} · ${treatments} ${treatments === 1 ? 'prestazione' : 'prestazioni'}`,
    goTo: 'Vai a',
  },
  nav: {
    menu: 'Menu principale',
    newAppointment: 'Nuovo appuntamento',
    home: 'Home',
    calendar: 'Calendario',
    patients: 'Pazienti',
    treatments: 'Prestazioni',
    reports: 'Report',
    settings: 'Impostazioni',
  },
  placeholder: {
    calendar: 'Il calendario vero arriva in M2. Intanto puoi provare il calendario dello spike B.',
    reports: 'I report incassi arrivano in M7, dopo pagamenti e percorsi.',
    openSpike: 'Apri lo spike del calendario',
  },
  settings: {
    title: 'Impostazioni',
    devTools: 'Strumenti di sviluppo (M0)',
    lock: 'Blocca ora',
  },
  patients: {
    title: 'Pazienti',
    active: (n: number) => `${n} ${n === 1 ? 'attivo' : 'attivi'}`,
    new: 'Nuovo paziente',
    search: 'Cerca per nome, telefono o codice fiscale',
    filters: { active: 'Attivi', archived: 'Archiviati', all: 'Tutti' },
    emptyTitle: 'Nessun paziente',
    emptyBody: 'Aggiungi il primo paziente con "Nuovo paziente".',
    noResults: 'Nessun paziente corrisponde alla ricerca.',
    selectHint: 'Seleziona un paziente dall’elenco oppure creane uno nuovo.',
    since: (date: string) => `Paziente dal ${date}`,
    archivedBadge: 'Archiviato',
    tabs: {
      appointments: 'Appuntamenti e pagamenti',
      plans: 'Percorsi',
      records: 'Cartella clinica',
      details: 'Dati anagrafici',
    },
    tabComing: {
      appointments: 'Appuntamenti e pagamenti arrivano con il calendario (M2) e i pagamenti (M4).',
      plans: 'I percorsi arrivano in M5.',
      records: 'La cartella clinica arriva in M6.',
    },
    fields: {
      firstName: 'Nome *',
      lastName: 'Cognome *',
      phone: 'Telefono',
      email: 'Email',
      taxCode: 'Codice fiscale',
      birthOn: 'Data di nascita',
      address: 'Indirizzo',
      prescribingDoctor: 'Medico prescrittore',
      privacyConsentOn: 'Consenso privacy firmato il',
      adminNotes: 'Note amministrative',
    },
    notesHint: 'Non inserire informazioni cliniche: per quelle c’è la cartella clinica.',
    errors: {
      first_name_required: 'Il nome è obbligatorio.',
      last_name_required: 'Il cognome è obbligatorio.',
      phone_invalid: 'Numero di telefono non valido.',
      notes_too_long: 'Massimo 1.000 caratteri.',
      date_invalid: 'Data non valida: usa gg/mm/aaaa.',
    },
    warnings: {
      tax_code_format: 'Il codice fiscale non sembra nel formato corretto.',
      tax_code_checksum: 'Il carattere di controllo del codice fiscale non torna: controllalo.',
      email_invalid: 'L’email non sembra valida.',
    },
    duplicateTitle: 'Possibile duplicato',
    duplicateBody: 'Esiste già un paziente con lo stesso nome, telefono o codice fiscale:',
    saveAnyway: 'Salva comunque',
    save: 'Salva',
    saved: 'Salvato.',
    cancel: 'Annulla',
    edit: 'Modifica',
    archive: 'Archivia',
    archiveConfirm: 'Conferma archiviazione',
    unarchive: 'Riattiva',
    delete: 'Elimina definitivamente',
    deleteConfirm: 'Conferma eliminazione',
    hasHistory: 'Il paziente ha uno storico: si può solo archiviare.',
    futureAppointments: (n: number) =>
      `Attenzione: ha ${n} ${n === 1 ? 'appuntamento futuro' : 'appuntamenti futuri'} in calendario.`,
    whatsapp: 'WhatsApp',
    back: 'Pazienti',
  },
  treatments: {
    title: 'Prestazioni',
    intro:
      'Visite, sedute, controlli e consulenze che offri: durata e prezzo vengono proposti quando fissi un appuntamento.',
    practice: 'Tipo di studio',
    practiceHint:
      'Parti da un modello, poi modifica liberamente. Le prestazioni già presenti non vengono toccate.',
    applied: (n: number) =>
      n === 0 ? 'Nessuna prestazione da aggiungere.' : `Aggiunte ${n} prestazioni dal modello.`,
    toPrice: 'Prezzo da compilare',
    columns: {
      name: 'Prestazione',
      kind: 'Tipo',
      duration: 'Durata',
      price: 'Prezzo',
      month: 'Questo mese',
      active: 'Attiva',
    },
    new: 'Nuova prestazione',
    edit: 'Modifica prestazione',
    fields: {
      name: 'Nome',
      kind: 'Tipo',
      duration: 'Durata',
      customDuration: 'Altra durata (minuti)',
      price: 'Prezzo per appuntamento (€)',
      color: 'Colore nel calendario',
      planEligible: 'Proponibile in un percorso',
    },
    errors: {
      name_required: 'Il nome è obbligatorio.',
      name_too_long: 'Massimo 60 caratteri.',
      price_required: 'Inserisci un prezzo valido, es. 45 o 45,50.',
      duration_invalid: 'Durata tra 5 e 240 minuti, a passi di 5.',
      name_duplicate: 'Esiste già una prestazione con questo nome.',
    },
    remove: 'Elimina',
    removeConfirm: 'Conferma',
    archived: 'Archiviata: è usata in appuntamenti o percorsi.',
    empty: 'Nessuna prestazione. Scegli un tipo di studio o aggiungine una.',
    minutes: (n: number) => `${n} min`,
    times: (n: number) => (n === 0 ? '—' : `${n}`),
  },
  profile: {
    title: 'Profilo',
    fullName: 'Nome e cognome *',
    studioName: 'Nome dello studio',
    contact: 'Recapito (telefono o email dello studio)',
    hint: 'Compare nell’intestazione dei PDF esportati e fa parte del backup.',
    errors: {
      full_name_required: 'Il nome è obbligatorio.',
      too_long: 'Massimo 120 caratteri per campo.',
    },
    term: 'Come chiami le persone che segui?',
    saved: 'Profilo salvato.',
  },
  onboarding: {
    step: (n: number, total: number) => `Passo ${n} di ${total}`,
    profileTitle: 'Chi sei',
    profileIntro: 'Questi dati restano sul dispositivo e servono per i documenti che esporti.',
    practiceTitle: 'Il tuo studio',
    practiceIntro:
      'Scegli il tipo di studio: ti proponiamo un elenco di prestazioni da cui partire. Puoi cambiare tutto anche dopo.',
    servicesTitle: 'Le tue prestazioni',
    servicesIntro:
      'Controlla i prezzi e togli le prestazioni che non offri. Potrai modificarle in Prestazioni.',
    include: 'Offro questa prestazione',
    next: 'Avanti',
    back: 'Indietro',
    finish: 'Inizia a usare Kinesis',
    skipServices: 'Le prestazioni si possono aggiungere anche più tardi.',
    pricesMissing: 'Inserisci un prezzo valido per le prestazioni selezionate.',
  },
} as const;

/** Etichette per il termine scelto (RF-IMP-09 CA2). */
export const personTermLabels: Record<
  PersonTerm,
  {
    plural: string;
    singular: string;
    newOne: string;
    active: (n: number) => string;
    option: string;
  }
> = {
  patients: {
    plural: 'Pazienti',
    singular: 'paziente',
    newOne: 'Nuovo paziente',
    active: (n) => `${n} ${n === 1 ? 'attivo' : 'attivi'}`,
    option: 'Pazienti',
  },
  clients: {
    plural: 'Clienti',
    singular: 'cliente',
    newOne: 'Nuovo cliente',
    active: (n) => `${n} ${n === 1 ? 'attivo' : 'attivi'}`,
    option: 'Clienti',
  },
  assisted: {
    plural: 'Assistiti',
    singular: 'assistito',
    newOne: 'Nuovo assistito',
    active: (n) => `${n} ${n === 1 ? 'attivo' : 'attivi'}`,
    option: 'Assistiti',
  },
};
