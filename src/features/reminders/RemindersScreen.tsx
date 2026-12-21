/**
 * "Promemoria di domani" (RF-PRO-03): appuntamenti programmati del prossimo giorno di lavoro, con
 * WhatsApp precompilato e la spunta per chi è già stato aperto. Nessun invio automatico.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { markReminderOpened, upcomingReminders } from '../../application/reminders';
import { appContext, runCommand } from '../../application/runtime';
import { longItalianDate } from '../../domain/reminders';
import { displayName } from '../../domain/patients';
import { instantToLocalTime } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Card, Heading, Row, Screen, Title } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';

const r = it.reminders;

export async function openReminder(
  appointmentId: string,
  link: string | null,
  text: string,
): Promise<string | null> {
  if (!link) return null;
  try {
    await Linking.openURL(link);
    runCommand(['appointment'], (ctx) => markReminderOpened(ctx, appointmentId));
    return null;
  } catch {
    // WhatsApp non installato e browser non disponibile: si mostra il testo (RF-PRO-01 CA3).
    return text;
  }
}

export function RemindersScreen() {
  const days = useDbQuery(
    ['appointment', 'patient', 'setting'],
    () => upcomingReminders(appContext()),
    [],
  );
  const [fallback, setFallback] = useState<string | null>(null);
  const all = days.flatMap((d) => d.appointments);
  const next = all.find((a) => a.link && !a.reminderOpenedAt);

  return (
    <Screen>
      <Title>{r.title}</Title>
      <Body small muted>
        {r.intro}
      </Body>
      {all.length > 0 ? (
        <Row>
          {next ? (
            <Button
              label={`${r.next}: ${next.lastName}`}
              onPress={() => void openReminder(next.id, next.link, next.text).then(setFallback)}
            />
          ) : (
            <Body>{r.allDone}</Body>
          )}
        </Row>
      ) : null}
      {fallback ? (
        <Card>
          <Body small muted>
            {r.cannotOpen}
          </Body>
          <Text selectable style={styles.fallback}>
            {fallback}
          </Text>
        </Card>
      ) : null}
      {days.map((day) => (
        <Card key={day.date}>
          <Heading>{r.dayTitle(longItalianDate(day.date))}</Heading>
          {day.appointments.length === 0 ? <Body muted>{r.none}</Body> : null}
          {day.appointments.map((a) => (
            <View key={a.id} style={styles.row}>
              <Text style={styles.time}>{instantToLocalTime(a.startAt)}</Text>
              <View style={styles.flex}>
                <Text style={styles.name}>
                  {a.reminderOpenedAt ? '✓ ' : ''}
                  {displayName(a)}
                </Text>
                <Text style={styles.sub}>{a.items.map((i) => i.treatmentName).join(' + ')}</Text>
              </View>
              {a.link ? (
                <Button
                  label={a.reminderOpenedAt ? r.resend : r.send}
                  variant={a.reminderOpenedAt ? 'text' : 'tonal'}
                  onPress={() => void openReminder(a.id, a.link, a.text).then(setFallback)}
                />
              ) : (
                <Button
                  label={r.noPhone}
                  variant="text"
                  onPress={() =>
                    router.navigate({ pathname: '/patients', params: { id: a.patientId } })
                  }
                />
              )}
            </View>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH + 8 },
  time: { width: 52, fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  name: { fontFamily: fontFamily.medium, fontSize: font.body, color: colors.text },
  sub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  fallback: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
});
