/**
 * Pagamenti registrati nella scheda (RF-SCH-01 CA4, RF-PAG-06), con le sedute coperte. I totali
 * (versato, da incassare, credito) sono nei riquadri in cima alla scheda.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { patientAccount } from '../../application/payments';
import { planDetail } from '../../application/plans';
import { appContext } from '../../application/runtime';
import { formatEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL } from '../../domain/payments';
import { formatLocalDateShort, instantToLocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Card, Heading } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { PlanPaymentForm } from '../plans/PlanPaymentForm';
import { useDbQuery } from '../shared/useDbQuery';
import { PaymentForm } from './PaymentForm';

const p = it.payments;

type Account = ReturnType<typeof patientAccount>;

/** Percorso, parte non ancora usata e sedute coperte di un pagamento. */
function describe(
  pay: Account['payments'][number],
  plan: Account['plans'][number]['plan'] | undefined,
): string {
  const left = pay.amountCents - pay.allocatedCents;
  const covered = pay.allocations
    .map((a) => `${formatLocalDateShort(instantToLocalDate(a.startAt))} ${a.treatmentName}`)
    .join(', ');
  if (!plan && !covered) return p.noCoverage;
  const leftLabel =
    plan?.status === 'active'
      ? `${formatEuro(left)} ${p.availableOnPlan}`
      : `${p.summary.credit} ${formatEuro(left)}`;
  return [
    plan ? p.onPlan(plan.title) : null,
    left > 0 ? leftLabel : null,
    covered ? p.covers(covered) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function PatientAccount({ patientId }: { patientId: string }) {
  const account = useDbQuery(
    ['payment', 'appointment', 'treatment_type', 'treatment_plan'],
    () => patientAccount(appContext(), patientId),
    [patientId],
  );
  // null: nessun modulo; '' : nuovo pagamento; id: modifica.
  const [editing, setEditing] = useState<string | null>(null);
  const { payments } = account;

  const plans = new Map(account.plans.map((d) => [d.plan.id, d.plan]));

  // Un incasso su un percorso si corregge con il modulo del percorso, che ricalcola le coperture.
  const edited = payments.find((x) => x.id === editing);
  const detail = edited?.planId ? planDetail(appContext(), edited.planId) : undefined;
  if (edited && detail)
    return (
      <Card outline>
        <Heading>
          {it.plans.editPayment} · {detail.plan.title}
        </Heading>
        <PlanPaymentForm
          key={edited.id}
          detail={detail}
          payment={edited}
          onDone={() => setEditing(null)}
        />
      </Card>
    );

  if (editing !== null) {
    return (
      <Card outline>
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
    <Card outline style={styles.card}>
      <View style={styles.header}>
        <Heading>{p.history}</Heading>
        <Button label={p.record} variant="tonal" onPress={() => setEditing('')} />
      </View>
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
              {describe(pay, plans.get(pay.planId ?? ''))}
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
  card: { paddingVertical: 14, gap: 8 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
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
