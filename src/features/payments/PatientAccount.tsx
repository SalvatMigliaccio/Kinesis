/**
 * Pagamenti registrati nella scheda (RF-SCH-01 CA4, RF-PAG-06), con le sedute coperte. I totali
 * (versato, da incassare, credito) sono nei riquadri in cima alla scheda.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { patientAccount } from '../../application/payments';
import { appContext } from '../../application/runtime';
import { formatEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL } from '../../domain/payments';
import { formatLocalDateShort, instantToLocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Card, Heading } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';
import { PaymentForm } from './PaymentForm';

const p = it.payments;

export function PatientAccount({ patientId }: { patientId: string }) {
  const account = useDbQuery(
    ['payment', 'appointment', 'treatment_type'],
    () => patientAccount(appContext(), patientId),
    [patientId],
  );
  // null: nessun modulo; '' : nuovo pagamento; id: modifica.
  const [editing, setEditing] = useState<string | null>(null);
  const { payments } = account;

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
