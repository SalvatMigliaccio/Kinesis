/**
 * Dettaglio dell'appuntamento esterno / convenzionato: quando, posizione nel ciclo, nota.
 * Azioni: Modifica (solo questa seduta) ed Elimina; in un ciclo con sedute successive si chiede se
 * eliminare solo questa o anche le successive.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { followingInCycle } from '../../application/externalAppointments';
import { externalStore } from '../../application/runtime';
import { durationMinutes } from '../../domain/appointments';
import type { ExternalAppointment } from '../../domain/externalAppointments';
import { it } from '../../i18n/it';
import { Body, Button, ConfirmButton, Row } from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { whenLabel } from './AppointmentDetail';
import { EXTERNAL_COLORS } from './AppointmentBlock';

export function ExternalAppointmentDetail({
  external,
  onEdit,
  onDelete,
}: {
  external: ExternalAppointment;
  onEdit: () => void;
  onDelete: (scope: 'one' | 'following') => void;
}) {
  const x = it.external;
  const [asking, setAsking] = useState(false);
  const following = followingInCycle(externalStore(), external);
  const inCycle = external.sessionNumber != null && external.sessionTotal != null;

  return (
    <View style={styles.box}>
      <Row>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{x.title}</Text>
        </View>
        {inCycle ? (
          <Text style={styles.position}>
            {x.sessionOf(external.sessionNumber!, external.sessionTotal!)}
          </Text>
        ) : null}
      </Row>
      <Body>
        {whenLabel(external)} ·{' '}
        {it.treatments.minutes(durationMinutes(external.startAt, external.endAt))}
      </Body>
      {external.note ? <Text style={styles.note}>{external.note}</Text> : null}
      <Body small muted>
        {x.autoDelete}
      </Body>

      <View style={styles.main}>
        <Button
          label={it.appointment.edit}
          variant="tonal"
          icon={<MaterialIcons name="edit" size={18} color={colors.primary} />}
          onPress={onEdit}
        />
      </View>

      <View style={styles.danger}>
        {following === 0 ? (
          <ConfirmButton
            label={x.delete}
            confirmLabel={x.deleteConfirm}
            onConfirm={() => onDelete('one')}
          />
        ) : asking ? (
          <>
            <Body small>{x.deleteAsk}</Body>
            <Button label={x.deleteOnlyThis} variant="danger" onPress={() => onDelete('one')} />
            <ConfirmButton
              label={x.deleteFollowing(following)}
              confirmLabel={x.deleteFollowingConfirm}
              onConfirm={() => onDelete('following')}
            />
            <Button label={it.appointment.cancel} variant="text" onPress={() => setAsking(false)} />
          </>
        ) : (
          <Button label={x.delete} variant="danger" onPress={() => setAsking(true)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  badge: {
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: EXTERNAL_COLORS.bg,
  },
  badgeText: { fontFamily: fontFamily.semibold, fontSize: font.small, color: EXTERNAL_COLORS.fg },
  position: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  note: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    fontFamily: fontFamily.regular,
    fontSize: font.label,
    color: colors.textSecondary,
  },
  main: { gap: spacing.sm, marginTop: spacing.sm },
  danger: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    gap: spacing.sm,
  },
});
