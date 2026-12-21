import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { session, type SessionState } from '../../application/session';
import { it } from '../../i18n/it';
import { AppLogo } from '../shared/AppLogo';
import { Body, Button, ErrorText, Field, Title } from '../../ui/components';
import { colors, spacing } from '../../ui/theme';
import { useSession } from './useSession';

const selectCodeKind = (s: SessionState) => s.codeKind;
const selectBiometrics = (s: SessionState) => s.biometricsAvailable;

export function UnlockScreen() {
  const codeKind = useSession(selectCodeKind);
  const biometricsAvailable = useSession(selectBiometrics);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Se la biometria fallisce o viene annullata resta disponibile il codice: nessun messaggio.
  const tryBiometrics = useCallback(() => {
    void session.unlockWithBiometrics(it.lock.biometricsPrompt);
  }, []);

  // Propone subito la biometria all'apertura della schermata di sblocco (RF-ACC-01 CA4).
  useEffect(() => {
    if (biometricsAvailable) tryBiometrics();
  }, [biometricsAvailable, tryBiometrics]);

  async function submit() {
    setBusy(true);
    setError(null);
    let result: Awaited<ReturnType<typeof session.unlockWithCode>>;
    try {
      result = await session.unlockWithCode(code);
    } catch (e) {
      setError(it.lock.failed(e instanceof Error ? e.message : String(e)));
      return;
    } finally {
      setBusy(false);
    }
    if (result.ok) return;
    setCode('');
    if (
      result.reason === 'blocked' ||
      (result.reason === 'wrong_code' && result.remainingBlockMs > 0)
    ) {
      setError(it.lock.blockedFor(Math.ceil(result.remainingBlockMs / 1000)));
    } else {
      setError(it.lock.wrongCode);
    }
  }

  const numeric = codeKind === 'pin';
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.logoRow}>
          <AppLogo size={72} />
        </View>
        <Title>{it.lock.title}</Title>
        <Field
          label={numeric ? it.lock.enterPin : it.lock.enterPassword}
          value={code}
          onChangeText={setCode}
          secureTextEntry
          autoFocus={!biometricsAvailable}
          autoCapitalize="none"
          keyboardType={numeric ? 'number-pad' : 'default'}
          onSubmitEditing={submit}
        />
        {error && <ErrorText>{error}</ErrorText>}
        <Button label={it.lock.unlock} onPress={submit} busy={busy} disabled={!code} />
        {busy ? <Body muted>{it.lock.working}</Body> : null}
        {biometricsAvailable && (
          <Button label={it.lock.useBiometrics} variant="secondary" onPress={tryBiometrics} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  logoRow: { alignItems: 'center', marginBottom: 8 },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  card: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: spacing.md },
});
