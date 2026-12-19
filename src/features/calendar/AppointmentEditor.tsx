/**
 * Nuovo appuntamento e modifica (RF-CAL-05, RF-CAL-08, RF-CAL-17): paziente, prestazioni con prezzo
 * modificabile per la sola seduta, durata con scelte rapide, data, ora e note.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  createAppointment,
  updateAppointment,
  type AppointmentSaveResult,
} from '../../application/appointments';
import { closureOn } from '../../application/closures';
import { activeLinesForPatient, type ActivePlanLine } from '../../application/plans';
import { appContext, runCommand } from '../../application/runtime';
import {
  lastTreatmentForPatient,
  type AppointmentView,
} from '../../data/repositories/appointments';
import { getPatient } from '../../data/repositories/patients';
import { listTreatments, type TreatmentRow } from '../../data/repositories/treatments';
import {
  appointmentTotal,
  durationMinutes,
  parseTime,
  QUICK_DURATIONS,
  type AppointmentError,
} from '../../domain/appointments';
import { formatEuro, parseEuro } from '../../domain/money';
import { displayName } from '../../domain/patients';
import {
  formatItalianDate,
  instantToLocalDate,
  instantToLocalTime,
  localToInstant,
  parseItalianDate,
} from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Chip,
  ErrorText,
  Field,
  Heading,
  Row,
  WarningText,
} from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { useDbQuery } from '../shared/useDbQuery';
import { PatientPicker } from './PatientPicker';

interface ItemState {
  treatmentTypeId: string;
  price: string;
  /** Riga del percorso a cui conta la seduta (RF-PIA-03). */
  planLineId?: string | null;
  /** Durata proposta dalla riga del percorso. */
  durationMin?: number;
}

const centsToInput = (c: number) => (c / 100).toFixed(2).replace('.', ',');

function itemFor(t: TreatmentRow): ItemState {
  return { treatmentTypeId: t.id, price: centsToInput(t.priceCents) };
}

export function AppointmentEditor({
  appointment,
  start,
  onSaved,
  onCancel,
}: {
  /** Appuntamento da modificare; senza, se ne crea uno nuovo. */
  appointment?: AppointmentView;
  /** Inizio proposto per un nuovo appuntamento (punto toccato nel calendario). */
  start?: Date;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const a = it.appointment;
  const treatments = useDbQuery(['treatment_type'], (db) => listTreatments(db), []);
  const startIso = appointment?.startAt ?? (start ?? new Date()).toISOString();

  const [patientId, setPatientId] = useState(appointment?.patientId ?? '');
  const [items, setItems] = useState<ItemState[]>(
    () =>
      appointment?.items.map((i) => ({
        treatmentTypeId: i.treatmentTypeId,
        price: centsToInput(i.dueCents),
        planLineId: i.planLineId,
      })) ?? [],
  );
  const [duration, setDuration] = useState(
    String(appointment ? durationMinutes(appointment.startAt, appointment.endAt) : 45),
  );
  // In modifica la durata non cambia da sola quando si cambiano le prestazioni (RF-CAL-08 CA2).
  const [durationTouched, setDurationTouched] = useState(!!appointment);
  const [date, setDate] = useState(formatItalianDate(instantToLocalDate(startIso)));
  const [time, setTime] = useState(instantToLocalTime(startIso));
  const [notes, setNotes] = useState(appointment?.notes ?? '');
  const [durationSuggestion, setDurationSuggestion] = useState<number | null>(null);
  const [errors, setErrors] = useState<(AppointmentError | 'not_found')[]>([]);

  const patient = useDbQuery(
    ['patient'],
    (db) => (patientId ? getPatient(db, patientId) : undefined),
    [patientId],
  );
  const byId = new Map(treatments.map((t) => [t.id, t]));
  // Prestazioni dei percorsi in corso del paziente (RF-PIA-03): si propongono per prime.
  const planLines = useDbQuery(
    ['treatment_plan', 'appointment'],
    () => (patientId ? activeLinesForPatient(appContext(), patientId) : []),
    [patientId],
  );
  const ownLines = new Set(appointment?.items.map((i) => i.planLineId).filter(Boolean));

  function proposeDuration(next: ItemState[]) {
    const head = next[0];
    const usual = head?.durationMin ?? (head && byId.get(head.treatmentTypeId)?.usualDurationMin);
    if (!usual) return;
    if (!durationTouched) setDuration(String(usual));
    // In modifica non si cambia in silenzio: si chiede (RF-CAL-08 CA2).
    else if (appointment && String(usual) !== duration) setDurationSuggestion(usual);
  }

  function itemForLine(line: ActivePlanLine): ItemState {
    return {
      treatmentTypeId: line.treatmentTypeId,
      price: centsToInput(line.agreedPriceCents),
      planLineId: line.lineId,
      durationMin: line.durationMin,
    };
  }

  /** Aggiunge o toglie una prestazione del percorso (una o più nella stessa seduta). */
  function toggleLine(line: ActivePlanLine) {
    const present = items.some((i) => i.planLineId === line.lineId);
    const next = present
      ? items.filter((i) => i.planLineId !== line.lineId)
      : [...items.filter((i) => i.treatmentTypeId !== line.treatmentTypeId), itemForLine(line)];
    setItems(next);
    proposeDuration(next);
  }

  function pickPatient(id: string) {
    setPatientId(id);
    const lines = activeLinesForPatient(appContext(), id);
    if (items.length === 0 && lines.length) {
      // Proposta: la prima prestazione del percorso che ha ancora sedute da prenotare, in ordine.
      const next = lines.find((l) => l.used < l.sessionsCount) ?? lines[0]!;
      const proposal = [itemForLine(next)];
      setItems(proposal);
      proposeDuration(proposal);
      return;
    }
    if (items.length === 0) {
      // Proposta: l'ultima prestazione del paziente, altrimenti la prima del listino.
      const lastId = lastTreatmentForPatient(appContext().db, id);
      const t = (lastId && byId.get(lastId)) || treatments.find((x) => x.isActive);
      if (t) {
        const next = [itemFor(t)];
        setItems(next);
        proposeDuration(next);
      }
    }
  }

  function toggleTreatment(t: TreatmentRow) {
    const present = items.some((i) => i.treatmentTypeId === t.id && !i.planLineId);
    const next = present
      ? items.filter((i) => i.treatmentTypeId !== t.id)
      : [...items.filter((i) => i.treatmentTypeId !== t.id), itemFor(t)];
    setItems(next);
    proposeDuration(next);
  }

  const parsedItems = items.map((i) => ({
    treatmentTypeId: i.treatmentTypeId,
    dueCents: parseEuro(i.price),
    planLineId: i.planLineId ?? null,
  }));
  const total = appointmentTotal(parsedItems.map((i) => ({ dueCents: i.dueCents ?? 0 })));

  function save() {
    const localDate = parseItalianDate(date);
    const localTime = parseTime(time);
    const startAt = localDate && localTime ? localToInstant(localDate, localTime) : 'invalid';
    const input = {
      patientId,
      startAt,
      durationMin: Number(duration),
      items: parsedItems.map((i) => ({ ...i, dueCents: i.dueCents ?? -1 })),
      notes,
    };
    const r: AppointmentSaveResult = runCommand(
      ['appointment', 'patient', 'treatment_plan', 'payment'],
      (ctx) =>
        appointment ? updateAppointment(ctx, appointment.id, input) : createAppointment(ctx, input),
    );
    if (r.ok) onSaved(r.id);
    else setErrors(r.errors);
  }

  const has = (e: AppointmentError | 'not_found') => errors.includes(e);
  // Giorno di chiusura: solo un avviso, si può salvare lo stesso (RF-IMP-03, C-14).
  const pickedDate = parseItalianDate(date);
  const closure = pickedDate ? closureOn(appContext(), pickedDate) : null;
  const visible = treatments.filter(
    (t) => t.isActive || items.some((i) => i.treatmentTypeId === t.id),
  );

  return (
    <View style={styles.form}>
      <Heading>{a.patient}</Heading>
      {patient ? (
        <Row>
          <Text style={styles.patient}>{displayName(patient)}</Text>
          <Button label={a.change} variant="text" onPress={() => setPatientId('')} />
        </Row>
      ) : (
        <PatientPicker onPick={pickPatient} />
      )}
      {has('patient_required') ? <ErrorText>{a.errors.patient_required}</ErrorText> : null}

      {planLines.length ? (
        <>
          <Heading>{it.plans.inProgress}</Heading>
          <Body small muted>
            {it.plans.inProgressHint}
          </Body>
          <Row wrap>
            {planLines.map((line) => {
              const selected = items.some((i) => i.planLineId === line.lineId);
              // Sedute già contate, esclusa quella che si sta modificando.
              const usedOthers = line.used - (ownLines.has(line.lineId) ? 1 : 0);
              return (
                <Chip
                  key={line.lineId}
                  label={it.plans.lineChip(
                    line.treatmentName,
                    line.planTitle,
                    usedOthers + 1,
                    Math.max(line.sessionsCount, usedOthers + 1),
                  )}
                  selected={selected}
                  onPress={() => toggleLine(line)}
                />
              );
            })}
          </Row>
          {planLines
            .filter(
              (l) =>
                items.some((i) => i.planLineId === l.lineId) &&
                l.used - (ownLines.has(l.lineId) ? 1 : 0) >= l.sessionsCount,
            )
            .map((l) => (
              <Body key={l.lineId} small>
                {it.plans.willGrow(l.treatmentName, l.sessionsCount + 1)}
              </Body>
            ))}
        </>
      ) : null}
      <Heading>{planLines.length ? it.plans.otherTreatments : a.treatments}</Heading>
      <Body small muted>
        {a.treatmentsHint}
      </Body>
      <Row wrap>
        {visible.map((t) => (
          <Chip
            key={t.id}
            label={t.name}
            selected={items.some((i) => i.treatmentTypeId === t.id && !i.planLineId)}
            onPress={() => toggleTreatment(t)}
          />
        ))}
      </Row>
      {items.map((item, idx) => {
        const t = byId.get(item.treatmentTypeId);
        return (
          <View key={item.treatmentTypeId} style={styles.itemRow}>
            <View
              style={[
                styles.swatch,
                { backgroundColor: t ? serviceColor(t.color).bg : colors.border },
              ]}
            />
            <View style={styles.flex}>
              <Field
                label={a.price(t?.name ?? '')}
                value={item.price}
                keyboardType="decimal-pad"
                onChangeText={(price) =>
                  setItems((list) => list.map((x, j) => (j === idx ? { ...x, price } : x)))
                }
                error={parseEuro(item.price) === null ? a.errors.price_invalid : undefined}
              />
            </View>
          </View>
        );
      })}
      {has('items_required') ? <ErrorText>{a.errors.items_required}</ErrorText> : null}
      {items.length ? <Text style={styles.total}>{a.total(formatEuro(total))}</Text> : null}

      <Heading>{a.duration}</Heading>
      {durationSuggestion !== null ? (
        <View style={styles.suggestion}>
          <Body small>{a.durationSuggestion(durationSuggestion)}</Body>
          <Row>
            <Button
              label={a.updateDuration}
              variant="tonal"
              onPress={() => {
                setDuration(String(durationSuggestion));
                setDurationSuggestion(null);
              }}
            />
            <Button
              label={a.keepDuration}
              variant="text"
              onPress={() => setDurationSuggestion(null)}
            />
          </Row>
        </View>
      ) : null}
      <Row wrap>
        {QUICK_DURATIONS.map((d) => (
          <Chip
            key={d}
            label={it.treatments.minutes(d)}
            selected={duration === String(d)}
            onPress={() => {
              setDuration(String(d));
              setDurationTouched(true);
            }}
          />
        ))}
      </Row>
      <Field
        label={a.otherDuration}
        value={duration}
        keyboardType="number-pad"
        onChangeText={(v) => {
          setDuration(v.replace(/\D/g, ''));
          setDurationTouched(true);
        }}
        error={has('duration_invalid') ? a.errors.duration_invalid : undefined}
      />

      <Row gap={spacing.md}>
        <View style={styles.flex}>
          <DateField label={a.date} value={date} onChange={setDate} />
        </View>
        <View style={styles.time}>
          <Field
            label={a.time}
            value={time}
            onChangeText={setTime}
            placeholder="09:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={time && !parseTime(time) ? a.errors.start_invalid : undefined}
          />
        </View>
      </Row>
      {has('start_invalid') ? <ErrorText>{a.errors.start_invalid}</ErrorText> : null}
      {closure ? <WarningText>{it.closures.editorWarning(closure.label)}</WarningText> : null}

      <Field
        label={a.notes}
        value={notes}
        onChangeText={setNotes}
        multiline
        maxLength={500}
        error={has('notes_too_long') ? a.errors.notes_too_long : undefined}
      />
      {has('not_found') ? <ErrorText>{a.errors.not_found}</ErrorText> : null}
      {has('plan_line_invalid') ? <ErrorText>{a.errors.plan_line_invalid}</ErrorText> : null}

      <Row>
        <Button label={a.save} onPress={save} />
        <Button label={a.cancel} variant="text" onPress={onCancel} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.sm },
  flex: { flex: 1 },
  time: { width: 120 },
  patient: { flex: 1, fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 12, height: 40, borderRadius: radius.sm, marginTop: 22 },
  suggestion: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.status.toCollect.bg,
  },
  total: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
});
