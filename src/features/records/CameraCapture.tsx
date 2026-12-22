/**
 * Fotocamera dentro l'app (RF-DOC-02): più foto di seguito, mai salvate nella galleria. Il file
 * temporaneo dello scatto si cancella appena letto.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { pageFromCamera, type DraftPage } from '../../application/documentImages';
import { it } from '../../i18n/it';
import { Button, IconButton } from '../../ui/components';
import { fontFamily, font } from '../../ui/theme';
import { FullScreen } from './FullScreen';

const c = it.documents.camera;

export function CameraCapture({
  onDone,
  onClose,
}: {
  onDone: (pages: DraftPage[]) => void;
  onClose: () => void;
}) {
  const [permission, request] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pages, setPages] = useState<DraftPage[]>([]);

  async function shoot() {
    if (!camera.current || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.9, exif: false });
      const page = await pageFromCamera(photo.uri);
      setPages((ps) => [...ps, page]);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const last = pages.at(-1);
  return (
    <FullScreen
      title={it.documents.takePhoto}
      subtitle={c.private}
      onClose={onClose}
      actions={
        permission?.granted ? (
          <IconButton
            icon={torch ? 'flash-on' : 'flash-off'}
            label={c.torch}
            color="#FFFFFF"
            onPress={() => setTorch((v) => !v)}
          />
        ) : undefined
      }
    >
      {!permission ? (
        <View style={styles.center}>
          <ActivityIndicator color="#FFFFFF" />
        </View>
      ) : !permission.granted ? (
        <View style={styles.center}>
          <Text style={styles.text}>{c.permission}</Text>
          <Button
            label={permission.canAskAgain ? c.allow : c.settings}
            onPress={() => (permission.canAskAgain ? void request() : void Linking.openSettings())}
          />
        </View>
      ) : (
        <>
          <CameraView
            ref={camera}
            style={styles.camera}
            facing="back"
            enableTorch={torch}
            onCameraReady={() => setReady(true)}
          />
          {failed ? <Text style={styles.text}>{c.failed}</Text> : null}
          <View style={styles.bar}>
            <View style={styles.side}>
              {last?.thumbUri ? (
                <Image source={{ uri: last.thumbUri }} cachePolicy="none" style={styles.last} />
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={c.shoot}
              accessibilityState={{ disabled: !ready || busy }}
              disabled={!ready || busy}
              onPress={() => void shoot()}
              style={[styles.shutter, (!ready || busy) && styles.dim]}
            >
              {busy ? <ActivityIndicator color="#202124" /> : <View style={styles.shutterInner} />}
            </Pressable>
            <View style={[styles.side, styles.right]}>
              {pages.length ? (
                <Button compact label={c.done(pages.length)} onPress={() => onDone(pages)} />
              ) : null}
            </View>
          </View>
        </>
      )}
    </FullScreen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: font.body,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  camera: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  side: { flex: 1 },
  right: { alignItems: 'flex-end' },
  last: { width: 56, height: 56, borderRadius: 8 },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#202124',
  },
  dim: { opacity: 0.6 },
});
