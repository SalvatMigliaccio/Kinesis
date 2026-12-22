/**
 * Visualizzatore protetto (RF-DOC-05, RF-DOC-07): immagini e PDF a schermo intero, con passaggio
 * tra tutti i file dell'elenco. Il contenuto decifrato vive solo in questo componente.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { readFile, shareDocumentFile } from '../../application/documentActions';
import { logDocumentOpened } from '../../application/documents';
import { appContext } from '../../application/runtime';
import type { DocumentView } from '../../data/repositories/documents';
import { formatLocalDateShort } from '../../domain/time';
import { it } from '../../i18n/it';
import { Button, IconButton } from '../../ui/components';
import { font, fontFamily } from '../../ui/theme';
import { FullScreen } from './FullScreen';
import { PdfView } from './PdfView';
import type { ViewerMessage } from './pdfViewer';
import { ZoomableImage } from './ZoomableImage';

const d = it.documents;

type Loaded = { base64: string; mimeType: string } | 'damaged' | null;

/** Un file: si rimonta a ogni passaggio (`key`), così il precedente esce subito dalla memoria. */
function FileContent({
  fileId,
  title,
  onSwipe,
  onPages,
}: {
  fileId: string;
  title: string;
  onSwipe: (step: 1 | -1) => void;
  onPages: (n: number) => void;
}) {
  const [content, setContent] = useState<Loaded>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    readFile(fileId, 'content').then(
      (f) => alive && setContent(f),
      () => alive && setContent('damaged'),
    );
    return () => {
      alive = false;
    };
  }, [fileId]);
  const onMessage = useCallback(
    (m: ViewerMessage) => {
      if (m.type === 'loaded') onPages(m.pages);
      else if (m.type === 'error') setError(d.pdfErrors[m.code]);
    },
    [onPages],
  );

  if (content === null)
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#FFFFFF" />
        <Text style={styles.text}>{d.opening}</Text>
      </View>
    );
  if (content === 'damaged' || error)
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{error ?? d.damaged}</Text>
      </View>
    );
  return content.mimeType === 'application/pdf' ? (
    <PdfView base64={content.base64} onMessage={onMessage} />
  ) : (
    <ZoomableImage
      uri={`data:${content.mimeType};base64,${content.base64}`}
      label={title}
      onSwipe={onSwipe}
    />
  );
}

export function DocumentViewer({
  documents,
  documentId,
  onClose,
}: {
  documents: readonly DocumentView[];
  documentId: string;
  onClose: () => void;
}) {
  const files = documents.flatMap((doc) => doc.files.map((file) => ({ doc, file })));
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      files.findIndex((f) => f.doc.id === documentId),
    ),
  );
  const [pdfPages, setPdfPages] = useState<number | null>(null);
  const [sharing, setSharing] = useState<'ask' | 'busy' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const current = files[index];
  const openedId = current?.doc.id;
  useEffect(() => {
    if (openedId) logDocumentOpened(appContext(), openedId);
  }, [openedId]);

  const go = (step: 1 | -1) => {
    const next = index + step;
    if (next < 0 || next >= files.length) return;
    setIndex(next);
    setPdfPages(null);
    setSharing(null);
    setNotice(null);
  };

  async function share() {
    if (!current) return;
    setSharing('busy');
    try {
      const ok = await shareDocumentFile(current.file.id);
      setNotice(ok ? null : it.backup.shareUnavailable);
    } catch {
      setNotice(d.damaged);
    } finally {
      setSharing(null);
    }
  }

  if (!current) return null;
  const { doc, file } = current;
  return (
    <FullScreen
      title={doc.title}
      subtitle={[
        d.kinds[doc.kind],
        formatLocalDateShort(doc.documentOn),
        doc.files.length > 1 ? d.position(file.position + 1, doc.files.length) : null,
        pdfPages ? d.pdfPages(pdfPages) : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      onClose={onClose}
      actions={
        <IconButton
          icon="share"
          label={d.share}
          color="#FFFFFF"
          onPress={() => setSharing('ask')}
        />
      }
    >
      {sharing ? (
        <View style={styles.share}>
          <Text style={[styles.text, styles.flex]}>{d.shareWarning}</Text>
          <Button
            compact
            label={d.shareConfirm}
            busy={sharing === 'busy'}
            onPress={() => void share()}
          />
          <Button compact label={d.cancel} variant="tonal" onPress={() => setSharing(null)} />
        </View>
      ) : null}
      {notice ? <Text style={styles.text}>{notice}</Text> : null}
      <FileContent
        key={file.id}
        fileId={file.id}
        title={doc.title}
        onSwipe={go}
        onPages={setPdfPages}
      />
      {files.length > 1 ? (
        <View style={styles.bar}>
          <IconButton
            icon="chevron-left"
            label={d.previous}
            color={index > 0 ? '#FFFFFF' : '#5F6368'}
            onPress={() => go(-1)}
          />
          <Text style={styles.text}>{d.position(index + 1, files.length)}</Text>
          <IconButton
            icon="chevron-right"
            label={d.next}
            color={index < files.length - 1 ? '#FFFFFF' : '#5F6368'}
            onPress={() => go(1)}
          />
        </View>
      ) : null}
    </FullScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, textAlign: 'left' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: font.label,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  share: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: '#3C4043',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    padding: 6,
  },
});
