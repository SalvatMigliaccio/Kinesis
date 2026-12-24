/**
 * Home (RF-HOM-01, mockup "Main"): saluto e riepilogo della giornata, prossimo appuntamento in
 * evidenza, data e ora, agenda di oggi, incassi del mese, promemoria di domani e accessi rapidi.
 * Su tablet in orizzontale due colonne (2:1), sul telefono una colonna.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { toCollectList } from '../../application/payments';
import { itemsPlanInfo } from '../../application/plans';
import { upcomingReminders } from '../../application/reminders';
import { listExternalBetween, nextExternal } from '../../application/externalAppointments';
import { appContext, externalStore } from '../../application/runtime';
import {
  listAppointmentsBetween,
  nextAppointment,
  type AppointmentView,
} from '../../data/repositories/appointments';
import { incomeBetween } from '../../data/repositories/payments';
import { appointmentTotal, durationMinutes, needsUpdate } from '../../domain/appointments';
import type { ExternalAppointment } from '../../domain/externalAppointments';
import { formatEuro } from '../../domain/money';
import { displayName } from '../../domain/patients';
import { monthBounds, percentChange } from '../../domain/payments';
import { longItalianDate, reminderText, whatsappLink } from '../../domain/reminders';
import { addDays, instantToLocalDate, instantToLocalTime, localToInstant } from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { it } from '../../i18n/it';
import { SearchField } from '../../ui/components';
import {
  colors,
  FAB_CLEARANCE,
  fontFamily,
  font,
  MIN_TOUCH,
  radius,
  SIDEBAR_WIDTH,
  spacing,
} from '../../ui/theme';
import { DownloadBackupButton, healthTone, useBackupStatus } from '../backup/BackupCard';
import { EXTERNAL_COLORS } from '../calendar/AppointmentBlock';
import { appointmentPayment } from '../calendar/AppointmentDetail';
import { openReminder } from '../reminders/RemindersScreen';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';

const h = it.home;
type IconName = ComponentProps<typeof MaterialIcons>['name'];

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000); // RF-HOM-01 CA8
    return () => clearInterval(t);
  }, []);
  return now;
}

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString('it-IT', { ...o, timeZone: 'Europe/Rome' });
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Riquadro bianco arrotondato con titolo e azione facoltativa a destra. */
function Panel({
  title,
  action,
  children,
  style,
}: {
  title?: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
  style?: object;
}) {
  return (
    <View style={[styles.panel, style]}>
      {title ? (
        <View style={styles.panelHeader}>
          <Text style={styles.panelTitle} accessibilityRole="header">
            {title}
          </Text>
          {action ? (
            <Pressable accessibilityRole="link" onPress={action.onPress} hitSlop={8}>
              <Text style={styles.link}>{action.label}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Prossimo appuntamento esterno / convenzionato in evidenza: solo promemoria, senza paziente. */
function ExternalHero({ x, now }: { x: ExternalAppointment; now: Date }) {
  const e = it.external;
  const details = [
    x.sessionNumber != null && x.sessionTotal != null
      ? e.sessionOf(x.sessionNumber, x.sessionTotal)
      : null,
    it.treatments.minutes(durationMinutes(x.startAt, x.endAt)),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.hero}>
      <Text style={styles.heroKicker}>
        {h.nextLabel.toUpperCase()} · {whenLabel(x.startAt, now).toUpperCase()}
      </Text>
      <Text style={styles.heroTime}>
        {instantToLocalTime(x.startAt)} – {instantToLocalTime(x.endAt)}
      </Text>
      <Text style={styles.heroName}>{x.note ? `${e.title} · ${x.note}` : e.title}</Text>
      <Text style={styles.heroSub}>{details}</Text>
      <View style={styles.heroActions}>
        <HeroButton
          label={it.agenda.openCalendar}
          icon="event"
          primary
          onPress={() => router.navigate('/calendar')}
        />
      </View>
    </View>
  );
}

/** "tra 20 minuti" lo stesso giorno entro 6 ore, altrimenti la data per esteso. */
function whenLabel(startAt: string, now: Date): string {
  const minutes = Math.round((Date.parse(startAt) - now.getTime()) / 60_000);
  const sameDay = instantToLocalDate(startAt) === instantToLocalDate(now);
  return sameDay && minutes < 6 * 60
    ? h.inMinutes(minutes)
    : longItalianDate(instantToLocalDate(startAt));
}

/** Prossimo appuntamento in evidenza (blu), come nel mockup. */
function NextHero({
  next,
  external,
  now,
}: {
  next: AppointmentView | undefined;
  /** Prossimo convenzionato: si mostra se inizia prima del prossimo appuntamento normale. */
  external: ExternalAppointment | undefined;
  now: Date;
}) {
  if (external && (!next || external.startAt < next.startAt))
    return <ExternalHero x={external} now={now} />;
  if (!next)
    return (
      <View style={[styles.hero, styles.heroEmpty]}>
        <Text style={styles.heroKicker}>{h.nextLabel.toUpperCase()}</Text>
        <Text style={styles.heroName}>{h.noNextTitle}</Text>
        <Text style={styles.heroSub}>{h.noNextBody}</Text>
        <View style={styles.heroActions}>
          <HeroButton
            label={it.nav.newAppointment}
            icon="add"
            primary
            onPress={() =>
              router.navigate({ pathname: '/calendar', params: { new: String(Date.now()) } })
            }
          />
        </View>
      </View>
    );
  const when = whenLabel(next.startAt, now);
  const info = itemsPlanInfo(appContext(), next.items);
  const first = next.items[0];
  const plan = first ? info.get(first.id) : undefined;
  const details = [
    next.items.map((i) => i.treatmentName).join(' + '),
    plan ? h.sessionOf(plan.number, plan.of) : null,
    formatEuro(appointmentTotal(next.items)),
  ]
    .filter(Boolean)
    .join(' · ');
  const text = reminderText(next.firstName, next.startAt);
  const link = whatsappLink(next.phoneE164, text);
  return (
    <View style={styles.hero}>
      <Text style={styles.heroKicker}>
        {h.nextLabel.toUpperCase()} · {when.toUpperCase()}
      </Text>
      <Text style={styles.heroTime}>
        {instantToLocalTime(next.startAt)} – {instantToLocalTime(next.endAt)}
      </Text>
      <Text style={styles.heroName}>{displayName(next)}</Text>
      <Text style={styles.heroSub}>{details}</Text>
      <View style={styles.heroActions}>
        {link ? (
          <HeroButton
            label={`${next.reminderOpenedAt ? '✓ ' : ''}${h.reminder}`}
            icon="chat"
            primary
            onPress={() => void openReminder(next.id, link, text)}
          />
        ) : null}
        <HeroButton
          label={h.openPatient}
          onPress={() => router.navigate({ pathname: '/patients', params: { id: next.patientId } })}
        />
      </View>
    </View>
  );
}

function HeroButton({
  label,
  icon,
  primary,
  onPress,
}: {
  label: string;
  icon?: IconName;
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.heroButton,
        primary ? styles.heroButtonPrimary : styles.heroButtonOutline,
        pressed && styles.pressed,
      ]}
    >
      {icon ? (
        <MaterialIcons name={icon} size={18} color={primary ? colors.primary : '#FFFFFF'} />
      ) : null}
      <Text style={[styles.heroButtonText, { color: primary ? colors.primary : '#FFFFFF' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function DateCard({ now, compact }: { now: Date; compact: boolean }) {
  if (compact)
    return (
      <View style={[styles.panel, styles.dateCompact]}>
        <Text style={[styles.panelTitle, styles.flex]}>
          {capitalize(fmt(now, { weekday: 'long', day: 'numeric', month: 'long' }))}
        </Text>
        <Text style={styles.timeText}>
          {now.toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Europe/Rome',
          })}
        </Text>
      </View>
    );
  return (
    <View style={[styles.panel, styles.dateCard]}>
      <Text style={styles.dateWeekday}>{capitalize(fmt(now, { weekday: 'long' }))}</Text>
      <Text style={styles.dateDay}>{fmt(now, { day: 'numeric' })}</Text>
      <Text style={styles.dateMonth}>
        {capitalize(fmt(now, { month: 'long', year: 'numeric' }))}
      </Text>
      <View style={styles.timePill}>
        <MaterialIcons name="schedule" size={18} color={colors.textSecondary} />
        <Text style={styles.timeText}>
          {now.toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Europe/Rome',
          })}
        </Text>
      </View>
    </View>
  );
}

type AgendaStatus = keyof typeof h.status;
const STATUS_TONE: Record<AgendaStatus, { bg: string; fg: string }> = {
  next: colors.status.next,
  paid: colors.status.paid,
  toCollect: colors.status.toCollect,
  scheduled: colors.status.scheduled,
  done: colors.status.paid,
};

function agendaStatus(a: AppointmentView, nextId: string | undefined, now: Date): AgendaStatus {
  if (a.id === nextId) return 'next';
  const pay = appointmentPayment(a);
  const past = a.status === 'done' || needsUpdate(a.status, a.endAt, now);
  if (past) return pay.status === 'paid' ? 'paid' : pay.residual > 0 ? 'toCollect' : 'done';
  return 'scheduled';
}

/** Riga dell'agenda per un appuntamento esterno / convenzionato: solo promemoria, senza importo. */
function ExternalAgendaRow({ x, isNext }: { x: ExternalAppointment; isNext: boolean }) {
  const e = it.external;
  const position =
    x.sessionNumber != null && x.sessionTotal != null
      ? `${e.sessionOf(x.sessionNumber, x.sessionTotal)} · `
      : '';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate('/calendar')}
      style={({ pressed }) => [styles.agendaRow, pressed && styles.rowPressed]}
    >
      <Text style={styles.agendaTime}>{instantToLocalTime(x.startAt)}</Text>
      <View style={[styles.dot, { backgroundColor: EXTERNAL_COLORS.border }]} />
      <View style={styles.flex}>
        <Text style={styles.agendaName} numberOfLines={1}>
          {x.note ? `${e.title} · ${x.note}` : e.title}
        </Text>
        <Text style={styles.agendaSub} numberOfLines={1}>
          {position}
          {it.treatments.minutes(durationMinutes(x.startAt, x.endAt))}
        </Text>
      </View>
      <View style={styles.agendaEnd}>
        {isNext ? (
          <View style={[styles.chip, { backgroundColor: STATUS_TONE.next.bg }]}>
            <Text style={[styles.chipText, { color: STATUS_TONE.next.fg }]}>{h.status.next}</Text>
          </View>
        ) : null}
        <View style={[styles.chip, { backgroundColor: EXTERNAL_COLORS.bg }]}>
          <Text style={[styles.chipText, { color: EXTERNAL_COLORS.fg }]}>{e.badge}</Text>
        </View>
      </View>
    </Pressable>
  );
}

type AgendaEntry =
  { kind: 'patient'; a: AppointmentView } | { kind: 'external'; x: ExternalAppointment };

function Agenda({
  items,
  externals,
  nextId,
  now,
  compact,
}: {
  items: AppointmentView[];
  externals: ExternalAppointment[];
  nextId?: string;
  now: Date;
  compact: boolean;
}) {
  // Convenzionati insieme agli altri, in ordine di orario.
  const entries: AgendaEntry[] = [
    ...items.map((a) => ({ kind: 'patient' as const, a })),
    ...externals.map((x) => ({ kind: 'external' as const, x })),
  ].sort((p, q) =>
    (p.kind === 'patient' ? p.a.startAt : p.x.startAt).localeCompare(
      q.kind === 'patient' ? q.a.startAt : q.x.startAt,
    ),
  );
  return (
    <Panel
      title={it.agenda.today}
      action={{ label: h.openCalendar, onPress: () => router.navigate('/calendar') }}
    >
      {entries.length === 0 ? <Text style={styles.muted}>{it.agenda.empty}</Text> : null}
      <View>
        {entries.map((entry) => {
          if (entry.kind === 'external')
            return (
              <ExternalAgendaRow key={entry.x.id} x={entry.x} isNext={entry.x.id === nextId} />
            );
          const a = entry.a;
          const status = agendaStatus(a, nextId, now);
          const tone = STATUS_TONE[status];
          return (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              onPress={() => router.navigate('/calendar')}
              style={({ pressed }) => [styles.agendaRow, pressed && styles.rowPressed]}
            >
              <Text style={styles.agendaTime}>{instantToLocalTime(a.startAt)}</Text>
              <View
                style={[styles.dot, { backgroundColor: serviceColor(a.items[0]?.color ?? '').bg }]}
              />
              <View style={styles.flex}>
                <Text style={styles.agendaName} numberOfLines={1}>
                  {displayName(a)}
                </Text>
                <Text style={styles.agendaSub} numberOfLines={1}>
                  {a.items.map((i) => i.treatmentName).join(' + ')} ·{' '}
                  {it.treatments.minutes(durationMinutes(a.startAt, a.endAt))}
                </Text>
              </View>
              <View style={[styles.agendaEnd, compact && styles.agendaEndCompact]}>
                <View style={[styles.chip, { backgroundColor: tone.bg }]}>
                  <Text style={[styles.chipText, { color: tone.fg }]}>{h.status[status]}</Text>
                </View>
                <Text style={styles.agendaPrice}>{formatEuro(appointmentTotal(a.items))}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Panel>
  );
}

function QuickTile({
  label,
  icon,
  href,
}: {
  label: string;
  icon: IconName;
  href: '/calendar' | '/patients' | '/treatments' | '/reports' | '/settings';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate(href)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={styles.tileIcon}>
        <MaterialIcons name={icon} size={20} color={colors.primary} />
      </View>
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

export function HomeScreen() {
  const now = useClock();
  const { width } = useWindowDimensions();
  const { wide } = useLayout();
  // Due colonne quando lo spazio accanto al menu laterale lo permette.
  const twoColumns = (wide ? width - SIDEBAR_WIDTH : width) >= 860;
  const backup = useBackupStatus();
  const [search, setSearch] = useState('');

  const todayLocal = instantToLocalDate(now);
  const nowMinute = now.toISOString().slice(0, 16);
  const tables = ['appointment', 'patient', 'treatment_type', 'payment', 'treatment_plan'] as const;
  const today = useDbQuery(
    [...tables],
    (db) =>
      listAppointmentsBetween(
        db,
        localToInstant(todayLocal),
        localToInstant(addDays(todayLocal, 1)),
      ),
    [todayLocal],
  );
  const externalsToday = useDbQuery(
    ['external_appointment'],
    (db) =>
      listExternalBetween(
        externalStore(),
        localToInstant(todayLocal),
        localToInstant(addDays(todayLocal, 1)),
      ),
    [todayLocal],
  );
  const next = useDbQuery([...tables], (db) => nextAppointment(db, `${nowMinute}:00.000Z`), [
    nowMinute,
  ]);
  const nextExt = useDbQuery(
    ['external_appointment'],
    () => nextExternal(externalStore(), `${nowMinute}:00.000Z`),
    [nowMinute],
  );
  // Il prossimo in assoluto, normale o convenzionato (stesso criterio: inizia dopo adesso).
  const nextId = nextExt && (!next || nextExt.startAt < next.startAt) ? nextExt.id : next?.id;
  const reminders = useDbQuery(
    ['appointment', 'setting'],
    () => {
      const all = upcomingReminders(appContext()).flatMap((d) => d.appointments);
      return { total: all.length, left: all.filter((x) => !x.reminderOpenedAt).length };
    },
    [todayLocal],
  );
  const bounds = monthBounds(todayLocal);
  // Incassi del mese per data di incasso (criterio di cassa) e quanto resta da incassare:
  // sedute del mese, rate in scadenza e anticipi dei percorsi iniziati nel mese
  // (RF-HOM-01 CA4). Solo registrazioni: nessun movimento di denaro passa dall'app (C-11).
  const month = useDbQuery(
    ['payment', 'appointment', 'treatment_plan', 'patient'],
    (db) => {
      const income = incomeBetween(db, bounds.first, bounds.last);
      const previous = incomeBetween(db, bounds.prevFirst, bounds.prevLast);
      return {
        income,
        change: percentChange(income, previous),
        toCollect: toCollectList(appContext(), {
          startAt: localToInstant(bounds.first),
          endAt: localToInstant(bounds.nextFirst),
        }).totalCents,
      };
    },
    [bounds.first],
  );
  const hour = Number(
    now.toLocaleTimeString('it-IT', { hour: '2-digit', hour12: false, timeZone: 'Europe/Rome' }),
  );
  const left = today.filter(
    (a) => a.status === 'scheduled' && Date.parse(a.endAt) > now.getTime(),
  ).length;
  const monthName = fmt(new Date(`${bounds.first}T12:00:00Z`), { month: 'long' });
  const prevMonthName = fmt(new Date(`${bounds.prevFirst}T12:00:00Z`), { month: 'long' });

  const incomeCard = (
    <Panel title={h.monthTitle(monthName)}>
      <View style={styles.moneyRow}>
        <View style={styles.flex}>
          <Text style={styles.moneyLabel}>{it.payments.homeIncome}</Text>
          <Text style={[styles.moneyValue, { color: colors.primary }]}>
            {formatEuro(month.income)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.moneyLabel}>{it.payments.residual}</Text>
          <Text style={styles.moneyValue}>{formatEuro(month.toCollect)}</Text>
        </View>
      </View>
      <Text
        style={[
          styles.change,
          {
            color:
              month.change === null
                ? colors.textMuted
                : month.change >= 0
                  ? colors.status.paid.fg
                  : colors.danger,
          },
        ]}
      >
        {month.change === null
          ? it.payments.homeNoPrevious
          : h.vsPrevious(`${month.change > 0 ? '+' : ''}${month.change}%`, prevMonthName)}
      </Text>
    </Panel>
  );

  const remindersCard = (
    <Panel
      title={it.reminders.homeTitle}
      {...(reminders.total > 0
        ? {
            action: {
              label: `${it.reminders.open} →`,
              onPress: () => router.navigate('/reminders'),
            },
          }
        : {})}
    >
      <Text style={styles.muted}>{it.reminders.homeCount(reminders.total, reminders.left)}</Text>
    </Panel>
  );

  const quickCard = (
    <Panel title={h.goTo}>
      <View style={styles.tiles}>
        <QuickTile label={it.nav.calendar} icon="calendar-today" href="/calendar" />
        <QuickTile label={it.nav.patients} icon="people-outline" href="/patients" />
        <QuickTile label={it.nav.treatments} icon="medical-services" href="/treatments" />
        <QuickTile label={it.nav.reports} icon="insert-chart-outlined" href="/reports" />
        {/* Sul telefono la barra in basso non ha le Impostazioni (A-49): si raggiungono da qui. */}
        {!wide ? <QuickTile label={it.nav.settings} icon="settings" href="/settings" /> : null}
      </View>
    </Panel>
  );

  return (
    <View style={styles.root}>
      <View style={styles.scroll}>
        <ScrollContainer narrow={!wide}>
          <View style={[styles.header, !twoColumns && styles.headerStacked]}>
            <View style={styles.flex}>
              <Text style={styles.greeting} accessibilityRole="header">
                {it.home.greeting(hour)}
              </Text>
              <Text style={styles.summary}>{h.todaySummary(today.length, left)}</Text>
            </View>
            <SearchField
              label={h.searchPatient}
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={() => {
                router.navigate({ pathname: '/patients', params: { q: search.trim() } });
                setSearch('');
              }}
              style={twoColumns ? styles.search : undefined}
            />
          </View>

          {/* Sul telefono non c'è il menu laterale con lo stato del backup: avviso qui. */}
          {!wide && backup.health !== 'ok' ? (
            <View style={[styles.banner, { backgroundColor: healthTone(backup.health).bg }]}>
              <MaterialIcons name="cloud-off" size={20} color={healthTone(backup.health).fg} />
              <Text style={[styles.bannerText, { color: healthTone(backup.health).fg }]}>
                {it.backup.homeWarning[backup.health]}
              </Text>
              <DownloadBackupButton variant="tonal" />
            </View>
          ) : null}

          <View style={[styles.row, !twoColumns && styles.column]}>
            <View style={twoColumns ? styles.main : undefined}>
              <NextHero next={next} external={nextExt} now={now} />
            </View>
            <View style={twoColumns ? styles.side : undefined}>
              <DateCard now={now} compact={!twoColumns} />
            </View>
          </View>

          <View style={[styles.row, !twoColumns && styles.column]}>
            <View style={twoColumns ? styles.main : undefined}>
              <Agenda
                compact={!twoColumns}
                items={today}
                externals={externalsToday}
                {...(nextId ? { nextId } : {})}
                now={now}
              />
            </View>
            <View style={[styles.sideStack, twoColumns ? styles.side : undefined]}>
              {incomeCard}
              {remindersCard}
              {quickCard}
            </View>
          </View>
        </ScrollContainer>
      </View>
    </View>
  );
}

function ScrollContainer({ children, narrow }: { children: ReactNode; narrow: boolean }) {
  return (
    <ScrollView
      contentContainerStyle={[styles.content, narrow && styles.contentNarrow]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { padding: spacing.lg, gap: 20, maxWidth: 1320, width: '100%', alignSelf: 'center' },
  contentNarrow: { padding: 16, gap: 14, paddingBottom: FAB_CLEARANCE },
  flex: { flex: 1, minWidth: 0 },
  muted: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.textMuted },
  pressed: { opacity: 0.85 },

  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerStacked: { flexDirection: 'column', alignItems: 'stretch' },
  greeting: { fontFamily: fontFamily.bold, fontSize: 28, letterSpacing: -0.3, color: colors.text },
  summary: {
    marginTop: 4,
    fontFamily: fontFamily.regular,
    fontSize: font.label,
    color: colors.textMuted,
  },
  search: { width: 320 },

  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.card,
  },
  bannerText: { flex: 1, minWidth: 200, fontFamily: fontFamily.semibold, fontSize: font.label },

  row: { flexDirection: 'row', gap: 20, alignItems: 'stretch' },
  column: { flexDirection: 'column' },
  main: { flex: 2, minWidth: 0 },
  side: { flex: 1, minWidth: 0 },
  sideStack: { gap: 20 },

  panel: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 22, gap: 10 },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  panelTitle: { fontFamily: fontFamily.semibold, fontSize: 17, color: colors.text },
  link: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.primary },

  hero: {
    flex: 1,
    borderRadius: radius.card,
    backgroundColor: colors.primary,
    paddingVertical: 24,
    paddingHorizontal: 28,
    gap: 6,
  },
  heroEmpty: { justifyContent: 'center' },
  heroKicker: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    letterSpacing: 1,
    color: colors.primaryContainer,
  },
  heroTime: { fontFamily: fontFamily.bold, fontSize: 36, letterSpacing: -0.6, color: '#FFFFFF' },
  heroName: { fontFamily: fontFamily.semibold, fontSize: 20, color: '#FFFFFF' },
  heroSub: { fontFamily: fontFamily.regular, fontSize: font.label, color: colors.primaryContainer },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  heroButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: MIN_TOUCH - 4,
    paddingHorizontal: 18,
    borderRadius: 22,
  },
  heroButtonPrimary: { backgroundColor: '#FFFFFF' },
  heroButtonOutline: { borderWidth: 1, borderColor: colors.primarySoft },
  heroButtonText: { fontFamily: fontFamily.semibold, fontSize: font.label },

  dateCard: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dateCompact: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  dateWeekday: { fontFamily: fontFamily.medium, fontSize: 15, color: colors.textMuted },
  dateDay: {
    fontFamily: fontFamily.bold,
    fontSize: 72,
    lineHeight: 80,
    letterSpacing: -2,
    color: colors.primary,
  },
  dateMonth: { fontFamily: fontFamily.medium, fontSize: 15, color: colors.textSecondary },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  timeText: { fontFamily: fontFamily.semibold, fontSize: 20, color: colors.text },

  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: MIN_TOUCH + 6,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  rowPressed: { backgroundColor: colors.background },
  agendaTime: {
    width: 48,
    fontFamily: fontFamily.semibold,
    fontSize: font.label,
    color: colors.textSecondary,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  agendaName: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  agendaSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  chip: { borderRadius: radius.chip, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: fontFamily.semibold, fontSize: 12 },
  agendaEnd: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  agendaEndCompact: { flexDirection: 'column-reverse', alignItems: 'flex-end', gap: 3 },
  agendaPrice: {
    minWidth: 64,
    textAlign: 'right',
    fontFamily: fontFamily.semibold,
    fontSize: font.label,
    color: colors.text,
  },

  moneyRow: { flexDirection: 'row', gap: spacing.md },
  moneyLabel: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  moneyValue: { fontFamily: fontFamily.bold, fontSize: 24, color: colors.text },
  change: { fontFamily: fontFamily.semibold, fontSize: 12 },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 8,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryContainer,
  },
  tileLabel: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
});
