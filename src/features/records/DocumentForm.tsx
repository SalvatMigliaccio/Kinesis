/** Nuovo documento e modifica (RF-DOC-03, RF-DOC-06 CA1): tipo con un tocco, il resto proposto. */
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { removeFile, saveNewDocument } from '../../application/documentActions';
import { pickPages, type DraftPage, type PickedPages } from '../../application/documentImages';
import { updateDocument } from '../../application/documents';
import { runCommand } from '../../application/runtime';
import type { DocumentView } from '../../data/repositories/documents';
import type { PlanRow } from '../../data/repositories/plans';
import {
  DOCUMENT_KIND_VALUES,
  formatFileSize,
  photoTitle,
  titleFromFileName,
  type DocumentKind,
} from '../../domain/documents';
import { formatItalianDate, instantToLocalDate, parseItalianDate } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Card,
  Chip,
  ErrorText,
  Field,
  Heading,
  IconButton,
  Row,
  SwitchRow,
  WarningText,
} from '../../ui/components';
import { colors, font, fontFamily, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { CameraCapture } from './CameraCapture';
import { DocumentThumb } from './DocumentThumb';
import { PageEditor } from './PageEditor';

const d = it.documents;
type ErrorCode = keyof typeof d.errors;

interface Fields {
  kind: DocumentKind | null;
  title: string;
  date: string;
  planId: string | null;
  notes: string;
}

const toInput = (f: Fields) => ({
  kind: f.kind,
  title: f.title,
  documentOn: parseItalianDate(f.date) ?? 'invalid',
  planId: f.planId,
  notes: f.notes,
});

function FieldsEditor({
  value,
  onChange,
  plans,
  showTitle = true,
}: {
  value: Fields;
  onChange: (value: Fields) => void;
  plans: readonly PlanRow[];
  showTitle?: boolean;
}) {
  const patch = (v: Partial<Fields>) => onChange({ ...value, ...v });
  return (
    <>
      <Body small muted>
        {d.kind}
      </Body>
      <Row wrap>
        {DOCUMENT_KIND_VALUES.map((k) => (
          <Chip
            key={k}
            label={d.kinds[k]}
            selected={value.kind === k}
            onPress={() => patch({ kind: k })}
          />
        ))}
      </Row>
      {showTitle ? (
        <Field
          label={d.title}
          value={value.title}
          onChangeText={(title) => patch({ title })}
          maxLength={120}
        />
      ) : null}
      <DateField label={d.date} value={value.date} onChange={(date) => patch({ date })} />
      {plans.length ? (
        <>
          <Body small muted>
            {d.plan}
          </Body>
          <Row wrap>
            {plans.map((p) => (
              <Chip
                key={p.id}
                label={p.title}
                selected={value.planId === p.id}
                onPress={() => patch({ planId: value.planId === p.id ? null : p.id })}
              />
            ))}
          </Row>
        </>
      ) : null}
      <Field
        label={d.notes}
        value={value.notes}
        onChangeText={(notes) => patch({ notes })}
        multiline
        maxLength={500}
      />
    </>
  );
}

function Errors({ errors }: { errors: readonly ErrorCode[] }) {
  return (
    <>
      {errors.map((e) => (
        <ErrorText key={e}>{d.errors[e]}</ErrorText>
      ))}
    </>
  );
}

export function NewDocumentForm({
  patientId,
  initial,
  source,
  plans,
  onSaved,
  onCancel,
}: {
  patientId: string;
  initial: PickedPages;
  source: 'file' | 'camera';
  plans: readonly PlanRow[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const today = instantToLocalDate(new Date());
  const [pages, setPages] = useState(initial.pages);
  const [problems, setProblems] = useState(initial.problems);
  const [fields, setFields] = useState<Fields>(() => ({
    kind: null,
    title: initial.pages[0]?.name ? titleFromFileName(initial.pages[0].name) : photoTitle(today),
    date: formatItalianDate(today),
    planId: null,
    notes: '',
  }));
  // Più foto sono di solito pagine dello stesso referto; più PDF documenti diversi.
  const [together, setTogether] = useState(
    () => !initial.pages.some((p) => p.mimeType === 'application/pdf'),
  );
  const [editing, setEditing] = useState<DraftPage | null>(null);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState<'load' | 'save' | null>(null);
  const [errors, setErrors] = useState<ErrorCode[]>([]);
  const separate = !together && pages.length > 1;

  async function addFiles() {
    setBusy('load');
    try {
      const picked = await pickPages();
      setPages((ps) => [...ps, ...picked.pages]);
      setProblems(picked.problems);
    } catch {
      setErrors(['generic']);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy('save');
    setErrors([]);
    try {
      const input = { ...toInput(fields), source };
      const groups = separate ? pages.map((p) => [p]) : [pages];
      let left = pages;
      for (const group of groups) {
        const name = group[0]?.name;
        const r = await saveNewDocument(
          patientId,
          separate ? { ...input, title: name ? titleFromFileName(name) : fields.title } : input,
          group,
        );
        if (!r.ok) {
          setErrors(r.errors);
          return;
        }
        // Se un file successivo fallisce, quelli già salvati non si ripetono.
        left = left.filter((p) => !group.includes(p));
        if (left.length) setPages(left);
      }
      onSaved();
    } catch {
      setErrors(['generic']);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card outline>
      <Heading>{d.addTitle}</Heading>
      {problems.map((p) => (
        <WarningText key={p.name}>{d.problems[p.problem](p.name)}</WarningText>
      ))}
      <View style={styles.pages}>
        {pages.map((p, i) => (
          <View key={p.key} style={styles.page}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p.uri ? d.editPage(i + 1) : (p.name ?? '')}
              disabled={!p.uri || busy !== null}
              onPress={() => setEditing(p)}
              style={styles.preview}
            >
              {p.thumbUri ? (
                <Image
                  source={{ uri: p.thumbUri }}
                  cachePolicy="none"
                  contentFit="cover"
                  style={styles.fill}
                />
              ) : (
                <MaterialIcons name="picture-as-pdf" size={40} color={colors.primary} />
              )}
              {p.uri ? (
                <View style={styles.badge}>
                  <MaterialIcons name="crop-rotate" size={16} color={colors.primary} />
                </View>
              ) : null}
            </Pressable>
            <View style={styles.pageFoot}>
              <Text style={styles.pageText} numberOfLines={1}>
                {i + 1} · {formatFileSize(p.bytes.length)}
              </Text>
              <IconButton
                icon="close"
                label={d.removePage(i + 1)}
                onPress={() => {
                  if (busy === null) setPages((ps) => ps.filter((x) => x.key !== p.key));
                }}
              />
            </View>
          </View>
        ))}
      </View>
      <Row wrap>
        <Button
          compact
          label={d.addPhoto}
          variant="secondary"
          disabled={busy !== null}
          onPress={() => setCamera(true)}
        />
        <Button
          compact
          label={d.addFile}
          variant="secondary"
          busy={busy === 'load'}
          disabled={busy !== null}
          onPress={() => void addFiles()}
        />
      </Row>
      {pages.length > 1 ? (
        <SwitchRow
          label={d.together}
          hint={d.togetherHint}
          value={together}
          onChange={setTogether}
        />
      ) : null}
      <FieldsEditor value={fields} onChange={setFields} plans={plans} showTitle={!separate} />
      <Errors errors={errors} />
      <Row>
        <Button
          label={busy === 'save' ? d.saving : d.save}
          busy={busy === 'save'}
          disabled={busy !== null || pages.length === 0}
          onPress={() => void save()}
        />
        <Button label={d.cancel} variant="text" disabled={busy === 'save'} onPress={onCancel} />
      </Row>
      {camera ? (
        <CameraCapture
          onClose={() => setCamera(false)}
          onDone={(added) => {
            setPages((ps) => [...ps, ...added]);
            setCamera(false);
          }}
        />
      ) : null}
      {editing ? (
        <PageEditor
          page={editing}
          onClose={() => setEditing(null)}
          onDone={(page) => {
            setPages((ps) => ps.map((x) => (x.key === page.key ? page : x)));
            setEditing(null);
          }}
        />
      ) : null}
    </Card>
  );
}

export function EditDocumentForm({
  document,
  plans,
  onDone,
}: {
  document: DocumentView;
  plans: readonly PlanRow[];
  onDone: () => void;
}) {
  const [fields, setFields] = useState<Fields>({
    kind: document.kind,
    title: document.title,
    date: formatItalianDate(document.documentOn),
    planId: document.planId,
    notes: document.notes ?? '',
  });
  const [errors, setErrors] = useState<ErrorCode[]>([]);
  // Togliere una pagina è definitivo: si chiede conferma toccandola una seconda volta.
  const [removing, setRemoving] = useState<string | null>(null);

  function save() {
    const r = runCommand(['document'], (ctx) => updateDocument(ctx, document.id, toInput(fields)));
    if (r.ok) onDone();
    else setErrors(r.errors);
  }

  return (
    <Card outline>
      <Heading>{d.editTitle}</Heading>
      {document.files.length > 1 ? (
        <View style={styles.pages}>
          {document.files.map((f, i) => (
            <View key={f.id} style={styles.page}>
              <DocumentThumb file={f} />
              <View style={styles.pageFoot}>
                <Text style={styles.pageText}>
                  {i + 1} · {formatFileSize(f.sizeBytes)}
                </Text>
                <IconButton
                  icon="close"
                  label={d.removePage(i + 1)}
                  onPress={() => setRemoving(f.id)}
                />
              </View>
              {removing === f.id ? (
                <Button
                  compact
                  label={d.removePageConfirm}
                  variant="danger"
                  onPress={() => {
                    setRemoving(null);
                    void removeFile(f.id);
                  }}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <FieldsEditor value={fields} onChange={setFields} plans={plans} />
      <Errors errors={errors} />
      <Row>
        <Button label={d.saveChanges} onPress={save} />
        <Button label={d.cancel} variant="text" onPress={onDone} />
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  pages: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  page: { width: 132 },
  preview: {
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  badge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    padding: 5,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  pageFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pageText: {
    flexShrink: 1,
    fontFamily: fontFamily.regular,
    fontSize: font.small,
    color: colors.textMuted,
  },
});
