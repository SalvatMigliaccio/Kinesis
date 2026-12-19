/**
 * Nuovo percorso (RF-PIA-01, RF-PIA-07): nome, inizio, appuntamenti a settimana, righe con
 * prezzo unitario concordato, modalità di pagamento e rate, con riepilogo in tempo reale.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { createPlan } from '../../application/plans';
import { runCommand } from '../../application/runtime';
import { listTreatments, type TreatmentRow } from '../../data/repositories/treatments';
import { proposeInstallments, type Cadence } from '../../domain/installments';
import { formatEuro, parseEuro } from '../../domain/money';
import type { PlanError, PlanPaymentMode } from '../../domain/plans';
import {
  addDays,
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  parseItalianDate,
} from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { it } from '../../i18n/it';
import { Body, Button, Chip, ErrorText, Field, Heading, Row, SwitchRow } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { useDbQuery } from '../shared/useDbQuery';

const p = it.plans;
const toInput = (c: number) => (c / 100).toFixed(2).replace('.', ',');

interface LineState {
  treatmentTypeId: string;
  sessions: number;
  price: string;
  duration: string;
}

export function PlanForm({
  patientId,
  onSaved,
  onCancel,
}: {
  patientId: string;
  onSaved: (planId: string, generate: boolean) => void;
  onCancel: () => void;
}) {
  const treatments = useDbQuery(['treatment_type'], (db) => listTreatments(db), []);
  const byId = new Map(treatments.map((t) => [t.id, t]));
  const today = instantToLocalDate(new Date());

  const [title, setTitle] = useState('');
  const [startOn, setStartOn] = useState(formatItalianDate(today));
  const [frequency, setFrequency] = useState('2');
  const [lines, setLines] = useState<LineState[]>([]);
  const [mode, setMode] = useState<PlanPaymentMode>('per_session');
  const [count, setCount] = useState(2);
  const [cadence, setCadence] = useState<Cadence>({ kind: 'monthly' });
  const [firstDue, setFirstDue] = useState(formatItalianDate(today));
  const [generate, setGenerate] = useState(true);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const parsedLines = lines.map((l) => ({
    treatmentTypeId: l.treatmentTypeId,
    sessionsCount: l.sessions,
    agreedPriceCents: parseEuro(l.price) ?? -1,
    durationMin: Number(l.duration),
  }));
  const totalSessions = parsedLines.reduce((s, l) => s + l.sessionsCount, 0);
  const totalCents = parsedLines.reduce(
    (s, l) => s + l.sessionsCount * Math.max(0, l.agreedPriceCents),
    0,
  );
  const freq = Number(frequency);
  const start = parseItalianDate(startOn);
  const expectedEnd =
    start && freq >= 1 && totalSessions > 0
      ? addDays(start, Math.max(0, Math.ceil(totalSessions / freq) * 7 - 1))
      : null;
  const firstDueIso = parseItalianDate(firstDue);
  const installments =
    mode === 'installments' && totalCents > 0 && firstDueIso
      ? proposeInstallments(totalCents, count, cadence, firstDueIso)
      : [];

  function addLine(t: TreatmentRow) {
    if (lines.some((l) => l.treatmentTypeId === t.id)) return;
    setLines((ls) => [
      ...ls,
      {
        treatmentTypeId: t.id,
        sessions: t.kind === 'visit' ? 1 : 10,
        price: toInput(t.priceCents),
        duration: String(t.usualDurationMin),
      },
    ]);
  }
  const patch = (i: number, v: Partial<LineState>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...v } : l)));

  function save() {
    const r = runCommand(['treatment_plan', 'patient'], (ctx) =>
      createPlan(ctx, patientId, {
        title,
        startOn: start ?? 'invalid',
        weeklyFrequency: freq,
        paymentMode: mode,
        notes,
        lines: parsedLines,
        ...(mode === 'installments'
          ? {
              installments: installments.map((i) => ({
                dueOn: i.dueOn,
                amountCents: i.amountCents,
              })),
            }
          : {}),
      }),
    );
    if (r.ok) onSaved(r.id, generate);
    else setErrors(r.errors.map((e) => p.errors[e as PlanError | 'patient_not_found']));
  }

  return (
    <View style={styles.form}>
      <Field
        label={p.title}
        value={title}
        onChangeText={setTitle}
        placeholder={p.titlePlaceholder}
        maxLength={80}
      />
      <DateField label={p.startOn} value={startOn} onChange={setStartOn} />

      <Body small muted>
        {p.frequency}
      </Body>
      <Row wrap>
        {['1', '2', '3'].map((f) => (
          <Chip
            key={f}
            label={p.perWeek(Number(f))}
            selected={frequency === f}
            onPress={() => setFrequency(f)}
          />
        ))}
        <View style={styles.small}>
          <Field
            label={p.otherFrequency}
            value={frequency}
            keyboardType="number-pad"
            maxLength={1}
            onChangeText={(v) => setFrequency(v.replace(/\D/g, ''))}
          />
        </View>
      </Row>

      <Heading>{p.lines}</Heading>
      <Body small muted>
        {p.linesHint}
      </Body>
      <Row wrap>
        {treatments
          .filter((t) => t.isActive && t.planEligible)
          .map((t) => (
            <Chip
              key={t.id}
              label={t.name}
              selected={lines.some((l) => l.treatmentTypeId === t.id)}
              onPress={() => addLine(t)}
            />
          ))}
      </Row>
      {lines.map((l, i) => {
        const t = byId.get(l.treatmentTypeId);
        return (
          <View key={l.treatmentTypeId} style={styles.line}>
            <View style={styles.lineHeader}>
              <View style={[styles.swatch, { backgroundColor: serviceColor(t?.color ?? '').bg }]} />
              <Text style={styles.lineName}>
                {i + 1}. {t?.name}
              </Text>
              <Button
                label={p.removeLine}
                variant="text"
                onPress={() => setLines((ls) => ls.filter((_, j) => j !== i))}
              />
            </View>
            <View style={styles.lineFields}>
              <View style={styles.stepper}>
                <Text style={styles.stepperLabel}>{p.sessions}</Text>
                <View style={styles.stepperRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`− ${t?.name}`}
                    onPress={() => patch(i, { sessions: Math.max(1, l.sessions - 1) })}
                    style={styles.stepButton}
                  >
                    <MaterialIcons name="remove" size={22} color={colors.primary} />
                  </Pressable>
                  <Text style={styles.stepValue}>{l.sessions}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`+ ${t?.name}`}
                    onPress={() => patch(i, { sessions: Math.min(200, l.sessions + 1) })}
                    style={styles.stepButton}
                  >
                    <MaterialIcons name="add" size={22} color={colors.primary} />
                  </Pressable>
                </View>
              </View>
              <View style={styles.flex}>
                <Field
                  label={p.unitPrice}
                  value={l.price}
                  keyboardType="decimal-pad"
                  onChangeText={(price) => patch(i, { price })}
                />
              </View>
              <View style={styles.small}>
                <Field
                  label={p.duration}
                  value={l.duration}
                  keyboardType="number-pad"
                  onChangeText={(duration) => patch(i, { duration: duration.replace(/\D/g, '') })}
                />
              </View>
            </View>
          </View>
        );
      })}

      <Heading>{p.paymentMode}</Heading>
      <Row wrap>
        {(['per_session', 'upfront', 'installments'] as const).map((m) => (
          <Chip key={m} label={p.modes[m]} selected={mode === m} onPress={() => setMode(m)} />
        ))}
      </Row>
      <Body small muted>
        {p.modeHint[mode]}
      </Body>
      {mode === 'installments' ? (
        <>
          <Body small muted>
            {p.installmentsCount}
          </Body>
          <Row wrap>
            {[2, 3, 4, 6, 10, 12].map((n) => (
              <Chip key={n} label={String(n)} selected={count === n} onPress={() => setCount(n)} />
            ))}
          </Row>
          <Body small muted>
            {p.cadence}
          </Body>
          <Row wrap>
            <Chip
              label={p.monthly}
              selected={cadence.kind === 'monthly'}
              onPress={() => setCadence({ kind: 'monthly' })}
            />
            {[2, 4].map((w) => (
              <Chip
                key={w}
                label={p.everyWeeks(w)}
                selected={cadence.kind === 'weeks' && cadence.weeks === w}
                onPress={() => setCadence({ kind: 'weeks', weeks: w })}
              />
            ))}
          </Row>
          <DateField label={p.firstDue} value={firstDue} onChange={setFirstDue} />
          {installments.map((i) => (
            <Body key={i.number} small>
              {p.installmentRow(i.number, formatLocalDateShort(i.dueOn), formatEuro(i.amountCents))}
            </Body>
          ))}
        </>
      ) : null}

      <View style={styles.summary}>
        <Text style={styles.summaryText}>{p.summary(totalSessions, formatEuro(totalCents))}</Text>
        {expectedEnd ? (
          <Body small muted>
            {p.expectedEnd(formatLocalDateShort(expectedEnd))}
          </Body>
        ) : null}
      </View>
      <SwitchRow label={p.generateNow} value={generate} onChange={setGenerate} />
      <Field label={p.notes} value={notes} onChangeText={setNotes} multiline maxLength={500} />
      {errors.map((e) => (
        <ErrorText key={e}>{e}</ErrorText>
      ))}
      <Row>
        <Button label={p.save} onPress={save} />
        <Button label={p.cancel} variant="text" onPress={onCancel} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.sm },
  flex: { flex: 1 },
  small: { width: 120 },
  line: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  lineHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 10, height: 24, borderRadius: 4 },
  lineName: { flex: 1, fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  lineFields: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  stepper: { gap: 6 },
  stepperLabel: {
    fontFamily: fontFamily.medium,
    fontSize: font.label,
    color: colors.textSecondary,
  },
  stepperRow: { flexDirection: 'row', alignItems: 'center' },
  stepButton: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primaryContainer,
  },
  stepValue: {
    minWidth: 40,
    textAlign: 'center',
    fontFamily: fontFamily.semibold,
    fontSize: font.heading,
    color: colors.text,
  },
  summary: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.background },
  summaryText: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
});
