/** Chiusure dello studio a discrezione del professionista (RF-IMP-03, C-14). */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  addClosurePeriod,
  getClosureSettings,
  listPeriods,
  removeClosurePeriod,
  saveClosureSettings,
} from '../../application/closures';
import { appContext, runCommand } from '../../application/runtime';
import { WEEKDAYS_FROM_MONDAY } from '../../domain/calendarDisplay';
import { HOLIDAYS, holidayDate, type ClosurePeriodError } from '../../domain/closures';
import { formatLocalDateShort, parseItalianDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Card, Chip, ErrorText, Field, Heading, Row } from '../../ui/components';
import { colors, fontFamily, font, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { useDbQuery } from '../shared/useDbQuery';

const c = it.closures;

export function ClosuresCard() {
  const settings = useDbQuery(['setting'], () => getClosureSettings(appContext()), []);
  const periods = useDbQuery(['calendar_closure'], () => listPeriods(appContext()), []);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [label, setLabel] = useState('');
  const [errors, setErrors] = useState<ClosurePeriodError[]>([]);
  const year = new Date().getFullYear();

  function update(next: Partial<typeof settings>) {
    runCommand(['setting'], (ctx) => saveClosureSettings(ctx, { ...settings, ...next }));
  }

  function toggleWeekday(day: number) {
    const has = settings.weeklyClosedDays.includes(day);
    update({
      weeklyClosedDays: has
        ? settings.weeklyClosedDays.filter((d) => d !== day)
        : [...settings.weeklyClosedDays, day],
    });
  }

  function add() {
    const startOn = parseItalianDate(from) ?? 'invalid';
    // Senza data di fine è un solo giorno.
    const endOn = to.trim() ? (parseItalianDate(to) ?? 'invalid') : startOn;
    const r = runCommand(['calendar_closure'], (ctx) =>
      addClosurePeriod(ctx, { startOn, endOn, label }),
    );
    if (r.ok) {
      setFrom('');
      setTo('');
      setLabel('');
      setErrors([]);
    } else setErrors(r.errors);
  }

  return (
    <Card>
      <Heading>{c.title}</Heading>
      <Body small muted>
        {c.intro}
      </Body>

      <Text style={styles.section}>{c.weekly}</Text>
      <Body small muted>
        {c.weeklyHint}
      </Body>
      <Row wrap>
        {WEEKDAYS_FROM_MONDAY.map(({ day, label: name }) => (
          <Chip
            key={day}
            label={name}
            selected={settings.weeklyClosedDays.includes(day)}
            onPress={() => toggleWeekday(day)}
          />
        ))}
      </Row>

      <Text style={styles.section}>{c.holidays}</Text>
      <Body small muted>
        {c.holidaysHint(year)}
      </Body>
      <Row wrap>
        {HOLIDAYS.map((h) => {
          const on = settings.holidays.includes(h.id);
          return (
            <Chip
              key={h.id}
              label={`${on ? '✓ ' : ''}${h.label} · ${formatLocalDateShort(holidayDate(h.id, year)).replace(/ \d{4}$/, '')}`}
              selected={on}
              onPress={() =>
                update({
                  holidays: on
                    ? settings.holidays.filter((x) => x !== h.id)
                    : [...settings.holidays, h.id],
                })
              }
            />
          );
        })}
      </Row>

      <Text style={styles.section}>{c.periods}</Text>
      <Body small muted>
        {c.periodsHint}
      </Body>
      {periods.length === 0 ? <Body muted>{c.noPeriods}</Body> : null}
      {periods.map((p) => (
        <View key={p.id} style={styles.period}>
          <Text style={styles.periodText}>
            {c.periodLabel(
              formatLocalDateShort(p.startOn),
              formatLocalDateShort(p.endOn),
              p.label ?? '—',
            )}
          </Text>
          <Button
            label={c.remove}
            variant="text"
            onPress={() =>
              runCommand(['calendar_closure'], (ctx) => removeClosurePeriod(ctx, p.id))
            }
          />
        </View>
      ))}
      <Row gap={spacing.md}>
        <View style={styles.flex}>
          <DateField label={c.from} value={from} onChange={setFrom} />
        </View>
        <View style={styles.flex}>
          <DateField label={c.to} value={to} onChange={setTo} />
        </View>
      </Row>
      <Field
        label={c.label}
        value={label}
        onChangeText={setLabel}
        placeholder={c.labelPlaceholder}
        maxLength={60}
      />
      {errors.map((e) => (
        <ErrorText key={e}>{c.errors[e]}</ErrorText>
      ))}
      <Row>
        <Button label={c.add} variant="tonal" onPress={add} disabled={!from} />
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: {
    marginTop: spacing.sm,
    fontFamily: fontFamily.semibold,
    fontSize: font.body,
    color: colors.text,
  },
  period: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  periodText: { flex: 1, fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
});
