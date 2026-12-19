/**
 * Home (RF-HOM-01): saluto, data, prossimo appuntamento e agenda di oggi; gli incassi del mese
 * arrivano con i pagamenti (M4).
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { listAppointmentsBetween, nextAppointment } from '../../data/repositories/appointments';
import { countPatients } from '../../data/repositories/patients';
import { incomeBetween, toCollectBetween } from '../../data/repositories/payments';
import { formatEuro } from '../../domain/money';
import { monthBounds, percentChange } from '../../domain/payments';
import { addDays, instantToLocalDate, localToInstant } from '../../domain/time';
import { DownloadBackupButton, healthTone, useBackupStatus } from '../backup/BackupCard';
import { AppointmentList } from '../calendar/AppointmentList';
import { whenLabel } from '../calendar/AppointmentDetail';
import { listTreatments } from '../../data/repositories/treatments';
import { it } from '../../i18n/it';
import { Body, Button, Card, Heading, Row, Screen, Title } from '../../ui/components';
import { colors, fontFamily } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000); // RF-HOM-01 CA8
    return () => clearInterval(t);
  }, []);
  return now;
}

export function HomeScreen() {
  const now = useClock();
  const backup = useBackupStatus();
  const patients = useDbQuery(['patient'], (db) => countPatients(db), []);
  const treatments = useDbQuery(['treatment_type'], (db) => listTreatments(db).length, []);
  const todayLocal = instantToLocalDate(now);
  const nowMinute = now.toISOString().slice(0, 16);
  const bounds = monthBounds(todayLocal);
  // Incassi del mese per data di incasso (criterio di cassa) e residui delle sedute del mese
  // (RF-HOM-01 CA4). Solo registrazioni: nessun movimento di denaro passa dall'app.
  const month = useDbQuery(
    ['payment', 'appointment'],
    (db) => {
      const income = incomeBetween(db, bounds.first, bounds.last);
      const previous = incomeBetween(db, bounds.prevFirst, bounds.prevLast);
      return {
        income,
        change: percentChange(income, previous),
        toCollect: toCollectBetween(
          db,
          localToInstant(bounds.first),
          localToInstant(bounds.nextFirst),
        ),
      };
    },
    [bounds.first],
  );
  const today = useDbQuery(
    ['appointment', 'patient', 'treatment_type'],
    (db) =>
      listAppointmentsBetween(
        db,
        localToInstant(todayLocal),
        localToInstant(addDays(todayLocal, 1)),
      ),
    [todayLocal],
  );
  const next = useDbQuery(
    ['appointment', 'patient', 'treatment_type'],
    (db) => nextAppointment(db, `${nowMinute}:00.000Z`),
    [nowMinute],
  );
  const weekday = now.toLocaleDateString('it-IT', { weekday: 'long', timeZone: 'Europe/Rome' });
  const monthYear = now.toLocaleDateString('it-IT', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Rome',
  });
  const day = now.toLocaleDateString('it-IT', { day: 'numeric', timeZone: 'Europe/Rome' });
  const time = now.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Rome',
  });
  const hour = Number(
    now.toLocaleTimeString('it-IT', { hour: '2-digit', hour12: false, timeZone: 'Europe/Rome' }),
  );

  return (
    <Screen>
      <Card style={styles.hero}>
        <View style={styles.dateBox}>
          <Text style={styles.weekday}>{weekday}</Text>
          <Text style={styles.day}>{day}</Text>
          <Text style={styles.monthYear}>{monthYear}</Text>
        </View>
        <View style={styles.flex}>
          <Title>{it.home.greeting(hour)}</Title>
          <Body muted>{it.home.counts(patients, treatments)}</Body>
          <Text style={styles.time}>{time}</Text>
        </View>
      </Card>
      {backup.health !== 'ok' ? (
        <Card style={{ backgroundColor: healthTone(backup.health).bg }}>
          <Text style={[styles.backupWarning, { color: healthTone(backup.health).fg }]}>
            {it.backup.homeWarning[backup.health]}
          </Text>
          <DownloadBackupButton variant="tonal" />
        </Card>
      ) : null}
      <Card>
        <Heading>{it.payments.homeTitle}</Heading>
        <View style={styles.money}>
          <View style={styles.moneyBox}>
            <Text style={styles.moneyLabel}>{it.payments.homeIncome}</Text>
            <Text style={styles.moneyValue}>{formatEuro(month.income)}</Text>
            <Text style={styles.moneySub}>
              {month.change === null
                ? it.payments.homeNoPrevious
                : it.payments.homeChange(`${month.change > 0 ? '+' : ''}${month.change}%`)}
            </Text>
          </View>
          <View style={styles.moneyBox}>
            <Text style={styles.moneyLabel}>{it.payments.homeToCollect}</Text>
            <Text style={styles.moneyValue}>{formatEuro(month.toCollect)}</Text>
          </View>
        </View>
      </Card>
      <Card>
        <Heading>{it.agenda.next}</Heading>
        {next ? (
          <Body>
            {whenLabel(next)} · {next.lastName} {next.firstName} ·{' '}
            {next.items.map((i) => i.treatmentName).join(' + ')}
          </Body>
        ) : (
          <Body muted>{it.agenda.noNext}</Body>
        )}
      </Card>
      <Card>
        <Heading>{it.agenda.today}</Heading>
        {today.length ? (
          <AppointmentList
            appointments={today}
            show="patient"
            onPress={() => router.navigate('/calendar')}
          />
        ) : (
          <Body muted>{it.agenda.empty}</Body>
        )}
      </Card>
      <Card>
        <Body small muted>
          {it.home.goTo}
        </Body>
        <Row wrap>
          <Button
            label={it.nav.calendar}
            variant="tonal"
            onPress={() => router.navigate('/calendar')}
          />
          <Button
            label={it.nav.patients}
            variant="tonal"
            onPress={() => router.navigate('/patients')}
          />
          <Button
            label={it.nav.treatments}
            variant="tonal"
            onPress={() => router.navigate('/treatments')}
          />
          <Button
            label={it.nav.reports}
            variant="tonal"
            onPress={() => router.navigate('/reports')}
          />
          {/* Sul telefono la barra in basso non ha le Impostazioni (mockup): si raggiungono da qui (A-49). */}
          <Button
            label={it.nav.settings}
            variant="secondary"
            onPress={() => router.navigate('/settings')}
          />
        </Row>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  money: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  moneyBox: {
    flexGrow: 1,
    minWidth: 160,
    padding: 16,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  moneyLabel: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted },
  moneyValue: { fontFamily: fontFamily.semibold, fontSize: 24, color: colors.text },
  moneySub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted },
  backupWarning: { fontFamily: fontFamily.semibold, fontSize: 15 },
  flex: { flex: 1, gap: 6 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  dateBox: {
    width: 120,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.primaryContainer,
  },
  weekday: { fontFamily: fontFamily.semibold, color: colors.primary, textTransform: 'capitalize' },
  day: { fontFamily: fontFamily.bold, fontSize: 40, color: colors.primary },
  monthYear: {
    fontFamily: fontFamily.medium,
    color: colors.primary,
    textTransform: 'capitalize',
    fontSize: 13,
  },
  time: { fontFamily: fontFamily.semibold, fontSize: 18, color: colors.textSecondary },
});
