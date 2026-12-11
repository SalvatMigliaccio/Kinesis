/** Elenco compatto di appuntamenti: agenda di oggi in Home e tab "Appuntamenti" della scheda. */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AppointmentView } from '../../data/repositories/appointments';
import { appointmentTotal } from '../../domain/appointments';
import { formatEuro } from '../../domain/money';
import { displayName } from '../../domain/patients';
import { formatLocalDateShort, instantToLocalDate, instantToLocalTime } from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { StatusBadge } from './AppointmentDetail';

export function AppointmentList({
  appointments,
  show,
  onPress,
}: {
  appointments: AppointmentView[];
  /** "patient": mostra il nome (Home); "date": mostra la data (scheda paziente). */
  show: 'patient' | 'date';
  onPress?: (a: AppointmentView) => void;
}) {
  return (
    <View>
      {appointments.map((a) => (
        <Pressable
          key={a.id}
          accessibilityRole={onPress ? 'button' : undefined}
          onPress={onPress ? () => onPress(a) : undefined}
          style={({ pressed }) => [styles.row, pressed && onPress ? styles.pressed : null]}
        >
          <View
            style={[styles.bar, { backgroundColor: serviceColor(a.items[0]?.color ?? '').bg }]}
          />
          <View style={styles.when}>
            {show === 'date' ? (
              <Text style={styles.date}>{formatLocalDateShort(instantToLocalDate(a.startAt))}</Text>
            ) : null}
            <Text style={styles.time}>{instantToLocalTime(a.startAt)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.main} numberOfLines={1}>
              {show === 'patient'
                ? displayName(a)
                : a.items.map((i) => i.treatmentName).join(' + ')}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {show === 'patient' ? `${a.items.map((i) => i.treatmentName).join(' + ')} · ` : ''}
              {formatEuro(appointmentTotal(a.items))}
            </Text>
          </View>
          <StatusBadge appointment={a} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 8,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.primaryContainer },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  when: { minWidth: 56 },
  date: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  time: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  flex: { flex: 1 },
  main: { fontFamily: fontFamily.medium, fontSize: font.body, color: colors.text },
  sub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
});
