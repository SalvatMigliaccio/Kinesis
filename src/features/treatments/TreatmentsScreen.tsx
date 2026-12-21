/**
 * Prestazioni (mockup `Prestazioni`): tipo di studio con modelli di partenza, tabella con
 * tipo, durata, prezzo, uso nel mese e interruttore "Attiva", modulo nuova/modifica (RF-IMP-04, RF-IMP-09).
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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
  Field,
  Heading,
  PageHeader,
  Row,
  SwitchRow,
  Toggle,
} from '../../ui/components';
import {
  colors,
  FAB_CLEARANCE,
  font,
  fontFamily,
  MIN_TOUCH,
  SIDEBAR_WIDTH,
  spacing,
} from '../../ui/theme';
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
    <Card style={styles.form}>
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
      <View style={styles.pair}>
        <View style={styles.flex}>
          <Field
            label={f.customDuration}
            value={d.customDuration}
            onChangeText={(customDuration) =>
              setD({ ...d, customDuration: customDuration.replace(/\D/g, '') })
            }
            keyboardType="number-pad"
            placeholder="min"
            error={err('duration_invalid')}
          />
        </View>
        <View style={styles.flex}>
          <Field
            label={f.price}
            value={d.price}
            onChangeText={(price) => setD({ ...d, price })}
            keyboardType="decimal-pad"
            placeholder="45,00"
            error={err('price_required')}
          />
        </View>
      </View>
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
  selected,
  compact,
  onEdit,
}: {
  t: TreatmentRow;
  usage: number;
  selected: boolean;
  compact: boolean;
  onEdit: () => void;
}) {
  const toPrice = !t.isActive && t.priceCents === 0;
  const price = toPrice ? it.treatments.toPrice : formatEuro(t.priceCents);
  return (
    <View style={[styles.tRow, selected && styles.tRowSelected]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${it.treatments.edit}: ${t.name}`}
        onPress={onEdit}
        style={({ pressed }) => [styles.tRowMain, pressed && styles.pressed]}
      >
        <View style={[styles.dot, { backgroundColor: serviceColor(t.color).bg }]} />
        <View style={styles.cellName}>
          <Text style={[styles.name, !t.isActive && styles.inactive]} numberOfLines={2}>
            {t.name}
          </Text>
          {compact ? (
            <Text style={styles.sub}>
              {TREATMENT_KIND_LABEL[t.kind]} · {it.treatments.minutes(t.usualDurationMin)}
            </Text>
          ) : null}
        </View>
        {compact ? null : (
          <>
            <View style={styles.cell}>
              <Text style={styles.kind}>{TREATMENT_KIND_LABEL[t.kind]}</Text>
            </View>
            <Text style={[styles.cell, styles.cellText]}>
              {it.treatments.minutes(t.usualDurationMin)}
            </Text>
          </>
        )}
        <Text style={[styles.cell, styles.price, toPrice && styles.toPrice]}>{price}</Text>
        {compact ? null : (
          <Text style={[styles.cell, styles.cellText]}>{it.treatments.times(usage)}</Text>
        )}
      </Pressable>
      <View style={styles.activeCell}>
        <Toggle
          label={`${it.treatments.columns.active}: ${t.name}`}
          value={t.isActive}
          disabled={toPrice}
          onChange={(v) =>
            runCommand(['treatment_type'], (ctx) => setTreatmentActive(ctx, t.id, v))
          }
        />
      </View>
    </View>
  );
}

export function TreatmentsScreen() {
  const { wide, tablet, width } = useLayout();
  const [newKey, setNewKey] = useState(0);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const treatments = useDbQuery(['treatment_type'], (db) => listTreatments(db), []);
  const practice = useDbQuery(['setting'], () => getPracticeType(appContext()), []);
  const usage = useDbQuery(
    ['treatment_type', 'appointment'],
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
  // Con spazio a sufficienza il modulo resta sempre accanto all'elenco (mockup).
  const sideBySide = wide && width - SIDEBAR_WIDTH >= 960;
  const editor =
    editing || sideBySide ? (
      <TreatmentEditor
        key={editing ? (editing.id ?? `new-${newKey}`) : `blank-${newKey}`}
        draft={editing ?? emptyDraft}
        onClose={() => {
          setEditing(null);
          setNewKey((k) => k + 1);
        }}
      />
    ) : null;
  const newButton = (
    <Button
      label={it.treatments.new}
      icon={<MaterialIcons name="add" size={20} color={colors.primaryText} />}
      onPress={() => {
        setEditing(emptyDraft);
        setNewKey((k) => k + 1);
      }}
    />
  );
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.screen,
        !tablet && styles.screenNarrow,
        !wide && { paddingBottom: FAB_CLEARANCE },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <PageHeader title={it.treatments.title} subtitle={it.treatments.intro}>
        {sideBySide && !editing?.id ? null : newButton}
      </PageHeader>

      <View style={sideBySide ? styles.columns : styles.stack}>
        <View style={[styles.stack, sideBySide && styles.flex]}>
          <Card style={styles.panel}>
            <View style={styles.panelHeader}>
              <Heading>{it.treatments.practice}</Heading>
              <Text style={styles.sub}>{it.treatments.practiceHint}</Text>
            </View>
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
          {!sideBySide ? editor : null}
          <Card style={[styles.panel, styles.table]}>
            {tablet ? (
              <View style={styles.tHead}>
                <View style={styles.tRowMain}>
                  <View style={styles.dot} />
                  <Text style={[styles.cellName, styles.headText]}>{c.name}</Text>
                  <Text style={[styles.cell, styles.headText]}>{c.kind}</Text>
                  <Text style={[styles.cell, styles.headText]}>{c.duration}</Text>
                  <Text style={[styles.cell, styles.headText]}>{c.price}</Text>
                  <Text style={[styles.cell, styles.headText]}>{c.month}</Text>
                </View>
                <Text style={[styles.headText, styles.activeCell]}>{c.active}</Text>
              </View>
            ) : null}
            {treatments.length === 0 ? <Body muted>{it.treatments.empty}</Body> : null}
            {treatments.map((t) => (
              <TreatmentRowView
                key={t.id}
                t={t}
                usage={usage.get(t.id) ?? 0}
                selected={editing?.id === t.id}
                compact={!tablet}
                onEdit={() => setEditing(toDraft(t))}
              />
            ))}
          </Card>
        </View>
        {sideBySide ? <View style={styles.editor}>{editor}</View> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  screen: { padding: spacing.lg, gap: 16 },
  screenNarrow: { padding: 12, gap: 12 },
  stack: { gap: 16 },
  form: { gap: 10 },
  pair: { flexDirection: 'row', gap: 12 },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  editor: { width: 340 },
  panel: { paddingVertical: 16, paddingHorizontal: 22, gap: 12 },
  panelHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 4,
    columnGap: 12,
  },
  table: { gap: 0, paddingHorizontal: 14 },
  tHead: { flexDirection: 'row', alignItems: 'center' },
  tRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  tRowSelected: { backgroundColor: colors.background },
  tRowMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 8,
  },
  pressed: { opacity: 0.7 },
  headText: { fontFamily: fontFamily.semibold, fontSize: 12, color: colors.textMuted },
  activeCell: {
    width: 56,
    minHeight: 0,
    alignItems: 'flex-end',
    textAlign: 'right',
    paddingRight: 8,
  },
  dot: { width: 14, height: 14, borderRadius: 4 },
  cellName: { flex: 2, minWidth: 0, minHeight: 0, justifyContent: 'center' },
  cell: { flex: 0.9, minWidth: 0 },
  name: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  inactive: { color: colors.textMuted },
  sub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  cellText: { fontFamily: fontFamily.regular, fontSize: font.label, color: colors.textSecondary },
  kind: {
    alignSelf: 'flex-start',
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    color: colors.primary,
    backgroundColor: colors.background,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
  },
  price: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  toPrice: { color: colors.status.toCollect.fg },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border },
  swatchOn: { borderWidth: 3, borderColor: colors.text },
});
