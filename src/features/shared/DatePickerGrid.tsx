/** Selettore di data in italiano con la settimana da lunedì (RF-CAL-04 CA2). */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WEEKDAYS_FROM_MONDAY } from '../../domain/calendarDisplay';
import { monthGridDays, type LocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';

const MONTHS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

export function DatePickerGrid({
  value,
  today,
  onPick,
}: {
  value: LocalDate;
  today: LocalDate;
  onPick: (date: LocalDate) => void;
}) {
  const [y, m] = value.split('-').map(Number) as [number, number];
  const [shown, setShown] = useState({ year: y, month: m });
  const days = monthGridDays(shown.year, shown.month);
  const prefix = `${shown.year}-${String(shown.month).padStart(2, '0')}`;

  function move(dir: 1 | -1) {
    setShown(({ year, month }) => {
      const n = month + dir;
      return n < 1
        ? { year: year - 1, month: 12 }
        : n > 12
          ? { year: year + 1, month: 1 }
          : { year, month: n };
    });
  }

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={it.calendar.previous}
          onPress={() => move(-1)}
          style={styles.nav}
        >
          <MaterialIcons name="chevron-left" size={26} color={colors.textSecondary} />
        </Pressable>
        <Text style={styles.month} accessibilityRole="header">
          {MONTHS[shown.month - 1]} {shown.year}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={it.calendar.next}
          onPress={() => move(1)}
          style={styles.nav}
        >
          <MaterialIcons name="chevron-right" size={26} color={colors.textSecondary} />
        </Pressable>
      </View>
      <View style={styles.week}>
        {WEEKDAYS_FROM_MONDAY.map((d) => (
          <Text key={d.day} style={styles.weekday}>
            {d.label}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {days.map((d) => {
          const inMonth = d.startsWith(prefix);
          const selected = d === value;
          const isToday = d === today;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={d}
              accessibilityState={{ selected }}
              onPress={() => onPick(d)}
              style={styles.cell}
            >
              <View
                style={[
                  styles.badge,
                  selected && styles.selected,
                  !selected && isToday && styles.today,
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    !inMonth && styles.outside,
                    selected && styles.selectedText,
                    !selected && isToday && styles.todayText,
                  ]}
                >
                  {Number(d.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center' },
  nav: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  month: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fontFamily.semibold,
    fontSize: font.body,
    color: colors.text,
  },
  week: { flexDirection: 'row' },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontFamily: fontFamily.medium,
    fontSize: font.small,
    color: colors.textMuted,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 48, alignItems: 'center', justifyContent: 'center' },
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.primary },
  today: { borderWidth: 1, borderColor: colors.primary },
  dayText: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text },
  outside: { color: colors.textMuted, opacity: 0.6 },
  selectedText: { color: colors.primaryText, fontFamily: fontFamily.semibold },
  todayText: { color: colors.primary, fontFamily: fontFamily.semibold },
});
