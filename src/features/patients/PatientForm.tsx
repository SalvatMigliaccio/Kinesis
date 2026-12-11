import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { createPatient, updatePatient, type SaveResult } from '../../application/patients';
import { runCommand } from '../../application/runtime';
import type { PatientRow } from '../../data/repositories/patients';
import {
  displayName,
  formatPhone,
  validatePatient,
  type PatientInput,
} from '../../domain/patients';
import { formatItalianDate, parseItalianDate } from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Card, Field, Heading, Row } from '../../ui/components';
import { colors, radius, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';

type FormState = Required<{ [K in keyof PatientInput]: string }>;

function fromRow(p: PatientRow | undefined): FormState {
  return {
    firstName: p?.firstName ?? '',
    lastName: p?.lastName ?? '',
    phone: formatPhone(p?.phoneE164),
    email: p?.email ?? '',
    taxCode: p?.taxCode ?? '',
    birthOn: formatItalianDate(p?.birthOn),
    address: p?.address ?? '',
    prescribingDoctor: p?.prescribingDoctor ?? '',
    privacyConsentOn: formatItalianDate(p?.privacyConsentOn),
    adminNotes: p?.adminNotes ?? '',
  };
}

interface Props {
  patient?: PatientRow;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}

/** Modulo dei dati anagrafici (RF-PAZ-01, RF-PAZ-02, RF-PAZ-06, RF-PAZ-07). */
export function PatientForm({ patient, onSaved, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(() => fromRow(patient));
  const [result, setResult] = useState<SaveResult | null>(null);
  const [saved, setSaved] = useState(false);

  const set = (key: keyof FormState) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  };

  function save(confirmDuplicates = false) {
    // Le date si scrivono gg/mm/aaaa e si salvano AAAA-MM-GG; una data non valida resta com'è e
    // viene segnalata dalla validazione del dominio.
    const toIso = (s: string) => {
      const iso = parseItalianDate(s);
      return iso === undefined ? s : (iso ?? '');
    };
    const input = {
      ...form,
      birthOn: toIso(form.birthOn),
      privacyConsentOn: toIso(form.privacyConsentOn),
    };
    const r = runCommand(['patient'], (ctx) =>
      patient
        ? updatePatient(ctx, patient.id, input, { confirmDuplicates })
        : createPatient(ctx, input, { confirmDuplicates }),
    );
    setResult(r);
    if (r.ok) {
      setSaved(true);
      onSaved(r.id);
    }
  }

  const validation = result && 'validation' in result ? result.validation : undefined;
  const error = (k: keyof PatientInput) => {
    const code = validation?.errors[k];
    return code ? it.patients.errors[code] : undefined;
  };
  // Gli avvisi (codice fiscale, email) si calcolano mentre si scrive e restano visibili anche dopo il salvataggio.
  const liveWarnings = validatePatient(form).warnings;
  const warning = (k: keyof PatientInput) => {
    const code = liveWarnings[k];
    return code ? it.patients.warnings[code] : undefined;
  };
  const f = it.patients.fields;

  return (
    <View style={styles.form}>
      <View style={styles.grid}>
        <View style={styles.cell}>
          <Field
            label={f.firstName}
            value={form.firstName}
            onChangeText={set('firstName')}
            error={error('firstName')}
            autoComplete="off"
          />
        </View>
        <View style={styles.cell}>
          <Field
            label={f.lastName}
            value={form.lastName}
            onChangeText={set('lastName')}
            error={error('lastName')}
            autoComplete="off"
          />
        </View>
        <View style={styles.cell}>
          <Field
            label={f.phone}
            value={form.phone}
            onChangeText={set('phone')}
            error={error('phone')}
            keyboardType="phone-pad"
            placeholder="+39 333 000 1234"
          />
        </View>
        <View style={styles.cell}>
          <Field
            label={f.email}
            value={form.email}
            onChangeText={set('email')}
            warning={warning('email')}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        <View style={styles.cell}>
          <Field
            label={f.taxCode}
            value={form.taxCode}
            onChangeText={set('taxCode')}
            warning={warning('taxCode')}
            autoCapitalize="characters"
          />
        </View>
        <View style={styles.cell}>
          <DateField
            label={f.birthOn}
            value={form.birthOn}
            onChange={set('birthOn')}
            error={error('birthOn')}
          />
        </View>
        <View style={styles.cell}>
          <Field label={f.address} value={form.address} onChangeText={set('address')} />
        </View>
        <View style={styles.cell}>
          <Field
            label={f.prescribingDoctor}
            value={form.prescribingDoctor}
            onChangeText={set('prescribingDoctor')}
          />
        </View>
        <View style={styles.cell}>
          <DateField
            label={f.privacyConsentOn}
            value={form.privacyConsentOn}
            onChange={set('privacyConsentOn')}
            error={error('privacyConsentOn')}
          />
        </View>
      </View>
      <Field
        label={f.adminNotes}
        value={form.adminNotes}
        onChangeText={set('adminNotes')}
        error={error('adminNotes')}
        hint={it.patients.notesHint}
        multiline
      />

      {result && !result.ok && result.reason === 'duplicates' ? (
        <Card style={styles.duplicates}>
          <Heading>{it.patients.duplicateTitle}</Heading>
          <Body>{it.patients.duplicateBody}</Body>
          {result.duplicates.map((d) => (
            <Body key={d.id}>
              • {displayName(d)} {d.phoneE164 ? `· ${formatPhone(d.phoneE164)}` : ''}{' '}
              {d.taxCode ? `· ${d.taxCode}` : ''}
            </Body>
          ))}
          <Row>
            <Button label={it.patients.saveAnyway} onPress={() => save(true)} />
            <Button label={it.patients.cancel} variant="text" onPress={() => setResult(null)} />
          </Row>
        </Card>
      ) : null}

      <Row>
        <Button label={it.patients.save} onPress={() => save(false)} />
        {onCancel ? <Button label={it.patients.cancel} variant="text" onPress={onCancel} /> : null}
        {saved ? <Body muted>{it.patients.saved}</Body> : null}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.sm },
  cell: { flexBasis: 280, flexGrow: 1, paddingHorizontal: spacing.sm, paddingBottom: spacing.md },
  duplicates: { backgroundColor: colors.status.toCollect.bg, borderRadius: radius.md },
});
