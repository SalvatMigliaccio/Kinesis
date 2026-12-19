/**
 * Calendario (RF-CAL-01…06, 08, 09, 11…15): viste giorno, settimana e mese, creazione toccando
 * il calendario, dettaglio laterale, trascinamento con "Annulla", segna svolti in blocco.
 */
import { Calendar } from '@super-calendar/native';
import { addDays, addMonths, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns';
import { it as itLocale } from 'date-fns/locale';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import {
  countPastToMark,
  deleteAppointment,
  markPastAsDone,
  moveAppointment,
  restoreAppointment,
  setAppointmentStatus,
} from '../../application/appointments';
import { appContext, runCommand } from '../../application/runtime';
import { closuresBetween } from '../../application/closures';
import {
  getCalendarDisplay,
  getCalendarView,
  saveCalendarView,
  type CalendarView,
} from '../../application/settings';
import { timeslotsFor } from '../../domain/calendarDisplay';
import { getAppointmentView, listAppointmentsBetween } from '../../data/repositories/appointments';
import {
  floorToStep,
  needsUpdate,
  roundUpToStep,
  shortPatientLabel,
} from '../../domain/appointments';
import { serviceColor } from '../../domain/treatments';
import { formatEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL } from '../../domain/payments';
import {
  deletePayment,
  markAppointmentPaid,
  applyCreditToAppointment,
} from '../../application/payments';
import { formatLocalDateShort, instantToLocalDate, instantToLocalTime } from '../../domain/time';
import { it } from '../../i18n/it';
import { Chip, ConfirmButton } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, spacing } from '../../ui/theme';
import { DatePickerGrid } from '../shared/DatePickerGrid';
import { PaymentForm } from '../payments/PaymentForm';
import { SidePanel } from '../shared/SidePanel';
import { Toast, useToast } from '../shared/Toast';
import { useDbQuery } from '../shared/useDbQuery';
import {
  AppointmentBlock,
  type AppointmentEvent,
  type AppointmentEventData,
} from './AppointmentBlock';
import { AppointmentDetail } from './AppointmentDetail';
import { AppointmentEditor } from './AppointmentEditor';

type Panel =
  | { kind: 'new'; start: Date }
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }
  | { kind: 'payment'; id: string; paymentId?: string }
  | { kind: 'date' }
  | null;

const TABLES = ['appointment', 'patient', 'treatment_type', 'payment', 'treatment_plan'] as const;

const toLocalDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function titleFor(mode: CalendarView, date: Date): string {
  if (mode === 'day') return format(date, 'EEEE d MMMM yyyy', { locale: itLocale });
  if (mode === 'month') return format(date, 'MMMM yyyy', { locale: itLocale });
  const from = startOfWeek(date, { weekStartsOn: 1 });
  const to = endOfWeek(date, { weekStartsOn: 1 });
  return from.getMonth() === to.getMonth()
    ? `${format(from, 'd')}–${format(to, 'd MMMM yyyy', { locale: itLocale })}`
    : `${format(from, 'd MMM', { locale: itLocale })} – ${format(to, 'd MMM yyyy', { locale: itLocale })}`;
}

function step(mode: CalendarView, date: Date, dir: 1 | -1): Date {
  if (mode === 'day') return addDays(date, dir);
  if (mode === 'week') return addDays(date, 7 * dir);
  return addMonths(date, dir);
}

function dayRange(date: Date): [string, string] {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return [start.toISOString(), addDays(start, 1).toISOString()];
}

export function CalendarScreen() {
  const c = it.calendar;
  const params = useLocalSearchParams<{ new?: string }>();
  const [mode, setModeState] = useState<CalendarView>(() => getCalendarView(appContext()));
  const [date, setDate] = useState(() => new Date());
  const [panel, setPanel] = useState<Panel>(null);
  const { toast, show, hide } = useToast();
  const display = useDbQuery(['setting'], () => getCalendarDisplay(appContext()), []);
  const gridStep = display.gridStep;
  // All'apertura la griglia scorre sull'ora corrente meno un'ora (RF-CAL-01 CA1).
  // Altrimenti sull'inizio della fascia scelta nelle Impostazioni (RF-IMP-01).
  const [scrollOffset] = useState(() => {
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const { startHour, endHour } = getCalendarDisplay(appContext());
    return minutes >= startHour * 60 && minutes < endHour * 60
      ? Math.max(0, minutes - 60)
      : startHour * 60;
  });

  const setMode = useCallback((m: CalendarView) => {
    setModeState(m);
    runCommand(['setting'], (ctx) => saveCalendarView(ctx, m));
  }, []);

  // "Nuovo appuntamento" dal menu (parametro diverso a ogni tocco): si apre il modulo al prossimo
  // quarto d'ora. Lo stato si aggiorna durante il render, non in un effetto.
  const [handledNew, setHandledNew] = useState<string | undefined>();
  if (params.new && params.new !== handledNew) {
    setHandledNew(params.new);
    setPanel({ kind: 'new', start: roundUpToStep(new Date(), gridStep) });
  }

  // Finestra caricata: il mese visibile con una settimana di margine (copre anche giorno e settimana).
  const monthStart = startOfMonth(date);
  const fromIso = addDays(monthStart, -7).toISOString();
  const toIso = addDays(addMonths(monthStart, 1), 14).toISOString();
  // Chiusure dello studio nella stessa finestra (RF-IMP-03): solo promemoria visivo.
  const fromLocal = toLocalDate(addDays(monthStart, -7));
  const toLocal = toLocalDate(addDays(addMonths(monthStart, 1), 14));
  const closed = useDbQuery(
    ['setting', 'calendar_closure'],
    () => closuresBetween(appContext(), fromLocal, toLocal),
    [fromLocal, toLocal],
  );
  const visibleClosures =
    mode === 'month'
      ? []
      : (mode === 'day'
          ? [date]
          : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date, { weekStartsOn: 1 }), i))
        )
          .map((d) => ({ d, reason: closed.get(toLocalDate(d)) }))
          .filter(
            (x) => x.reason && !(mode === 'week' && display.hiddenDays.includes(x.d.getDay())),
          );
  const views = useDbQuery([...TABLES], (db) => listAppointmentsBetween(db, fromIso, toIso), [
    fromIso,
    toIso,
  ]);

  const events = useMemo<AppointmentEvent[]>(() => {
    const now = new Date();
    return views.map((v) => ({
      id: v.id,
      title: shortPatientLabel(v.lastName, v.firstName),
      start: new Date(v.startAt),
      end: new Date(v.endAt),
      color: serviceColor(v.items[0]?.color ?? '').bg,
      textColor: serviceColor(v.items[0]?.color ?? '').fg,
      status: v.status,
      late: needsUpdate(v.status, v.endAt, now),
      itemCount: v.items.length,
      // Da incassare (icona €): seduta svolta o passata con un residuo (RF-CAL-12 CA1).
      toCollect:
        (v.status === 'done' || Date.parse(v.endAt) <= now.getTime()) &&
        v.items.some((i) => i.paidCents < i.dueCents),
      treatmentLabel: v.items.map((i) => i.treatmentName).join(' + '),
      timeLabel: instantToLocalTime(v.startAt),
      // Gli svolti non si trascinano (RF-CAL-09 CA5).
      draggable: v.status === 'scheduled',
      durationEditable: v.status === 'scheduled',
    }));
  }, [views]);

  const [dayFrom, dayTo] = dayRange(date);
  const pastCount = useDbQuery(
    [...TABLES],
    () => (mode === 'day' ? countPastToMark(appContext(), dayFrom, dayTo) : 0),
    [mode, dayFrom, dayTo],
  );

  const selectedId =
    panel && (panel.kind === 'detail' || panel.kind === 'edit' || panel.kind === 'payment')
      ? panel.id
      : null;
  const selected = useDbQuery(
    [...TABLES],
    (db) => (selectedId ? getAppointmentView(db, selectedId) : undefined),
    [selectedId],
  );

  const onDragEvent = useCallback(
    (event: AppointmentEvent, start: Date, end: Date) => {
      const r = runCommand(['appointment'], (ctx) =>
        moveAppointment(ctx, event.id, start.toISOString(), end.toISOString()),
      );
      if (!r.ok) {
        if (r.reason === 'done') show({ text: it.calendar.doneNotDraggable });
        return false;
      }
      const iso = start.toISOString();
      // Stesso inizio: è un ridimensionamento (RF-CAL-10).
      const resized = start.getTime() === event.start.getTime();
      show({
        text: resized
          ? it.calendar.resized(Math.round((end.getTime() - start.getTime()) / 60_000))
          : it.calendar.moved(
              `${formatLocalDateShort(instantToLocalDate(iso))}, ${instantToLocalTime(iso)}`,
            ),
        onUndo: () =>
          runCommand(['appointment'], (ctx) =>
            moveAppointment(ctx, event.id, r.previous.startAt, r.previous.endAt, {
              allowDone: true,
            }),
          ),
      });
      return true;
    },
    [show],
  );

  function remove(id: string) {
    const r = runCommand(['appointment'], (ctx) => deleteAppointment(ctx, id));
    setPanel(null);
    if (!r.ok) return;
    show({
      text:
        r.paidCents > 0 ? it.calendar.deletedPaid(formatEuro(r.paidCents)) : it.calendar.deleted,
      onUndo: () => runCommand(['appointment'], (ctx) => restoreAppointment(ctx, r.snapshot)),
    });
  }

  // "Segna pagato" (RF-PAG-01): un tocco, poi avviso con "Annulla" per circa 5 secondi.
  function markPaid(appointmentId: string) {
    const r = runCommand(['payment'], (ctx) => markAppointmentPaid(ctx, appointmentId));
    if (!r.ok) return;
    show({
      text: it.payments.markedPaid(formatEuro(r.amountCents), PAYMENT_METHOD_LABEL[r.method]),
      onUndo: () => runCommand(['payment'], (ctx) => deletePayment(ctx, r.paymentId)),
      action: {
        label: it.payments.edit,
        onPress: () => setPanel({ kind: 'payment', id: appointmentId, paymentId: r.paymentId }),
      },
    });
  }

  const panelTitle =
    panel?.kind === 'date'
      ? c.pickDate
      : panel?.kind === 'new'
        ? it.appointment.newTitle
        : panel?.kind === 'edit'
          ? it.appointment.editTitle
          : panel?.kind === 'payment'
            ? panel.paymentId
              ? it.payments.editTitle
              : it.payments.newTitle
            : selected
              ? capitalize(format(new Date(selected.startAt), 'EEEE d MMMM', { locale: itLocale }))
              : '';

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <View style={styles.nav}>
          <IconButton
            icon="chevron-left"
            label={c.previous}
            onPress={() => setDate(step(mode, date, -1))}
          />
          <Chip label={c.today} onPress={() => setDate(new Date())} />
          <IconButton
            icon="chevron-right"
            label={c.next}
            onPress={() => setDate(step(mode, date, 1))}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.pickDate}
            onPress={() => setPanel({ kind: 'date' })}
            style={styles.titleButton}
          >
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
              {capitalize(titleFor(mode, date))}
            </Text>
            <MaterialIcons name="arrow-drop-down" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
        <View style={styles.nav}>
          {(['day', 'week', 'month'] as const).map((m) => (
            <Chip key={m} label={c.views[m]} selected={mode === m} onPress={() => setMode(m)} />
          ))}
        </View>
      </View>
      {visibleClosures.length ? (
        <View style={styles.closedBanner} accessibilityRole="text">
          <Text style={styles.closedText}>
            {visibleClosures
              .map(({ d, reason }) =>
                mode === 'day'
                  ? c.closedDayLabel(reason!.label)
                  : `${format(d, 'EEE d', { locale: itLocale })}: ${reason!.label}`,
              )
              .join(' · ')}
          </Text>
        </View>
      ) : null}
      {mode === 'day' && pastCount > 0 ? (
        <View style={styles.markPast}>
          <ConfirmButton
            label={c.markPast(pastCount)}
            confirmLabel={c.markPastConfirm(pastCount)}
            variant="tonal"
            onConfirm={() => {
              const n = runCommand(['appointment'], (ctx) => markPastAsDone(ctx, dayFrom, dayTo));
              show({ text: c.markedPast(n) });
            }}
          />
        </View>
      ) : null}

      <View style={styles.calendar}>
        <Calendar<AppointmentEventData>
          mode={mode}
          date={date}
          events={events}
          weekStartsOn={1}
          locale={itLocale}
          dragStepMinutes={gridStep}
          timeslots={timeslotsFor(gridStep)}
          hiddenDays={mode === 'week' ? display.hiddenDays : []}
          businessHours={(d) =>
            closed.has(toLocalDate(d)) ? null : { start: display.startHour, end: display.endHour }
          }
          calendarCellStyle={(d) => (closed.has(toLocalDate(d)) ? styles.closedCell : undefined)}
          scrollOffsetMinutes={scrollOffset}
          getEventId={(e) => e.id}
          renderEvent={AppointmentBlock}
          showDragHandle
          showTitle={false}
          theme={{ colors: { todayBackground: colors.primary, nowIndicator: colors.nowLine } }}
          onChangeDate={(d) => setDate(d)}
          onDragEvent={onDragEvent}
          onPressEvent={(e) => setPanel({ kind: 'detail', id: e.id })}
          onPressCell={(d) => {
            if (mode === 'month') {
              setDate(d);
              setMode('day');
            } else setPanel({ kind: 'new', start: floorToStep(d, gridStep) });
          }}
          onLongPressDay={(d) =>
            // Tocco prolungato su un giorno del mese: nuovo appuntamento all'inizio della fascia.
            setPanel({
              kind: 'new',
              start: new Date(d.getFullYear(), d.getMonth(), d.getDate(), display.startHour),
            })
          }
          onPressDay={(d) => {
            setDate(d);
            setMode('day');
          }}
        />
      </View>

      {panel ? (
        <SidePanel title={panelTitle} onClose={() => setPanel(null)}>
          {panel.kind === 'date' ? (
            <DatePickerGrid
              value={toLocalDate(date)}
              today={toLocalDate(new Date())}
              onPick={(d) => {
                const [y, m, day] = d.split('-').map(Number) as [number, number, number];
                setDate(new Date(y, m - 1, day));
                setPanel(null);
              }}
            />
          ) : panel.kind === 'new' ? (
            <AppointmentEditor
              start={panel.start}
              onSaved={(id) => setPanel({ kind: 'detail', id })}
              onCancel={() => setPanel(null)}
            />
          ) : panel.kind === 'payment' && selected ? (
            <PaymentForm
              key={`${selected.id}-${panel.paymentId ?? 'new'}`}
              patientId={selected.patientId}
              appointmentId={selected.id}
              {...(panel.paymentId ? { paymentId: panel.paymentId } : {})}
              onSaved={() => setPanel({ kind: 'detail', id: selected.id })}
              onDeleted={() => setPanel({ kind: 'detail', id: selected.id })}
              onCancel={() => setPanel({ kind: 'detail', id: selected.id })}
            />
          ) : panel.kind === 'edit' && selected ? (
            <AppointmentEditor
              key={selected.id}
              appointment={selected}
              onSaved={(id) => setPanel({ kind: 'detail', id })}
              onCancel={() => setPanel({ kind: 'detail', id: selected.id })}
            />
          ) : selected ? (
            <AppointmentDetail
              appointment={selected}
              onToggleDone={() =>
                runCommand(['appointment'], (ctx) =>
                  setAppointmentStatus(
                    ctx,
                    selected.id,
                    selected.status === 'done' ? 'scheduled' : 'done',
                  ),
                )
              }
              onEdit={() => setPanel({ kind: 'edit', id: selected.id })}
              onDelete={() => remove(selected.id)}
              onMarkPaid={() => markPaid(selected.id)}
              onRecordPayment={() => setPanel({ kind: 'payment', id: selected.id })}
              onUseCredit={() => {
                const used = runCommand(['payment'], (ctx) =>
                  applyCreditToAppointment(ctx, selected.id),
                );
                if (used > 0) show({ text: it.payments.creditUsed(formatEuro(used)) });
              }}
            />
          ) : null}
        </SidePanel>
      ) : null}
      <Toast toast={toast} onHide={hide} />
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.iconButton}
    >
      <MaterialIcons name={icon} size={26} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  titleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minHeight: MIN_TOUCH,
    marginLeft: spacing.sm,
  },
  title: {
    flexShrink: 1,
    fontFamily: fontFamily.semibold,
    fontSize: font.heading,
    color: colors.text,
  },
  iconButton: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markPast: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  calendar: { flex: 1 },
  closedCell: { backgroundColor: '#ECEFF3' },
  closedBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#ECEFF3',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  closedText: { fontFamily: fontFamily.medium, fontSize: font.small, color: colors.textSecondary },
});
