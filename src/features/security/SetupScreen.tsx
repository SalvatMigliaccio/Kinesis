import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { session } from '../../application/session';
import type { AccessCodeKind } from '../../domain/security';
import { it } from '../../i18n/it';
import { AppLogo } from '../shared/AppLogo';
import { Body, Button, ErrorText, Field, Title } from '../../ui/components';
import { colors, spacing } from '../../ui/theme';

export function SetupScreen() {
  const [kind, setKind] = useState<AccessCodeKind>('password');
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (code !== confirm) {
      setError(it.setup.mismatch);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const problem = await session.setup(kind, code);
      if (problem) setError(it.codeProblems[problem]);
    } catch (e) {
      // Mai un pulsante in attesa per sempre: l'errore si mostra (es. archivio sicuro, memoria).
      setError(it.setup.failed(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }

  const numeric = kind === 'pin';
  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.logoRow}>
          <AppLogo size={72} />
        </View>
        <Title>{it.setup.title}</Title>
        <Body muted>{it.setup.intro}</Body>
        <Body>{it.setup.chooseKind}</Body>
        <View style={styles.row}>
          <Button
            label={it.setup.password}
            variant={kind === 'password' ? 'primary' : 'secondary'}
            onPress={() => setKind('password')}
          />
          <Button
            label={it.setup.pin}
            variant={kind === 'pin' ? 'primary' : 'secondary'}
            onPress={() => setKind('pin')}
          />
        </View>
        <Field
          label={it.setup.code}
          value={code}
          onChangeText={setCode}
          secureTextEntry
          autoCapitalize="none"
          keyboardType={numeric ? 'number-pad' : 'default'}
        />
        <Field
          label={it.setup.confirm}
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoCapitalize="none"
          keyboardType={numeric ? 'number-pad' : 'default'}
        />
        {error && <ErrorText>{error}</ErrorText>}
        <Button label={it.setup.save} onPress={submit} busy={busy} disabled={!code || !confirm} />
        {busy ? <Body muted>{it.setup.working}</Body> : null}
        <Body muted>{it.setup.biometricsNote}</Body>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  logoRow: { alignItems: 'center', marginBottom: 8 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  card: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
