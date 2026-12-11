/** Casi d'uso delle prestazioni e del tipo di studio (RF-IMP-04, RF-IMP-09). */
import {
  SERVICE_COLORS,
  templateServicesToAdd,
  validateTreatment,
  type PracticeType,
  type TreatmentError,
  type TreatmentInput,
} from '../domain/treatments';
import {
  deleteTreatmentRow,
  getTreatment,
  insertTreatment,
  isTreatmentUsed,
  listTreatments,
  nextSortOrder,
  updateTreatmentRow,
} from '../data/repositories/treatments';
import { getSetting, setSetting } from '../data/repositories/settings';
import type { AppContext } from './context';

export type TreatmentSaveResult =
  { ok: true; id: string } | { ok: false; errors: TreatmentError[] };

function otherActiveNames(ctx: AppContext, excludeId?: string): string[] {
  return listTreatments(ctx.db)
    .filter((t) => t.id !== excludeId)
    .map((t) => t.name);
}

export function createTreatment(ctx: AppContext, input: TreatmentInput): TreatmentSaveResult {
  const errors = validateTreatment(input, otherActiveNames(ctx));
  if (errors.length) return { ok: false, errors };
  const id = ctx.newId();
  const now = ctx.now().toISOString();
  insertTreatment(ctx.db, {
    id,
    name: input.name.trim(),
    kind: input.kind,
    priceCents: input.priceCents!,
    usualDurationMin: input.durationMin,
    color: input.color,
    planEligible: input.planEligible ?? true,
    sortOrder: nextSortOrder(ctx.db),
    createdAt: now,
    updatedAt: now,
  });
  return { ok: true, id };
}

/** Cambiare il prezzo non modifica le sedute già inserite (RF-IMP-04 CA4): il prezzo è copiato nelle voci. */
export function updateTreatment(
  ctx: AppContext,
  id: string,
  input: TreatmentInput,
): TreatmentSaveResult {
  const row = getTreatment(ctx.db, id);
  if (!row) return { ok: false, errors: ['name_required'] };
  // Una prestazione del modello "da compilare" (prezzo 0, disattiva) si attiva quando riceve il prezzo.
  const wasToPrice = !row.isActive && row.priceCents === 0;
  const errors = validateTreatment(input, otherActiveNames(ctx, id));
  if (errors.length) return { ok: false, errors };
  updateTreatmentRow(ctx.db, id, {
    name: input.name.trim(),
    kind: input.kind,
    priceCents: input.priceCents!,
    usualDurationMin: input.durationMin,
    color: input.color,
    planEligible: input.planEligible ?? row.planEligible,
    isActive: wasToPrice && (input.priceCents ?? 0) > 0 ? true : row.isActive,
    updatedAt: ctx.now().toISOString(),
  });
  return { ok: true, id };
}

export function setTreatmentActive(ctx: AppContext, id: string, isActive: boolean): void {
  updateTreatmentRow(ctx.db, id, { isActive, updatedAt: ctx.now().toISOString() });
}

/** Elimina se mai usata, altrimenti archivia (RF-IMP-04 CA3). */
export function removeTreatment(ctx: AppContext, id: string): 'deleted' | 'archived' | 'not_found' {
  if (!getTreatment(ctx.db, id)) return 'not_found';
  if (isTreatmentUsed(ctx.db, id)) {
    const now = ctx.now().toISOString();
    updateTreatmentRow(ctx.db, id, { archivedAt: now, isActive: false, updatedAt: now });
    return 'archived';
  }
  deleteTreatmentRow(ctx.db, id);
  return 'deleted';
}

/**
 * Applica il modello del tipo di studio: aggiunge le prestazioni mancanti (i prezzi da compilare
 * restano a 0 e disattivate finché non si inserisce il prezzo) e salva il tipo di studio.
 */
export function applyPracticeTemplate(ctx: AppContext, practice: PracticeType): { added: number } {
  return ctx.db.transaction((tx) => {
    const existing = listTreatments(tx, { includeArchived: true }).map((t) => t.name);
    const toAdd = templateServicesToAdd(practice, existing);
    const now = ctx.now().toISOString();
    let order = nextSortOrder(tx);
    toAdd.forEach((s, i) => {
      insertTreatment(tx, {
        id: ctx.newId(),
        name: s.name,
        kind: s.kind,
        priceCents: s.priceCents ?? 0,
        usualDurationMin: s.durationMin,
        color: SERVICE_COLORS[i % SERVICE_COLORS.length]!.id,
        isActive: s.priceCents !== null,
        sortOrder: order++,
        createdAt: now,
        updatedAt: now,
      });
    });
    setSetting(tx, 'practice_type', practice, now);
    return { added: toAdd.length };
  });
}

export function getPracticeType(ctx: AppContext): PracticeType | null {
  return getSetting(ctx.db, 'practice_type');
}
