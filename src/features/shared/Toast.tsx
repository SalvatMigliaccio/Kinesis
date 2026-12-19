import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { it } from '../../i18n/it';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';

export interface ToastMessage {
  text: string;
  /** Azione "Annulla" disponibile per la durata dell'avviso (RF-CAL-09 CA4, RF-CAL-15 CA1). */
  onUndo?: () => void;
  /** Seconda azione facoltativa, es. "Modifica" dopo "Segna pagato" (RF-PAG-01 CA1). */
  action?: { label: string; onPress: () => void };
}

/** Avviso in basso che sparisce da solo dopo ~5 secondi. */
export function useToast(durationMs = 5000) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: ToastMessage) => {
      if (timer.current) clearTimeout(timer.current);
      setToast(message);
      timer.current = setTimeout(() => setToast(null), durationMs);
    },
    [durationMs],
  );
  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return { toast, show, hide };
}

export function Toast({ toast, onHide }: { toast: ToastMessage | null; onHide: () => void }) {
  if (!toast) return null;
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
        <Text style={styles.text}>{toast.text}</Text>
        {toast.action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              toast.action?.onPress();
              onHide();
            }}
            style={styles.action}
          >
            <Text style={styles.actionText}>{toast.action.label}</Text>
          </Pressable>
        ) : null}
        {toast.onUndo ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              toast.onUndo?.();
              onHide();
            }}
            style={styles.action}
          >
            <Text style={styles.actionText}>{it.calendar.undo}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.lg,
    alignItems: 'center',
    zIndex: 30,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    maxWidth: 560,
    marginHorizontal: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: '#303134',
  },
  text: { flexShrink: 1, color: '#FFFFFF', fontFamily: fontFamily.regular, fontSize: font.body },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md },
  actionText: { color: colors.primarySoft, fontFamily: fontFamily.semibold, fontSize: font.body },
});
