/**
 * Schema del database (docs/04-modello-dati.md, v0.6+; requisiti v0.9).
 * Convenzioni: id UUID v7 testuali, istanti `*_at` in UTC ISO 8601, date `*_on` locali AAAA-MM-GG,
 * importi `*_cents` interi. Nell'interfaccia il piano di trattamento si chiama "Percorso".
 */
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
};

export const patient = sqliteTable(
  'patient',
  {
    id: text('id').primaryKey(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phoneE164: text('phone_e164'),
    email: text('email'),
    taxCode: text('tax_code'),
    birthOn: text('birth_on'),
    address: text('address'),
    prescribingDoctor: text('prescribing_doctor'),
    privacyConsentOn: text('privacy_consent_on'),
    adminNotes: text('admin_notes'),
    searchKey: text('search_key').notNull(),
    lastUsedAt: text('last_used_at'),
    archivedAt: text('archived_at'),
    ...timestamps,
  },
  (t) => [
    index('patient_search_idx').on(t.searchKey),
    index('patient_last_used_idx').on(t.lastUsedAt),
    check('patient_names_not_empty', sql`length(${t.firstName}) > 0 and length(${t.lastName}) > 0`),
  ],
);

export const TREATMENT_KINDS = ['visit', 'session', 'check', 'online'] as const;

/** Prestazione del listino (RF-IMP-04). */
export const treatmentType = sqliteTable(
  'treatment_type',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    kind: text('kind', { enum: TREATMENT_KINDS }).notNull().default('session'),
    priceCents: integer('price_cents').notNull(),
    usualDurationMin: integer('usual_duration_min').notNull(),
    color: text('color').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    planEligible: integer('plan_eligible', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: text('archived_at'),
    ...timestamps,
  },
  (t) => [
    check('treatment_price_non_negative', sql`${t.priceCents} >= 0`),
    check('treatment_duration_range', sql`${t.usualDurationMin} between 5 and 240`),
    check('treatment_kind_values', sql`${t.kind} in ('visit', 'session', 'check', 'online')`),
  ],
);

export const PAYMENT_MODES = ['per_session', 'upfront', 'installments'] as const;
export const PLAN_STATUSES = ['active', 'completed', 'interrupted'] as const;

/** Percorso / piano di trattamento (RF-PIA). */
export const treatmentPlan = sqliteTable(
  'treatment_plan',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    title: text('title').notNull(),
    startOn: text('start_on').notNull(),
    weeklyFrequency: integer('weekly_frequency').notNull(),
    paymentMode: text('payment_mode', { enum: PAYMENT_MODES }).notNull().default('per_session'),
    installmentCount: integer('installment_count'),
    /** `monthly` oppure `weeks:N`. */
    installmentCadence: text('installment_cadence'),
    /** JSON: ultimo schema settimanale usato per generare le sedute. */
    scheduleRule: text('schedule_rule'),
    status: text('status', { enum: PLAN_STATUSES }).notNull().default('active'),
    closedAt: text('closed_at'),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('plan_patient_idx').on(t.patientId, t.status),
    check('plan_frequency_range', sql`${t.weeklyFrequency} between 1 and 7`),
    check(
      'plan_payment_mode_values',
      sql`${t.paymentMode} in ('per_session', 'upfront', 'installments')`,
    ),
    check('plan_status_values', sql`${t.status} in ('active', 'completed', 'interrupted')`),
    check(
      'plan_installments_consistent',
      sql`${t.paymentMode} <> 'installments' or coalesce(${t.installmentCount}, 0) >= 2`,
    ),
  ],
);

/** Riga del percorso: prestazione × numero di sedute × prezzo unitario concordato. */
export const planLine = sqliteTable(
  'plan_line',
  {
    id: text('id').primaryKey(),
    planId: text('plan_id')
      .notNull()
      .references(() => treatmentPlan.id),
    treatmentTypeId: text('treatment_type_id')
      .notNull()
      .references(() => treatmentType.id),
    sessionsCount: integer('sessions_count').notNull(),
    agreedPriceCents: integer('agreed_price_cents').notNull(),
    durationMin: integer('duration_min').notNull(),
    position: integer('position').notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('plan_line_unique_treatment').on(t.planId, t.treatmentTypeId),
    index('plan_line_plan_idx').on(t.planId, t.position),
    check('plan_line_sessions_positive', sql`${t.sessionsCount} >= 1`),
    check('plan_line_price_non_negative', sql`${t.agreedPriceCents} >= 0`),
    check('plan_line_duration_range', sql`${t.durationMin} between 5 and 240`),
  ],
);

export const planInstallment = sqliteTable(
  'plan_installment',
  {
    id: text('id').primaryKey(),
    planId: text('plan_id')
      .notNull()
      .references(() => treatmentPlan.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    dueOn: text('due_on').notNull(),
    amountCents: integer('amount_cents').notNull(),
    cancelledAt: text('cancelled_at'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('installment_number_unique').on(t.planId, t.number),
    index('installment_plan_due_idx').on(t.planId, t.dueOn),
    check('installment_amount_positive', sql`${t.amountCents} > 0`),
  ],
);

export const planChange = sqliteTable('plan_change', {
  id: text('id').primaryKey(),
  planId: text('plan_id')
    .notNull()
    .references(() => treatmentPlan.id, { onDelete: 'cascade' }),
  planLineId: text('plan_line_id').references(() => planLine.id, { onDelete: 'set null' }),
  field: text('field').notNull(),
  oldValue: text('old_value'),
  newValue: text('new_value'),
  changedAt: text('changed_at').notNull(),
});

export const appointment = sqliteTable(
  'appointment',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    startAt: text('start_at').notNull(),
    endAt: text('end_at').notNull(),
    /** Disdette e assenze non sono stati: l'appuntamento si elimina (C-01, D-20). */
    status: text('status', { enum: ['scheduled', 'done'] })
      .notNull()
      .default('scheduled'),
    notes: text('notes'),
    source: text('source', { enum: ['staff', 'plan', 'import'] })
      .notNull()
      .default('staff'),
    statusChangedAt: text('status_changed_at'),
    reminderOpenedAt: text('reminder_opened_at'),
    ...timestamps,
  },
  (t) => [
    index('appointment_start_idx').on(t.startAt),
    index('appointment_patient_start_idx').on(t.patientId, t.startAt),
    index('appointment_status_start_idx').on(t.status, t.startAt),
    check('appointment_end_after_start', sql`${t.endAt} > ${t.startAt}`),
    check('appointment_status_values', sql`${t.status} in ('scheduled', 'done')`),
  ],
);

/** Voce della seduta: una prestazione con il suo prezzo e, se c'è, la riga del percorso. */
export const appointmentItem = sqliteTable(
  'appointment_item',
  {
    id: text('id').primaryKey(),
    appointmentId: text('appointment_id')
      .notNull()
      .references(() => appointment.id, { onDelete: 'cascade' }),
    treatmentTypeId: text('treatment_type_id')
      .notNull()
      .references(() => treatmentType.id),
    planLineId: text('plan_line_id').references(() => planLine.id),
    dueCents: integer('due_cents').notNull(),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index('item_appointment_idx').on(t.appointmentId),
    index('item_plan_line_idx').on(t.planLineId),
    uniqueIndex('item_one_line_per_appointment')
      .on(t.appointmentId, t.planLineId)
      .where(sql`${t.planLineId} is not null`),
    check('item_due_non_negative', sql`${t.dueCents} >= 0`),
  ],
);

export const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer'] as const;

export const payment = sqliteTable(
  'payment',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    /** Valorizzato per anticipi e rate di un percorso. */
    planId: text('plan_id').references(() => treatmentPlan.id),
    amountCents: integer('amount_cents').notNull(),
    paidOn: text('paid_on').notNull(),
    method: text('method', { enum: PAYMENT_METHODS }).notNull(),
    kind: text('kind', { enum: ['payment', 'refund'] })
      .notNull()
      .default('payment'),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('payment_paid_on_idx').on(t.paidOn),
    index('payment_patient_idx').on(t.patientId),
    index('payment_plan_idx').on(t.planId),
    check('payment_amount_positive', sql`${t.amountCents} > 0`),
    check('payment_method_values', sql`${t.method} in ('cash', 'card', 'bank_transfer')`),
  ],
);

export const paymentAllocation = sqliteTable(
  'payment_allocation',
  {
    id: text('id').primaryKey(),
    paymentId: text('payment_id')
      .notNull()
      .references(() => payment.id, { onDelete: 'cascade' }),
    appointmentItemId: text('appointment_item_id')
      .notNull()
      .references(() => appointmentItem.id, { onDelete: 'cascade' }),
    amountCents: integer('amount_cents').notNull(),
    ...timestamps,
  },
  (t) => [
    index('allocation_payment_idx').on(t.paymentId),
    index('allocation_item_idx').on(t.appointmentItemId),
    uniqueIndex('allocation_unique_pair').on(t.paymentId, t.appointmentItemId),
    check('allocation_amount_positive', sql`${t.amountCents} > 0`),
  ],
);

export const DOCUMENT_KINDS = ['report', 'image', 'prescription', 'consent'] as const;

/** Documento della cartella clinica (uno o più file cifrati, RF-DOC). */
export const document = sqliteTable(
  'document',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    planId: text('plan_id').references(() => treatmentPlan.id, { onDelete: 'set null' }),
    kind: text('kind', { enum: DOCUMENT_KINDS }).notNull(),
    title: text('title').notNull(),
    documentOn: text('document_on').notNull(),
    filesCount: integer('files_count').notNull(),
    totalSizeBytes: integer('total_size_bytes').notNull(),
    source: text('source', { enum: ['file', 'camera'] }).notNull(),
    notes: text('notes'),
    deletedAt: text('deleted_at'),
    ...timestamps,
  },
  (t) => [
    index('document_patient_date_idx').on(t.patientId, t.documentOn),
    index('document_patient_kind_idx').on(t.patientId, t.kind),
    index('document_plan_idx').on(t.planId),
    index('document_deleted_idx').on(t.deletedAt),
    check('document_kind_values', sql`${t.kind} in ('report', 'image', 'prescription', 'consent')`),
    check('document_files_positive', sql`${t.filesCount} >= 1`),
    check('document_title_length', sql`length(${t.title}) between 1 and 120`),
  ],
);

export const documentFile = sqliteTable(
  'document_file',
  {
    id: text('id').primaryKey(),
    documentId: text('document_id')
      .notNull()
      .references(() => document.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    mimeType: text('mime_type', { enum: ['application/pdf', 'image/jpeg', 'image/png'] }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    pageCount: integer('page_count'),
    vaultFile: text('vault_file').notNull(),
    /** Chiave AES-256 del file (hex): protetta solo da SQLCipher (ADR-16). */
    contentKey: text('content_key').notNull(),
    contentNonce: text('content_nonce').notNull(),
    contentSha256: text('content_sha256').notNull(),
    thumbFile: text('thumb_file'),
    thumbNonce: text('thumb_nonce'),
    ...timestamps,
  },
  (t) => [
    index('document_file_doc_idx').on(t.documentId, t.position),
    uniqueIndex('document_file_vault_unique').on(t.vaultFile),
    check('document_file_size_limit', sql`${t.sizeBytes} between 1 and 26214400`),
  ],
);

export const documentEvent = sqliteTable(
  'document_event',
  {
    id: text('id').primaryKey(),
    documentId: text('document_id').references(() => document.id, { onDelete: 'set null' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    action: text('action', {
      enum: ['added', 'opened', 'shared', 'exported', 'deleted', 'restored', 'purged'],
    }).notNull(),
    at: text('at').notNull(),
  },
  (t) => [index('document_event_patient_idx').on(t.patientId, t.at)],
);

export const calendarClosure = sqliteTable('calendar_closure', {
  id: text('id').primaryKey(),
  startOn: text('start_on').notNull(),
  endOn: text('end_on').notNull(),
  label: text('label'),
  ...timestamps,
});

export const setting = sqliteTable('setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Indice locale dei blob già caricati su Drive (backup incrementale, ADR-17). Non va nel backup. */
export const backupBlob = sqliteTable('backup_blob', {
  sha256: text('sha256').primaryKey(),
  driveFileId: text('drive_file_id').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  uploadedAt: text('uploaded_at').notNull(),
});

export const backupLog = sqliteTable('backup_log', {
  id: text('id').primaryKey(),
  createdAt: text('created_at').notNull(),
  kind: text('kind', {
    enum: ['auto', 'manual', 'pre_migration', 'pre_restore', 'pre_reset'],
  }).notNull(),
  destination: text('destination', { enum: ['drive', 'file', 'local'] }).notNull(),
  remoteFileId: text('remote_file_id'),
  schemaVersion: integer('schema_version').notNull(),
  documentsCount: integer('documents_count'),
  sizeBytes: integer('size_bytes'),
  keyGeneration: integer('key_generation').notNull(),
  status: text('status', { enum: ['ok', 'failed'] }).notNull(),
  errorCode: text('error_code'),
});

export const schema = {
  patient,
  treatmentType,
  treatmentPlan,
  planLine,
  planInstallment,
  planChange,
  appointment,
  appointmentItem,
  payment,
  paymentAllocation,
  document,
  documentFile,
  documentEvent,
  calendarClosure,
  setting,
  backupBlob,
  backupLog,
};

export type Schema = typeof schema;
