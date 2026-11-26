/**
 * Schema del database (docs/04-modello-dati.md, v0.4).
 * Convenzioni: id UUID v7 testuali, istanti `*_at` in UTC ISO 8601, date `*_on` locali AAAA-MM-GG,
 * importi `*_cents` interi.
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

export const treatmentType = sqliteTable(
  'treatment_type',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    priceCents: integer('price_cents').notNull(),
    usualDurationMin: integer('usual_duration_min').notNull(),
    color: text('color').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: text('archived_at'),
    ...timestamps,
  },
  (t) => [
    check('treatment_price_non_negative', sql`${t.priceCents} >= 0`),
    check('treatment_duration_range', sql`${t.usualDurationMin} between 5 and 240`),
  ],
);

export const appointment = sqliteTable(
  'appointment',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    startAt: text('start_at').notNull(),
    endAt: text('end_at').notNull(),
    status: text('status', { enum: ['scheduled', 'done'] })
      .notNull()
      .default('scheduled'),
    notes: text('notes'),
    source: text('source', { enum: ['staff', 'import'] })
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

export const sessionSeries = sqliteTable(
  'session_series',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    treatmentTypeId: text('treatment_type_id')
      .notNull()
      .references(() => treatmentType.id),
    plannedCount: integer('planned_count').notNull(),
    startOn: text('start_on').notNull(),
    status: text('status', { enum: ['active', 'completed', 'interrupted'] })
      .notNull()
      .default('active'),
    closedAt: text('closed_at'),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('series_patient_idx').on(t.patientId, t.status),
    check('series_planned_positive', sql`${t.plannedCount} >= 1`),
  ],
);

export const seriesCountChange = sqliteTable('series_count_change', {
  id: text('id').primaryKey(),
  seriesId: text('series_id')
    .notNull()
    .references(() => sessionSeries.id, { onDelete: 'cascade' }),
  oldCount: integer('old_count').notNull(),
  newCount: integer('new_count').notNull(),
  changedAt: text('changed_at').notNull(),
});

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
    seriesId: text('series_id').references(() => sessionSeries.id),
    dueCents: integer('due_cents').notNull(),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index('item_appointment_idx').on(t.appointmentId),
    index('item_series_idx').on(t.seriesId),
    uniqueIndex('item_one_series_per_appointment')
      .on(t.appointmentId, t.seriesId)
      .where(sql`${t.seriesId} is not null`),
    check('item_due_non_negative', sql`${t.dueCents} >= 0`),
  ],
);

export const payment = sqliteTable(
  'payment',
  {
    id: text('id').primaryKey(),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    seriesId: text('series_id').references(() => sessionSeries.id),
    amountCents: integer('amount_cents').notNull(),
    paidOn: text('paid_on').notNull(),
    method: text('method', { enum: ['cash', 'card'] }).notNull(),
    kind: text('kind', { enum: ['payment', 'refund'] })
      .notNull()
      .default('payment'),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('payment_paid_on_idx').on(t.paidOn),
    index('payment_patient_idx').on(t.patientId),
    index('payment_series_idx').on(t.seriesId),
    check('payment_amount_positive', sql`${t.amountCents} > 0`),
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
    check('allocation_amount_positive', sql`${t.amountCents} > 0`),
  ],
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

export const backupLog = sqliteTable('backup_log', {
  id: text('id').primaryKey(),
  createdAt: text('created_at').notNull(),
  kind: text('kind', { enum: ['auto', 'manual', 'pre_migration', 'pre_restore'] }).notNull(),
  destination: text('destination', { enum: ['drive', 'file', 'local'] }).notNull(),
  remoteFileId: text('remote_file_id'),
  schemaVersion: integer('schema_version').notNull(),
  sizeBytes: integer('size_bytes'),
  keyGeneration: integer('key_generation').notNull(),
  status: text('status', { enum: ['ok', 'failed'] }).notNull(),
  errorCode: text('error_code'),
});

export const schema = {
  patient,
  treatmentType,
  appointment,
  appointmentItem,
  sessionSeries,
  seriesCountChange,
  payment,
  paymentAllocation,
  calendarClosure,
  setting,
  backupLog,
};

export type Schema = typeof schema;
