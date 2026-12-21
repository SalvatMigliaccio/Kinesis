/**
 * Incasso sul percorso (RF-PAG-05, RF-PAG-06): anticipo o rata, nuovo o da correggere. È solo
 * l'annotazione di quanto ricevuto (C-11); le sedute coperte si ricalcolano da sole.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  deletePlanPayment,
  recordPlanPayment,
  updatePlanPayment,
  type PlanDetail,
} from '../../application/plans';
import { appContext, runCommand } from '../../application/runtime';
import { lastPaymentMethod, type PaymentRow } from '../../data/repositories/payments';
import { parseEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, type PaymentMethod } from '../../domain/payments';
import { formatItalianDate, instantToLocalDate, parseItalianDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Chip, ConfirmButton, ErrorText, Field, Row } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';

const p = it.plans;
const toInput = (c: number) => (c / 100).toFixed(2).replace('.', ',');

export function PlanPaymentForm({
  detail,
  payment,
  onDone,
}: {
  detail: PlanDetail;
  /** Incasso da correggere; senza, se ne registra uno nuovo. */
  payment?: PaymentRow | undefined;
  onDone: () => void;
}) {
  const proposed =
    detail.plan.paymentMode === 'installments' && detail.nextInstallment
      ? detail.nextInstallment.amountCents - detail.nextInstallment.coveredCents
      : Math.max(0, detail.totalCents - detail.paidCents);
  const [amount, setAmount] = useState(
    payment ? toInput(payment.amountCents) : proposed > 0 ? toInput(proposed) : '',
  );
  const [paidOn, setPaidOn] = useState(
    formatItalianDate(payment?.paidOn ?? instantToLocalDate(new Date())),
  );
  const [method, setMethod] = useState<PaymentMethod>(
    payment?.method ?? lastPaymentMethod(appContext().db) ?? 'cash',
  );
  const [notes, setNotes] = useState(payment?.notes ?? '');
  const [errors, setErrors] = useState<string[]>([]);

  function save() {
    const input = {
      amountCents: parseEuro(amount) ?? -1,
      paidOn: parseItalianDate(paidOn) ?? 'invalid',
      method,
      notes,
    };
    const r = runCommand(['payment', 'treatment_plan'], (ctx) =>
      payment
        ? updatePlanPayment(ctx, payment.id, input)
        : recordPlanPayment(ctx, detail.plan.id, input),
    );
    if (r.ok) onDone();
    else
      setErrors(
        r.errors.map((e) => (e === 'below_used' ? p.paymentBelowUsed : it.payments.errors[e])),
      );
  }

  return (
    <View style={styles.form}>
      <Body small muted>
        {it.payments.registerOnly}
      </Body>
      <Row gap={spacing.md}>
        <View style={styles.flex}>
          <Field
            label={p.payAmount}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <DateField label={it.payments.paidOn} value={paidOn} onChange={setPaidOn} />
        </View>
      </Row>
      <Row wrap>
        {PAYMENT_METHODS.map((m) => (
          <Chip
            key={m}
            label={PAYMENT_METHOD_LABEL[m]}
            selected={method === m}
            onPress={() => setMethod(m)}
          />
        ))}
      </Row>
      <Field label={it.payments.notes} value={notes} onChangeText={setNotes} maxLength={500} />
      {errors.map((e) => (
        <ErrorText key={e}>{e}</ErrorText>
      ))}
      <Row wrap>
        <Button label={it.payments.save} onPress={save} />
        <Button label={it.payments.cancel} variant="text" onPress={onDone} />
        {payment ? (
          <ConfirmButton
            label={it.payments.delete}
            confirmLabel={it.payments.deleteConfirm}
            variant="text"
            onConfirm={() => {
              runCommand(['payment', 'treatment_plan'], (ctx) =>
                deletePlanPayment(ctx, payment.id),
              );
              onDone();
            }}
          />
        ) : null}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: spacing.sm },
});
