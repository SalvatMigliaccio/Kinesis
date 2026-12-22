/** Backup su file e su Google Drive, ripristino (RF-BAK-03, RF-BAK-04, RF-BAK-05, RF-IMP-08, C-12, C-13). */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';

import { backupStatus } from '../../application/backup';
import {
  exportBackupToFile,
  pickBackupToRestore,
  restoreFromFile,
  type PickedBackupFile,
} from '../../application/backupActions';
import {
  connectDrive,
  disconnectDrive,
  downloadDriveBackup,
  driveStore,
  listDriveBackups,
  refreshDriveAccount,
  saveBackupToDrive,
  type DriveBackupFile,
  type DriveErrorCode,
} from '../../application/driveBackup';
import { appContext } from '../../application/runtime';
import { daysSince, type BackupHealth } from '../../domain/backup';
import { formatFileSize } from '../../domain/documents';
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
const d = it.backup.drive;

export function useDrive() {
  return useStore(driveStore);
}

const driveError = (code: DriveErrorCode) => d.errors[code];
const percent = (done: number, total: number) =>
  total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0;
const when = (iso: string) =>
  `${formatLocalDateShort(instantToLocalDate(iso))} ${instantToLocalTime(iso)}`;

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

/** "Salva su Google Drive" con l'avanzamento del caricamento, riusato anche nel menu. */
export function SaveToDriveButton({ variant = 'primary' }: { variant?: 'primary' | 'tonal' }) {
  const [progress, setProgress] = useState<number | null | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  async function run() {
    setProgress(null);
    setMessage(null);
    setFailed(false);
    try {
      const r = await saveBackupToDrive((done, total) => setProgress(percent(done, total)));
      if (r.ok)
        setMessage(
          [d.saved(r.fileName), r.missingFiles ? b.missingFiles(r.missingFiles) : null]
            .filter(Boolean)
            .join(' '),
        );
      else {
        setFailed(true);
        setMessage(driveError(r.code));
      }
    } catch {
      setFailed(true);
      setMessage(d.errors.generic);
    } finally {
      setProgress(undefined);
    }
  }
  const busy = progress !== undefined;
  return (
    <View style={styles.gap}>
      <Row>
        <Button
          label={busy ? d.saving(progress ?? null) : d.save}
          onPress={() => void run()}
          busy={busy}
          variant={variant}
        />
      </Row>
      {message ? (
        failed ? (
          <ErrorText>{message}</ErrorText>
        ) : (
          <Body small muted>
            {message}
          </Body>
        )
      ) : null}
    </View>
  );
}

function DriveSection() {
  const drive = useDrive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshDriveAccount();
  }, []);

  async function connect() {
    setBusy(true);
    setError(null);
    const r = await connectDrive();
    setBusy(false);
    if (!r.ok && r.code !== 'cancelled') setError(driveError(r.code));
  }

  return (
    <View style={styles.section}>
      <Heading>{d.title}</Heading>
      {drive.status === 'unavailable' ? (
        <Body small muted>
          {d.unavailable}
        </Body>
      ) : drive.status === 'connected' && drive.email ? (
        <>
          <Body>{d.connectedAs(drive.email)}</Body>
          <SaveToDriveButton />
          <Body small muted>
            {d.keepHint} {d.disconnectHint}
          </Body>
          <Row>
            <ConfirmButton
              label={d.disconnect}
              confirmLabel={d.disconnectConfirm}
              variant="text"
              onConfirm={() => void disconnectDrive()}
            />
          </Row>
        </>
      ) : (
        <>
          <Body small muted>
            {d.intro}
          </Body>
          <Row>
            <Button
              label={busy ? d.connecting : d.connect}
              onPress={() => void connect()}
              busy={busy}
              variant="secondary"
            />
          </Row>
        </>
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

/** Elenco dei backup su Drive: scelto uno, lo scarica e lo passa al ripristino. */
function DrivePicker({
  onPicked,
  onClose,
}: {
  onPicked: (picked: Extract<PickedBackupFile, { ok: true }>) => void;
  onClose: () => void;
}) {
  const [files, setFiles] = useState<DriveBackupFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<{ id: string; percent: number } | null>(null);

  useEffect(() => {
    let live = true;
    void listDriveBackups().then((r) => {
      if (!live) return;
      if (r.ok) setFiles(r.files);
      else setError(driveError(r.code));
    });
    return () => {
      live = false;
    };
  }, []);

  async function choose(file: DriveBackupFile) {
    setError(null);
    setDownloading({ id: file.id, percent: 0 });
    try {
      const r = await downloadDriveBackup(file, (done, total) =>
        setDownloading({ id: file.id, percent: percent(done, total) }),
      );
      if (r.ok) onPicked(r);
      else
        setError(
          r.code in d.errors
            ? driveError(r.code as DriveErrorCode)
            : b.errors[r.code as keyof typeof b.errors],
        );
    } catch {
      setError(d.errors.generic);
    } finally {
      setDownloading(null);
    }
  }

  return (
    <View style={styles.gap}>
      <Body>{d.listTitle}</Body>
      {files === null && !error ? (
        <Body small muted>
          {d.loading}
        </Body>
      ) : null}
      {files?.length === 0 ? (
        <Body small muted>
          {d.empty}
        </Body>
      ) : null}
      {files?.map((f) => (
        <View key={f.id} style={styles.driveItem}>
          <Text style={styles.driveItemText}>
            {d.item(when(f.createdAt), formatFileSize(f.size))}
          </Text>
          <Button
            compact
            variant="tonal"
            label={downloading?.id === f.id ? d.downloading(downloading.percent) : d.choose}
            busy={downloading?.id === f.id}
            disabled={downloading !== null && downloading.id !== f.id}
            onPress={() => void choose(f)}
          />
        </View>
      ))}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Row>
        <Button label={d.close} variant="text" onPress={onClose} disabled={downloading !== null} />
      </Row>
    </View>
  );
}

function RestoreSection() {
  const [picked, setPicked] = useState<Extract<PickedBackupFile, { ok: true }> | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fromDrive, setFromDrive] = useState(false);
  const drive = useDrive();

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
            {picked.name} · {b.fileInfo(when(picked.header.createdAt), picked.header.appVersion)}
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
      ) : fromDrive ? (
        <DrivePicker
          onPicked={(r) => {
            setFromDrive(false);
            setPicked(r);
          }}
          onClose={() => setFromDrive(false)}
        />
      ) : (
        <Row wrap>
          <Button label={b.pick} variant="secondary" onPress={() => void pick()} />
          {drive.status === 'connected' ? (
            <Button
              label={d.pick}
              variant="secondary"
              onPress={() => {
                setError(null);
                setDone(null);
                setFromDrive(true);
              }}
            />
          ) : null}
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
      <DriveSection />
      <RestoreSection />
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.xs },
  status: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  statusText: { fontFamily: fontFamily.semibold, fontSize: font.body },
  section: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  driveItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  driveItemText: {
    fontFamily: fontFamily.regular,
    fontSize: font.body,
    color: colors.text,
    flex: 1,
  },
  restore: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  done: { fontFamily: fontFamily.semibold, color: colors.status.paid.fg },
});
