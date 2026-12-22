/**
 * Resoconto degli incassi (RF-REP-01, 02, 05, 10, 11): periodo, filtro paziente, indicatori con i
 * confronti, grafico, metodi di pagamento e tabella per paziente. Criterio di cassa.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { periodReport, type ReportView } from '../../application/reports';
import { appContext } from '../../application/runtime';
import { getPatient, listPatients } from '../../data/repositories/patients';
import { formatEuro } from '../../domain/money';
import { displayName } from '../../domain/patients';
import { PAYMENT_METHOD_LABEL, percentChange } from '../../domain/payments';
import { sortPatientRows, type PatientSort } from '../../domain/reports';
import {
  formatLocalDateShort,
  instantToLocalDate,
  periodContaining,
  shiftPeriod,
  type Period,
  type PeriodKind,
} from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Card,
  Heading,
  IconButton,
  PageHeader,
  SearchField,
  Segmented,
  StatTile,
} from '../../ui/components';
import {
  colors,
  FAB_CLEARANCE,
  font,
  fontFamily,
  MIN_TOUCH,
  radius,
  SIDEBAR_WIDTH,
  spacing,
} from '../../ui/theme';
import { SidePanel } from '../shared/SidePanel';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';
import { ExportPanel } from './ExportPanel';

const r = it.reports;

function change(current: number, previous: number, euro: boolean): string {
  const pct = percentChange(current, previous);
  const diff = current - previous;
  const amount = euro ? formatEuro(Math.abs(diff)) : String(Math.abs(diff));
  if (diff === 0) return r.same;
  return `${diff > 0 ? '+' : '−'}${amount}${pct === null ? '' : ` (${pct > 0 ? '+' : ''}${pct}%)`}`;
}

/** Barre verticali: una per giorno, settimana o mese; il tocco su un mese apre quel mese. */
function Chart({
  report,
  onPick,
}: {
  report: ReportView;
  onPick: ((startOn: string) => void) | null;
}) {
  const max = Math.max(1, ...report.buckets.map((b) => b.incomeCents));
  return (
    <View style={styles.chart}>
      {report.buckets.map((b) => {
        const h = Math.round((b.incomeCents / max) * 120);
        return (
          <Pressable
            key={b.key}
            accessibilityRole={onPick ? 'button' : 'text'}
            accessibilityLabel={`${b.label}: ${formatEuro(b.incomeCents)}`}
            disabled={!onPick}
            onPress={() => onPick?.(b.startOn)}
            style={styles.barCol}
          >
            <Text style={styles.barValue} numberOfLines={1}>
              {b.incomeCents ? formatEuro(b.incomeCents).replace(/,\d\d/, '') : ''}
            </Text>
            <View style={styles.barTrack}>
              <View style={[styles.bar, { height: Math.max(b.incomeCents ? 4 : 0, h) }]} />
            </View>
            <Text style={styles.barLabel} numberOfLines={1}>
              {b.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Methods({ report }: { report: ReportView }) {
  return (
    <View style={styles.methods}>
      {report.byMethod.map((m) => (
        <View key={m.method} style={styles.method}>
          <View style={styles.methodHead}>
            <Text style={styles.methodLabel}>{PAYMENT_METHOD_LABEL[m.method]}</Text>
            <Text style={styles.methodValue}>
              {Math.round(m.share * 100)}% · {formatEuro(m.cents)}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(m.share * 100)}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

function SortHeader({
  label,
  value,
  sort,
  onSort,
  align = 'right',
}: {
  label: string;
  value: PatientSort;
  sort: PatientSort;
  onSort: (s: PatientSort) => void;
  align?: 'left' | 'right';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: sort === value }}
      onPress={() => onSort(value)}
      style={[styles.th, align === 'left' ? styles.thName : styles.thNum]}
    >
      <Text style={[styles.thText, sort === value && styles.thActive]} numberOfLines={1}>
        {label}
        {sort === value ? ' ↓' : ''}
      </Text>
    </Pressable>
  );
}

function PatientTable({
  report,
  onPick,
}: {
  report: ReportView;
  onPick: (patientId: string) => void;
}) {
  const [sort, setSort] = useState<PatientSort>('income');
  // Sul telefono una sola colonna di importi: visite e da incassare vanno sotto il nome.
  const { tablet } = useLayout();
  const rows = sortPatientRows(report.patients, sort);
  if (!rows.length) return <Body muted>{r.noData}</Body>;
  return (
    <View>
      <View style={styles.tr}>
        <SortHeader label={r.cols.patient} value="name" sort={sort} onSort={setSort} align="left" />
        {tablet ? (
          <SortHeader label={r.cols.visits} value="visits" sort={sort} onSort={setSort} />
        ) : null}
        <SortHeader label={r.cols.income} value="income" sort={sort} onSort={setSort} />
        {tablet ? (
          <SortHeader label={r.cols.toCollect} value="toCollect" sort={sort} onSort={setSort} />
        ) : null}
      </View>
      {rows.map((p) => (
        <Pressable
          key={p.patientId}
          accessibilityRole="button"
          accessibilityHint={r.filterHint}
          onPress={() => onPick(p.patientId)}
          style={({ pressed }) => [styles.tr, styles.trBody, pressed && styles.pressed]}
        >
          <View style={styles.thName}>
            <Text style={styles.tdName} numberOfLines={1}>
              {displayName(p)}
            </Text>
            {tablet ? (
              p.averagePerVisitCents !== null ? (
                <Text style={styles.tdSub}>{r.perVisit(formatEuro(p.averagePerVisitCents))}</Text>
              ) : null
            ) : (
              <Text style={styles.tdSub} numberOfLines={2}>
                {[
                  r.visitsCount(p.visits),
                  p.toCollectCents ? r.toCollectShort(formatEuro(p.toCollectCents)) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            )}
          </View>
          {tablet ? <Text style={[styles.td, styles.thNum]}>{p.visits}</Text> : null}
          <Text style={[styles.td, styles.thNum, styles.tdStrong]}>
            {formatEuro(p.incomeCents)}
          </Text>
          {tablet ? (
            <Text
              style={[
                styles.td,
                styles.thNum,
                p.toCollectCents > 0 && { color: colors.status.toCollect.fg },
              ]}
            >
              {p.toCollectCents ? formatEuro(p.toCollectCents) : '—'}
            </Text>
          ) : null}
        </Pressable>
      ))}
      {report.averagePerPatientCents !== null ? (
        <Text style={styles.footer}>{r.perPatient(formatEuro(report.averagePerPatientCents))}</Text>
      ) : null}
    </View>
  );
}

function PatientPayments({ report }: { report: ReportView }) {
  const list = report.patientPayments ?? [];
  if (!list.length) return <Body muted>{r.noPayments}</Body>;
  return (
    <View>
      {list.map((p) => (
        <View key={p.id} style={[styles.tr, styles.trBody]}>
          <View style={styles.thName}>
            <Text style={styles.tdName}>
              {formatLocalDateShort(p.paidOn)} · {PAYMENT_METHOD_LABEL[p.method]}
            </Text>
            <Text style={styles.tdSub} numberOfLines={2}>
              {p.allocations.length
                ? p.allocations.map((a) => a.treatmentName).join(', ')
                : p.planId
                  ? r.onPlan
                  : it.payments.noCoverage}
            </Text>
          </View>
          <Text style={[styles.td, styles.tdStrong]}>{formatEuro(p.amountCents)}</Text>
        </View>
      ))}
    </View>
  );
}

function PatientPicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const patients = useDbQuery(
    ['patient'],
    (db) => listPatients(db, { filter: 'all', query, limit: 60 }),
    [query],
  );
  return (
    <SidePanel title={r.pickPatient} onClose={onClose}>
      <SearchField
        filled
        label={it.patients.searchShort}
        accessibilityLabel={it.patients.search}
        value={query}
        onChangeText={setQuery}
      />
      {patients.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => onPick(p.id)}
          style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
        >
          <Text style={styles.tdName}>{displayName(p)}</Text>
        </Pressable>
      ))}
    </SidePanel>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={styles.section}>
      <Heading>{title}</Heading>
      {children}
    </Card>
  );
}

export function IncomeReport({
  switcher,
  initialPatientId,
}: {
  switcher: ReactNode;
  initialPatientId: string | null;
}) {
  const { wide, tablet, width } = useLayout();
  const today = instantToLocalDate(new Date());
  const [kind, setKind] = useState<PeriodKind>('month');
  const [anchor, setAnchor] = useState(today);
  const [patientId, setPatientId] = useState<string | null>(initialPatientId);
  const [picking, setPicking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const period: Period = periodContaining(kind, anchor);
  const report = useDbQuery(
    ['payment', 'appointment', 'patient', 'treatment_plan'],
    () => periodReport(appContext(), period, patientId ?? undefined),
    [period.key, patientId],
  );
  const patient = useDbQuery(
    ['patient'],
    (db) => (patientId ? getPatient(db, patientId) : undefined),
    [patientId],
  );
  const shift = (step: 1 | -1) => setAnchor(shiftPeriod(period, step).startOn);
  const isCurrent = period.key === periodContaining(kind, today).key;
  const twoColumns = (wide ? width - SIDEBAR_WIDTH : width) >= 900;
  const compare = [
    r.vsPrevious(change(report.incomeCents, report.previous.incomeCents, true)),
    report.lastYear
      ? r.vsLastYear(change(report.incomeCents, report.lastYear.incomeCents, true))
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const chartCard = (
    <Section title={r.chartTitle[kind]}>
      <Chart
        report={report}
        onPick={
          kind === 'year' || kind === 'quarter'
            ? (startOn) => {
                setKind('month');
                setAnchor(startOn);
              }
            : null
        }
      />
      {kind === 'year' || kind === 'quarter' ? (
        <Body small muted>
          {r.chartHint}
        </Body>
      ) : null}
    </Section>
  );
  const methodsCard = (
    <Section title={r.methods}>
      {report.incomeCents ? <Methods report={report} /> : <Body muted>{r.noPayments}</Body>}
    </Section>
  );
  const tableCard = (
    <Section title={patient ? r.paymentsOf(displayName(patient)) : r.byPatient}>
      {patient ? (
        <PatientPayments report={report} />
      ) : (
        <PatientTable report={report} onPick={setPatientId} />
      )}
    </Section>
  );

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.screen,
          !tablet && styles.screenNarrow,
          !wide && { paddingBottom: FAB_CLEARANCE },
        ]}
      >
        <PageHeader title={r.title} subtitle={r.intro}>
          {switcher}
        </PageHeader>
        <View style={styles.filters}>
          <Segmented
            options={(['week', 'month', 'quarter', 'year'] as const).map((k) => ({
              value: k,
              label: r.kinds[k],
            }))}
            value={kind}
            onChange={setKind}
          />
          <View style={styles.periodRow}>
            <IconButton
              icon="chevron-left"
              label={it.calendar.previous}
              onPress={() => shift(-1)}
            />
            <Text style={styles.periodLabel}>{period.label}</Text>
            <IconButton icon="chevron-right" label={it.calendar.next} onPress={() => shift(1)} />
            {!isCurrent ? (
              <Button
                compact
                label={r.current[kind]}
                variant="text"
                onPress={() => setAnchor(today)}
              />
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicking(true)}
            style={[styles.patientChip, patient && styles.patientChipOn]}
          >
            <MaterialIcons
              name="person-outline"
              size={18}
              color={patient ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[styles.patientText, patient && { color: colors.primary }]}
              numberOfLines={1}
            >
              {patient ? displayName(patient) : r.allPatients}
            </Text>
          </Pressable>
          {patient || !isCurrent || kind !== 'month' ? (
            <Button
              compact
              label={r.reset}
              variant="text"
              onPress={() => {
                setPatientId(null);
                setKind('month');
                setAnchor(today);
              }}
            />
          ) : null}
          <View style={styles.spacer} />
          <Button
            compact
            label={r.export}
            icon={<MaterialIcons name="file-download" size={18} color={colors.primaryText} />}
            onPress={() => setExporting(true)}
          />
        </View>

        <View style={styles.tiles}>
          <StatTile
            tone="primary"
            label={patient ? r.tiles.paid : r.tiles.income}
            value={formatEuro(report.incomeCents)}
            sub={compare}
          />
          <StatTile
            tone="white"
            label={r.tiles.visits}
            value={String(report.visits)}
            sub={r.vsPrevious(change(report.visits, report.previous.visits, false))}
          />
          {patient ? (
            <StatTile
              tone="white"
              label={r.tiles.perVisit}
              value={
                report.visits ? formatEuro(Math.round(report.incomeCents / report.visits)) : '—'
              }
              sub={r.tiles.payments(report.payments)}
            />
          ) : (
            <StatTile
              tone="white"
              label={kind === 'quarter' || kind === 'year' ? r.tiles.perMonth : r.tiles.patients}
              value={
                kind === 'quarter' || kind === 'year'
                  ? report.averagePerMonthCents !== null
                    ? formatEuro(report.averagePerMonthCents)
                    : '—'
                  : String(report.patientsSeen)
              }
              sub={
                kind === 'quarter' || kind === 'year'
                  ? r.tiles.seen(report.patientsSeen)
                  : report.averagePerPatientCents !== null
                    ? r.perPatient(formatEuro(report.averagePerPatientCents))
                    : undefined
              }
            />
          )}
          <StatTile
            tone="white"
            label={r.tiles.toCollect}
            value={formatEuro(report.toCollectCents)}
            sub={r.tiles.toCollectHint}
          />
        </View>

        {twoColumns ? (
          <View style={styles.columns}>
            <View style={styles.column}>
              {chartCard}
              {methodsCard}
            </View>
            <View style={styles.column}>{tableCard}</View>
          </View>
        ) : (
          <>
            {chartCard}
            {tableCard}
            {methodsCard}
          </>
        )}
        {patient ? (
          <Button
            compact
            label={r.openPatient}
            variant="secondary"
            onPress={() => router.navigate({ pathname: '/patients', params: { id: patient.id } })}
          />
        ) : null}
        <Body small muted>
          {r.cashNote}
        </Body>
      </ScrollView>
      {picking ? (
        <PatientPicker
          onClose={() => setPicking(false)}
          onPick={(id) => {
            setPatientId(id);
            setPicking(false);
          }}
        />
      ) : null}
      {exporting ? (
        <ExportPanel
          initial={period}
          patient={patient ?? null}
          onClose={() => setExporting(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { padding: spacing.lg, gap: 16 },
  screenNarrow: { padding: 12, gap: 12 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  spacer: { flexGrow: 1 },
  periodRow: { flexDirection: 'row', alignItems: 'center' },
  periodLabel: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  patientChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    maxWidth: 240,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  patientChipOn: { backgroundColor: colors.primaryContainer, borderColor: colors.primaryContainer },
  patientText: {
    flexShrink: 1,
    fontFamily: fontFamily.medium,
    fontSize: font.label,
    color: colors.textSecondary,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  columns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: 16 },
  section: { padding: 18, gap: 12 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, minHeight: 170 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, minWidth: 0 },
  barValue: { fontFamily: fontFamily.regular, fontSize: 10, color: colors.textMuted },
  barTrack: { height: 120, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', maxWidth: 36, borderRadius: 6, backgroundColor: colors.primary },
  barLabel: { fontFamily: fontFamily.medium, fontSize: 11, color: colors.textSecondary },
  methods: { gap: 12 },
  method: { gap: 6 },
  methodHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  methodLabel: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.text },
  methodValue: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  track: { height: 8, borderRadius: 4, backgroundColor: '#E8F0FE', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.primaryBright },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  trBody: {
    minHeight: MIN_TOUCH,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingVertical: 6,
  },
  th: { minHeight: 36, justifyContent: 'center' },
  thName: { flex: 1, minWidth: 0 },
  thNum: { width: 92, alignItems: 'flex-end', textAlign: 'right' },
  thText: { fontFamily: fontFamily.medium, fontSize: font.small, color: colors.textMuted },
  thActive: { color: colors.primary },
  tdName: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.text },
  tdSub: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  td: { fontFamily: fontFamily.regular, fontSize: font.label, color: colors.text },
  tdStrong: { fontFamily: fontFamily.semibold },
  footer: {
    marginTop: 8,
    fontFamily: fontFamily.medium,
    fontSize: font.small,
    color: colors.textMuted,
  },
  pick: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.primaryContainer },
});
