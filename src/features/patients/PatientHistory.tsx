/** Storico delle sedute a tabella (mockup): data, prestazione, stato, pagamento, importo. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AppointmentView } from '../../data/repositories/appointments';
import { appointmentTotal } from '../../domain/appointments';
import { formatEuro } from '../../domain/money';
import { formatLocalDateShort, instantToLocalDate, instantToLocalTime } from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { it } from '../../i18n/it';
import { Body, Button } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH } from '../../ui/theme';
import { PaymentBadge, StatusBadge } from '../calendar/AppointmentDetail';

const PAGE = 12;
const h = it.patients.history;

/** Apre la seduta nel calendario; `open` cambia a ogni tocco, così si riapre anche la stessa. */
function openInCalendar(id: string) {
  router.navigate({
    pathname: '/calendar',
    params: { appointment: id, open: String(Date.now()) },
  });
}

export function PatientHistory({
  appointments,
  compact,
}: {
  appointments: AppointmentView[];
  /** Su schermi stretti: due righe per seduta invece delle colonne. */
  compact: boolean;
}) {
  const [shown, setShown] = useState(PAGE);
  if (appointments.length === 0) return <Body muted>{it.agenda.patientEmpty}</Body>;
  return (
    <View>
      {!compact ? (
        <View style={styles.head}>
          <Text style={[styles.headText, styles.date]}>{h.date}</Text>
          <Text style={[styles.headText, styles.service]}>{h.service}</Text>
          <Text style={[styles.headText, styles.status]}>{h.status}</Text>
          <Text style={[styles.headText, styles.status]}>{h.payment}</Text>
          <Text style={[styles.headText, styles.amount]}>{h.amount}</Text>
        </View>
      ) : null}
      {appointments.slice(0, shown).map((a) => {
        const date = formatLocalDateShort(instantToLocalDate(a.startAt));
        const service = a.items.map((i) => i.treatmentName).join(' + ');
        const amount = formatEuro(appointmentTotal(a.items));
        return (
          <Pressable
            key={a.id}
            accessibilityRole="button"
            accessibilityHint={h.openHint}
            onPress={() => openInCalendar(a.id)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            {compact ? (
              <>
                <View style={styles.flex}>
                  <Text style={styles.strong}>
                    {date}, {instantToLocalTime(a.startAt)}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {service}
                  </Text>
                </View>
                <View style={styles.compactEnd}>
                  <Text style={styles.strong}>{amount}</Text>
                  <PaymentBadge appointment={a} />
                </View>
              </>
            ) : (
              <>
                <View style={styles.date}>
                  <Text style={styles.strong}>{date}</Text>
                  <Text style={styles.sub}>{instantToLocalTime(a.startAt)}</Text>
                </View>
                <View style={[styles.service, styles.serviceRow]}>
                  <View
                    style={[
                      styles.swatch,
                      { backgroundColor: serviceColor(a.items[0]?.color ?? '').bg },
                    ]}
                  />
                  <Text style={[styles.text, styles.flex]} numberOfLines={2}>
                    {service}
                  </Text>
                </View>
                <View style={styles.status}>
                  <StatusBadge appointment={a} />
                </View>
                <View style={styles.status}>
                  <PaymentBadge appointment={a} />
                </View>
                <Text style={[styles.strong, styles.amount]}>{amount}</Text>
              </>
            )}
          </Pressable>
        );
      })}
      {appointments.length > shown ? (
        <Button
          label={h.more(appointments.length - shown)}
          variant="text"
          onPress={() => setShown((n) => n + 30)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', gap: 12, paddingHorizontal: 8, paddingBottom: 8 },
  headText: { fontFamily: fontFamily.semibold, fontSize: 12, color: colors.textMuted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MIN_TOUCH + 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  pressed: { backgroundColor: colors.background },
  date: { width: 88 },
  service: { flex: 1, minWidth: 0 },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  status: { width: 122, alignItems: 'flex-start' },
  amount: { width: 80, textAlign: 'right' },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  strong: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  text: { fontFamily: fontFamily.regular, fontSize: font.label, color: colors.text },
  sub: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  compactEnd: { alignItems: 'flex-end', gap: 4 },
});
