/**
 * Blocco dell'appuntamento nel calendario (RF-CAL-12, RF-CAL-17): colore della prima prestazione,
 * stato con icona (non solo col colore), indicatore "2×" per più prestazioni.
 */
import type { CalendarEvent, RenderEventArgs } from '@super-calendar/native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AppointmentStatus } from '../../domain/appointments';
import { it } from '../../i18n/it';
import { fontFamily } from '../../ui/theme';

export interface AppointmentEventData {
  id: string;
  color: string;
  textColor: string;
  status: AppointmentStatus;
  late: boolean;
  toCollect: boolean;
  itemCount: number;
  /** Colonna stretta (settimana sul telefono): solo il cognome. */
  narrow: boolean;
  treatmentLabel: string;
  timeLabel: string;
}

export type AppointmentEvent = CalendarEvent<AppointmentEventData>;

export function AppointmentBlock({
  event,
  mode,
  onPress,
  onLongPress,
}: RenderEventArgs<AppointmentEventData>) {
  const fg = event.textColor;
  const done = event.status === 'done';
  const compact = mode === 'month';
  const label = `${event.title}, ${event.timeLabel}, ${event.treatmentLabel}${
    done
      ? `, ${it.appointment.status.done}`
      : event.late
        ? `, ${it.appointment.status.toUpdate}`
        : ''
  }${event.toCollect ? `, ${it.payments.status.unpaid}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.box,
        compact && styles.compact,
        event.narrow && styles.narrow,
        { backgroundColor: event.color },
        done && styles.done,
        event.late && styles.late,
      ]}
    >
      <View style={styles.line}>
        {done ? <Text style={[styles.icon, { color: fg }]}>✓</Text> : null}
        {event.late ? <Text style={[styles.icon, { color: fg }]}>!</Text> : null}
        {event.toCollect ? <Text style={[styles.icon, { color: fg }]}>€</Text> : null}
        <Text
          style={[styles.title, event.narrow && styles.titleNarrow, { color: fg }]}
          numberOfLines={1}
          ellipsizeMode={event.narrow ? 'clip' : 'tail'}
        >
          {event.narrow ? event.title?.replace(/ \S+$/, '') : event.title}
        </Text>
        {event.itemCount > 1 ? (
          <Text style={[styles.multi, { color: fg, borderColor: fg }]}>
            {it.appointment.multi(event.itemCount)}
          </Text>
        ) : null}
      </View>
      {!compact && !event.narrow ? (
        <Text style={[styles.sub, { color: fg }]} numberOfLines={2}>
          {event.timeLabel} · {event.treatmentLabel}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' },
  compact: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 6 },
  narrow: { paddingHorizontal: 2, paddingVertical: 3, borderRadius: 6 },
  titleNarrow: { fontSize: 10, lineHeight: 13 },
  done: { opacity: 0.85 },
  late: { borderWidth: 2, borderColor: '#B06000', borderStyle: 'dashed' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  icon: { fontFamily: fontFamily.bold, fontSize: 12 },
  title: { flexShrink: 1, fontFamily: fontFamily.semibold, fontSize: 12 },
  multi: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 2,
  },
  sub: { fontFamily: fontFamily.regular, fontSize: 11, opacity: 0.95 },
});
