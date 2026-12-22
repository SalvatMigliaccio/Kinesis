/** Miniatura decifrata in memoria quando compare; icona per i PDF e per i file danneggiati. */
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { readFile } from '../../application/documentActions';
import type { DocumentFileView } from '../../data/repositories/documents';
import { colors } from '../../ui/theme';

export function DocumentThumb({ file }: { file: DocumentFileView | undefined }) {
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const id = file?.hasThumb ? file.id : null;
  useEffect(() => {
    if (!id) return;
    let alive = true;
    readFile(id, 'thumb').then(
      (f) => alive && setUri(`data:${f.mimeType};base64,${f.base64}`),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <View style={styles.box}>
      {uri ? (
        // Nessuna copia nella cache dell'app: la miniatura resta cifrata su disco (CA4).
        <Image source={{ uri }} cachePolicy="none" contentFit="cover" style={styles.image} />
      ) : (
        <MaterialIcons
          name={failed ? 'broken-image' : file?.hasThumb ? 'image' : 'picture-as-pdf'}
          size={40}
          color={failed ? colors.danger : colors.primary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  image: { width: '100%', height: '100%' },
});
