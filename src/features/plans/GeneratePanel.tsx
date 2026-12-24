/**
 * Generazione delle sedute di un percorso (RF-PIA-02): giorni della settimana e orari, data di
 * partenza, tutte o le prossime k, anteprima con le sovrapposizioni (solo informative) e la
 * possibilità di togliere singole date prima di creare tutto in un'unica transazione.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { generateAppointments, previewGeneration } from '../../application/plans';
import { appContext, externalStore, runCommand } from '../../application/runtime';
import { parseTime } from '../../domain/appointments';
import { WEEKDAYS_FROM_MONDAY } from '../../domain/calendarDisplay';
import type { WeeklySlot } from '../../domain/plans';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  parseItalianDate,
  type LocalDate,
} from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Chip, Field, Heading, Row, WarningText } from '../../ui/components';
import { colors, fontFamily, font, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';

const p = it.plans;
/** Giorno ISO (1 = lunedì … 7 = domenica) dal formato 0 = domenica. */
const isoDay = (jsDay: number) => (jsDay === 0 ? 7 : jsDay);

export function GeneratePanel({
  planId,
  frequency,
  startOn,
  savedSlots,
  onDone,
  onCancel,
}: {
  planId: string;
  frequency: number;
  startOn: LocalDate;
  savedSlots: WeeklySlot[];
  onDone: (created: number) => void;
  onCancel: () => void;
}) {
  const today = instantToLocalDate(new Date());
  const [times, setTimes] = useState<Record<number, string>>(() =>
    Object.fromEntries(savedSlots.map((s) => [s.weekday, s.time])),
  );
  const [from, setFrom] = useState(formatItalianDate(startOn > today ? startOn : today));
  const [howMany, setHowMany] = useState<number | 'all'>('all');
  const [removed, setRemoved] = useState<Set<string>>(new Set());

  const slots: WeeklySlot[] = Object.entries(times)
    .map(([d, time]) => ({ weekday: Number(d), time: parseTime(time) ?? '' }))
    .filter((s) => s.time);
  const fromOn = parseItalianDate(from);
  const slotsKey = JSON.stringify(slots);
  const preview = useMemo(
    () =>
      fromOn && slots.length
        ? previewGeneration(appContext(), planId, {
            fromOn,
            slots,
            externalBusy: externalStore().all(),
            ...(howMany === 'all' ? {} : { limit: howMany }),
          })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planId, fromOn, slotsKey, howMany],
  );
  const chosen = preview.filter((s) => !removed.has(s.startAt));

  function toggleDay(day: number) {
    setRemoved(new Set());
    setTimes((t) => {
      const next = { ...t };
      if (day in next) delete next[day];
      else next[day] = '09:00';
      return next;
    });
  }

  function create() {
    const r = runCommand(['appointment', 'treatment_plan', 'payment'], (ctx) =>
      generateAppointments(ctx, planId, chosen, slots),
    );
    if (r.ok) onDone(r.created);
  }

  const daysCount = Object.keys(times).length;
  return (
    <View style={styles.box}>
      <Body small muted>
        {p.genDays(frequency)}
      </Body>
      <Row wrap>
        {WEEKDAYS_FROM_MONDAY.map(({ day, label }) => (
          <Chip
            key={day}
            label={label}
            selected={isoDay(day) in times}
            onPress={() => toggleDay(isoDay(day))}
          />
        ))}
      </Row>
      {daysCount > frequency ? <WarningText>{p.genDays(frequency)}</WarningText> : null}
      {WEEKDAYS_FROM_MONDAY.filter(({ day }) => isoDay(day) in times).map(({ day, label }) => (
        <View key={day} style={styles.timeRow}>
          <Text style={styles.dayLabel}>{label}</Text>
          <View style={styles.time}>
            <Field
              label={it.appointment.time}
              value={times[isoDay(day)] ?? ''}
              placeholder="09:00"
              maxLength={5}
              keyboardType="numbers-and-punctuation"
              onChangeText={(v) => {
                setRemoved(new Set());
                setTimes((t) => ({ ...t, [isoDay(day)]: v }));
              }}
            />
          </View>
        </View>
      ))}
      <DateField label={p.genFrom} value={from} onChange={setFrom} />
      <Body small muted>
        {p.genHowMany}
      </Body>
      <Row wrap>
        <Chip label={p.genAll} selected={howMany === 'all'} onPress={() => setHowMany('all')} />
        {[2, 4, 8].map((n) => (
          <Chip
            key={n}
            label={p.genNext(n)}
            selected={howMany === n}
            onPress={() => setHowMany(n)}
          />
        ))}
      </Row>

      <Heading>{p.genPreview}</Heading>
      {slots.length === 0 ? <Body muted>{p.genPickDays}</Body> : null}
      {slots.length > 0 && preview.length === 0 ? <Body muted>{p.genNone}</Body> : null}
      {preview.map((s) => {
        const off = removed.has(s.startAt);
        return (
          <View key={s.startAt} style={[styles.session, off && styles.off]}>
            <View style={styles.flex}>
              <Text style={styles.sessionMain}>
                {formatLocalDateShort(s.date)}, {s.time} · {s.treatmentName} {s.sessionNumber}/
                {s.sessionsCount}
              </Text>
              {s.overlapping > 0 ? (
                <Text style={styles.sessionSub}>{p.genOverlap(s.overlapping)}</Text>
              ) : null}
            </View>
            <Button
              label={off ? it.calendar.undo : p.genRemove}
              variant="text"
              onPress={() =>
                setRemoved((r) => {
                  const next = new Set(r);
                  if (off) next.delete(s.startAt);
                  else next.add(s.startAt);
                  return next;
                })
              }
            />
          </View>
        );
      })}
      <Row>
        <Button
          label={p.genCreate(chosen.length)}
          onPress={create}
          disabled={chosen.length === 0}
        />
        <Button label={p.cancel} variant="text" onPress={onCancel} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  flex: { flex: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  dayLabel: { width: 48, paddingBottom: 14, fontFamily: fontFamily.semibold, color: colors.text },
  time: { width: 120 },
  session: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  off: { opacity: 0.4 },
  sessionMain: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
  sessionSub: {
    fontFamily: fontFamily.regular,
    fontSize: font.small,
    color: colors.status.toCollect.fg,
  },
});
