/**
 * Pazienti (mockup `Pazienti`): elenco con ricerca e filtri, scheda con 4 tab (RF-PAZ, RF-SCH-04).
 * Su tablet in orizzontale elenco e scheda sono affiancati; su schermi stretti si apre la scheda.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { archivePatient, deletePatient, unarchivePatient } from '../../application/patients';
import { runCommand } from '../../application/runtime';
import { listPatientAppointments } from '../../data/repositories/appointments';
import { openBalanceByPatient } from '../../data/repositories/payments';
import { formatEuro } from '../../domain/money';
import {
  countPatients,
  getPatient,
  listPatients,
  type PatientFilter,
  type PatientRow,
} from '../../data/repositories/patients';
import { displayName, formatPhone, initials } from '../../domain/patients';
import { formatLocalDateShort, instantToLocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Avatar,
  Body,
  Button,
  Card,
  Chip,
  ConfirmButton,
  EmptyState,
  ErrorText,
  Field,
  Heading,
  Row,
  Title,
  WarningText,
} from '../../ui/components';
import { colors, font, fontFamily, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';
import { AppointmentList } from '../calendar/AppointmentList';
import { PatientAccount } from '../payments/PatientAccount';
import { PlansTab } from '../plans/PlansTab';
import { useLayout } from '../shared/useLayout';
import { usePersonTerm } from '../shared/usePersonTerm';
import { PatientForm } from './PatientForm';

const NEW = 'new';

function openPatient(id: string | null) {
  router.setParams({ id: id ?? undefined });
}

function PatientList({ selectedId }: { selectedId: string | null }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PatientFilter | 'open'>('active');
  const open = useDbQuery(['payment', 'appointment'], (db) => openBalanceByPatient(db), []);
  const listed = useDbQuery(
    ['patient'],
    (db) => listPatients(db, { filter: filter === 'open' ? 'all' : filter, query, limit: 500 }),
    [filter, query],
  );
  // "Saldo aperto": da incassare > 0, sedute svolte e prenotate (RF-PAZ-08 CA2, RF-REP-04).
  const patients = filter === 'open' ? listed.filter((p) => open.has(p.id)) : listed;
  const activeCount = useDbQuery(['patient'], (db) => countPatients(db, 'active'), []);
  const term = usePersonTerm();

  return (
    <View style={styles.list}>
      <View style={styles.listHeader}>
        <View style={styles.flex}>
          <Title>{term.plural}</Title>
          <Body muted small>
            {term.active(activeCount)}
          </Body>
        </View>
        <Button label={term.newOne} variant="tonal" onPress={() => openPatient(NEW)} />
      </View>
      <Field
        label={it.patients.search}
        value={query}
        onChangeText={setQuery}
        placeholder="es. Rossi, 333…"
        autoComplete="off"
      />
      <Row wrap>
        {(['active', 'open', 'archived', 'all'] as const).map((f) => (
          <Chip
            key={f}
            label={f === 'open' ? it.payments.openBalance : it.patients.filters[f]}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </Row>
      <FlatList
        data={patients}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Body muted>
            {query ? it.patients.noResults : `${it.patients.emptyTitle}. ${it.patients.emptyBody}`}
          </Body>
        }
        renderItem={({ item }) => {
          const selected = item.id === selectedId;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => openPatient(item.id)}
              style={[styles.row, selected && styles.rowSelected]}
            >
              <Avatar text={initials(item)} selected={selected} />
              <View style={styles.flex}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {displayName(item)}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {item.archivedAt ? it.patients.archivedBadge : formatPhone(item.phoneE164) || ' '}
                </Text>
              </View>
              {open.get(item.id) ? (
                <Text style={styles.rowBalance}>{formatEuro(open.get(item.id)!)}</Text>
              ) : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

type Tab = 'appointments' | 'plans' | 'records' | 'details';

function PatientDetail({ patient, onBack }: { patient: PatientRow; onBack?: () => void }) {
  const [tab, setTab] = useState<Tab>('details');
  const appointments = useDbQuery(
    ['appointment', 'treatment_type', 'payment'],
    (db) => listPatientAppointments(db, patient.id),
    [patient.id],
  );
  const [notice, setNotice] = useState<string | null>(null);
  const archived = !!patient.archivedAt;

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.detail}
      keyboardShouldPersistTaps="handled"
    >
      {onBack ? <Button label={`‹ ${it.patients.back}`} variant="text" onPress={onBack} /> : null}
      <Card>
        <View style={styles.headerRow}>
          <Avatar text={initials(patient)} selected />
          <View style={styles.flex}>
            <Heading>{displayName(patient)}</Heading>
            <Body muted small>
              {[
                formatPhone(patient.phoneE164),
                it.patients.since(formatLocalDateShort(instantToLocalDate(patient.createdAt))),
              ]
                .filter(Boolean)
                .join(' · ')}
              {archived ? ` · ${it.patients.archivedBadge}` : ''}
            </Body>
          </View>
          {patient.phoneE164 ? (
            <Button
              label={it.patients.whatsapp}
              variant="secondary"
              onPress={() => void Linking.openURL(`https://wa.me/${patient.phoneE164!.slice(1)}`)}
            />
          ) : null}
        </View>
      </Card>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['appointments', 'plans', 'records', 'details'] as const).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            onPress={() => setTab(t)}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {it.patients.tabs[t]}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'details' ? (
        <Card>
          <PatientForm
            key={patient.id + patient.updatedAt}
            patient={patient}
            onSaved={() => setNotice(null)}
          />
          <View style={styles.divider} />
          {notice ? <WarningText>{notice}</WarningText> : null}
          <Row wrap>
            {archived ? (
              <Button
                label={it.patients.unarchive}
                variant="secondary"
                onPress={() => runCommand(['patient'], (ctx) => unarchivePatient(ctx, patient.id))}
              />
            ) : (
              <ConfirmButton
                label={it.patients.archive}
                confirmLabel={it.patients.archiveConfirm}
                variant="secondary"
                onConfirm={() => {
                  const r = runCommand(['patient'], (ctx) => archivePatient(ctx, patient.id));
                  if (r.futureAppointments > 0)
                    setNotice(it.patients.futureAppointments(r.futureAppointments));
                }}
              />
            )}
            <ConfirmButton
              label={it.patients.delete}
              confirmLabel={it.patients.deleteConfirm}
              onConfirm={() => {
                const r = runCommand(['patient'], (ctx) => deletePatient(ctx, patient.id));
                if (r.ok) openPatient(null);
                else if (r.reason === 'has_history') setNotice(it.patients.hasHistory);
              }}
            />
          </Row>
        </Card>
      ) : tab === 'appointments' ? (
        <>
          <PatientAccount
            patientId={patient.id}
            doneVisits={appointments.filter((a) => a.status === 'done').length}
          />
          <Card>
            {appointments.length ? (
              <AppointmentList appointments={appointments} show="date" />
            ) : (
              <Body muted>{it.agenda.patientEmpty}</Body>
            )}
          </Card>
        </>
      ) : tab === 'plans' ? (
        <PlansTab patientId={patient.id} />
      ) : (
        <Card>
          <Body muted>{it.patients.tabComing[tab]}</Body>
        </Card>
      )}
    </ScrollView>
  );
}

function NewPatient({ onBack }: { onBack?: () => void }) {
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.detail}
      keyboardShouldPersistTaps="handled"
    >
      {onBack ? <Button label={`‹ ${it.patients.back}`} variant="text" onPress={onBack} /> : null}
      <Card>
        <Heading>{it.patients.new}</Heading>
        <PatientForm onSaved={(id) => openPatient(id)} onCancel={() => openPatient(null)} />
      </Card>
    </ScrollView>
  );
}

function DetailPane({ id, onBack }: { id: string | null; onBack?: () => void }) {
  const patient = useDbQuery(
    ['patient'],
    (db) => (id && id !== NEW ? getPatient(db, id) : undefined),
    [id],
  );
  if (id === NEW) return <NewPatient {...(onBack ? { onBack } : {})} />;
  if (!patient) {
    return id ? (
      <View style={styles.detail}>
        <ErrorText>{it.patients.noResults}</ErrorText>
      </View>
    ) : (
      <EmptyState
        title={it.patients.title}
        body={it.patients.selectHint}
        action={<Button label={it.patients.new} onPress={() => openPatient(NEW)} />}
      />
    );
  }
  return <PatientDetail patient={patient} {...(onBack ? { onBack } : {})} />;
}

export function PatientsScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : null;
  const { wide } = useLayout();

  if (wide) {
    return (
      <View style={styles.split}>
        <View style={styles.listPane}>
          <PatientList selectedId={id} />
        </View>
        <View style={styles.detailPane}>
          <DetailPane id={id} />
        </View>
      </View>
    );
  }
  return id ? (
    <DetailPane id={id} onBack={() => openPatient(null)} />
  ) : (
    <PatientList selectedId={null} />
  );
}

const styles = StyleSheet.create({
  rowBalance: {
    fontFamily: fontFamily.semibold,
    fontSize: font.small,
    color: colors.status.toCollect.fg,
  },
  flex: { flex: 1 },
  split: { flex: 1, flexDirection: 'row' },
  listPane: {
    width: 360,
    borderRightWidth: 1,
    borderRightColor: colors.divider,
    backgroundColor: colors.surface,
  },
  detailPane: { flex: 1 },
  list: { flex: 1, padding: spacing.lg, gap: spacing.md },
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 8,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  rowSelected: { backgroundColor: colors.primaryContainer },
  rowName: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  rowSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  detail: { padding: spacing.lg, gap: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  tab: {
    paddingHorizontal: spacing.md,
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.textMuted },
  tabTextActive: { fontFamily: fontFamily.semibold, color: colors.primary },
  divider: { height: 1, backgroundColor: colors.divider },
});
