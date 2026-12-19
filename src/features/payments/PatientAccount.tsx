/**
 * Conti del paziente nella scheda (RF-SCH-01 CA2/CA4, RF-PAG-06, RF-PAG-08): visite svolte,
 * versato, da incassare (di cui future), credito, e pagamenti registrati con le sedute coperte.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { patientAccount } from '../../application/payments';
import { appContext } from '../../application/runtime';
import { formatEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL } from '../../domain/payments';
import { formatLocalDateShort, instantToLocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Card, Heading, Row } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';
import { PaymentForm } from './PaymentForm';

const p = it.payments;

function SummaryBox({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string | undefined;
}) {
  return (
    <View style={styles.box}>
      <Text style={styles.boxLabel}>{label}</Text>
      <Text style={styles.boxValue}>{value}</Text>
      {sub ? <Text style={styles.boxSub}>{sub}</Text> : null}
    </View>
  );
}

export function PatientAccount({
  patientId,
  doneVisits,
}: {
  patientId: string;
  doneVisits: number;
}) {
  const account = useDbQuery(
    ['payment', 'appointment', 'treatment_type'],
    () => patientAccount(appContext(), patientId),
    [patientId],
  );
  // null: nessun modulo; '' : nuovo pagamento; id: modifica.
  const [editing, setEditing] = useState<string | null>(null);
  const { balance, payments } = account;

  if (editing !== null) {
    return (
      <Card>
        <Heading>{editing ? p.editTitle : p.newTitle}</Heading>
        <PaymentForm
          key={editing || 'new'}
          patientId={patientId}
          {...(editing ? { paymentId: editing } : {})}
          onSaved={() => setEditing(null)}
          onCancel={() => setEditing(null)}
          onDeleted={() => setEditing(null)}
        />
      </Card>
    );
  }

  return (
    <Card>
      <View style={styles.summary}>
        <SummaryBox label={p.summary.done} value={String(doneVisits)} />
        <SummaryBox label={p.summary.paid} value={formatEuro(balance.paidCents)} />
        <SummaryBox
          label={p.summary.toCollect}
          value={formatEuro(balance.toCollectCents)}
          sub={
            balance.toCollectFutureCents > 0
              ? p.summary.future(formatEuro(balance.toCollectFutureCents))
              : undefined
          }
        />
        {balance.creditCents > 0 ? (
          <SummaryBox label={p.summary.credit} value={formatEuro(balance.creditCents)} />
        ) : null}
      </View>
      <Row>
        <Button label={p.record} variant="tonal" onPress={() => setEditing('')} />
      </Row>
      <Heading>{p.history}</Heading>
      {payments.length === 0 ? <Body muted>{p.noPayments}</Body> : null}
      {payments.map((pay) => (
        <Pressable
          key={pay.id}
          accessibilityRole="button"
          accessibilityHint={p.edit}
          onPress={() => setEditing(pay.id)}
          style={({ pressed }) => [styles.payment, pressed && styles.pressed]}
        >
          <View style={styles.flex}>
            <Text style={styles.paymentMain}>
              {formatLocalDateShort(pay.paidOn)} · {PAYMENT_METHOD_LABEL[pay.method]}
            </Text>
            <Text style={styles.paymentSub} numberOfLines={2}>
              {pay.allocations.length
                ? p.covers(
                    pay.allocations
                      .map(
                        (a) =>
                          `${formatLocalDateShort(instantToLocalDate(a.startAt))} ${a.treatmentName}`,
                      )
                      .join(', '),
                  )
                : p.noCoverage}
              {pay.allocations.length && pay.amountCents > pay.allocatedCents
                ? ` · ${p.summary.credit} ${formatEuro(pay.amountCents - pay.allocatedCents)}`
                : ''}
            </Text>
          </View>
          <Text style={styles.paymentAmount}>{formatEuro(pay.amountCents)}</Text>
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  box: {
    flexGrow: 1,
    minWidth: 130,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  boxLabel: { fontFamily: fontFamily.medium, fontSize: font.small, color: colors.textMuted },
  boxValue: { fontFamily: fontFamily.semibold, fontSize: font.heading, color: colors.text },
  boxSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  payment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.primaryContainer },
  paymentMain: { fontFamily: fontFamily.medium, fontSize: font.body, color: colors.text },
  paymentSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  paymentAmount: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
});
