/**
 * Registrazione e modifica di un pagamento (RF-PAG-02/03/04/06): importo ricevuto, data di
 * incasso, metodo, note e ripartizione sulle sedute aperte. Solo un registro: nessun pagamento
 * viene effettuato dall'app (C-11).
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  deletePayment,
  getPaymentWithAllocations,
  openItemsForPayment,
  recordPayment,
  updatePayment,
} from '../../application/payments';
import { appContext, runCommand } from '../../application/runtime';
import { formatEuro, parseEuro } from '../../domain/money';
import {
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHODS,
  proposeAllocation,
  residual,
  type PaymentError,
  type PaymentMethod,
} from '../../domain/payments';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  parseItalianDate,
} from '../../domain/time';
import { lastPaymentMethod } from '../../data/repositories/payments';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Chip,
  ConfirmButton,
  ErrorText,
  Field,
  Heading,
  Row,
  WarningText,
} from '../../ui/components';
import { colors, fontFamily, font, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';

const p = it.payments;
const toInput = (c: number) => (c / 100).toFixed(2).replace('.', ',');

export function PaymentForm({
  patientId,
  paymentId,
  appointmentId,
  onSaved,
  onCancel,
  onDeleted,
}: {
  patientId: string;
  /** Pagamento da modificare; senza, se ne registra uno nuovo. */
  paymentId?: string;
  /** Seduta da cui si parte: importo e quota proposti sul suo residuo. */
  appointmentId?: string;
  onSaved: (id: string) => void;
  onCancel: () => void;
  onDeleted?: () => void;
}) {
  const ctx = appContext();
  const items = useMemo(
    () => openItemsForPayment(ctx, patientId, paymentId),
    // Le voci aperte si leggono all'apertura del modulo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patientId, paymentId],
  );
  const existing = useMemo(
    () => (paymentId ? getPaymentWithAllocations(ctx, paymentId) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paymentId],
  );

  const initial = useMemo(() => {
    if (existing)
      return {
        amount: toInput(existing.amountCents),
        alloc: Object.fromEntries(
          existing.allocations.map((a) => [a.itemId, toInput(a.amountCents)]),
        ),
      };
    const fromAppointment = items.filter((i) => i.appointmentId === appointmentId);
    const amount = fromAppointment.reduce((s, i) => s + residual(i), 0);
    return {
      amount: amount > 0 ? toInput(amount) : '',
      alloc: Object.fromEntries(fromAppointment.map((i) => [i.itemId, toInput(residual(i))])),
    };
  }, [existing, items, appointmentId]);

  const [amount, setAmount] = useState(initial.amount);
  const [alloc, setAlloc] = useState<Record<string, string>>(initial.alloc);
  const [allocTouched, setAllocTouched] = useState(!!existing || !!appointmentId);
  const [paidOn, setPaidOn] = useState(
    formatItalianDate(existing?.paidOn ?? instantToLocalDate(new Date())),
  );
  const [method, setMethod] = useState<PaymentMethod>(
    existing?.method ?? lastPaymentMethod(ctx.db) ?? 'cash',
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [errors, setErrors] = useState<string[]>([]);

  function changeAmount(text: string) {
    setAmount(text);
    // Finché le quote non sono state toccate a mano, si ripropongono dalla seduta più vecchia.
    if (allocTouched) return;
    const cents = parseEuro(text);
    const proposal = cents ? proposeAllocation(cents, items) : [];
    setAlloc(Object.fromEntries(proposal.map((a) => [a.itemId, toInput(a.amountCents)])));
  }

  const amountCents = parseEuro(amount);
  const allocations = Object.entries(alloc)
    .map(([itemId, text]) => ({ itemId, amountCents: parseEuro(text) ?? -1 }))
    .filter((a) => a.amountCents !== 0);
  const allocatedSum = allocations.reduce((s, a) => s + Math.max(0, a.amountCents), 0);
  const leftover = (amountCents ?? 0) - allocatedSum;

  function save() {
    const iso = parseItalianDate(paidOn);
    const input = {
      amountCents: amountCents ?? -1,
      paidOn: iso ?? 'invalid',
      method,
      notes,
      allocations,
    };
    const r = runCommand(['payment'], (c) =>
      paymentId ? updatePayment(c, paymentId, input) : recordPayment(c, patientId, input),
    );
    if (r.ok) onSaved(r.id);
    else
      setErrors(
        r.errors.map((e) => p.errors[e as PaymentError | 'patient_not_found' | 'not_found']),
      );
  }

  return (
    <View style={styles.form}>
      <Body small muted>
        {p.registerOnly}
      </Body>
      <Row gap={spacing.md}>
        <View style={styles.flex}>
          <Field
            label={p.amount}
            value={amount}
            onChangeText={changeAmount}
            keyboardType="decimal-pad"
            placeholder="45,00"
          />
        </View>
        <View style={styles.flex}>
          <DateField label={p.paidOn} value={paidOn} onChange={setPaidOn} />
        </View>
      </Row>
      <Body small muted>
        {p.method}
      </Body>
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

      <Heading>{p.coverage}</Heading>
      {items.length ? (
        <>
          <Body small muted>
            {p.coverageHint}
          </Body>
          {items.map((i) => (
            <View key={i.itemId} style={styles.itemRow}>
              <Text style={styles.itemLabel}>
                {p.itemLabel(
                  formatLocalDateShort(instantToLocalDate(i.startAt)),
                  i.treatmentName,
                  formatEuro(residual(i)),
                )}
              </Text>
              <View style={styles.itemAmount}>
                <Field
                  label="€"
                  value={alloc[i.itemId] ?? ''}
                  keyboardType="decimal-pad"
                  placeholder="0,00"
                  onChangeText={(text) => {
                    setAllocTouched(true);
                    setAlloc((a) => ({ ...a, [i.itemId]: text }));
                  }}
                />
              </View>
            </View>
          ))}
        </>
      ) : (
        <Body small muted>
          {p.noOpenItems}
        </Body>
      )}
      {amountCents && leftover > 0 ? (
        <WarningText>{p.leftover(formatEuro(leftover))}</WarningText>
      ) : null}

      <Field label={p.notes} value={notes} onChangeText={setNotes} multiline maxLength={500} />
      {errors.map((e) => (
        <ErrorText key={e}>{e}</ErrorText>
      ))}
      <Row>
        <Button label={p.save} onPress={save} />
        <Button label={p.cancel} variant="text" onPress={onCancel} />
      </Row>
      {paymentId ? (
        <View style={styles.danger}>
          <ConfirmButton
            label={p.delete}
            confirmLabel={p.deleteConfirm}
            onConfirm={() => {
              runCommand(['payment'], (c) => deletePayment(c, paymentId));
              onDeleted?.();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.sm },
  flex: { flex: 1 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  itemLabel: { flex: 1, fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
  itemAmount: { width: 120 },
  danger: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
