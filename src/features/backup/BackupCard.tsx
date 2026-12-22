/** Backup su file e ripristino (RF-BAK-03, RF-BAK-04, RF-BAK-05, RF-IMP-08). */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { backupStatus } from '../../application/backup';
import {
  exportBackupToFile,
  pickBackupToRestore,
  restoreFromFile,
  type PickedBackupFile,
} from '../../application/backupActions';
import { appContext } from '../../application/runtime';
import { daysSince, type BackupHealth } from '../../domain/backup';
import { formatLocalDateShort, instantToLocalDate, instantToLocalTime } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Card,
  ConfirmButton,
  ErrorText,
  Field,
  Heading,
  Row,
} from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';

const b = it.backup;

export function useBackupStatus() {
  return useDbQuery(['backup_log'], () => backupStatus(appContext()), []);
}

export function healthTone(health: BackupHealth) {
  return health === 'ok'
    ? colors.status.paid
    : health === 'due'
      ? colors.status.toCollect
      : { bg: colors.dangerContainer, fg: colors.danger };
}

/** Pulsante "Scarica backup" con lo stato dell'operazione, riusato anche in Home. */
export function DownloadBackupButton({ variant = 'primary' }: { variant?: 'primary' | 'tonal' }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const r = await exportBackupToFile();
      setMessage(
        [
          r.ok ? b.downloaded(r.fileName) : b.shareUnavailable,
          r.missingFiles ? b.missingFiles(r.missingFiles) : null,
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch {
      setMessage(b.errors.generic);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.gap}>
      <Row>
        <Button
          label={busy ? b.downloading : b.download}
          onPress={run}
          busy={busy}
          variant={variant}
        />
      </Row>
      {message ? (
        <Body small muted>
          {message}
        </Body>
      ) : null}
    </View>
  );
}

function RestoreSection() {
  const [picked, setPicked] = useState<Extract<PickedBackupFile, { ok: true }> | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick() {
    setError(null);
    setDone(null);
    const r = await pickBackupToRestore();
    if (r.ok) setPicked(r);
    else if (r.code !== 'cancelled') setError(b.errors[r.code]);
  }

  /** Lascia il file scelto e ne cancella la copia in cache. */
  function discard() {
    picked?.release();
    setPicked(null);
  }

  async function restore() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const r = await restoreFromFile(picked.source, code);
      if (r.ok) {
        setDone(
          b.restored(r.counts.patient ?? 0, r.counts.appointment ?? 0, r.counts.document ?? 0),
        );
        discard();
        setCode('');
      } else setError(b.errors[r.code]);
    } catch {
      setError(b.errors.generic);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.restore}>
      <Heading>{b.restoreTitle}</Heading>
      <Body small muted>
        {b.restoreIntro}
      </Body>
      {picked ? (
        <>
          <Body>
            {picked.name} ·{' '}
            {b.fileInfo(
              `${formatLocalDateShort(instantToLocalDate(picked.header.createdAt))} ${instantToLocalTime(
                picked.header.createdAt,
              )}`,
              picked.header.appVersion,
            )}
          </Body>
          <Field
            label={b.code}
            value={code}
            onChangeText={setCode}
            secureTextEntry
            autoComplete="off"
            hint={b.codeHint}
          />
          <Row wrap>
            {busy ? (
              <Button label={b.restoring} onPress={() => {}} busy />
            ) : (
              <ConfirmButton
                label={b.restore}
                confirmLabel={b.restoreConfirm}
                onConfirm={() => void restore()}
              />
            )}
            <Button label={b.cancel} variant="text" onPress={discard} />
          </Row>
        </>
      ) : (
        <Row>
          <Button label={b.pick} variant="secondary" onPress={() => void pick()} />
        </Row>
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {done ? <Text style={styles.done}>{done}</Text> : null}
    </View>
  );
}

export function BackupCard() {
  const status = useBackupStatus();
  const tone = healthTone(status.health);
  return (
    <Card>
      <Heading>{b.title}</Heading>
      <View style={[styles.status, { backgroundColor: tone.bg }]}>
        <Text style={[styles.statusText, { color: tone.fg }]}>
          {status.lastAt ? b.last(daysSince(status.lastAt, new Date())) : b.never}
        </Text>
      </View>
      <Body small muted>
        {b.intro}
      </Body>
      <DownloadBackupButton />
      <Body small muted>
        {b.driveSoon}
      </Body>
      <RestoreSection />
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.xs },
  status: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  statusText: { fontFamily: fontFamily.semibold, fontSize: font.body },
  restore: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  done: { fontFamily: fontFamily.semibold, color: colors.status.paid.fg },
});
