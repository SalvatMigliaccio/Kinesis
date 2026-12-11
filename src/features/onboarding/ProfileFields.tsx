import type { Profile } from '../../data/repositories/settings';
import { it } from '../../i18n/it';
import { Field } from '../../ui/components';

/** Campi del profilo, usati nel primo avvio e nelle Impostazioni (RF-IMP-10). */
export function ProfileFields({
  value,
  onChange,
  nameError,
}: {
  value: Profile;
  onChange: (p: Profile) => void;
  nameError?: string | undefined;
}) {
  const p = it.profile;
  return (
    <>
      <Field
        label={p.fullName}
        value={value.fullName}
        onChangeText={(fullName) => onChange({ ...value, fullName })}
        error={nameError}
        autoComplete="name"
      />
      <Field
        label={p.studioName}
        value={value.studioName}
        onChangeText={(studioName) => onChange({ ...value, studioName })}
      />
      <Field
        label={p.contact}
        value={value.contact}
        onChangeText={(contact) => onChange({ ...value, contact })}
        hint={p.hint}
      />
    </>
  );
}
