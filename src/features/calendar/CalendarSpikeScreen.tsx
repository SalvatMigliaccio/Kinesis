/**
 * Spike B (ADR-04): verifica di @super-calendar/native con dati finti in memoria.
 * Criteri: drag & drop fluido con 50 eventi, aggancio a 30 minuti, 3 eventi sovrapposti
 * affiancati e toccabili, italiano e settimana da lunedì.
 */
import { Calendar, type CalendarEvent } from '@super-calendar/native';
import { addDays, addMinutes, format, setHours, startOfWeek } from 'date-fns';
import { it as itLocale } from 'date-fns/locale';
import { useCallback, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Body, Button } from '../../ui/components';
import { spacing } from '../../ui/theme';

type SpikeEvent = { id: string; color: string };
type Mode = 'day' | 'week' | 'month';

const COLORS = ['#1F6FEB', '#2DA44E', '#BF8700', '#8250DF', '#CF222E'];

function buildEvents(): CalendarEvent<SpikeEvent>[] {
  const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
  const events: CalendarEvent<SpikeEvent>[] = [];
  let n = 0;
  for (let day = 0; day < 6; day++) {
    for (let hour = 8; hour < 19; hour += 1) {
      if ((day + hour) % 3 === 0) continue;
      const start = setHours(addDays(monday, day), hour);
      events.push({
        id: String(n),
        color: COLORS[n % COLORS.length]!,
        title: `Paziente ${n + 1}`,
        start,
        end: addMinutes(start, 45),
      });
      n++;
    }
  }
  // Tre pazienti nello stesso orario il martedì alle 10 (sovrapposizioni, D-03).
  const tuesday10 = setHours(addDays(monday, 1), 10);
  for (let k = 0; k < 3; k++) {
    events.push({
      id: `overlap-${k}`,
      color: COLORS[k]!,
      title: `Insieme ${k + 1}`,
      start: addMinutes(tuesday10, k * 15),
      end: addMinutes(tuesday10, k * 15 + 60),
    });
  }
  return events;
}

export function CalendarSpikeScreen() {
  const [mode, setMode] = useState<Mode>('week');
  const [date, setDate] = useState(new Date());
  const [events, setEvents] = useState(buildEvents);
  const count = useMemo(() => events.length, [events]);

  const onDragEvent = useCallback((event: CalendarEvent<SpikeEvent>, start: Date, end: Date) => {
    setEvents((list) => list.map((e) => (e.id === event.id ? { ...e, start, end } : e)));
  }, []);

  const onPressCell = useCallback((start: Date) => {
    setEvents((list) => [
      ...list,
      {
        id: `new-${list.length}`,
        color: '#57606A',
        title: 'Nuovo',
        start,
        end: addMinutes(start, 30),
      },
    ]);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        {(['day', 'week', 'month'] as const).map((m) => (
          <Button
            key={m}
            label={{ day: 'Giorno', week: 'Settimana', month: 'Mese' }[m]}
            variant={mode === m ? 'primary' : 'secondary'}
            onPress={() => setMode(m)}
          />
        ))}
        <Button label="Oggi" variant="secondary" onPress={() => setDate(new Date())} />
        <Body muted>
          {format(date, 'EEEE d MMMM yyyy', { locale: itLocale })} · {count} eventi
        </Body>
      </View>
      <Calendar
        mode={mode}
        date={date}
        events={events}
        weekStartsOn={1}
        locale={itLocale}
        dragStepMinutes={30}
        getEventId={(e) => e.id}
        onChangeDate={setDate}
        onDragEvent={onDragEvent}
        onPressCell={onPressCell}
        onPressEvent={(e) =>
          Alert.alert(e.title ?? '', `${format(e.start, 'HH:mm')}–${format(e.end, 'HH:mm')}`)
        }
        onPressDay={(day) => {
          setDate(day);
          setMode('day');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
  },
});
