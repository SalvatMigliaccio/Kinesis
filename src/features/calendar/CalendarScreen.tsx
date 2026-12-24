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
import {
  deleteExternal,
  getExternalAppointment,
  listExternalBetween,
  moveExternal,
} from '../../application/externalAppointments';
import { appContext, externalStore, runCommand } from '../../application/runtime';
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
import { ConfirmButton, IconButton, Segmented } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, spacing } from '../../ui/theme';
import { DatePickerGrid } from '../shared/DatePickerGrid';
import { PaymentForm } from '../payments/PaymentForm';
import { SidePanel } from '../shared/SidePanel';
import { Toast, useToast } from '../shared/Toast';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';
import {
  AppointmentBlock,
  EXTERNAL_COLORS,
  EXTERNAL_EVENT_PREFIX,
  type AppointmentEvent,
  type AppointmentEventData,
} from './AppointmentBlock';
import { AppointmentDetail } from './AppointmentDetail';
import { AppointmentEditor } from './AppointmentEditor';
import { ExternalAppointmentDetail } from './ExternalAppointmentDetail';
import { ExternalAppointmentEditor } from './ExternalAppointmentEditor';

type Panel =
  | { kind: 'new'; start: Date }
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }
  | { kind: 'payment'; id: string; paymentId?: string }
  | { kind: 'ext-detail'; id: string }
  | { kind: 'ext-edit'; id: string }
  | { kind: 'date' }
  | null;

const TABLES = ['appointment', 'patient', 'treatment_type', 'payment', 'treatment_plan'] as const;

const isExternalEvent = (id: string) => id.startsWith(EXTERNAL_EVENT_PREFIX);
const externalId = (eventId: string) => eventId.slice(EXTERNAL_EVENT_PREFIX.length);

/** Nuovo appuntamento: paziente (normale) oppure esterno / convenzionato. */
function NewAppointmentPanel({
  start,
  onSaved,
  onSavedExternal,
  onCancel,
}: {
  start: Date;
  onSaved: (id: string) => void;
  onSavedExternal: (id: string | null, created: number) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<'patient' | 'external'>('patient');
  return (
    <View style={styles.newPanel}>
      <Segmented
        options={[
          { value: 'patient', label: it.external.kindPatient },
          { value: 'external', label: it.external.kindExternal },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === 'patient' ? (
        <AppointmentEditor start={start} onSaved={onSaved} onCancel={onCancel} />
      ) : (
        <ExternalAppointmentEditor start={start} onSaved={onSavedExternal} onCancel={onCancel} />
      )}
    </View>
  );
}

const toLocalDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function titleFor(mode: CalendarView, date: Date, short: boolean): string {
  if (mode === 'day')
    return format(date, short ? 'EEE d MMM yyyy' : 'EEEE d MMMM yyyy', { locale: itLocale });
  if (mode === 'month') return format(date, 'MMMM yyyy', { locale: itLocale });
  const from = startOfWeek(date, { weekStartsOn: 1 });
  const to = endOfWeek(date, { weekStartsOn: 1 });
  return from.getMonth() === to.getMonth()
    ? `${format(from, 'd')}–${format(to, short ? 'd MMM yyyy' : 'd MMMM yyyy', { locale: itLocale })}`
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
  const { tablet } = useLayout();
  const params = useLocalSearchParams<{
    new?: string;
    appointment?: string;
    open?: string;
  }>();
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
  // Seduta aperta da un'altra schermata (storico del paziente): si va al suo giorno.
  const [handledOpen, setHandledOpen] = useState<string | undefined>();
  if (params.open && params.appointment && params.open !== handledOpen) {
    setHandledOpen(params.open);
    const target = getAppointmentView(appContext().db, params.appointment);
    if (target) {
      setDate(new Date(target.startAt));
      setPanel({ kind: 'detail', id: target.id });
    }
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

  const externals = useDbQuery(
    ['external_appointment'],
    () => listExternalBetween(externalStore(), fromIso, toIso),
    [fromIso, toIso],
  );

  const events = useMemo<AppointmentEvent[]>(() => {
    const now = new Date();
    const narrow = !tablet && mode === 'week';
    // Esterni / convenzionati: insieme agli altri, con colore ed etichetta propri.
    const external: AppointmentEvent[] = externals.map((x) => ({
      id: `${EXTERNAL_EVENT_PREFIX}${x.id}`,
      title: x.note ?? '',
      start: new Date(x.startAt),
      end: new Date(x.endAt),
      color: EXTERNAL_COLORS.bg,
      textColor: EXTERNAL_COLORS.fg,
      status: 'scheduled',
      late: false,
      itemCount: 0,
      narrow,
      toCollect: false,
      treatmentLabel:
        x.sessionNumber != null && x.sessionTotal != null
          ? it.external.sessionShort(x.sessionNumber, x.sessionTotal)
          : '',
      timeLabel: instantToLocalTime(x.startAt),
      external: true,
      draggable: true,
      durationEditable: true,
    }));
    return [
      ...views.map((v) => ({
        id: v.id,
        title: shortPatientLabel(v.lastName, v.firstName),
        start: new Date(v.startAt),
        end: new Date(v.endAt),
        color: serviceColor(v.items[0]?.color ?? '').bg,
        textColor: serviceColor(v.items[0]?.color ?? '').fg,
        status: v.status,
        late: needsUpdate(v.status, v.endAt, now),
        itemCount: v.items.length,
        narrow: !tablet && mode === 'week',
        // Da incassare (icona €): seduta svolta o passata con un residuo (RF-CAL-12 CA1).
        toCollect:
          (v.status === 'done' || Date.parse(v.endAt) <= now.getTime()) &&
          v.items.some((i) => i.paidCents < i.dueCents),
        treatmentLabel: v.items.map((i) => i.treatmentName).join(' + '),
        timeLabel: instantToLocalTime(v.startAt),
        // Gli svolti non si trascinano (RF-CAL-09 CA5).
        draggable: v.status === 'scheduled',
        durationEditable: v.status === 'scheduled',
      })),
      ...external,
    ];
  }, [views, externals, tablet, mode]);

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

  const selectedExternalId =
    panel && (panel.kind === 'ext-detail' || panel.kind === 'ext-edit') ? panel.id : null;
  const selectedExternal = useDbQuery(
    ['external_appointment'],
    () =>
      selectedExternalId ? getExternalAppointment(externalStore(), selectedExternalId) : undefined,
    [selectedExternalId],
  );

  const onDragEvent = useCallback(
    (event: AppointmentEvent, start: Date, end: Date) => {
      const resized = start.getTime() === event.start.getTime();
      const movedText = () => {
        const iso = start.toISOString();
        return resized
          ? it.calendar.resized(Math.round((end.getTime() - start.getTime()) / 60_000))
          : it.calendar.moved(
              `${formatLocalDateShort(instantToLocalDate(iso))}, ${instantToLocalTime(iso)}`,
            );
      };
      if (isExternalEvent(event.id)) {
        // Si sposta solo questa seduta: le altre del ciclo non cambiano.
        const id = externalId(event.id);
        const r = runCommand(['external_appointment'], () =>
          moveExternal(externalStore(), id, start.toISOString(), end.toISOString()),
        );
        if (!r.ok) return false;
        show({
          text: movedText(),
          onUndo: () =>
            runCommand(['external_appointment'], () =>
              moveExternal(externalStore(), id, r.previous.startAt, r.previous.endAt),
            ),
        });
        return true;
      }
      const r = runCommand(['appointment'], (ctx) =>
        moveAppointment(ctx, event.id, start.toISOString(), end.toISOString()),
      );
      if (!r.ok) {
        if (r.reason === 'done') show({ text: it.calendar.doneNotDraggable });
        return false;
      }
      // Stesso inizio: è un ridimensionamento (RF-CAL-10).
      show({
        text: movedText(),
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

  /** Eliminazione definitiva di un esterno: solo questa seduta o anche le successive del ciclo. */
  function removeExternal(id: string, scope: 'one' | 'following') {
    const n = runCommand(['external_appointment'], () =>
      deleteExternal(externalStore(), id, scope),
    );
    setPanel(null);
    if (n > 0) show({ text: it.external.deleted(n) });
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
        : panel?.kind === 'ext-edit'
          ? it.external.editTitle
          : panel?.kind === 'ext-detail'
            ? selectedExternal
              ? capitalize(
                  format(new Date(selectedExternal.startAt), 'EEEE d MMMM', { locale: itLocale }),
                )
              : ''
            : panel?.kind === 'edit'
              ? it.appointment.editTitle
              : panel?.kind === 'payment'
                ? panel.paymentId
                  ? it.payments.editTitle
                  : it.payments.newTitle
                : selected
                  ? capitalize(
                      format(new Date(selected.startAt), 'EEEE d MMMM', { locale: itLocale }),
                    )
                  : '';

  return (
    <View style={styles.root}>
      <View style={[styles.body, !tablet && styles.bodyNarrow]}>
        <View style={styles.toolbar}>
          <View style={styles.nav}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDate(new Date())}
              hitSlop={4}
              style={({ pressed }) => [styles.today, pressed && styles.todayPressed]}
            >
              <Text style={styles.todayText}>{c.today}</Text>
            </Pressable>
            <IconButton
              icon="chevron-left"
              label={c.previous}
              onPress={() => setDate(step(mode, date, -1))}
            />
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
              <Text
                style={[styles.title, !tablet && styles.titleSmall]}
                accessibilityRole="header"
                numberOfLines={1}
              >
                {capitalize(titleFor(mode, date, !tablet))}
              </Text>
              <MaterialIcons name="arrow-drop-down" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          <Segmented
            options={(['day', 'week', 'month'] as const).map((m) => ({
              value: m,
              label: c.views[m],
            }))}
            value={mode}
            onChange={setMode}
          />
        </View>
        {visibleClosures.length ? (
          <View style={styles.closedBanner} accessibilityRole="text">
            <MaterialIcons name="event-busy" size={16} color={colors.textSecondary} />
            <Text style={styles.closedText}>
              {visibleClosures
                .map(({ d, reason }) =>
                  mode === 'day'
                    ? c.closedDayLabel(reason!.label)
                    : `${capitalize(format(d, 'EEE d', { locale: itLocale }))}: ${reason!.label}`,
                )
                .join('  ·  ')}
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
            hourHeight={HOUR_HEIGHT}
            eventGap={3}
            theme={CALENDAR_THEME}
            onChangeDate={(d) => setDate(d)}
            onDragEvent={onDragEvent}
            onPressEvent={(e) =>
              setPanel(
                isExternalEvent(e.id)
                  ? { kind: 'ext-detail', id: externalId(e.id) }
                  : { kind: 'detail', id: e.id },
              )
            }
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
            <NewAppointmentPanel
              start={panel.start}
              onSaved={(id) => setPanel({ kind: 'detail', id })}
              onSavedExternal={(id, created) => {
                setPanel(id ? { kind: 'ext-detail', id } : null);
                show({ text: it.external.created(created) });
              }}
              onCancel={() => setPanel(null)}
            />
          ) : panel.kind === 'ext-edit' && selectedExternal ? (
            <ExternalAppointmentEditor
              key={selectedExternal.id}
              external={selectedExternal}
              onSaved={() => setPanel({ kind: 'ext-detail', id: selectedExternal.id })}
              onCancel={() => setPanel({ kind: 'ext-detail', id: selectedExternal.id })}
            />
          ) : panel.kind === 'ext-detail' ? (
            selectedExternal ? (
              <ExternalAppointmentDetail
                key={selectedExternal.id}
                external={selectedExternal}
                onEdit={() => setPanel({ kind: 'ext-edit', id: selectedExternal.id })}
                onDelete={(scope) => removeExternal(selectedExternal.id, scope)}
              />
            ) : null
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

/** Un'ora alta abbastanza da mostrare nome e prestazione anche in una seduta da 45 minuti. */
const HOUR_HEIGHT = 64;

const CALENDAR_THEME = {
  colors: {
    todayBackground: colors.primary,
    nowIndicator: colors.nowLine,
    gridLine: '#E8EAED',
    text: colors.text,
    textMuted: colors.textMuted,
    weekendBackground: 'transparent',
  },
  text: {
    dayNumber: { fontFamily: fontFamily.semibold, fontSize: 18 },
    columnHeaderWeekday: {
      fontFamily: fontFamily.semibold,
      fontSize: 11,
      letterSpacing: 0.7,
      textTransform: 'uppercase',
    },
    weekday: {
      fontFamily: fontFamily.semibold,
      fontSize: 11,
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      color: colors.textMuted,
    },
    dateCell: { fontFamily: fontFamily.medium, fontSize: 13 },
    hourLabel: { fontFamily: fontFamily.regular, fontSize: 11 },
    more: { fontFamily: fontFamily.medium, fontSize: 11 },
  },
  containers: { weekdayHeader: { paddingVertical: 8 } },
} as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, gap: 12, paddingHorizontal: spacing.lg, paddingTop: 16, paddingBottom: 20 },
  bodyNarrow: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  nav: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  today: {
    height: 40,
    paddingHorizontal: 18,
    marginRight: 4,
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  todayPressed: { backgroundColor: colors.primaryContainer },
  todayText: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  titleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minHeight: MIN_TOUCH,
    marginLeft: 4,
  },
  title: {
    flexShrink: 1,
    fontFamily: fontFamily.semibold,
    fontSize: 22,
    letterSpacing: -0.2,
    color: colors.text,
  },
  titleSmall: { fontSize: 17 },
  markPast: { alignItems: 'flex-start' },
  newPanel: { gap: spacing.md },
  calendar: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  closedCell: { backgroundColor: '#F1F3F5' },
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#E3E8EF',
  },
  closedText: { fontFamily: fontFamily.medium, fontSize: font.small, color: colors.textSecondary },
});
