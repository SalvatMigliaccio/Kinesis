/** Scelta del paziente con i recenti in cima e la creazione al volo (RF-CAL-05, RF-PAZ-05). */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { createPatient } from '../../application/patients';
import { runCommand } from '../../application/runtime';
import { listPatients, listRecentPatients } from '../../data/repositories/patients';
import { displayName, formatPhone, initials } from '../../domain/patients';
import { it } from '../../i18n/it';
import { Avatar, Body, Button, ErrorText, Field, Row } from '../../ui/components';
import { colors, fontFamily, font, MIN_TOUCH, radius, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';

export function PatientPicker({ onPick }: { onPick: (patientId: string) => void }) {
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState<{ firstName: string; lastName: string; phone: string } | null>(
    null,
  );
  const [quickError, setQuickError] = useState<string>();
  const a = it.appointment;

  const results = useDbQuery(
    ['patient'],
    (db) => (query.trim() ? listPatients(db, { query, limit: 8 }) : listRecentPatients(db, 6)),
    [query],
  );

  function openQuick() {
    // "Rossi Mario" → cognome e nome; con una sola parola, è il cognome.
    const [last = '', ...rest] = query.trim().split(/\s+/);
    setQuick({ lastName: last, firstName: rest.join(' '), phone: '' });
    setQuickError(undefined);
  }

  function saveQuick() {
    if (!quick) return;
    const r = runCommand(['patient'], (ctx) => createPatient(ctx, quick));
    if (r.ok) onPick(r.id);
    else if (r.reason === 'duplicates') setQuickError(a.quickDuplicate);
    else if (r.reason === 'invalid') {
      const code = Object.values(r.validation.errors)[0];
      setQuickError(code ? it.patients.errors[code] : undefined);
    }
  }

  if (quick) {
    return (
      <View style={styles.box}>
        <Field
          label={a.quickLastName}
          value={quick.lastName}
          onChangeText={(lastName) => setQuick({ ...quick, lastName })}
          autoFocus
        />
        <Field
          label={a.quickFirstName}
          value={quick.firstName}
          onChangeText={(firstName) => setQuick({ ...quick, firstName })}
        />
        <Field
          label={a.quickPhone}
          value={quick.phone}
          onChangeText={(phone) => setQuick({ ...quick, phone })}
          keyboardType="phone-pad"
        />
        {quickError ? <ErrorText>{quickError}</ErrorText> : null}
        <Row>
          <Button label={a.quickSave} onPress={saveQuick} />
          <Button label={a.cancel} variant="text" onPress={() => setQuick(null)} />
        </Row>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <Field
        label={a.searchPatient}
        value={query}
        onChangeText={setQuery}
        placeholder="es. Rossi"
        autoFocus
      />
      {!query.trim() && results.length ? (
        <Body small muted>
          {a.recent}
        </Body>
      ) : null}
      {query.trim() && results.length === 0 ? (
        <Body small muted>
          {a.noMatch}
        </Body>
      ) : null}
      {results.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => onPick(p.id)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Avatar text={initials(p)} />
          <View style={styles.flex}>
            <Text style={styles.name}>{displayName(p)}</Text>
            {p.phoneE164 ? (
              <Body small muted>
                {formatPhone(p.phoneE164)}
              </Body>
            ) : null}
          </View>
        </Pressable>
      ))}
      <Button label={a.quickCreate(query.trim())} variant="tonal" onPress={openQuick} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.primaryContainer },
  flex: { flex: 1 },
  name: { fontFamily: fontFamily.medium, fontSize: font.body, color: colors.text },
});
