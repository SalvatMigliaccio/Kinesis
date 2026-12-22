/** Rotazione e ritaglio di una pagina o foto (RF-DOC-02 CA2): quattro angoli da trascinare. */
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { editPage, type DraftPage, type PageEdit } from '../../application/documentImages';
import { it } from '../../i18n/it';
import { Button, ErrorText, IconButton } from '../../ui/components';
import { colors } from '../../ui/theme';
import { FullScreen } from './FullScreen';

const e = it.documents.editor;
const HANDLE = 48;
/** Il ritaglio tiene almeno un decimo dell'immagine per lato. */
const MIN = 0.1;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const FULL: Box = { left: 0, top: 0, right: 1, bottom: 1 };
const CORNERS = [
  { x: 'left', y: 'top' },
  { x: 'right', y: 'top' },
  { x: 'left', y: 'bottom' },
  { x: 'right', y: 'bottom' },
] as const;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Sposta un angolo, senza superare quello opposto né i bordi. */
function moveCorner(start: Box, corner: (typeof CORNERS)[number], dx: number, dy: number): Box {
  return {
    ...start,
    [corner.x]:
      corner.x === 'left'
        ? clamp(start.left + dx, 0, start.right - MIN)
        : clamp(start.right + dx, start.left + MIN, 1),
    [corner.y]:
      corner.y === 'top'
        ? clamp(start.top + dy, 0, start.bottom - MIN)
        : clamp(start.bottom + dy, start.top + MIN, 1),
  };
}

function Corner({
  index,
  box,
  width,
  height,
  onChange,
}: {
  index: number;
  box: Box;
  width: number;
  height: number;
  onChange: (box: Box) => void;
}) {
  const corner = CORNERS[index]!;
  // Riquadro all'inizio del trascinamento: il gesto riferisce lo spostamento totale da lì.
  const [start, setStart] = useState<Box | null>(null);
  const from = start ?? box;
  const pan = Gesture.Pan()
    .runOnJS(true)
    .onBegin(() => setStart(box))
    .onUpdate((g) =>
      onChange(moveCorner(from, corner, g.translationX / width, g.translationY / height)),
    )
    .onFinalize(() => setStart(null));
  return (
    <GestureDetector gesture={pan}>
      <View
        accessibilityLabel={e.corner(index + 1)}
        style={[
          styles.handle,
          {
            left: box[corner.x] * width - HANDLE / 2,
            top: box[corner.y] * height - HANDLE / 2,
          },
        ]}
      >
        <View style={styles.dot} />
      </View>
    </GestureDetector>
  );
}

export function PageEditor({
  page: initial,
  onDone,
  onClose,
}: {
  page: DraftPage;
  onDone: (page: DraftPage) => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState(initial);
  const [box, setBox] = useState<Box>(FULL);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Spazio realmente occupato dall'immagine, per far coincidere riquadro e pixel.
  const size = useMemo(() => {
    const scale = Math.min(area.width / page.width, area.height / page.height) || 0;
    return { width: page.width * scale, height: page.height * scale };
  }, [area, page.width, page.height]);
  const cropped = box !== FULL;

  async function apply(edit: PageEdit, done = false) {
    setBusy(true);
    setFailed(false);
    try {
      const next = await editPage(page, edit);
      if (done) return onDone(next);
      setPage(next);
      setBox(FULL);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FullScreen
      title={e.title}
      subtitle={e.crop}
      onClose={onClose}
      actions={
        <Button
          compact
          label={e.apply}
          busy={busy}
          onPress={() => (cropped ? void apply({ kind: 'crop', box }, true) : onDone(page))}
        />
      }
    >
      <View
        style={styles.area}
        onLayout={(ev) =>
          setArea({
            width: Math.max(1, ev.nativeEvent.layout.width - HANDLE),
            height: Math.max(1, ev.nativeEvent.layout.height - HANDLE),
          })
        }
      >
        {size.width > 0 ? (
          <View style={size}>
            <Image
              source={{ uri: page.uri! }}
              cachePolicy="none"
              contentFit="fill"
              style={styles.image}
            />
            {/* Le quattro fasce scure coprono la parte che verrà tolta. */}
            <View
              pointerEvents="none"
              style={[styles.shade, { left: 0, right: 0, top: 0, height: box.top * size.height }]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                { left: 0, right: 0, bottom: 0, height: (1 - box.bottom) * size.height },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                {
                  left: 0,
                  width: box.left * size.width,
                  top: box.top * size.height,
                  height: (box.bottom - box.top) * size.height,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                {
                  right: 0,
                  width: (1 - box.right) * size.width,
                  top: box.top * size.height,
                  height: (box.bottom - box.top) * size.height,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.frame,
                {
                  left: box.left * size.width,
                  top: box.top * size.height,
                  width: (box.right - box.left) * size.width,
                  height: (box.bottom - box.top) * size.height,
                },
              ]}
            />
            {CORNERS.map((_, i) => (
              <Corner key={i} index={i} box={box} {...size} onChange={setBox} />
            ))}
          </View>
        ) : null}
        {busy ? <ActivityIndicator color="#FFFFFF" style={styles.busy} /> : null}
      </View>
      {failed ? <ErrorText>{it.documents.errors.generic}</ErrorText> : null}
      <View style={styles.bar}>
        <IconButton
          icon="rotate-left"
          label={e.left}
          color="#FFFFFF"
          onPress={() => void apply({ kind: 'rotate', degrees: -90 })}
        />
        <IconButton
          icon="rotate-right"
          label={e.right}
          color="#FFFFFF"
          onPress={() => void apply({ kind: 'rotate', degrees: 90 })}
        />
      </View>
    </FullScreen>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  shade: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.6)' },
  frame: { position: 'absolute', borderWidth: 2, borderColor: '#FFFFFF' },
  handle: {
    position: 'absolute',
    width: HANDLE,
    height: HANDLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  busy: { position: 'absolute' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    padding: 12,
  },
});
