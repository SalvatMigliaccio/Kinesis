/** Impostazioni: profilo, termine per le persone seguite, blocco e strumenti di sviluppo. */
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { appContext, runCommand } from '../../application/runtime';
import { session } from '../../application/session';
import { getPersonTerm, getProfile, savePersonTerm, saveProfile } from '../../application/settings';
import type { PersonTerm, Profile } from '../../data/repositories/settings';
import { it, personTermLabels } from '../../i18n/it';
import { Body, Button, Card, Chip, Heading, Row, Screen, Title } from '../../ui/components';
import { colors, SIDEBAR_WIDTH } from '../../ui/theme';
import { BackupCard } from '../backup/BackupCard';
import { ProfileFields } from '../onboarding/ProfileFields';
import { CalendarSettingsCard } from './CalendarSettingsCard';
import { ClosuresCard } from './ClosuresCard';
import { useDbQuery } from '../shared/useDbQuery';
import { useLayout } from '../shared/useLayout';

function ProfileCard() {
  const [profile, setProfile] = useState<Profile>(() => getProfile(appContext()));
  const [nameError, setNameError] = useState<string>();
  const [saved, setSaved] = useState(false);

  function save() {
    const r = runCommand(['setting'], (ctx) => saveProfile(ctx, profile));
    if (r.ok) {
      setNameError(undefined);
      setSaved(true);
    } else setNameError(it.profile.errors[r.errors[0]!]);
  }

  return (
    <Card>
      <Heading>{it.profile.title}</Heading>
      <ProfileFields
        value={profile}
        onChange={(p) => {
          setProfile(p);
          setSaved(false);
        }}
        nameError={nameError}
      />
      <Row>
        <Button label={it.patients.save} onPress={save} />
        {saved ? <Body muted>{it.profile.saved}</Body> : null}
      </Row>
    </Card>
  );
}

function TermCard() {
  const term = useDbQuery(['setting'], () => getPersonTerm(appContext()), []);
  return (
    <Card>
      <Heading>{it.profile.term}</Heading>
      <Row wrap>
        {(Object.keys(personTermLabels) as PersonTerm[]).map((k) => (
          <Chip
            key={k}
            label={personTermLabels[k].option}
            selected={term === k}
            onPress={() => runCommand(['setting'], (ctx) => savePersonTerm(ctx, k))}
          />
        ))}
      </Row>
    </Card>
  );
}

/** Blocco immediato e schermate di prova. */
function AppCard() {
  return (
    <Card>
      <Heading>{it.settings.app}</Heading>
      <Row wrap>
        <Button
          label={it.settings.lock}
          icon={<MaterialIcons name="lock-outline" size={18} color={colors.primary} />}
          variant="secondary"
          onPress={() => session.lock()}
        />
        <Button
          label={it.home.calendarSpike}
          variant="text"
          onPress={() => router.navigate('/calendar-spike')}
        />
        <Button
          label={it.home.diagnostics}
          variant="text"
          onPress={() => router.navigate('/diagnostics')}
        />
      </Row>
    </Card>
  );
}

export function SettingsScreen() {
  const { wide, width } = useLayout();
  const twoColumns = (wide ? width - SIDEBAR_WIDTH : width) >= 860;
  const left = (
    <>
      <ProfileCard />
      <TermCard />
      <CalendarSettingsCard />
      <AppCard />
    </>
  );
  const right = (
    <>
      <BackupCard />
      <ClosuresCard />
    </>
  );
  return (
    <Screen>
      <Title>{it.settings.title}</Title>
      {twoColumns ? (
        <View style={styles.columns}>
          <View style={styles.column}>{left}</View>
          <View style={styles.column}>{right}</View>
        </View>
      ) : (
        <>
          {left}
          {right}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: 16 },
});
