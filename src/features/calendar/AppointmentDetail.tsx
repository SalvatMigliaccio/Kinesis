/** Dettaglio con azioni rapide (RF-CAL-13): Svolto, Segna pagato, Modifica, Elimina, WhatsApp. */
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { patientCredit } from '../../application/payments';
import { itemsPlanInfo } from '../../application/plans';
import { appContext } from '../../application/runtime';
import type { AppointmentView } from '../../data/repositories/appointments';
import { appointmentTotal, durationMinutes, needsUpdate } from '../../domain/appointments';
import { formatEuro, sum } from '../../domain/money';
import { paymentStatus, type PaymentStatus } from '../../domain/payments';
import { reminderText, whatsappLink } from '../../domain/reminders';
import { serviceColor } from '../../domain/treatments';
import { openReminder } from '../reminders/RemindersScreen';
import { displayName, formatPhone } from '../../domain/patients';
import { formatLocalDateShort, instantToLocalDate, instantToLocalTime } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, ConfirmButton, Row, WarningText } from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';

export function StatusBadge({ appointment }: { appointment: AppointmentView }) {
  const s = it.appointment.status;
  const late = needsUpdate(appointment.status, appointment.endAt, new Date());
  const tone =
    appointment.status === 'done'
      ? colors.status.paid
      : late
        ? colors.status.toCollect
        : colors.status.scheduled;
  const label = appointment.status === 'done' ? `✓ ${s.done}` : late ? s.toUpdate : s.scheduled;
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.badgeText, { color: tone.fg }]}>{label}</Text>
    </View>
  );
}

const PAYMENT_TONE: Record<PaymentStatus, { bg: string; fg: string }> = {
  free: colors.status.scheduled,
  unpaid: colors.status.toCollect,
  partial: colors.status.toCollect,
  paid: colors.status.paid,
};

/** Stato di pagamento della seduta, con testo (non solo colore, RNF-USA-04). */
export function appointmentPayment(appointment: AppointmentView) {
  const due = sum(appointment.items.map((i) => i.dueCents));
  const paid = sum(appointment.items.map((i) => Math.min(i.dueCents, i.paidCents)));
  return { due, paid, residual: Math.max(0, due - paid), status: paymentStatus(due, paid) };
}

export function PaymentBadge({ appointment }: { appointment: AppointmentView }) {
  const { status } = appointmentPayment(appointment);
  const tone = PAYMENT_TONE[status];
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.badgeText, { color: tone.fg }]}>
        {status === 'paid' ? '€ ✓ ' : status === 'free' ? '' : '€ '}
        {it.payments.status[status]}
      </Text>
    </View>
  );
}

export function whenLabel(a: { startAt: string; endAt: string }): string {
  return `${formatLocalDateShort(instantToLocalDate(a.startAt))}, ${instantToLocalTime(
    a.startAt,
  )}–${instantToLocalTime(a.endAt)}`;
}

export function AppointmentDetail({
  appointment,
  onToggleDone,
  onEdit,
  onDelete,
  onMarkPaid,
  onRecordPayment,
  onUseCredit,
}: {
  appointment: AppointmentView;
  onToggleDone: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMarkPaid: () => void;
  onRecordPayment: () => void;
  onUseCredit: () => void;
}) {
  const a = it.appointment;
  const p = it.payments;
  const total = appointmentTotal(appointment.items);
  const pay = appointmentPayment(appointment);
  const planInfo = itemsPlanInfo(appContext(), appointment.items);
  // Le voci dei percorsi anticipati o a rate si pagano sul percorso (RF-PIA-06 CA1).
  const onPlan = (itemId: string) => {
    const mode = planInfo.get(itemId)?.mode;
    return mode === 'upfront' || mode === 'installments';
  };
  const payableResidual = sum(
    appointment.items
      .filter((i) => !onPlan(i.id))
      .map((i) => Math.max(0, i.dueCents - i.paidCents)),
  );
  const paid = pay.paid;
  const credit = payableResidual > 0 ? patientCredit(appContext(), appointment.patientId) : 0;
  const phoneDigits = appointment.phoneE164?.replace(/\D/g, '');

  return (
    <View style={styles.box}>
      <Text style={styles.name}>{displayName(appointment)}</Text>
      <Body>
        {whenLabel(appointment)} ·{' '}
        {it.treatments.minutes(durationMinutes(appointment.startAt, appointment.endAt))}
      </Body>
      <Row>
        <StatusBadge appointment={appointment} />
        <PaymentBadge appointment={appointment} />
      </Row>

      <View style={styles.items}>
        {appointment.items.map((i) => (
          <View key={i.id} style={styles.item}>
            <View style={[styles.swatch, { backgroundColor: serviceColor(i.color).bg }]} />
            <View style={styles.flex}>
              <Text style={styles.itemName}>{i.treatmentName}</Text>
              {planInfo.get(i.id) ? (
                <Text style={styles.itemSub}>
                  {it.plans.sessionOf(
                    planInfo.get(i.id)!.number,
                    planInfo.get(i.id)!.of,
                    planInfo.get(i.id)!.title,
                  )}
                  {onPlan(i.id) ? ` · ${it.plans.coveredByPlan}` : ''}
                </Text>
              ) : null}
            </View>
            <Text style={styles.price}>{formatEuro(i.dueCents)}</Text>
          </View>
        ))}
        {appointment.items.length > 1 ? (
          <View style={styles.item}>
            <Text style={[styles.itemName, styles.totalLabel]}>{a.total('')}</Text>
            <Text style={[styles.price, styles.totalLabel]}>{formatEuro(total)}</Text>
          </View>
        ) : null}
      </View>

      {pay.due > 0 ? (
        <View style={styles.payment}>
          <Body small>
            {p.paid}: {formatEuro(pay.paid)} · {p.residual}: {formatEuro(pay.residual)}
          </Body>
          <Row wrap>
            {payableResidual > 0 ? (
              <Button label={p.markPaid(formatEuro(payableResidual))} onPress={onMarkPaid} />
            ) : null}
            {credit > 0 ? (
              <Button
                label={p.useCredit(formatEuro(Math.min(credit, payableResidual)))}
                variant="tonal"
                onPress={onUseCredit}
              />
            ) : null}
            {payableResidual > 0 || pay.residual === 0 ? (
              <Button label={p.record} variant="text" onPress={onRecordPayment} />
            ) : null}
          </Row>
        </View>
      ) : null}

      {appointment.notes ? <Body muted>{appointment.notes}</Body> : null}

      <Row wrap>
        <Button
          label={appointment.status === 'done' ? a.markScheduled : a.markDone}
          variant={appointment.status === 'done' ? 'secondary' : 'primary'}
          onPress={onToggleDone}
        />
        <Button label={a.edit} variant="tonal" onPress={onEdit} />
      </Row>
      <Row wrap>
        <Button
          label={a.openPatient}
          variant="text"
          onPress={() =>
            router.navigate({ pathname: '/patients', params: { id: appointment.patientId } })
          }
        />
        {phoneDigits ? (
          <Button
            label={`${appointment.reminderOpenedAt ? '✓ ' : ''}${a.whatsapp} ${formatPhone(appointment.phoneE164)}`}
            variant="text"
            onPress={() =>
              void openReminder(
                appointment.id,
                whatsappLink(
                  appointment.phoneE164,
                  reminderText(appointment.firstName, appointment.startAt),
                ),
                reminderText(appointment.firstName, appointment.startAt),
              )
            }
          />
        ) : (
          <Button
            label={it.reminders.noPhone}
            variant="text"
            onPress={() =>
              router.navigate({ pathname: '/patients', params: { id: appointment.patientId } })
            }
          />
        )}
      </Row>

      <View style={styles.danger}>
        {paid > 0 ? <WarningText>{a.paidWarning(formatEuro(paid))}</WarningText> : null}
        <Body small muted>
          {a.deleteHint}
        </Body>
        <ConfirmButton label={a.delete} confirmLabel={a.deleteConfirm} onConfirm={onDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  name: { fontFamily: fontFamily.semibold, fontSize: font.title, color: colors.text },
  badge: { borderRadius: radius.chip, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: fontFamily.semibold, fontSize: font.small },
  items: {
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  swatch: { width: 10, height: 24, borderRadius: 4 },
  itemName: { flex: 1, fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
  price: { fontFamily: fontFamily.medium, fontSize: font.body, color: colors.text },
  totalLabel: { fontFamily: fontFamily.semibold },
  payment: { gap: spacing.xs },
  flex: { flex: 1 },
  itemSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  danger: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    gap: spacing.sm,
  },
});
