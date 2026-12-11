/** Dettaglio con azioni rapide (RF-CAL-13): Svolto, Modifica, Elimina, WhatsApp. */
import { router } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { paidOnAppointment } from '../../application/appointments';
import { appContext } from '../../application/runtime';
import type { AppointmentView } from '../../data/repositories/appointments';
import { appointmentTotal, durationMinutes, needsUpdate } from '../../domain/appointments';
import { formatEuro } from '../../domain/money';
import { serviceColor } from '../../domain/treatments';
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
}: {
  appointment: AppointmentView;
  onToggleDone: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const a = it.appointment;
  const total = appointmentTotal(appointment.items);
  const paid = paidOnAppointment(appContext(), appointment.id);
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
      </Row>

      <View style={styles.items}>
        {appointment.items.map((i) => (
          <View key={i.id} style={styles.item}>
            <View style={[styles.swatch, { backgroundColor: serviceColor(i.color).bg }]} />
            <Text style={styles.itemName}>{i.treatmentName}</Text>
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
            label={`${a.whatsapp} ${formatPhone(appointment.phoneE164)}`}
            variant="text"
            onPress={() => void Linking.openURL(`https://wa.me/${phoneDigits}`)}
          />
        ) : null}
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
  danger: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    gap: spacing.sm,
  },
});
