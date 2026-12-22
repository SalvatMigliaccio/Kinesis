/**
 * Elenco "da incassare" (RF-REP-04 base): sedute con un residuo, svolte o già prenotate,
 * raggruppate per paziente e divise in "Già svolte" (con i giorni trascorsi) e "Future".
 * Solo un promemoria di quanto resta da ricevere: l'app non incassa nulla (C-11).
 */
import { compareItalian } from './collation';
import { sum, type Cents } from './money';

export interface OpenSessionRow {
  patientId: string;
  firstName: string;
  lastName: string;
  phoneE164: string | null;
  appointmentId: string;
  startAt: string;
  endAt: string;
  treatmentName: string;
  residualCents: Cents;
}

export interface OpenSession {
  appointmentId: string;
  startAt: string;
  treatments: string[];
  residualCents: Cents;
  /** Per le sedute già svolte: giorni trascorsi dalla fine. */
  daysAgo: number;
}

/** Percorso anticipato o a rate: una riga per percorso invece delle sedute (RF-REP-04 CA1). */
export interface PlanToCollect {
  planId: string;
  title: string;
  /** Quanto manca da versare sul percorso (nel periodo, se filtrato). */
  openCents: Cents;
  /** Di cui rate scadute. */
  overdueCents: Cents;
}

export interface PlanToCollectRow extends PlanToCollect {
  patientId: string;
  firstName: string;
  lastName: string;
  phoneE164: string | null;
}

export interface PatientToCollect {
  patientId: string;
  firstName: string;
  lastName: string;
  phoneE164: string | null;
  past: OpenSession[];
  future: OpenSession[];
  plans: PlanToCollect[];
  totalCents: Cents;
}

export interface ToCollectSummary {
  patients: PatientToCollect[];
  totalCents: Cents;
  pastCents: Cents;
  futureCents: Cents;
}

const DAY_MS = 86_400_000;

/** Una riga per voce aperta → una seduta per appuntamento, un gruppo per paziente. */
export function groupToCollect(
  rows: readonly OpenSessionRow[],
  now: Date,
  planRows: readonly PlanToCollectRow[] = [],
): ToCollectSummary {
  const byPatient = new Map<string, PatientToCollect>();
  const sessions = new Map<string, { patientId: string; session: OpenSession; past: boolean }>();
  for (const r of rows) {
    if (r.residualCents <= 0) continue;
    let s = sessions.get(r.appointmentId);
    if (!s) {
      const past = Date.parse(r.endAt) <= now.getTime();
      s = {
        patientId: r.patientId,
        past,
        session: {
          appointmentId: r.appointmentId,
          startAt: r.startAt,
          treatments: [],
          residualCents: 0,
          daysAgo: past
            ? Math.max(0, Math.floor((now.getTime() - Date.parse(r.endAt)) / DAY_MS))
            : 0,
        },
      };
      sessions.set(r.appointmentId, s);
    }
    s.session.treatments.push(r.treatmentName);
    s.session.residualCents += r.residualCents;
    if (!byPatient.has(r.patientId))
      byPatient.set(r.patientId, {
        patientId: r.patientId,
        firstName: r.firstName,
        lastName: r.lastName,
        phoneE164: r.phoneE164,
        past: [],
        future: [],
        plans: [],
        totalCents: 0,
      });
  }
  for (const pr of planRows) {
    if (pr.openCents <= 0) continue;
    if (!byPatient.has(pr.patientId))
      byPatient.set(pr.patientId, {
        patientId: pr.patientId,
        firstName: pr.firstName,
        lastName: pr.lastName,
        phoneE164: pr.phoneE164,
        past: [],
        future: [],
        plans: [],
        totalCents: 0,
      });
    const p = byPatient.get(pr.patientId)!;
    p.plans.push({
      planId: pr.planId,
      title: pr.title,
      openCents: pr.openCents,
      overdueCents: pr.overdueCents,
    });
    p.totalCents += pr.openCents;
  }
  for (const { patientId, session, past } of sessions.values()) {
    const p = byPatient.get(patientId)!;
    (past ? p.past : p.future).push(session);
    p.totalCents += session.residualCents;
  }
  const patients = [...byPatient.values()]
    .filter((p) => p.totalCents > 0)
    .map((p) => ({
      ...p,
      past: p.past.sort((a, b) => (a.startAt < b.startAt ? -1 : 1)),
      future: p.future.sort((a, b) => (a.startAt < b.startAt ? -1 : 1)),
    }))
    // Prima chi ha sedute svolte da più tempo, poi per cognome.
    .sort((a, b) => {
      const oldA =
        a.past[0]?.startAt ?? (a.plans.some((x) => x.overdueCents > 0) ? '0000' : '9999');
      const oldB =
        b.past[0]?.startAt ?? (b.plans.some((x) => x.overdueCents > 0) ? '0000' : '9999');
      return oldA === oldB ? compareItalian(a.lastName, b.lastName) : oldA < oldB ? -1 : 1;
    });
  // Le rate scadute contano come "già svolte" (arretrato), il resto del percorso come futuro.
  const pastCents =
    sum(patients.flatMap((p) => p.past.map((s) => s.residualCents))) +
    sum(patients.flatMap((p) => p.plans.map((x) => x.overdueCents)));
  const futureCents =
    sum(patients.flatMap((p) => p.future.map((s) => s.residualCents))) +
    sum(patients.flatMap((p) => p.plans.map((x) => x.openCents - x.overdueCents)));
  return { patients, totalCents: pastCents + futureCents, pastCents, futureCents };
}
