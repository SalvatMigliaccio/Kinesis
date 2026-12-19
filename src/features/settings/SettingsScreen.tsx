/** Impostazioni: profilo, termine per le persone seguite, blocco e strumenti di sviluppo. */
import { router } from 'expo-router';
import { useState } from 'react';

import { appContext, runCommand } from '../../application/runtime';
import { session } from '../../application/session';
import { getPersonTerm, getProfile, savePersonTerm, saveProfile } from '../../application/settings';
import type { PersonTerm, Profile } from '../../data/repositories/settings';
import { it, personTermLabels } from '../../i18n/it';
import { Body, Button, Card, Chip, Heading, Row, Screen, Title } from '../../ui/components';
import { BackupCard } from '../backup/BackupCard';
import { ProfileFields } from '../onboarding/ProfileFields';
import { CalendarSettingsCard } from './CalendarSettingsCard';
import { ClosuresCard } from './ClosuresCard';
import { useDbQuery } from '../shared/useDbQuery';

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

export function SettingsScreen() {
  return (
    <Screen>
      <Title>{it.settings.title}</Title>
      <ProfileCard />
      <BackupCard />
      <TermCard />
      <CalendarSettingsCard />
      <ClosuresCard />
      <Card>
        <Button label={it.settings.lock} variant="secondary" onPress={() => session.lock()} />
      </Card>
      <Card>
        <Heading>{it.settings.devTools}</Heading>
        <Row wrap>
          <Button
            label={it.home.calendarSpike}
            variant="tonal"
            onPress={() => router.navigate('/calendar-spike')}
          />
          <Button
            label={it.home.diagnostics}
            variant="tonal"
            onPress={() => router.navigate('/diagnostics')}
          />
        </Row>
      </Card>
    </Screen>
  );
}
