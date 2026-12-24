/**
 * Appuntamento esterno / convenzionato: solo data, ora, durata e nota breve, senza paziente né
 * importo. In creazione si può attivare "Ciclo di sedute", con l'anteprima delle date e delle
 * sovrapposizioni prima di salvare tutto in un'unica transazione. In modifica vale solo per la
 * seduta aperta.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { closureOn } from '../../application/closures';
import {
  createExternal,
  createExternalCycle,
  previewExternalCycle,
  updateExternal,
} from '../../application/externalAppointments';
import { appContext, externalStore, runCommand } from '../../application/runtime';
import { durationMinutes, parseTime, QUICK_DURATIONS } from '../../domain/appointments';
import { WEEKDAYS_FROM_MONDAY } from '../../domain/calendarDisplay';
import {
  EXTERNAL_NOTE_MAX,
  type ExternalAppointment,
  type ExternalError,
} from '../../domain/externalAppointments';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  instantToLocalTime,
  isoWeekday,
  localToInstant,
  parseItalianDate,
} from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Chip,
  ErrorText,
  Field,
  Heading,
  Row,
  SwitchRow,
  WarningText,
} from '../../ui/components';
import { colors, fontFamily, font, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';

/** Giorno ISO (1 = lunedì … 7 = domenica) dal formato 0 = domenica. */
const isoDay = (jsDay: number) => (jsDay === 0 ? 7 : jsDay);

export function ExternalAppointmentEditor({
  external,
  start,
  onSaved,
  onCancel,
}: {
  /** Seduta da modificare; senza, se ne crea una nuova (o un ciclo). */
  external?: ExternalAppointment;
  start?: Date;
  /** `id` della seduta salvata (singola o modificata), null per un ciclo; `created` sedute create. */
  onSaved: (id: string | null, created: number) => void;
  onCancel: () => void;
}) {
  const x = it.external;
  const a = it.appointment;
  const startIso = external?.startAt ?? (start ?? new Date()).toISOString();
  const [date, setDate] = useState(formatItalianDate(instantToLocalDate(startIso)));
  const [time, setTime] = useState(instantToLocalTime(startIso));
  const [duration, setDuration] = useState(
    String(external ? durationMinutes(external.startAt, external.endAt) : 45),
  );
  const [note, setNote] = useState(external?.note ?? '');
  const [cycle, setCycle] = useState(false);
  const [sessions, setSessions] = useState('10');
  const [weekdays, setWeekdays] = useState<Set<number>>(
    () => new Set([isoWeekday(instantToLocalDate(startIso))]),
  );
  const [errors, setErrors] = useState<(ExternalError | 'not_found')[]>([]);

  const localDate = parseItalianDate(date);
  const localTime = parseTime(time);
  const cycleInput = {
    fromOn: localDate ?? '',
    weekdays: [...weekdays],
    time: localTime ?? '',
    durationMin: Number(duration),
    sessions: Number(sessions),
    note,
  };
  const cycleKey = JSON.stringify({ ...cycleInput, note: '' });
  const preview = useMemo(
    () =>
      cycle && localDate && localTime
        ? previewExternalCycle(appContext(), externalStore(), cycleInput)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cycleInput` è descritto da `cycleKey`
    [cycle, cycleKey],
  );

  function toggleDay(day: number) {
    setWeekdays((s) => {
      const next = new Set(s);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  }

  function save() {
    if (cycle && !external) {
      const r = runCommand(['external_appointment'], (ctx) =>
        createExternalCycle(ctx, externalStore(), cycleInput),
      );
      if (r.ok) onSaved(null, r.created);
      else setErrors(r.errors);
      return;
    }
    const startAt = localDate && localTime ? localToInstant(localDate, localTime) : 'invalid';
    const input = { startAt, durationMin: Number(duration), note };
    const r = runCommand(['external_appointment'], (ctx) =>
      external
        ? updateExternal(externalStore(), external.id, input)
        : createExternal(ctx, externalStore(), input),
    );
    if (r.ok) onSaved(r.id, external ? 0 : 1);
    else setErrors(r.errors);
  }

  const has = (e: ExternalError | 'not_found') => errors.includes(e);
  const closure = localDate && !cycle ? closureOn(appContext(), localDate) : null;

  return (
    <View style={styles.form}>
      <Body small muted>
        {x.hint}
      </Body>
      {external?.cycleId && external.sessionNumber != null && external.sessionTotal != null ? (
        <>
          <Text style={styles.position}>
            {x.sessionOf(external.sessionNumber, external.sessionTotal)}
          </Text>
          <Body small muted>
            {x.editOnlyThis}
          </Body>
        </>
      ) : null}

      {!external ? (
        <SwitchRow label={x.cycle} hint={x.cycleHint} value={cycle} onChange={setCycle} />
      ) : null}

      <Row gap={spacing.md}>
        <View style={styles.flex}>
          <DateField label={cycle ? x.from : a.date} value={date} onChange={setDate} />
        </View>
        <View style={styles.time}>
          <Field
            label={a.time}
            value={time}
            onChangeText={setTime}
            placeholder="09:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={time && !parseTime(time) ? x.errors.start_invalid : undefined}
          />
        </View>
      </Row>
      {has('start_invalid') ? <ErrorText>{x.errors.start_invalid}</ErrorText> : null}
      {closure ? <WarningText>{it.closures.editorWarning(closure.label)}</WarningText> : null}

      <Heading>{a.duration}</Heading>
      <Row wrap>
        {QUICK_DURATIONS.map((d) => (
          <Chip
            key={d}
            label={it.treatments.minutes(d)}
            selected={duration === String(d)}
            onPress={() => setDuration(String(d))}
          />
        ))}
      </Row>
      <Field
        label={a.otherDuration}
        value={duration}
        keyboardType="number-pad"
        onChangeText={(v) => setDuration(v.replace(/\D/g, ''))}
        error={has('duration_invalid') ? x.errors.duration_invalid : undefined}
      />

      <Field
        label={x.note}
        value={note}
        onChangeText={setNote}
        placeholder={x.notePlaceholder}
        hint={x.noteHint}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={EXTERNAL_NOTE_MAX}
        error={has('note_too_long') ? x.errors.note_too_long : undefined}
      />

      {cycle && !external ? (
        <>
          <Field
            label={x.sessions}
            value={sessions}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(v) => setSessions(v.replace(/\D/g, ''))}
            error={has('sessions_invalid') ? x.errors.sessions_invalid : undefined}
          />
          <Heading>{x.weekdays}</Heading>
          <Row wrap>
            {WEEKDAYS_FROM_MONDAY.map(({ day, label }) => (
              <Chip
                key={day}
                label={label}
                selected={weekdays.has(isoDay(day))}
                onPress={() => toggleDay(isoDay(day))}
              />
            ))}
          </Row>
          {has('weekdays_required') || weekdays.size === 0 ? (
            <ErrorText>{x.errors.weekdays_required}</ErrorText>
          ) : null}

          <Heading>{x.preview}</Heading>
          {preview.map((s) => (
            <View key={s.sessionNumber} style={styles.session}>
              <Text style={styles.sessionMain}>
                {x.sessionShort(s.sessionNumber, s.sessionTotal)} · {formatLocalDateShort(s.date)},{' '}
                {instantToLocalTime(s.startAt)}–{instantToLocalTime(s.endAt)}
              </Text>
              {s.overlapping > 0 ? (
                <Text style={styles.sessionSub}>{x.overlap(s.overlapping)}</Text>
              ) : null}
            </View>
          ))}
        </>
      ) : null}
      {has('not_found') ? <ErrorText>{x.errors.not_found}</ErrorText> : null}

      <Row>
        <Button
          label={cycle && !external ? x.createCycle(preview.length) : a.save}
          onPress={save}
          disabled={cycle && !external && preview.length === 0}
        />
        <Button label={a.cancel} variant="text" onPress={onCancel} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.sm },
  flex: { flex: 1 },
  time: { width: 120 },
  position: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  session: { minHeight: 36, justifyContent: 'center' },
  sessionMain: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
  sessionSub: {
    fontFamily: fontFamily.regular,
    fontSize: font.small,
    color: colors.status.toCollect.fg,
  },
});
