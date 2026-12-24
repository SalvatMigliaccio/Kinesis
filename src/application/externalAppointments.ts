/**
 * Casi d'uso degli appuntamenti esterni / convenzionati: solo promemoria in calendario.
 * Vivono nell'archivio cifrato separato (`externalStore`), **mai nel database**: non toccano
 * anagrafica, appuntamenti normali, percorsi o pagamenti. La nota non va mai nei log.
 */
import { listAppointmentsBetween } from '../data/repositories/appointments';
import { endFromDuration } from '../domain/appointments';
import {
  cleanNote,
  countOverlaps,
  externalBetween,
  generateExternalCycle,
  isEnded,
  validateExternal,
  validateExternalCycle,
  type ExternalAppointment,
  type ExternalCycleInput,
  type ExternalCycleSession,
  type ExternalError,
  type ExternalInput,
} from '../domain/externalAppointments';
import type { AppContext } from './context';
import type { ExternalStore } from './externalStore';

export type ExternalSaveResult =
  { ok: true; id: string } | { ok: false; errors: (ExternalError | 'not_found')[] };

export function listExternalBetween(
  store: ExternalStore,
  fromIso: string,
  toIso: string,
): ExternalAppointment[] {
  return externalBetween(store.all(), fromIso, toIso);
}

export function getExternalAppointment(
  store: ExternalStore,
  id: string,
): ExternalAppointment | undefined {
  return store.all().find((a) => a.id === id);
}

/** Prossimo esterno che inizia dopo `nowIso` (Home, "Prossimo appuntamento"). */
export function nextExternal(
  store: ExternalStore,
  nowIso: string,
): ExternalAppointment | undefined {
  return store.all().find((a) => a.startAt > nowIso);
}

/** Nuovo appuntamento esterno singolo. Le sovrapposizioni sono ammesse, come per i normali. */
export function createExternal(
  ctx: AppContext,
  store: ExternalStore,
  input: ExternalInput,
): ExternalSaveResult {
  const errors = validateExternal(input);
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  store.replace([
    ...store.all(),
    {
      id,
      startAt: new Date(input.startAt).toISOString(),
      endAt: endFromDuration(input.startAt, input.durationMin),
      note: cleanNote(input.note),
      cycleId: null,
      sessionNumber: null,
      sessionTotal: null,
    },
  ]);
  return { ok: true, id };
}

function patch(store: ExternalStore, id: string, values: Partial<ExternalAppointment>): void {
  store.replace(store.all().map((a) => (a.id === id ? { ...a, ...values } : a)));
}

/** Modifica di una sola seduta: le altre del ciclo, numerazione compresa, non cambiano. */
export function updateExternal(
  store: ExternalStore,
  id: string,
  input: ExternalInput,
): ExternalSaveResult {
  if (!getExternalAppointment(store, id)) return { ok: false, errors: ['not_found'] };
  const errors = validateExternal(input);
  if (errors.length) return { ok: false, errors };
  patch(store, id, {
    startAt: new Date(input.startAt).toISOString(),
    endAt: endFromDuration(input.startAt, input.durationMin),
    note: cleanNote(input.note),
  });
  return { ok: true, id };
}

export type ExternalMoveResult =
  | { ok: true; previous: { startAt: string; endAt: string } }
  | { ok: false; reason: 'not_found' | 'invalid' };

/** Spostamento o ridimensionamento col trascinamento, solo di questa seduta. */
export function moveExternal(
  store: ExternalStore,
  id: string,
  startAt: string,
  endAt: string,
): ExternalMoveResult {
  const row = getExternalAppointment(store, id);
  if (!row) return { ok: false, reason: 'not_found' };
  const start = new Date(startAt).toISOString();
  const end = new Date(endAt).toISOString();
  if (!(end > start)) return { ok: false, reason: 'invalid' };
  patch(store, id, { startAt: start, endAt: end });
  return { ok: true, previous: { startAt: row.startAt, endAt: row.endAt } };
}

export interface ExternalCyclePreviewItem extends ExternalCycleSession {
  /** Altri appuntamenti (normali ed esterni) nello stesso orario: solo informativo. */
  overlapping: number;
}

/** Anteprima del ciclo con le sovrapposizioni, prima di salvare. */
export function previewExternalCycle(
  ctx: AppContext,
  store: ExternalStore,
  input: ExternalCycleInput,
): ExternalCyclePreviewItem[] {
  const sessions = generateExternalCycle(input);
  if (sessions.length === 0) return [];
  const from = sessions[0]!.startAt;
  const to = sessions.at(-1)!.endAt;
  const busy = [
    ...listAppointmentsBetween(ctx.db, from, to),
    ...listExternalBetween(store, from, to),
  ];
  return sessions.map((s) => ({ ...s, overlapping: countOverlaps(s, busy) }));
}

export type ExternalCycleResult =
  { ok: true; cycleId: string; created: number } | { ok: false; errors: ExternalError[] };

/** Crea tutte le sedute del ciclo con un solo salvataggio: o tutte o nessuna. */
export function createExternalCycle(
  ctx: AppContext,
  store: ExternalStore,
  input: ExternalCycleInput,
): ExternalCycleResult {
  const errors = validateExternalCycle(input);
  if (errors.length) return { ok: false, errors };
  const sessions = generateExternalCycle(input);
  if (sessions.length !== input.sessions) return { ok: false, errors: ['sessions_invalid'] };
  const cycleId = ctx.newId();
  const note = cleanNote(input.note);
  store.replace([
    ...store.all(),
    ...sessions.map((s) => ({
      id: ctx.newId(),
      startAt: s.startAt,
      endAt: s.endAt,
      note,
      cycleId,
      sessionNumber: s.sessionNumber,
      sessionTotal: s.sessionTotal,
    })),
  ]);
  return { ok: true, cycleId, created: sessions.length };
}

/** Sedute successive dello stesso ciclo, per la domanda prima dell'eliminazione. */
export function followingInCycle(store: ExternalStore, row: ExternalAppointment): number {
  if (!row.cycleId || row.sessionNumber == null) return 0;
  const n = row.sessionNumber;
  return store.all().filter((a) => a.cycleId === row.cycleId && (a.sessionNumber ?? 0) > n).length;
}

/**
 * Eliminazione a mano. `following`: anche le sedute successive dello stesso ciclo (numero
 * maggiore); le precedenti e gli altri cicli non si toccano. Definitiva: nessun archivio.
 */
export function deleteExternal(
  store: ExternalStore,
  id: string,
  scope: 'one' | 'following' = 'one',
): number {
  const row = getExternalAppointment(store, id);
  if (!row) return 0;
  const n = row.sessionNumber;
  const gone =
    scope === 'following' && row.cycleId && n != null
      ? (a: ExternalAppointment) => a.cycleId === row.cycleId && (a.sessionNumber ?? 0) >= n
      : (a: ExternalAppointment) => a.id === id;
  const before = store.all();
  const after = before.filter((a) => !gone(a));
  store.replace(after);
  return before.length - after.length;
}

/**
 * Pulizia automatica: elimina definitivamente gli esterni la cui ora di **fine** è passata.
 * Ogni seduta di un ciclo si valuta da sola, quindi le future restano.
 */
export function purgeEndedExternal(ctx: AppContext, store: ExternalStore): number {
  const now = ctx.now();
  const before = store.all();
  const after = before.filter((a) => !isEnded(a.endAt, now));
  if (after.length !== before.length) store.replace(after);
  return before.length - after.length;
}

/** Ogni quanto si ripete la pulizia mentre l'app è aperta e sbloccata. */
export const EXTERNAL_PURGE_INTERVAL_MS = 15 * 60_000;

/**
 * Avvia la pulizia degli esterni terminati: subito (sblocco dell'app) e poi ogni 15 minuti.
 * Restituisce la funzione che la ferma (al blocco dell'app).
 */
export function scheduleExternalPurge(
  purge: () => void,
  intervalMs = EXTERNAL_PURGE_INTERVAL_MS,
): () => void {
  purge();
  const timer = setInterval(purge, intervalMs);
  return () => clearInterval(timer);
}
