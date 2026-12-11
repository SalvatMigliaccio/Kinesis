/** Impostazioni del calendario (RF-IMP-01, RF-IMP-02). */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { appContext, runCommand } from '../../application/runtime';
import { getCalendarDisplay, saveCalendarDisplay } from '../../application/settings';
import {
  GRID_STEPS,
  WEEKDAYS_FROM_MONDAY,
  type CalendarDisplayError,
} from '../../domain/calendarDisplay';
import { it } from '../../i18n/it';
import { Body, Button, Card, Chip, ErrorText, Field, Heading, Row } from '../../ui/components';
import { spacing } from '../../ui/theme';

export function CalendarSettingsCard() {
  const [display, setDisplay] = useState(() => getCalendarDisplay(appContext()));
  const [startHour, setStartHour] = useState(String(display.startHour));
  const [endHour, setEndHour] = useState(String(display.endHour));
  const [errors, setErrors] = useState<CalendarDisplayError[]>([]);
  const [saved, setSaved] = useState(false);
  const c = it.calendarSettings;

  function change(next: Partial<typeof display>) {
    setDisplay((d) => ({ ...d, ...next }));
    setSaved(false);
  }

  function toggleDay(day: number) {
    change({
      hiddenDays: display.hiddenDays.includes(day)
        ? display.hiddenDays.filter((d) => d !== day)
        : [...display.hiddenDays, day],
    });
  }

  function save() {
    const r = runCommand(['setting'], (ctx) =>
      saveCalendarDisplay(ctx, {
        ...display,
        startHour: Number(startHour),
        endHour: Number(endHour),
      }),
    );
    setErrors(r.ok ? [] : r.errors);
    setSaved(r.ok);
  }

  return (
    <Card>
      <Heading>{c.title}</Heading>
      <Body small muted>
        {c.hours}
      </Body>
      <Row gap={spacing.md}>
        <View style={styles.hour}>
          <Field
            label={c.from}
            value={startHour}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(v) => {
              setStartHour(v.replace(/\D/g, ''));
              setSaved(false);
            }}
          />
        </View>
        <View style={styles.hour}>
          <Field
            label={c.to}
            value={endHour}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(v) => {
              setEndHour(v.replace(/\D/g, ''));
              setSaved(false);
            }}
          />
        </View>
      </Row>
      <Body small muted>
        {c.hoursHint}
      </Body>
      {errors.includes('hours_invalid') ? <ErrorText>{c.errors.hours_invalid}</ErrorText> : null}

      <Body small muted>
        {c.days}
      </Body>
      <Row wrap>
        {WEEKDAYS_FROM_MONDAY.map(({ day, label }) => (
          <Chip
            key={day}
            label={label}
            selected={!display.hiddenDays.includes(day)}
            onPress={() => toggleDay(day)}
          />
        ))}
      </Row>
      {errors.includes('no_days') ? <ErrorText>{c.errors.no_days}</ErrorText> : null}

      <Body small muted>
        {c.step}
      </Body>
      <Row wrap>
        {GRID_STEPS.map((s) => (
          <Chip
            key={s}
            label={it.treatments.minutes(s)}
            selected={display.gridStep === s}
            onPress={() => change({ gridStep: s })}
          />
        ))}
      </Row>
      <Row>
        <Button label={c.save} onPress={save} />
        {saved ? <Body muted>{c.saved}</Body> : null}
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({ hour: { width: 140 } });
