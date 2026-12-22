/**
 * Report: resoconto degli incassi (RF-REP-01…06, 10, 11) ed elenco "da incassare" (RF-REP-04).
 * Solo un promemoria di quanto resta da ricevere: l'app non incassa nulla (C-11).
 */
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { toCollectList } from '../../application/payments';
import { appContext } from '../../application/runtime';
import { formatEuro } from '../../domain/money';
import { displayName, initials } from '../../domain/patients';
import {
  formatLocalDateShort,
  instantToLocalDate,
  instantToLocalTime,
  periodContaining,
  shiftPeriod,
  type PeriodKind,
} from '../../domain/time';
import type { OpenSession, PatientToCollect } from '../../domain/toCollect';
import { it } from '../../i18n/it';
import {
  Avatar,
  Body,
  Card,
  IconButton,
  PageHeader,
  Segmented,
  StatTile,
} from '../../ui/components';
import {
  colors,
  FAB_CLEARANCE,
  fontFamily,
  font,
  MIN_TOUCH,
  SIDEBAR_WIDTH,
  spacing,
} from '../../ui/theme';
import { PaymentForm } from '../payments/PaymentForm';
import { SidePanel } from '../shared/SidePanel';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';
import { IncomeReport } from './IncomeReport';

const t = it.toCollect;
type Filter = 'all' | Exclude<PeriodKind, 'week'>;

function SessionRow({
  session,
  past,
  onRecord,
}: {
  session: OpenSession;
  past: boolean;
  onRecord: () => void;
}) {
  return (
    <View style={styles.session}>
      <View style={styles.flex}>
        <Text style={styles.sessionMain} numberOfLines={1}>
          {session.treatments.join(' + ')}
        </Text>
        <Text style={styles.sessionSub}>
          {formatLocalDateShort(instantToLocalDate(session.startAt))},{' '}
          {instantToLocalTime(session.startAt)}
          {past ? ` · ${t.daysAgo(session.daysAgo)}` : ''}
        </Text>
      </View>
      <Text style={styles.amount}>{formatEuro(session.residualCents)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${it.payments.record} ${formatEuro(session.residualCents)}`}
        onPress={onRecord}
        hitSlop={8}
        style={({ pressed }) => [styles.record, pressed && styles.pressed]}
      >
        <Text style={styles.recordText}>{t.record}</Text>
      </Pressable>
    </View>
  );
}

/** Sedute future mostrate subito; le altre dietro "Mostra altre". */
const FUTURE_SHOWN = 2;

function PatientGroup({
  group,
  onRecord,
}: {
  group: PatientToCollect;
  onRecord: (appointmentId: string) => void;
}) {
  const [allFuture, setAllFuture] = useState(false);
  const digits = group.phoneE164?.replace(/\D/g, '');
  const future = allFuture ? group.future : group.future.slice(0, FUTURE_SHOWN);
  return (
    <Card style={styles.group}>
      <View style={styles.groupHeader}>
        <Avatar text={initials(group)} />
        <Pressable
          accessibilityRole="link"
          style={styles.flex}
          onPress={() =>
            router.navigate({ pathname: '/patients', params: { id: group.patientId } })
          }
        >
          <Text style={styles.groupName} numberOfLines={1}>
            {displayName(group)}
          </Text>
          <Text style={styles.sessionSub}>
            {t.sessions(group.past.length + group.future.length)}
          </Text>
        </Pressable>
        <Text style={styles.groupTotal}>{formatEuro(group.totalCents)}</Text>
        {digits ? (
          <IconButton
            icon="chat"
            color={colors.primary}
            label={`${t.whatsapp} ${displayName(group)}`}
            onPress={() => void Linking.openURL(`https://wa.me/${digits}`)}
          />
        ) : null}
      </View>
      <View>
        {group.plans.map((pl) => (
          <View key={pl.planId} style={styles.session}>
            <View style={styles.flex}>
              <Text style={styles.sessionMain}>{t.planRow(pl.title)}</Text>
              {pl.overdueCents > 0 ? (
                <Text style={styles.overdue}>{t.planOverdue(formatEuro(pl.overdueCents))}</Text>
              ) : null}
            </View>
            <Text style={styles.amount}>{formatEuro(pl.openCents)}</Text>
          </View>
        ))}
        {group.past.length ? <Text style={styles.section}>{t.past}</Text> : null}
        {group.past.map((s) => (
          <SessionRow
            key={s.appointmentId}
            session={s}
            past
            onRecord={() => onRecord(s.appointmentId)}
          />
        ))}
        {group.future.length ? <Text style={styles.section}>{t.future}</Text> : null}
        {future.map((s) => (
          <SessionRow
            key={s.appointmentId}
            session={s}
            past={false}
            onRecord={() => onRecord(s.appointmentId)}
          />
        ))}
        {group.future.length > future.length ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAllFuture(true)}
            style={styles.moreButton}
          >
            <Text style={styles.recordText}>{t.more(group.future.length - future.length)}</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

function ToCollectView({ switcher }: { switcher: ReactNode }) {
  const { wide, tablet, width } = useLayout();
  const [filter, setFilter] = useState<Filter>('all');
  const [offset, setOffset] = useState(0);
  const [recording, setRecording] = useState<{ patientId: string; appointmentId: string } | null>(
    null,
  );
  const today = instantToLocalDate(new Date());
  const period = filter === 'all' ? null : shiftPeriod(periodContaining(filter, today), offset);
  const summary = useDbQuery(
    ['payment', 'appointment', 'patient', 'treatment_type'],
    () => toCollectList(appContext(), period ?? undefined),
    [period?.startAt ?? 'all', period?.endAt ?? 'all'],
  );

  // Due colonne bilanciate: ogni paziente va in quella con meno righe.
  const twoColumns = (wide ? width - SIDEBAR_WIDTH : width) >= 860;
  const columns: PatientToCollect[][] = twoColumns ? [[], []] : [[]];
  const heights = columns.map(() => 0);
  for (const g of summary.patients) {
    const k = heights.indexOf(Math.min(...heights));
    columns[k]!.push(g);
    heights[k]! += 2 + g.plans.length + g.past.length + Math.min(g.future.length, FUTURE_SHOWN + 1);
  }

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.screen,
          !tablet && styles.screenNarrow,
          !wide && { paddingBottom: FAB_CLEARANCE },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <PageHeader title={t.title} subtitle={t.intro}>
          {switcher}
        </PageHeader>
        <View style={styles.filters}>
          <Segmented
            options={(['all', 'month', 'quarter', 'year'] as const).map((f) => ({
              value: f,
              label: t.periods[f],
            }))}
            value={filter}
            onChange={(f) => {
              setFilter(f);
              setOffset(0);
            }}
          />
          {period ? (
            <View style={styles.periodRow}>
              <IconButton
                icon="chevron-left"
                label={it.calendar.previous}
                onPress={() => setOffset((o) => o - 1)}
              />
              <Text style={styles.periodLabel}>{period.label}</Text>
              <IconButton
                icon="chevron-right"
                label={it.calendar.next}
                onPress={() => setOffset((o) => o + 1)}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.tiles}>
          <StatTile tone="primary" label={t.total} value={formatEuro(summary.totalCents)} />
          <StatTile tone="white" label={t.past} value={formatEuro(summary.pastCents)} />
          <StatTile tone="white" label={t.future} value={formatEuro(summary.futureCents)} />
          <StatTile tone="white" label={t.patients} value={String(summary.patients.length)} />
        </View>
        {summary.patients.length === 0 ? (
          <Card style={styles.empty}>
            <MaterialIcons name="check-circle-outline" size={32} color={colors.status.paid.fg} />
            <Body muted>{t.empty}</Body>
          </Card>
        ) : null}
        <View style={styles.columns}>
          {columns.map((col, k) => (
            <View key={k} style={styles.column}>
              {col.map((g) => (
                <PatientGroup
                  key={g.patientId}
                  group={g}
                  onRecord={(appointmentId) =>
                    setRecording({ patientId: g.patientId, appointmentId })
                  }
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      {recording ? (
        <SidePanel title={it.payments.newTitle} onClose={() => setRecording(null)}>
          <PaymentForm
            key={recording.appointmentId}
            patientId={recording.patientId}
            appointmentId={recording.appointmentId}
            onSaved={() => setRecording(null)}
            onCancel={() => setRecording(null)}
          />
        </SidePanel>
      ) : null}
    </View>
  );
}

type View_ = 'income' | 'toCollect';

/** Due viste con lo stesso selettore; `?patient=` apre il resoconto di un paziente (RF-REP-03). */
export function ReportsScreen() {
  const params = useLocalSearchParams<{ patient?: string; view?: string; at?: string }>();
  const [view, setView] = useState<View_>(params.view === 'toCollect' ? 'toCollect' : 'income');
  // Un nuovo collegamento dalla scheda paziente riporta al resoconto di quel paziente.
  const [lastAt, setLastAt] = useState(params.at);
  if (params.at !== lastAt) {
    setLastAt(params.at);
    if (params.patient) setView('income');
  }
  const switcher = (
    <Segmented
      options={[
        { value: 'income' as const, label: it.reports.views.income },
        { value: 'toCollect' as const, label: it.reports.views.toCollect },
      ]}
      value={view}
      onChange={setView}
    />
  );
  return view === 'income' ? (
    <IncomeReport
      key={`${params.patient ?? ''}-${params.at ?? ''}`}
      switcher={switcher}
      initialPatientId={params.patient ?? null}
    />
  ) : (
    <ToCollectView switcher={switcher} />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  screen: { padding: spacing.lg, gap: 16 },
  screenNarrow: { padding: 12, gap: 12 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  periodRow: { flexDirection: 'row', alignItems: 'center' },
  periodLabel: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  columns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: 16 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  group: { padding: 18, gap: 8 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  groupName: { fontFamily: fontFamily.semibold, fontSize: 16, color: colors.text },
  groupTotal: { fontFamily: fontFamily.bold, fontSize: 17, color: colors.status.toCollect.fg },
  section: {
    marginTop: 8,
    marginBottom: 4,
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    color: colors.textMuted,
  },
  session: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MIN_TOUCH + 4,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  sessionMain: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.text },
  sessionSub: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  overdue: { fontFamily: fontFamily.semibold, fontSize: 12, color: colors.danger },
  amount: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  record: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    justifyContent: 'center',
    backgroundColor: colors.primaryContainer,
  },
  recordText: { fontFamily: fontFamily.semibold, fontSize: 13, color: colors.primary },
  pressed: { opacity: 0.8 },
  moreButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
