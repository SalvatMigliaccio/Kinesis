/**
 * Esporta incassi (RF-REP-06, mockup `ReportEsporta`): periodo (mese, trimestre o anno), pazienti
 * (tutti o quello scelto nel report), formato; riepilogo e nome del file prima di esportare, poi
 * condivisione con l'avviso che il file non è cifrato.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { shareIncomeExport } from '../../application/reportActions';
import { incomeExportPreview, type ExportFormat } from '../../application/reports';
import { appContext } from '../../application/runtime';
import type { PatientRow } from '../../data/repositories/patients';
import { formatEuro } from '../../domain/money';
import { displayName } from '../../domain/patients';
import { periodContaining, shiftPeriod, type Period } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Chip,
  ErrorText,
  IconButton,
  Row,
  Segmented,
  WarningText,
} from '../../ui/components';
import { colors, font, fontFamily, radius, spacing } from '../../ui/theme';
import { SidePanel } from '../shared/SidePanel';
import { useDbQuery } from '../shared/useDbQuery';

const e = it.reports.exportPanel;
type Kind = 'month' | 'quarter' | 'year';

export function ExportPanel({
  initial,
  patient,
  onClose,
}: {
  /** Periodo del report: la settimana diventa il suo mese. */
  initial: Period;
  patient: PatientRow | null;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind>(initial.kind === 'week' ? 'month' : initial.kind);
  const [year, setYear] = useState(Number(initial.startOn.slice(0, 4)));
  const [month, setMonth] = useState(Number(initial.startOn.slice(5, 7)));
  const [onlyPatient, setOnlyPatient] = useState(!!patient);
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [ready, setReady] = useState<{ fileName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const anchor = `${year}-${String(month).padStart(2, '0')}-01`;
  const period = periodContaining(kind, anchor);
  const patientId = onlyPatient && patient ? patient.id : null;
  const preview = useDbQuery(
    ['payment', 'patient'],
    () => incomeExportPreview(appContext(), period, patientId),
    [period.key, patientId],
  );
  const fileName = `${preview.fileBase}.${format}`;
  const reset = () => {
    setReady(null);
    setError(null);
  };

  async function share() {
    setBusy(true);
    setError(null);
    try {
      const ok = await shareIncomeExport(period, patientId, format);
      if (ok) setReady({ fileName });
      else setError(it.backup.shareUnavailable);
    } catch {
      setError(e.failed);
    } finally {
      setBusy(false);
    }
  }

  const months = Array.from({ length: 12 }, (_, i) =>
    periodContaining('month', `${year}-${String(i + 1).padStart(2, '0')}-01`),
  );
  const quarters = [1, 4, 7, 10].map((m) =>
    periodContaining('quarter', `${year}-${String(m).padStart(2, '0')}-01`),
  );

  return (
    <SidePanel title={e.title} onClose={onClose}>
      <Body small muted>
        {e.intro}
      </Body>
      <Text style={styles.label}>{e.period}</Text>
      <Segmented
        options={(['month', 'quarter', 'year'] as const).map((k) => ({
          value: k,
          label: e.kinds[k],
        }))}
        value={kind}
        onChange={(k) => {
          setKind(k);
          reset();
        }}
      />
      <View style={styles.yearRow}>
        <IconButton
          icon="chevron-left"
          label={e.previousYear}
          onPress={() => {
            setYear((y) => y - 1);
            reset();
          }}
        />
        <Text style={styles.year}>{year}</Text>
        <IconButton
          icon="chevron-right"
          label={e.nextYear}
          onPress={() => {
            setYear((y) => y + 1);
            reset();
          }}
        />
      </View>
      {kind === 'month' ? (
        <Row wrap>
          {months.map((m, i) => (
            <Chip
              key={m.key}
              label={m.label.split(' ')[0]!}
              selected={month === i + 1}
              onPress={() => {
                setMonth(i + 1);
                reset();
              }}
            />
          ))}
        </Row>
      ) : kind === 'quarter' ? (
        <Row wrap>
          {quarters.map((q, i) => (
            <Chip
              key={q.key}
              label={q.label}
              selected={Math.floor((month - 1) / 3) === i}
              onPress={() => {
                setMonth(i * 3 + 1);
                reset();
              }}
            />
          ))}
        </Row>
      ) : null}

      <Text style={styles.label}>{e.patients}</Text>
      <Row wrap>
        <Chip
          label={e.all}
          selected={!onlyPatient}
          onPress={() => {
            setOnlyPatient(false);
            reset();
          }}
        />
        {patient ? (
          <Chip
            label={displayName(patient)}
            selected={onlyPatient}
            onPress={() => {
              setOnlyPatient(true);
              reset();
            }}
          />
        ) : null}
      </Row>
      {!patient ? (
        <Body small muted>
          {e.onePatientHint}
        </Body>
      ) : null}

      <Text style={styles.label}>{e.format}</Text>
      <Row wrap>
        {(['xlsx', 'csv', 'pdf'] as const).map((f) => (
          <Chip
            key={f}
            label={e.formats[f]}
            selected={format === f}
            onPress={() => {
              setFormat(f);
              reset();
            }}
          />
        ))}
      </Row>

      <View style={styles.summary}>
        <Text style={styles.summaryMain}>
          {e.summary(
            period.label,
            preview.patientLabel,
            preview.payments,
            formatEuro(preview.totalCents),
          )}
        </Text>
        <Text style={styles.file}>{fileName}</Text>
      </View>
      {preview.payments === 0 ? <WarningText>{e.empty}</WarningText> : null}
      <WarningText>{e.notEncrypted}</WarningText>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {ready ? <Text style={styles.ready}>{e.ready(ready.fileName)}</Text> : null}
      <Row wrap>
        <Button label={ready ? e.shareAgain : e.share} busy={busy} onPress={() => void share()} />
        <Button label={e.close} variant="text" onPress={onClose} />
      </Row>
      <Body small muted>
        {e.contentNote}
      </Body>
      {/* Accesso rapido al periodo precedente, il caso più comune per il commercialista. */}
      {kind !== 'year' ? (
        <Button
          compact
          variant="text"
          label={e.previous(shiftPeriod(period, -1).label)}
          onPress={() => {
            const prev = shiftPeriod(period, -1);
            setYear(Number(prev.startOn.slice(0, 4)));
            setMonth(Number(prev.startOn.slice(5, 7)));
            reset();
          }}
        />
      ) : null}
    </SidePanel>
  );
}

const styles = StyleSheet.create({
  label: {
    marginTop: spacing.sm,
    fontFamily: fontFamily.semibold,
    fontSize: font.label,
    color: colors.text,
  },
  yearRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  year: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  summary: {
    marginTop: spacing.sm,
    padding: spacing.md,
    gap: 4,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  summaryMain: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.text },
  file: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.primary },
  ready: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.status.paid.fg },
});
