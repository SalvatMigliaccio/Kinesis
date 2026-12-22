/**
 * Finestra a schermo intero per fotocamera, ritaglio e visualizzatore. Il Modal di React Native
 * eredita dall'app il blocco degli screenshot (FLAG_SECURE).
 */
import type { ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { it } from '../../i18n/it';
import { IconButton } from '../../ui/components';
import { font, fontFamily } from '../../ui/theme';

export function FullScreen({
  title,
  subtitle,
  onClose,
  actions,
  children,
}: {
  title: string;
  subtitle?: string | undefined;
  onClose: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.root}>
            <View style={styles.header}>
              <IconButton
                icon="close"
                label={it.documents.close}
                color="#FFFFFF"
                onPress={onClose}
              />
              <View style={styles.titles}>
                <Text style={styles.title} numberOfLines={1}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              {actions}
            </View>
            {children}
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#202124' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  titles: { flex: 1, minWidth: 0 },
  title: { fontFamily: fontFamily.semibold, fontSize: font.body, color: '#FFFFFF' },
  subtitle: { fontFamily: fontFamily.regular, fontSize: font.small, color: '#BDC1C6' },
});
