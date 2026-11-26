import { router } from 'expo-router';

import { session } from '../application/session';
import { it } from '../i18n/it';
import { Body, Button, Screen, Title } from '../ui/components';

/** Schermata provvisoria di M0: accesso agli spike. Il calendario vero arriva in M2. */
export default function Home() {
  return (
    <Screen>
      <Title>{it.app.name} — M0</Title>
      <Body muted>Versione tecnica per verificare gli spike sul tablet.</Body>
      <Button label={it.home.calendarSpike} onPress={() => router.push('/calendar-spike')} />
      <Button label={it.home.diagnostics} onPress={() => router.push('/diagnostics')} />
      <Button label={it.home.lockNow} variant="secondary" onPress={() => session.lock()} />
    </Screen>
  );
}
