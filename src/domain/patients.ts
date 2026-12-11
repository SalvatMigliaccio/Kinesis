/**
 * Regole sui pazienti (RF-PAZ): ricerca, codice fiscale, telefono, email. Funzioni pure.
 */

/** Minuscole, senza accenti e senza spazi superflui. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+@.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PatientSearchFields {
  firstName: string;
  lastName: string;
  phoneE164?: string | null;
  taxCode?: string | null;
}

/** Chiave salvata in `patient.search_key` (RF-PAZ-04). Il telefono è salvato anche senza prefisso. */
export function buildSearchKey(p: PatientSearchFields): string {
  const phone = p.phoneE164 ?? '';
  const national = phone.startsWith('+39') ? phone.slice(3) : '';
  return normalizeText([p.lastName, p.firstName, phone, national, p.taxCode ?? ''].join(' '));
}

/** Parole della ricerca: "Mario Ros" → ["mario", "ros"], in qualsiasi ordine (RF-PAZ-04 CA3). */
export function searchTokens(query: string): string[] {
  return normalizeText(query).split(' ').filter(Boolean);
}

export function matchesSearch(searchKey: string, query: string): boolean {
  return searchTokens(query).every((t) => searchKey.includes(t));
}

export function displayName(p: { firstName: string; lastName: string }): string {
  return `${p.lastName} ${p.firstName}`.trim();
}

export function initials(p: { firstName: string; lastName: string }): string {
  return `${p.firstName.trim()[0] ?? ''}${p.lastName.trim()[0] ?? ''}`.toUpperCase();
}

// ---------------------------------------------------------------- codice fiscale

const ODD: Record<string, number> = {
  '0': 1,
  '1': 0,
  '2': 5,
  '3': 7,
  '4': 9,
  '5': 13,
  '6': 15,
  '7': 17,
  '8': 19,
  '9': 21,
  A: 1,
  B: 0,
  C: 5,
  D: 7,
  E: 9,
  F: 13,
  G: 15,
  H: 17,
  I: 19,
  J: 21,
  K: 2,
  L: 4,
  M: 18,
  N: 20,
  O: 11,
  P: 3,
  Q: 6,
  R: 8,
  S: 12,
  T: 14,
  U: 16,
  V: 10,
  W: 22,
  X: 25,
  Y: 24,
  Z: 23,
};

function evenValue(c: string): number {
  return /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 65;
}

/** Lettere di omocodia ammesse al posto delle cifre (L M N P Q R S T U V = 0…9). */
const OMOCODE = 'LMNPQRSTUV';
const CF_RE = new RegExp(
  `^[A-Z]{6}[0-9${OMOCODE}]{2}[ABCDEHLMPRST][0-9${OMOCODE}]{2}[A-Z][0-9${OMOCODE}]{3}[A-Z]$`,
);

export type TaxCodeCheck = 'ok' | 'empty' | 'format' | 'checksum';

/** Controllo formale con carattere di controllo e omocodia (RF-PAZ-06): avvisa, non blocca. */
export function checkTaxCode(raw: string | null | undefined): TaxCodeCheck {
  const cf = (raw ?? '').replace(/\s/g, '').toUpperCase();
  if (cf === '') return 'empty';
  if (!CF_RE.test(cf)) return 'format';
  let total = 0;
  for (let i = 0; i < 15; i++) {
    const c = cf[i]!;
    total += i % 2 === 0 ? (ODD[c] ?? 0) : evenValue(c);
  }
  return String.fromCharCode(65 + (total % 26)) === cf[15] ? 'ok' : 'checksum';
}

export function normalizeTaxCode(raw: string | null | undefined): string | null {
  const cf = (raw ?? '').replace(/\s/g, '').toUpperCase();
  return cf === '' ? null : cf;
}

// ---------------------------------------------------------------- telefono ed email

/**
 * Telefono in formato E.164; senza prefisso internazionale si assume +39 (A-08).
 * Restituisce `null` se vuoto, `undefined` se non valido.
 */
export function normalizePhone(raw: string | null | undefined): string | null | undefined {
  const s = (raw ?? '').replace(/[\s\-./()]/g, '');
  if (s === '') return null;
  let digits: string;
  if (s.startsWith('+')) digits = s.slice(1);
  else if (s.startsWith('00')) digits = s.slice(2);
  else digits = `39${s}`;
  if (!/^\d{8,15}$/.test(digits)) return undefined;
  return `+${digits}`;
}

/** Formato leggibile: `+39 333 000 1234`. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  if (e164.startsWith('+39')) {
    const n = e164.slice(3);
    return `+39 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`.trim();
  }
  return e164;
}

export function isValidEmail(raw: string | null | undefined): boolean {
  const s = (raw ?? '').trim();
  return s === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

// ---------------------------------------------------------------- validazione del modulo

export interface PatientInput {
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  taxCode?: string | null;
  birthOn?: string | null;
  address?: string | null;
  prescribingDoctor?: string | null;
  privacyConsentOn?: string | null;
  adminNotes?: string | null;
}

export type PatientFieldError =
  | 'first_name_required'
  | 'last_name_required'
  | 'phone_invalid'
  | 'notes_too_long'
  | 'date_invalid';

export type PatientWarning = 'tax_code_format' | 'tax_code_checksum' | 'email_invalid';

export interface PatientValidation {
  errors: Partial<Record<keyof PatientInput, PatientFieldError>>;
  warnings: Partial<Record<keyof PatientInput, PatientWarning>>;
}

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validatePatient(input: PatientInput): PatientValidation {
  const v: PatientValidation = { errors: {}, warnings: {} };
  if (!input.firstName.trim()) v.errors.firstName = 'first_name_required';
  if (!input.lastName.trim()) v.errors.lastName = 'last_name_required';
  if (normalizePhone(input.phone) === undefined) v.errors.phone = 'phone_invalid';
  if ((input.adminNotes ?? '').length > 1000) v.errors.adminNotes = 'notes_too_long';
  for (const k of ['birthOn', 'privacyConsentOn'] as const) {
    const d = input[k];
    if (d && !LOCAL_DATE.test(d)) v.errors[k] = 'date_invalid';
  }
  const cf = checkTaxCode(input.taxCode);
  if (cf === 'format') v.warnings.taxCode = 'tax_code_format';
  if (cf === 'checksum') v.warnings.taxCode = 'tax_code_checksum';
  if (!isValidEmail(input.email)) v.warnings.email = 'email_invalid';
  return v;
}

export function hasErrors(v: PatientValidation): boolean {
  return Object.keys(v.errors).length > 0;
}
