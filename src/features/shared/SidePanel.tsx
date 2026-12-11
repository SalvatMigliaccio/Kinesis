import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { it } from '../../i18n/it';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { useLayout } from './useLayout';

/**
 * Pannello sopra la schermata: laterale a destra sul tablet, a tutto schermo sul telefono.
 * Il calendario resta visibile a sinistra sul tablet (mockup "Dettaglio appuntamento").
 */
export function SidePanel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { wide } = useLayout();
  return (
    <View style={[styles.overlay, wide ? styles.overlayWide : null]} pointerEvents="box-none">
      <View style={[styles.panel, wide ? styles.panelWide : styles.panelFull]}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={it.calendar.close}
            style={styles.close}
          >
            <MaterialIcons name="close" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20 },
  overlayWide: { alignItems: 'flex-end' },
  panel: { backgroundColor: colors.surface },
  panelWide: {
    width: 420,
    maxWidth: '100%',
    height: '100%',
    borderTopLeftRadius: radius.card,
    borderBottomLeftRadius: radius.card,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: -4, height: 0 },
    elevation: 8,
  },
  panelFull: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  title: { flex: 1, fontFamily: fontFamily.semibold, fontSize: font.heading, color: colors.text },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  body: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
});
