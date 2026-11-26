import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import {
  benchmarkAead,
  benchmarkKdf,
  benchmarkSearch,
  benchmarkWeekQuery,
  databaseInfo,
  KDF_CANDIDATES,
  seedSyntheticData,
} from '../../application/diagnostics';
import { Body, Button, Title } from '../../ui/components';
import { spacing } from '../../ui/theme';

/** Schermata temporanea per gli spike A e C (docs/09-architettura.md §16). */
export function DiagnosticsScreen() {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const run = (label: string, fn: () => Promise<string>) => async () => {
    setBusy(true);
    try {
      const line = await fn();
      setLog((l) => [`${label}: ${line}`, ...l]);
    } catch (error) {
      setLog((l) => [`${label}: ERRORE ${String(error)}`, ...l]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Title>Spike A — database cifrato</Title>
      <Button
        label="Info database"
        busy={busy}
        onPress={run('Info', async () => JSON.stringify(databaseInfo()))}
      />
      <Button
        label="Crea dataset di 5 anni (2.000 pazienti, 12.000 sedute)"
        busy={busy}
        onPress={run('Seed', async () => {
          const r = await seedSyntheticData();
          return `${r.ms} ms → ${JSON.stringify(r.value)}`;
        })}
      />
      <Button
        label="Query di una settimana"
        busy={busy}
        onPress={run('Settimana', async () => {
          const r = await benchmarkWeekQuery();
          return `${r.value} appuntamenti in ${r.ms} ms (obiettivo < 300 ms)`;
        })}
      />
      <Button
        label="Ricerca paziente"
        busy={busy}
        onPress={run('Ricerca', async () => {
          const r = await benchmarkSearch();
          return `${r.value} risultati in ${r.ms} ms (obiettivo < 100 ms)`;
        })}
      />

      <Title>Spike C — crittografia</Title>
      {KDF_CANDIDATES.map((candidate) => (
        <Button
          key={candidate.label}
          label={`KDF ${candidate.label}`}
          variant="secondary"
          busy={busy}
          onPress={run(candidate.label, async () => {
            const r = await benchmarkKdf(candidate.params);
            return `${r.ms} ms (obiettivo ≈ 1.000 ms)`;
          })}
        />
      ))}
      <Button
        label="AES-256-GCM su 5 MB"
        variant="secondary"
        busy={busy}
        onPress={run('AES-GCM', async () => JSON.stringify(await benchmarkAead()))}
      />

      <Title>Risultati</Title>
      {log.length === 0 ? (
        <Body muted>Nessuna misura ancora.</Body>
      ) : (
        log.map((line, i) => <Body key={i}>{line}</Body>)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
});
