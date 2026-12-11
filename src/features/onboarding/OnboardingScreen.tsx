/**
 * Primo avvio guidato, dopo la scelta del codice (RF-ACC-01, RF-IMP-04 CA0, RF-IMP-09, RF-IMP-10):
 * profilo → tipo di studio e termine → prezzi delle prestazioni proposte.
 */
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { appContext, runCommand } from '../../application/runtime';
import {
  completeOnboarding,
  getPersonTerm,
  getProfile,
  savePersonTerm,
  saveProfile,
} from '../../application/settings';
import {
  applyPracticeTemplate,
  getPracticeType,
  removeTreatment,
  updateTreatment,
} from '../../application/treatments';
import { listTreatments, type TreatmentRow } from '../../data/repositories/treatments';
import type { PersonTerm, Profile } from '../../data/repositories/settings';
import { formatEuro, parseEuro } from '../../domain/money';
import { PRACTICE_LABEL, TREATMENT_KIND_LABEL, type PracticeType } from '../../domain/treatments';
import { it, personTermLabels } from '../../i18n/it';
import {
  Body,
  Button,
  Card,
  Chip,
  ErrorText,
  Field,
  Heading,
  Row,
  SwitchRow,
  Title,
} from '../../ui/components';
import { colors, fontFamily, spacing } from '../../ui/theme';
import { ProfileFields } from './ProfileFields';

const TOTAL = 3;

function priceText(t: TreatmentRow): string {
  return t.priceCents === 0 && !t.isActive ? '' : formatEuro(t.priceCents).replace(/ €$/, '');
}

export function OnboardingScreen() {
  const ctx = appContext();
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState<Profile>(() => getProfile(ctx));
  const [nameError, setNameError] = useState<string>();
  const [practice, setPractice] = useState<PracticeType | null>(() => getPracticeType(ctx));
  const [term, setTerm] = useState<PersonTerm>(() => getPersonTerm(ctx));
  const [services, setServices] = useState<
    { row: TreatmentRow; price: string; include: boolean }[]
  >([]);
  const [servicesError, setServicesError] = useState(false);

  function nextFromProfile() {
    const r = runCommand(['setting'], (c) => saveProfile(c, profile));
    if (!r.ok) {
      setNameError(it.profile.errors[r.errors[0]!]);
      return;
    }
    setStep(2);
  }

  function nextFromPractice() {
    runCommand(['setting', 'treatment_type'], (c) => {
      savePersonTerm(c, term);
      if (practice) applyPracticeTemplate(c, practice);
    });
    const rows = listTreatments(appContext().db);
    setServices(rows.map((row) => ({ row, price: priceText(row), include: true })));
    setStep(3);
  }

  function finish() {
    const chosen = services.filter((s) => s.include);
    if (chosen.some((s) => parseEuro(s.price) === null)) {
      setServicesError(true);
      return;
    }
    runCommand(['treatment_type', 'setting'], (c) => {
      for (const s of services) {
        if (!s.include) {
          removeTreatment(c, s.row.id);
          continue;
        }
        updateTreatment(c, s.row.id, {
          name: s.row.name,
          kind: s.row.kind,
          priceCents: parseEuro(s.price),
          durationMin: s.row.usualDurationMin,
          color: s.row.color,
          planEligible: s.row.planEligible,
        });
      }
      completeOnboarding(c);
    });
  }

  const o = it.onboarding;
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <Text style={styles.step}>{o.step(step, TOTAL)}</Text>

        {step === 1 ? (
          <Card>
            <Title>{o.profileTitle}</Title>
            <Body muted>{o.profileIntro}</Body>
            <ProfileFields value={profile} onChange={setProfile} nameError={nameError} />
            <Row>
              <Button label={o.next} onPress={nextFromProfile} />
            </Row>
          </Card>
        ) : null}

        {step === 2 ? (
          <Card>
            <Title>{o.practiceTitle}</Title>
            <Body muted>{o.practiceIntro}</Body>
            <Row wrap>
              {(Object.keys(PRACTICE_LABEL) as PracticeType[]).map((p) => (
                <Chip
                  key={p}
                  label={PRACTICE_LABEL[p]}
                  selected={practice === p}
                  onPress={() => setPractice(p)}
                />
              ))}
            </Row>
            <Heading>{it.profile.term}</Heading>
            <Row wrap>
              {(Object.keys(personTermLabels) as PersonTerm[]).map((k) => (
                <Chip
                  key={k}
                  label={personTermLabels[k].option}
                  selected={term === k}
                  onPress={() => setTerm(k)}
                />
              ))}
            </Row>
            <Row>
              <Button label={o.back} variant="text" onPress={() => setStep(1)} />
              <Button label={o.next} onPress={nextFromPractice} />
            </Row>
          </Card>
        ) : null}

        {step === 3 ? (
          <Card>
            <Title>{o.servicesTitle}</Title>
            <Body muted>{services.length ? o.servicesIntro : o.skipServices}</Body>
            {services.map((s, i) => (
              <View key={s.row.id} style={styles.service}>
                <View style={styles.flex}>
                  <Text style={styles.serviceName}>{s.row.name}</Text>
                  <Body small muted>
                    {TREATMENT_KIND_LABEL[s.row.kind]} ·{' '}
                    {it.treatments.minutes(s.row.usualDurationMin)}
                  </Body>
                  <SwitchRow
                    label={o.include}
                    value={s.include}
                    onChange={(include) =>
                      setServices((list) => list.map((x, j) => (j === i ? { ...x, include } : x)))
                    }
                  />
                </View>
                <View style={styles.price}>
                  <Field
                    label={it.treatments.columns.price}
                    value={s.price}
                    editable={s.include}
                    keyboardType="decimal-pad"
                    placeholder="45,00"
                    onChangeText={(price) =>
                      setServices((list) => list.map((x, j) => (j === i ? { ...x, price } : x)))
                    }
                  />
                </View>
              </View>
            ))}
            {servicesError ? <ErrorText>{o.pricesMissing}</ErrorText> : null}
            <Row>
              <Button label={o.back} variant="text" onPress={() => setStep(2)} />
              <Button label={o.finish} onPress={finish} />
            </Row>
          </Card>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  card: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: spacing.sm },
  step: { fontFamily: fontFamily.semibold, color: colors.primary, textAlign: 'center' },
  service: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  serviceName: { fontFamily: fontFamily.semibold, color: colors.text, fontSize: 15 },
  price: { width: 140 },
});
