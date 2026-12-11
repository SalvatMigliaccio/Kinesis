import { router } from 'expo-router';

import { it } from '../i18n/it';
import { Body, Button, Card, Screen, Title } from '../ui/components';

/** Segnaposto fino a M2: il calendario vero sostituirà lo spike. */
export default function CalendarPlaceholder() {
  return (
    <Screen>
      <Title>{it.nav.calendar}</Title>
      <Card>
        <Body muted>{it.placeholder.calendar}</Body>
        <Button
          label={it.placeholder.openSpike}
          onPress={() => router.navigate('/calendar-spike')}
        />
      </Card>
    </Screen>
  );
}
