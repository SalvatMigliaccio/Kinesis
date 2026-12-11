import { it } from '../i18n/it';
import { Body, Card, Screen, Title } from '../ui/components';

/** Segnaposto fino a M7. */
export default function ReportsPlaceholder() {
  return (
    <Screen>
      <Title>{it.nav.reports}</Title>
      <Card>
        <Body muted>{it.placeholder.reports}</Body>
      </Card>
    </Screen>
  );
}
