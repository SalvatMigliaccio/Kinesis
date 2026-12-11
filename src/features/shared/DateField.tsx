import { maskItalianDate, parseItalianDate } from '../../domain/time';
import { Field } from '../../ui/components';

/**
 * Campo data in formato `gg/mm/aaaa`: le barre si inseriscono da sole e la data viene controllata
 * (niente 31/02). Il valore resta il testo scritto; si converte con `parseItalianDate` al salvataggio.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  error?: string | undefined;
}) {
  const complete = value.length === 10;
  const invalid = complete && parseItalianDate(value) === undefined;
  return (
    <Field
      label={label}
      value={value}
      onChangeText={(t) => onChange(maskItalianDate(t))}
      keyboardType="number-pad"
      placeholder="gg/mm/aaaa"
      maxLength={10}
      error={error ?? (invalid ? 'Data non valida.' : undefined)}
    />
  );
}
