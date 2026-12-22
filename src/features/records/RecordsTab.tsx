/** Tab "Cartella clinica" (RF-DOC, RF-SCH-04): elenco con filtri, aggiunta, cestino. */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { purge } from '../../application/documentActions';
import { pickPages, type PickedPages } from '../../application/documentImages';
import { restoreDocument, trashDocument } from '../../application/documents';
import { runCommand } from '../../application/runtime';
import { listDocuments, type DocumentView } from '../../data/repositories/documents';
import { listPatientPlans } from '../../data/repositories/plans';
import {
  daysLeftInTrash,
  DOCUMENT_KIND_VALUES,
  formatFileSize,
  type DocumentKind,
} from '../../domain/documents';
import { formatLocalDateShort } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Chip,
  ConfirmButton,
  ErrorText,
  IconButton,
  Row,
  SearchField,
} from '../../ui/components';
import { colors, font, fontFamily, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';
import { CameraCapture } from './CameraCapture';
import { EditDocumentForm, NewDocumentForm } from './DocumentForm';
import { DocumentThumb } from './DocumentThumb';
import { DocumentViewer } from './DocumentViewer';
import { useSecureScreen } from './useSecureScreen';

const d = it.documents;

function DocumentCard({
  doc,
  planTitle,
  onOpen,
  onEdit,
}: {
  doc: DocumentView;
  planTitle: string | undefined;
  onOpen: () => void;
  onEdit: () => void;
}) {
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={d.open(doc.title)} onPress={onOpen}>
        <DocumentThumb file={doc.files[0]} />
      </Pressable>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {doc.title}
        </Text>
        <IconButton icon="edit" label={`${d.edit} ${doc.title}`} onPress={onEdit} />
      </View>
      <Text style={styles.cardSub}>
        {d.kinds[doc.kind]} · {formatLocalDateShort(doc.documentOn)}
      </Text>
      <Text style={styles.cardSub}>
        {doc.filesCount > 1 ? `${d.pages(doc.filesCount)} · ` : ''}
        {formatFileSize(doc.totalSizeBytes)}
      </Text>
      {planTitle ? <Text style={styles.cardSub}>{d.onPlan(planTitle)}</Text> : null}
    </View>
  );
}

function Trash({ documents, onBack }: { documents: DocumentView[]; onBack: () => void }) {
  return (
    <>
      <Row>
        <Button compact label={d.backToList} variant="secondary" onPress={onBack} />
      </Row>
      <Body small muted>
        {d.trashHint}
      </Body>
      {documents.map((doc) => (
        <View key={doc.id} style={styles.trashRow}>
          <View style={styles.trashText}>
            <Text style={styles.trashTitle}>{doc.title}</Text>
            <Text style={styles.cardSub}>
              {d.kinds[doc.kind]} · {formatLocalDateShort(doc.documentOn)} ·{' '}
              {d.trashDays(daysLeftInTrash(doc.deletedAt!, new Date()))}
            </Text>
          </View>
          <Row wrap>
            <Button
              compact
              label={d.restore}
              variant="tonal"
              onPress={() => runCommand(['document'], (ctx) => restoreDocument(ctx, doc.id))}
            />
            <ConfirmButton
              label={d.purge}
              confirmLabel={d.purgeConfirm}
              onConfirm={() => void purge(doc.id)}
            />
          </Row>
        </View>
      ))}
    </>
  );
}

export default function RecordsTab({ patientId }: { patientId: string }) {
  useSecureScreen();
  const documents = useDbQuery(['document'], (db) => listDocuments(db, patientId), [patientId]);
  const trashed = useDbQuery(['document'], (db) => listDocuments(db, patientId, true), [patientId]);
  const plans = useDbQuery(['treatment_plan'], (db) => listPatientPlans(db, patientId), [
    patientId,
  ]);
  const [kind, setKind] = useState<DocumentKind | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [camera, setCamera] = useState(false);
  const [draft, setDraft] = useState<{ picked: PickedPages; source: 'file' | 'camera' } | null>(
    null,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [inTrash, setInTrash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const picked = await pickPages();
      if (picked.pages.length) setDraft({ picked, source: 'file' });
      else if (picked.problems.length)
        setError(picked.problems.map((p) => d.problems[p.problem](p.name)).join(' '));
    } catch {
      setError(d.errors.pick_failed);
    } finally {
      setBusy(false);
    }
  }

  if (draft)
    return (
      <NewDocumentForm
        patientId={patientId}
        initial={draft.picked}
        source={draft.source}
        plans={plans}
        onCancel={() => setDraft(null)}
        onSaved={() => {
          // Il promemoria vale solo per i file: delle foto non resta nessun originale.
          setMessage(draft.source === 'file' ? d.originalReminder : null);
          setDraft(null);
        }}
      />
    );
  const editing = documents.find((x) => x.id === editingId);
  if (editing)
    return (
      <>
        <EditDocumentForm
          key={editing.id}
          document={editing}
          plans={plans}
          onDone={() => setEditingId(null)}
        />
        <Row>
          <ConfirmButton
            label={d.remove}
            confirmLabel={d.removeConfirm}
            onConfirm={() => {
              runCommand(['document'], (ctx) => trashDocument(ctx, editing.id));
              setEditingId(null);
            }}
          />
        </Row>
      </>
    );
  if (inTrash) return <Trash documents={trashed} onBack={() => setInTrash(false)} />;

  const usedPlans = plans.filter((p) => documents.some((x) => x.planId === p.id));
  const q = query.trim().toLocaleLowerCase('it');
  const shown = documents.filter(
    (x) =>
      (!kind || x.kind === kind) &&
      (!planId || x.planId === planId) &&
      (!q || x.title.toLocaleLowerCase('it').includes(q)),
  );
  return (
    <>
      <Row wrap>
        <Button
          label={d.takePhoto}
          icon={<MaterialIcons name="photo-camera" size={20} color={colors.primaryText} />}
          onPress={() => {
            setMessage(null);
            setCamera(true);
          }}
        />
        <Button
          label={d.upload}
          busy={busy}
          icon={<MaterialIcons name="upload-file" size={20} color={colors.primary} />}
          variant="tonal"
          onPress={() => void upload()}
        />
        {trashed.length ? (
          <Button label={d.trash(trashed.length)} variant="text" onPress={() => setInTrash(true)} />
        ) : null}
      </Row>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {message ? <Body small>{message}</Body> : null}
      <Body small muted>
        {d.privacy}
      </Body>
      {documents.length ? (
        <>
          <Row wrap>
            <Chip
              label={`${d.all} (${documents.length})`}
              selected={kind === null}
              onPress={() => setKind(null)}
            />
            {DOCUMENT_KIND_VALUES.map((k) => {
              const n = documents.filter((x) => x.kind === k).length;
              return n ? (
                <Chip
                  key={k}
                  label={`${d.filters[k]} (${n})`}
                  selected={kind === k}
                  onPress={() => setKind(kind === k ? null : k)}
                />
              ) : null;
            })}
            {usedPlans.map((p) => (
              <Chip
                key={p.id}
                label={d.onPlan(p.title)}
                selected={planId === p.id}
                onPress={() => setPlanId(planId === p.id ? null : p.id)}
              />
            ))}
          </Row>
          {documents.length > 6 ? (
            <SearchField
              filled
              label={d.search}
              accessibilityLabel={d.search}
              value={query}
              onChangeText={setQuery}
            />
          ) : null}
        </>
      ) : (
        <Body muted>{d.empty}</Body>
      )}
      {documents.length && !shown.length ? <Body muted>{d.noMatch}</Body> : null}
      <View style={styles.grid}>
        {shown.map((doc) => (
          <DocumentCard
            key={doc.id}
            doc={doc}
            planTitle={plans.find((p) => p.id === doc.planId)?.title}
            onOpen={() => setViewing(doc.id)}
            onEdit={() => setEditingId(doc.id)}
          />
        ))}
      </View>
      {camera ? (
        <CameraCapture
          onClose={() => setCamera(false)}
          onDone={(pages) => {
            setCamera(false);
            setDraft({ picked: { pages, problems: [] }, source: 'camera' });
          }}
        />
      ) : null}
      {viewing ? (
        <DocumentViewer documents={shown} documentId={viewing} onClose={() => setViewing(null)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: {
    flexGrow: 1,
    flexBasis: 200,
    maxWidth: 320,
    padding: 12,
    gap: 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardTitle: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: font.label,
    color: colors.text,
  },
  cardSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  trashRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  trashText: { flex: 1, minWidth: 180 },
  trashTitle: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
});
