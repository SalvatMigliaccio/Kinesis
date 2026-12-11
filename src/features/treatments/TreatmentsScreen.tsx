/**
 * Prestazioni (mockup `Prestazioni`): tipo di studio con modelli di partenza, tabella con
 * tipo, durata, prezzo, uso nel mese e interruttore "Attiva", modulo nuova/modifica (RF-IMP-04, RF-IMP-09).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { appContext, runCommand } from '../../application/runtime';
import {
  applyPracticeTemplate,
  createTreatment,
  getPracticeType,
  removeTreatment,
  setTreatmentActive,
  updateTreatment,
} from '../../application/treatments';
import {
  listTreatments,
  treatmentUsageBetween,
  type TreatmentRow,
} from '../../data/repositories/treatments';
import { formatEuro, parseEuro } from '../../domain/money';
import { instantToLocalDate, periodContaining } from '../../domain/time';
import {
  DURATION_CHOICES,
  PRACTICE_LABEL,
  SERVICE_COLORS,
  serviceColor,
  TREATMENT_KIND_LABEL,
  type PracticeType,
  type TreatmentError,
  type TreatmentKind,
} from '../../domain/treatments';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Card,
  Chip,
  ConfirmButton,
  ErrorText,
  Field,
  Heading,
  Row,
  SwitchRow,
  Title,
} from '../../ui/components';
import { colors, font, fontFamily, MIN_TOUCH, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';

interface Draft {
  id: string | null;
  name: string;
  kind: TreatmentKind;
  price: string;
  durationMin: number;
  customDuration: string;
  color: string;
  planEligible: boolean;
}

const emptyDraft: Draft = {
  id: null,
  name: '',
  kind: 'session',
  price: '',
  durationMin: 45,
  customDuration: '',
  color: SERVICE_COLORS[0].id,
  planEligible: true,
};

function toDraft(t: TreatmentRow): Draft {
  const standard = (DURATION_CHOICES as readonly number[]).includes(t.usualDurationMin);
  return {
    id: t.id,
    name: t.name,
    kind: t.kind,
    price: t.priceCents === 0 && !t.isActive ? '' : formatEuro(t.priceCents).replace(/ €$/, ''),
    durationMin: t.usualDurationMin,
    customDuration: standard ? '' : String(t.usualDurationMin),
    color: t.color,
    planEligible: t.planEligible,
  };
}

function TreatmentEditor({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const [d, setD] = useState(draft);
  const [errors, setErrors] = useState<TreatmentError[]>([]);
  const f = it.treatments.fields;
  const duration = d.customDuration ? Number(d.customDuration) : d.durationMin;

  function save() {
    const input = {
      name: d.name,
      kind: d.kind,
      priceCents: parseEuro(d.price),
      durationMin: duration,
      color: d.color,
      planEligible: d.planEligible,
    };
    const r = runCommand(['treatment_type'], (ctx) =>
      d.id ? updateTreatment(ctx, d.id, input) : createTreatment(ctx, input),
    );
    if (r.ok) onClose();
    else setErrors(r.errors);
  }

  const err = (e: TreatmentError) => (errors.includes(e) ? it.treatments.errors[e] : undefined);

  return (
    <Card>
      <Heading>{d.id ? it.treatments.edit : it.treatments.new}</Heading>
      <Field
        label={f.name}
        value={d.name}
        onChangeText={(name) => setD({ ...d, name })}
        error={err('name_required') ?? err('name_too_long') ?? err('name_duplicate')}
      />
      <Body small muted>
        {f.kind}
      </Body>
      <Row wrap>
        {(Object.keys(TREATMENT_KIND_LABEL) as TreatmentKind[]).map((k) => (
          <Chip
            key={k}
            label={TREATMENT_KIND_LABEL[k]}
            selected={d.kind === k}
            onPress={() => setD({ ...d, kind: k })}
          />
        ))}
      </Row>
      <Body small muted>
        {f.duration}
      </Body>
      <Row wrap>
        {DURATION_CHOICES.map((m) => (
          <Chip
            key={m}
            label={`${m}′`}
            selected={!d.customDuration && d.durationMin === m}
            onPress={() => setD({ ...d, durationMin: m, customDuration: '' })}
          />
        ))}
      </Row>
      <Field
        label={f.customDuration}
        value={d.customDuration}
        onChangeText={(customDuration) =>
          setD({ ...d, customDuration: customDuration.replace(/\D/g, '') })
        }
        keyboardType="number-pad"
        error={err('duration_invalid')}
      />
      <Field
        label={f.price}
        value={d.price}
        onChangeText={(price) => setD({ ...d, price })}
        keyboardType="decimal-pad"
        placeholder="45,00"
        error={err('price_required')}
      />
      <Body small muted>
        {f.color}
      </Body>
      <Row wrap>
        {SERVICE_COLORS.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={c.id}
            accessibilityState={{ selected: d.color === c.id }}
            onPress={() => setD({ ...d, color: c.id })}
            style={[styles.swatch, { backgroundColor: c.bg }, d.color === c.id && styles.swatchOn]}
          />
        ))}
      </Row>
      <SwitchRow
        label={f.planEligible}
        value={d.planEligible}
        onChange={(planEligible) => setD({ ...d, planEligible })}
      />
      <Row wrap>
        <Button label={it.patients.save} onPress={save} />
        <Button label={it.patients.cancel} variant="text" onPress={onClose} />
        {d.id ? (
          <ConfirmButton
            label={it.treatments.remove}
            confirmLabel={it.treatments.removeConfirm}
            onConfirm={() => {
              runCommand(['treatment_type'], (ctx) => removeTreatment(ctx, d.id!));
              onClose();
            }}
          />
        ) : null}
      </Row>
    </Card>
  );
}

function TreatmentRowView({
  t,
  usage,
  onEdit,
}: {
  t: TreatmentRow;
  usage: number;
  onEdit: () => void;
}) {
  const color = serviceColor(t.color);
  const toPrice = !t.isActive && t.priceCents === 0;
  return (
    <Pressable accessibilityRole="button" onPress={onEdit} style={styles.tRow}>
      <View style={[styles.dot, { backgroundColor: color.bg }]} />
      <Text style={[styles.cell, styles.cellName]} numberOfLines={1}>
        {t.name}
      </Text>
      <Text style={styles.cell}>{TREATMENT_KIND_LABEL[t.kind]}</Text>
      <Text style={styles.cell}>{it.treatments.minutes(t.usualDurationMin)}</Text>
      <Text style={[styles.cell, toPrice && styles.toPrice]}>
        {toPrice ? it.treatments.toPrice : formatEuro(t.priceCents)}
      </Text>
      <Text style={styles.cell}>{it.treatments.times(usage)}</Text>
      <Switch
        accessibilityLabel={`${it.treatments.columns.active}: ${t.name}`}
        value={t.isActive}
        disabled={toPrice}
        onValueChange={(v) =>
          runCommand(['treatment_type'], (ctx) => setTreatmentActive(ctx, t.id, v))
        }
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.surface}
      />
    </Pressable>
  );
}

export function TreatmentsScreen() {
  const { wide } = useLayout();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const treatments = useDbQuery(['treatment_type'], (db) => listTreatments(db), []);
  const practice = useDbQuery(['setting'], () => getPracticeType(appContext()), []);
  const usage = useDbQuery(
    ['treatment_type'],
    (db) => {
      const month = periodContaining('month', instantToLocalDate(new Date()));
      return treatmentUsageBetween(db, month.startAt, month.endAt);
    },
    [],
  );

  function apply(p: PracticeType) {
    const r = runCommand(['treatment_type', 'setting'], (ctx) => applyPracticeTemplate(ctx, p));
    setMessage(it.treatments.applied(r.added));
  }

  const c = it.treatments.columns;
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
    >
      <Row>
        <View style={styles.flex}>
          <Title>{it.treatments.title}</Title>
          <Body muted>{it.treatments.intro}</Body>
        </View>
        <Button label={it.treatments.new} onPress={() => setEditing(emptyDraft)} />
      </Row>

      <Card>
        <Heading>{it.treatments.practice}</Heading>
        <Body small muted>
          {it.treatments.practiceHint}
        </Body>
        <Row wrap>
          {(Object.keys(PRACTICE_LABEL) as PracticeType[]).map((p) => (
            <Chip
              key={p}
              label={PRACTICE_LABEL[p]}
              selected={practice === p}
              onPress={() => apply(p)}
            />
          ))}
        </Row>
        {message ? <Body small>{message}</Body> : null}
      </Card>

      <View style={wide ? styles.columns : undefined}>
        <Card style={wide ? styles.flex : undefined}>
          <View style={[styles.tRow, styles.tHead]}>
            <View style={styles.dot} />
            <Text style={[styles.cell, styles.cellName, styles.headText]}>{c.name}</Text>
            <Text style={[styles.cell, styles.headText]}>{c.kind}</Text>
            <Text style={[styles.cell, styles.headText]}>{c.duration}</Text>
            <Text style={[styles.cell, styles.headText]}>{c.price}</Text>
            <Text style={[styles.cell, styles.headText]}>{c.month}</Text>
            <Text style={[styles.headText, styles.activeHead]}>{c.active}</Text>
          </View>
          {treatments.length === 0 ? <Body muted>{it.treatments.empty}</Body> : null}
          {treatments.map((t) => (
            <TreatmentRowView
              key={t.id}
              t={t}
              usage={usage.get(t.id) ?? 0}
              onEdit={() => setEditing(toDraft(t))}
            />
          ))}
        </Card>
        {editing ? (
          <View style={wide ? styles.editor : undefined}>
            <TreatmentEditor
              key={editing.id ?? 'new'}
              draft={editing}
              onClose={() => setEditing(null)}
            />
          </View>
        ) : null}
      </View>
      {treatments.some((t) => !t.isActive && t.priceCents === 0) ? (
        <ErrorText>{it.treatments.toPrice}…</ErrorText>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: spacing.lg, gap: spacing.md },
  columns: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  editor: { width: 380 },
  tRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  tHead: { minHeight: 36 },
  headText: { fontFamily: fontFamily.semibold, color: colors.textMuted, fontSize: font.small },
  activeHead: { width: 52, textAlign: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  cell: { flex: 1, fontFamily: fontFamily.regular, fontSize: font.label, color: colors.text },
  cellName: { flex: 2, fontFamily: fontFamily.medium },
  toPrice: { color: colors.status.toCollect.fg, fontFamily: fontFamily.medium },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.text },
});
