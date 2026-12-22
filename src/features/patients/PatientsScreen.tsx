/**
 * Pazienti (mockup `Pazienti`): elenco con ricerca e filtri, scheda con 4 tab (RF-PAZ, RF-SCH-04).
 * Su tablet in orizzontale elenco e scheda sono affiancati; su schermi stretti si apre la scheda.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { lazy, Suspense, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { archivePatient, deletePatient, unarchivePatient } from '../../application/patients';
import { openBalances, patientAccount } from '../../application/payments';
import { patientPlans } from '../../application/plans';
import { appContext, runCommand } from '../../application/runtime';
import { countDocuments } from '../../data/repositories/documents';
import { listPatientAppointments } from '../../data/repositories/appointments';
import {
  countPatients,
  getPatient,
  listPatients,
  type PatientFilter,
  type PatientRow,
} from '../../data/repositories/patients';
import { formatEuro } from '../../domain/money';
import { displayName, formatPhone, initials } from '../../domain/patients';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  instantToLocalTime,
} from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Avatar,
  Body,
  Button,
  Chip,
  ConfirmButton,
  ErrorText,
  Heading,
  IconButton,
  PageHeader,
  Row,
  SearchField,
  StatTile,
  WarningText,
} from '../../ui/components';
import {
  colors,
  FAB_CLEARANCE,
  font,
  fontFamily,
  MIN_TOUCH,
  radius,
  spacing,
} from '../../ui/theme';
import { PatientAccount } from '../payments/PatientAccount';
import { PlansTab } from '../plans/PlansTab';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';
import { usePersonTerm } from '../shared/usePersonTerm';
import { PatientForm } from './PatientForm';
import { PatientHistory } from './PatientHistory';

// Caricata solo quando serve: usa fotocamera e visualizzatore, assenti nelle build più vecchie.
const RecordsTab = lazy(() => import('../records/RecordsTab'));

const NEW = 'new';

function openPatient(id: string | null) {
  router.setParams({ id: id ?? undefined });
}

function PatientList({ selectedId }: { selectedId: string | null }) {
  // Ricerca avviata dalla Home ("Cerca un paziente…").
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(q ?? '');
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setQuery(q ?? '');
  }
  const { wide } = useLayout();
  const [filter, setFilter] = useState<PatientFilter | 'open'>('active');
  const open = useDbQuery(
    ['payment', 'appointment', 'treatment_plan', 'patient'],
    () => openBalances(appContext()),
    [],
  );
  const listed = useDbQuery(
    ['patient'],
    (db) => listPatients(db, { filter: filter === 'open' ? 'all' : filter, query, limit: 500 }),
    [filter, query],
  );
  // "Saldo aperto": da incassare > 0, sedute svolte e prenotate (RF-PAZ-08 CA2, RF-REP-04).
  const patients = filter === 'open' ? listed.filter((p) => open.has(p.id)) : listed;

  return (
    <View style={[styles.panel, styles.list]}>
      <SearchField
        filled
        label={it.patients.searchShort}
        accessibilityLabel={it.patients.search}
        value={query}
        onChangeText={setQuery}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filtersScroll}
        contentContainerStyle={styles.filters}
      >
        {(['active', 'open', 'archived', 'all'] as const).map((f) => (
          <Chip
            key={f}
            label={f === 'open' ? it.payments.openBalance : it.patients.filters[f]}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </ScrollView>
      <FlatList
        data={patients}
        style={styles.flex}
        contentContainerStyle={!wide && { paddingBottom: FAB_CLEARANCE }}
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

/** Un dato anagrafico in sola lettura. */
function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value?.trim() || it.patients.notSet}</Text>
    </View>
  );
}

function PatientDetail({ patient, onBack }: { patient: PatientRow; onBack?: () => void }) {
  const { tablet, wide } = useLayout();
  const [tab, setTab] = useState<Tab>('appointments');
  // Paziente di cui si stanno modificando i dati: passando a un altro si torna in lettura.
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId === patient.id;
  const appointments = useDbQuery(
    ['appointment', 'treatment_type', 'payment'],
    (db) => listPatientAppointments(db, patient.id),
    [patient.id],
  );
  const { balance } = useDbQuery(
    ['payment', 'appointment', 'treatment_type', 'treatment_plan'],
    () => patientAccount(appContext(), patient.id),
    [patient.id],
  );
  const plan = useDbQuery(
    ['treatment_plan', 'appointment', 'payment', 'treatment_type'],
    () => patientPlans(appContext(), patient.id).find((d) => d.plan.status === 'active'),
    [patient.id],
  );
  const documents = useDbQuery(['document'], (db) => countDocuments(db, patient.id), [patient.id]);
  const [notice, setNotice] = useState<string | null>(null);
  const archived = !!patient.archivedAt;
  const nowIso = new Date().toISOString();
  const next = appointments.filter((a) => a.status === 'scheduled' && a.startAt > nowIso).at(-1);
  const f = it.patients.fields;
  const tiles = it.patients.tiles;

  return (
    <View style={[styles.panel, styles.flex]}>
      <ScrollView
        contentContainerStyle={[
          styles.detail,
          !tablet && styles.detailNarrow,
          !wide && { paddingBottom: FAB_CLEARANCE },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerRow}>
          {onBack ? (
            <IconButton icon="arrow-back" label={it.patients.back} onPress={onBack} />
          ) : null}
          <Avatar text={initials(patient)} selected size={tablet ? 56 : 44} />
          <View style={styles.headerText}>
            <Text style={styles.name} accessibilityRole="header">
              {displayName(patient)}
            </Text>
            <Body muted small>
              {[
                formatPhone(patient.phoneE164),
                it.patients.since(formatLocalDateShort(instantToLocalDate(patient.createdAt))),
                archived ? it.patients.archivedBadge : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Body>
          </View>
          <Row>
            {patient.phoneE164 ? (
              <Button
                compact
                label={it.patients.whatsapp}
                icon={<MaterialIcons name="chat" size={18} color={colors.primary} />}
                variant="secondary"
                onPress={() => void Linking.openURL(`https://wa.me/${patient.phoneE164!.slice(1)}`)}
              />
            ) : null}
            <Button
              compact
              label={it.patients.report}
              icon={<MaterialIcons name="insert-chart-outlined" size={18} color={colors.primary} />}
              variant="secondary"
              onPress={() =>
                router.navigate({
                  pathname: '/reports',
                  params: { patient: patient.id, at: String(Date.now()) },
                })
              }
            />
            <Button
              compact
              label={it.patients.edit}
              variant="secondary"
              onPress={() => {
                setTab('details');
                setEditingId(patient.id);
              }}
            />
          </Row>
        </View>

        <View style={styles.tiles}>
          <StatTile
            dense
            label={tiles.plan}
            value={plan ? tiles.planValue(plan.progress.done, plan.progress.total) : tiles.noPlan}
          />
          <StatTile
            dense
            label={tiles.next}
            value={
              next
                ? `${formatLocalDateShort(instantToLocalDate(next.startAt)).replace(/ \d{4}$/, '')}, ${instantToLocalTime(next.startAt)}`
                : tiles.noNext
            }
          />
          <StatTile
            dense
            label={tiles.paid}
            value={formatEuro(balance.paidCents)}
            sub={
              balance.creditCents > 0
                ? `${it.payments.summary.credit} ${formatEuro(balance.creditCents)}`
                : undefined
            }
          />
          <StatTile
            dense
            label={tiles.toCollect}
            value={formatEuro(balance.toCollectCents)}
            sub={
              balance.toCollectFutureCents > 0
                ? it.payments.summary.future(formatEuro(balance.toCollectFutureCents))
                : undefined
            }
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsScroll}
          contentContainerStyle={styles.tabs}
          accessibilityRole="tablist"
        >
          {(['appointments', 'plans', 'records', 'details'] as const).map((k) => (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}
              onPress={() => setTab(k)}
              style={[styles.tab, tab === k && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === k && styles.tabTextActive]}>
                {k === 'records' && documents > 0
                  ? it.documents.tabCount(documents)
                  : it.patients.tabs[k]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {tab === 'appointments' ? (
          <>
            <PatientAccount key={patient.id} patientId={patient.id} />
            <Heading>{it.patients.history.title}</Heading>
            <PatientHistory key={`h-${patient.id}`} appointments={appointments} compact={!tablet} />
          </>
        ) : tab === 'plans' ? (
          <PlansTab key={patient.id} patientId={patient.id} />
        ) : tab === 'records' ? (
          <Suspense fallback={<ActivityIndicator color={colors.primary} />}>
            <RecordsTab key={patient.id} patientId={patient.id} />
          </Suspense>
        ) : editing ? (
          <>
            <PatientForm
              key={patient.id}
              patient={patient}
              onSaved={() => {
                setNotice(null);
                setEditingId(null);
              }}
              onCancel={() => setEditingId(null)}
            />
            <View style={styles.divider} />
            {notice ? <WarningText>{notice}</WarningText> : null}
            <Row wrap>
              {archived ? (
                <Button
                  label={it.patients.unarchive}
                  variant="secondary"
                  onPress={() =>
                    runCommand(['patient'], (ctx) => unarchivePatient(ctx, patient.id))
                  }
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
          </>
        ) : (
          <View style={styles.facts}>
            <Fact label={f.phone} value={formatPhone(patient.phoneE164)} />
            <Fact label={f.email} value={patient.email} />
            <Fact label={f.taxCode} value={patient.taxCode} />
            <Fact label={f.birthOn} value={formatItalianDate(patient.birthOn)} />
            <Fact label={f.address} value={patient.address} />
            <Fact label={f.prescribingDoctor} value={patient.prescribingDoctor} />
            <Fact label={f.privacyConsentOn} value={formatItalianDate(patient.privacyConsentOn)} />
            <Fact label={f.adminNotes} value={patient.adminNotes} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function NewPatient({ onBack }: { onBack?: () => void }) {
  const term = usePersonTerm();
  return (
    <View style={[styles.panel, styles.flex]}>
      <ScrollView contentContainerStyle={styles.detail} keyboardShouldPersistTaps="handled">
        <Row>
          {onBack ? (
            <IconButton icon="arrow-back" label={it.patients.back} onPress={onBack} />
          ) : null}
          <Text style={styles.name} accessibilityRole="header">
            {term.newOne}
          </Text>
        </Row>
        <PatientForm onSaved={(id) => openPatient(id)} onCancel={() => openPatient(null)} />
      </ScrollView>
    </View>
  );
}

function DetailPane({ id, onBack }: { id: string | null; onBack?: () => void }) {
  const patient = useDbQuery(
    ['patient'],
    (db) => (id && id !== NEW ? getPatient(db, id) : undefined),
    [id],
  );
  if (id === NEW) return <NewPatient {...(onBack ? { onBack } : {})} />;
  if (!patient)
    return (
      <View style={[styles.panel, styles.flex, styles.emptyPane]}>
        {id ? (
          <ErrorText>{it.patients.noResults}</ErrorText>
        ) : (
          <>
            <View style={styles.emptyIcon}>
              <MaterialIcons name="people-outline" size={32} color={colors.primary} />
            </View>
            <Body muted>{it.patients.selectHint}</Body>
          </>
        )}
      </View>
    );
  return <PatientDetail patient={patient} {...(onBack ? { onBack } : {})} />;
}

export function PatientsScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : null;
  const { wide } = useLayout();
  const activeCount = useDbQuery(['patient'], (db) => countPatients(db, 'active'), []);
  const term = usePersonTerm();

  // Elenco e scheda affiancati oppure uno alla volta, nello stesso albero: ruotando il tablet la
  // scheda resta aperta com'è.
  const showList = wide || !id;
  return (
    <View style={[styles.root, !wide && styles.rootNarrow]}>
      {showList ? (
        <PageHeader title={term.plural} aside={term.active(activeCount)}>
          <Button
            label={term.newOne}
            icon={<MaterialIcons name="person-add-alt" size={18} color={colors.primaryText} />}
            onPress={() => openPatient(NEW)}
          />
        </PageHeader>
      ) : null}
      <View style={styles.split}>
        {showList ? (
          <View style={wide ? styles.listPane : styles.flex}>
            <PatientList selectedId={id} />
          </View>
        ) : null}
        {wide || id ? (
          <DetailPane id={id} {...(wide ? {} : { onBack: () => openPatient(null) })} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: spacing.lg, gap: 16 },
  rootNarrow: { padding: 12, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  split: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 20 },
  listPane: { width: 330 },
  panel: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden' },
  list: { flex: 1, padding: 16, gap: 10 },
  filtersScroll: { flexGrow: 0, marginHorizontal: -16 },
  filters: { gap: 6, paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MIN_TOUCH + 8,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  rowSelected: { backgroundColor: colors.primaryContainer },
  rowName: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  rowSub: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  rowBalance: { fontFamily: fontFamily.semibold, fontSize: 12, color: colors.status.toCollect.fg },
  detail: { padding: 24, gap: 18 },
  detailNarrow: { padding: 16, gap: 14 },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 2 },
  name: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    letterSpacing: -0.2,
    color: colors.text,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tabsScroll: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: colors.divider },
  tabs: { gap: 22 },
  tab: {
    minHeight: 44,
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.textMuted },
  tabTextActive: { fontFamily: fontFamily.semibold, color: colors.primary },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fact: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 220,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.background,
    gap: 3,
  },
  factLabel: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  factValue: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  divider: { height: 1, backgroundColor: colors.divider },
  emptyPane: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryContainer,
  },
});
