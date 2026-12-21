/**
 * Report: per ora l'elenco "da incassare" (RF-REP-04 base). I resoconti arrivano in M7.
 * Solo un promemoria di quanto resta da ricevere: l'app non incassa nulla (C-11).
 */
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { toCollectList } from '../../application/payments';
import { appContext } from '../../application/runtime';
import { formatEuro } from '../../domain/money';
import { displayName } from '../../domain/patients';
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
import { Body, Button, Card, Chip, Heading, Row, Screen, Title } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { PaymentForm } from '../payments/PaymentForm';
import { SidePanel } from '../shared/SidePanel';
import { useDbQuery } from '../shared/useDbQuery';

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
        <Text style={styles.sessionMain}>
          {formatLocalDateShort(instantToLocalDate(session.startAt))},{' '}
          {instantToLocalTime(session.startAt)} · {session.treatments.join(' + ')}
        </Text>
        {past ? <Text style={styles.sessionSub}>{t.daysAgo(session.daysAgo)}</Text> : null}
      </View>
      <Text style={styles.amount}>{formatEuro(session.residualCents)}</Text>
      <Button label={t.record} variant="text" onPress={onRecord} />
    </View>
  );
}

function PatientGroup({
  group,
  onRecord,
}: {
  group: PatientToCollect;
  onRecord: (appointmentId: string) => void;
}) {
  const digits = group.phoneE164?.replace(/\D/g, '');
  return (
    <Card>
      <View style={styles.groupHeader}>
        <Text style={styles.groupName}>{displayName(group)}</Text>
        <Text style={styles.groupTotal}>{formatEuro(group.totalCents)}</Text>
        {digits ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.whatsapp} ${displayName(group)}`}
            onPress={() => void Linking.openURL(`https://wa.me/${digits}`)}
            style={styles.icon}
          >
            <MaterialIcons name="chat" size={22} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
      {group.plans.map((pl) => (
        <View key={pl.planId} style={styles.session}>
          <View style={styles.flex}>
            <Text style={styles.sessionMain}>{t.planRow(pl.title)}</Text>
            {pl.overdueCents > 0 ? (
              <Text style={styles.overdue}>{t.planOverdue(formatEuro(pl.overdueCents))}</Text>
            ) : null}
          </View>
          <Text style={styles.amount}>{formatEuro(pl.openCents)}</Text>
          <Button
            label={t.openPatient}
            variant="text"
            onPress={() =>
              router.navigate({ pathname: '/patients', params: { id: group.patientId } })
            }
          />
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
      {group.future.map((s) => (
        <SessionRow
          key={s.appointmentId}
          session={s}
          past={false}
          onRecord={() => onRecord(s.appointmentId)}
        />
      ))}
    </Card>
  );
}

export function ReportsScreen() {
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

  return (
    <View style={styles.root}>
      <Screen>
        <Title>{it.nav.reports}</Title>
        <Heading>{t.title}</Heading>
        <Body small muted>
          {t.intro}
        </Body>
        <Row wrap>
          {(['all', 'month', 'quarter', 'year'] as const).map((f) => (
            <Chip
              key={f}
              label={t.periods[f]}
              selected={filter === f}
              onPress={() => {
                setFilter(f);
                setOffset(0);
              }}
            />
          ))}
        </Row>
        {period ? (
          <View style={styles.periodRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={it.calendar.previous}
              onPress={() => setOffset((o) => o - 1)}
              style={styles.icon}
            >
              <MaterialIcons name="chevron-left" size={26} color={colors.textSecondary} />
            </Pressable>
            <Text style={styles.periodLabel}>{period.label}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={it.calendar.next}
              onPress={() => setOffset((o) => o + 1)}
              style={styles.icon}
            >
              <MaterialIcons name="chevron-right" size={26} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        <Card>
          <Text style={styles.totalLabel}>{t.total}</Text>
          <Text style={styles.total}>{formatEuro(summary.totalCents)}</Text>
          <Body small muted>
            {t.past} {formatEuro(summary.pastCents)} · {t.future} {formatEuro(summary.futureCents)}
          </Body>
        </Card>
        {summary.patients.length === 0 ? <Body muted>{t.empty}</Body> : null}
        {summary.patients.map((g) => (
          <PatientGroup
            key={g.patientId}
            group={g}
            onRecord={(appointmentId) => setRecording({ patientId: g.patientId, appointmentId })}
          />
        ))}
        <Body small muted>
          {t.reportsSoon}
        </Body>
      </Screen>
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  periodRow: { flexDirection: 'row', alignItems: 'center' },
  periodLabel: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  icon: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  totalLabel: { fontFamily: fontFamily.medium, fontSize: font.small, color: colors.textMuted },
  total: { fontFamily: fontFamily.semibold, fontSize: font.hero, color: colors.text },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupName: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: font.heading,
    color: colors.text,
  },
  groupTotal: {
    fontFamily: fontFamily.semibold,
    fontSize: font.body,
    color: colors.status.toCollect.fg,
  },
  section: {
    marginTop: spacing.xs,
    fontFamily: fontFamily.medium,
    fontSize: font.small,
    color: colors.textMuted,
  },
  session: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
  },
  sessionMain: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
  sessionSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  overdue: { fontFamily: fontFamily.semibold, fontSize: font.small, color: colors.danger },
  amount: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
});
