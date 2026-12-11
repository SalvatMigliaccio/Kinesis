/**
 * Prestazioni: tipi, palette e modelli di partenza per tipo di studio (RF-IMP-04 CA0, RF-IMP-09).
 * I prezzi dei modelli sono `null`: li compila il professionista (nel mockup "[PREZZO]").
 */
import type { Cents } from './money';

export type TreatmentKind = 'visit' | 'session' | 'check' | 'online';

export const TREATMENT_KIND_LABEL: Record<TreatmentKind, string> = {
  visit: 'Visita',
  session: 'Seduta',
  check: 'Controllo',
  online: 'Online',
};

/** Palette dei mockup (design-tokens.json `serviceColors` + grigio), con testo leggibile sopra. */
export const SERVICE_COLORS = [
  { id: 'blue-900', bg: '#0B57D0', fg: '#FFFFFF' },
  { id: 'blue-700', bg: '#1A73E8', fg: '#FFFFFF' },
  { id: 'blue-300', bg: '#A8C7FA', fg: '#062E6F' },
  { id: 'blue-100', bg: '#D3E3FD', fg: '#0B57D0' },
  { id: 'sky-100', bg: '#C2E7FF', fg: '#004A77' },
  { id: 'grey-600', bg: '#80868B', fg: '#FFFFFF' },
] as const;

export type ServiceColorId = (typeof SERVICE_COLORS)[number]['id'];

export function serviceColor(id: string) {
  return SERVICE_COLORS.find((c) => c.id === id) ?? SERVICE_COLORS[0];
}

export const DURATION_CHOICES = [30, 45, 60, 90] as const;

export type PracticeType =
  'physio' | 'medical' | 'psychology' | 'nutrition' | 'osteopathy' | 'other';

export const PRACTICE_LABEL: Record<PracticeType, string> = {
  physio: 'Fisioterapia',
  medical: 'Medico specialista',
  psychology: 'Psicologia',
  nutrition: 'Nutrizione',
  osteopathy: 'Osteopatia',
  other: 'Altro / personalizzato',
};

export interface TemplateService {
  name: string;
  kind: TreatmentKind;
  durationMin: number;
  /** Prezzo d'esempio dei mockup; `null` = da compilare. */
  priceCents: Cents | null;
}

const t = (
  name: string,
  kind: TreatmentKind,
  durationMin: number,
  euros: number | null,
): TemplateService => ({
  name,
  kind,
  durationMin,
  priceCents: euros === null ? null : euros * 100,
});

/** Modelli dal mockup `Prestazioni` (C-05): punto di partenza, tutto modificabile. */
export const PRACTICE_TEMPLATES: Record<PracticeType, TemplateService[]> = {
  physio: [
    t('Prima valutazione', 'visit', 45, 40),
    t('Tecarterapia', 'session', 45, 50),
    t('Rieducazione motoria', 'session', 45, 60),
    t('Kinesiterapia', 'session', 60, 60),
    t('Massoterapia', 'session', 45, 50),
    t('Linfodrenaggio', 'session', 60, 55),
    t('Laserterapia', 'session', 30, 35),
  ],
  medical: [
    t('Prima visita specialistica', 'visit', 30, 120),
    t('Visita di controllo', 'check', 20, 80),
    t('Ecografia', 'visit', 20, 90),
    t('Lettura esami', 'check', 15, 50),
    t('Consulto online', 'online', 20, 70),
    t('Certificato', 'visit', 15, 50),
  ],
  psychology: [
    t('Primo colloquio', 'visit', 50, 60),
    t('Seduta individuale', 'session', 50, 70),
    t('Seduta di coppia', 'session', 60, 90),
    t('Seduta online', 'online', 50, 65),
    t('Valutazione con test', 'visit', 90, 120),
  ],
  nutrition: [
    t('Prima visita', 'visit', 60, 90),
    t('Visita di controllo', 'check', 30, 50),
    t('Piano alimentare', 'visit', 30, 60),
    t('Bioimpedenziometria', 'check', 15, 30),
    t('Controllo online', 'online', 30, 45),
  ],
  osteopathy: [
    t('Prima visita', 'visit', 60, 70),
    t('Trattamento osteopatico', 'session', 45, 60),
    t('Controllo', 'check', 30, 50),
    t('Trattamento in gravidanza', 'session', 45, 65),
    t('Consulenza online', 'online', 30, 40),
  ],
  other: [
    t('Primo appuntamento', 'visit', 60, null),
    t('Appuntamento', 'session', 45, null),
    t('Controllo', 'check', 30, null),
    t('Appuntamento online', 'online', 45, null),
  ],
};

/**
 * Prestazioni del modello da aggiungere senza duplicare quelle esistenti (confronto sul nome
 * normalizzato): cambiare modello non cancella nulla (RF-IMP-04 CA0).
 */
export function templateServicesToAdd(
  practice: PracticeType,
  existingNames: readonly string[],
): TemplateService[] {
  const norm = (s: string) => s.trim().toLowerCase();
  const existing = new Set(existingNames.map(norm));
  return PRACTICE_TEMPLATES[practice].filter((s) => !existing.has(norm(s.name)));
}

export interface TreatmentInput {
  name: string;
  kind: TreatmentKind;
  priceCents: Cents | null;
  durationMin: number;
  color: string;
  /** "Proponibile in un percorso" (mockup); default vero. */
  planEligible?: boolean;
}

export type TreatmentError =
  'name_required' | 'name_too_long' | 'price_required' | 'duration_invalid' | 'name_duplicate';

export function validateTreatment(
  input: TreatmentInput,
  otherActiveNames: readonly string[],
): TreatmentError[] {
  const errors: TreatmentError[] = [];
  const name = input.name.trim();
  if (!name) errors.push('name_required');
  if (name.length > 60) errors.push('name_too_long');
  if (input.priceCents === null || input.priceCents < 0) errors.push('price_required');
  if (
    !Number.isInteger(input.durationMin) ||
    input.durationMin < 5 ||
    input.durationMin > 240 ||
    input.durationMin % 5 !== 0
  ) {
    errors.push('duration_invalid');
  }
  if (otherActiveNames.some((n) => n.trim().toLowerCase() === name.toLowerCase()))
    errors.push('name_duplicate');
  return errors;
}
