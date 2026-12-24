/**
 * Gate di sblocco (docs/09-architettura.md §8.2): finché l'app non è sbloccata non monta
 * nessuna schermata con dati. Gestisce blocco per inattività e dopo il background.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';

import { clearDocumentTempFiles, maintainDocuments } from '../../application/documentActions';
import { purgeEndedExternal, scheduleExternalPurge } from '../../application/externalAppointments';
import { externalStore, runCommand } from '../../application/runtime';
import { session, webDevPreview, type SessionState } from '../../application/session';
import { it } from '../../i18n/it';
import { Body, Button, Screen, Title } from '../../ui/components';
import { colors } from '../../ui/theme';
import { SetupScreen } from './SetupScreen';
import { UnlockScreen } from './UnlockScreen';
import { useSession } from './useSession';

const selectStatus = (s: SessionState) => s.status;

/** Pulizia degli appuntamenti esterni terminati (solo la loro tabella). */
function purgeExternal() {
  try {
    // Aggiorna sempre il calendario dopo la pulizia. Nessun log: la nota non deve finirci.
    runCommand(['external_appointment'], (ctx) => purgeEndedExternal(ctx, externalStore()));
  } catch {
    // App bloccata nel frattempo: si riprova al prossimo sblocco.
  }
}
const selectError = (s: SessionState) => s.errorMessage;

function WebPreviewBanner() {
  if (!webDevPreview) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.bannerText}>{it.webPreview.banner}</Text>
    </View>
  );
}

export function SessionGate({ children }: { children: ReactNode }) {
  return (
    <View style={styles.fill}>
      <WebPreviewBanner />
      <GateContent>{children}</GateContent>
    </View>
  );
}

function GateContent({ children }: { children: ReactNode }) {
  const status = useSession(selectStatus);
  const errorMessage = useSession(selectError);
  const backgroundSince = useRef<number | null>(null);

  useEffect(() => {
    void session.start();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const since = backgroundSince.current;
        backgroundSince.current = null;
        if (since !== null && Date.now() - since > session.backgroundGraceMs()) session.lock();
        else session.touch();
      } else {
        backgroundSince.current ??= Date.now();
      }
    });
    const timer = setInterval(() => session.checkInactivity(), 15_000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, []);

  // Nessuna copia in chiaro dei documenti sopravvive al blocco o a una chiusura improvvisa.
  useEffect(() => {
    if (status === 'unlocked') void maintainDocuments();
    else if (status === 'locked') clearDocumentTempFiles();
  }, [status]);

  // Appuntamenti esterni terminati: si eliminano all'apertura del database e poi periodicamente.
  useEffect(() => {
    if (status !== 'unlocked') return;
    return scheduleExternalPurge(purgeExternal);
  }, [status]);

  switch (status) {
    case 'starting':
      return (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      );
    case 'needs_setup':
      return <SetupScreen />;
    case 'locked':
      return <UnlockScreen />;
    case 'error':
      return (
        <Screen>
          <Title>{it.error.title}</Title>
          <Body muted>{errorMessage}</Body>
          <Button label={it.error.retry} onPress={() => void session.start()} />
        </Screen>
      );
    case 'unlocked':
      return (
        <View
          style={styles.fill}
          // Ogni tocco azzera il timer di inattività senza intercettare il gesto.
          onStartShouldSetResponderCapture={() => {
            session.touch();
            return false;
          }}
        >
          {children}
        </View>
      );
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  banner: { backgroundColor: '#FEF7E0', paddingVertical: 6, paddingHorizontal: 16 },
  bannerText: { color: '#8A4B00', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
