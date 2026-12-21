/**
 * Rate di un percorso (RF-PIA-07 CA1): proposta da numero, cadenza e prima scadenza, con importi e
 * date modificabili a mano finché la somma è uguale al totale.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { addMonths, proposeInstallments, type Cadence } from '../../domain/installments';
import { formatEuro, parseEuro, sum, type Cents } from '../../domain/money';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  parseItalianDate,
  type LocalDate,
} from '../../domain/time';
import { it } from '../../i18n/it';
import { Body, Button, Chip, Field, IconButton, Row, WarningText } from '../../ui/components';
import { colors, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';

const p = it.plans;
const toInput = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Una rata come testo nei campi. */
export interface InstallmentRow {
  dueOn: string;
  amount: string;
}

export const toRows = (
  list: readonly { dueOn: LocalDate; amountCents: Cents }[],
): InstallmentRow[] =>
  list.map((i) => ({ dueOn: formatItalianDate(i.dueOn), amount: toInput(i.amountCents) }));

/** Valori da salvare; quelli non leggibili diventano non validi e li segnala il caso d'uso. */
export const fromRows = (rows: readonly InstallmentRow[]) =>
  rows.map((r) => ({
    dueOn: parseItalianDate(r.dueOn) ?? 'invalid',
    amountCents: parseEuro(r.amount) ?? -1,
  }));

export function InstallmentRows({
  rows,
  onChange,
  totalCents,
  min = 2,
}: {
  rows: InstallmentRow[];
  onChange: (rows: InstallmentRow[]) => void;
  totalCents: Cents;
  min?: number;
}) {
  const patch = (i: number, v: Partial<InstallmentRow>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...v } : r)));
  const difference = totalCents - sum(rows.map((r) => parseEuro(r.amount) ?? 0));

  function add() {
    const last = parseItalianDate(rows.at(-1)?.dueOn ?? '') ?? instantToLocalDate(new Date());
    onChange([
      ...rows,
      {
        dueOn: formatItalianDate(addMonths(last, 1)),
        amount: difference > 0 ? toInput(difference) : '',
      },
    ]);
  }

  return (
    <View style={styles.box}>
      {rows.map((r, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.flex}>
            <DateField
              label={p.installmentDue(i + 1)}
              value={r.dueOn}
              onChange={(dueOn) => patch(i, { dueOn })}
            />
          </View>
          <View style={styles.flex}>
            <Field
              label={p.installmentAmount(i + 1)}
              value={r.amount}
              keyboardType="decimal-pad"
              onChangeText={(amount) => patch(i, { amount })}
            />
          </View>
          {rows.length > min ? (
            <IconButton
              icon="close"
              label={p.removeInstallment(i + 1)}
              onPress={() => onChange(rows.filter((_, j) => j !== i))}
            />
          ) : null}
        </View>
      ))}
      {difference !== 0 ? (
        <WarningText>
          {difference > 0
            ? p.installmentsMissing(formatEuro(difference), formatEuro(totalCents))
            : p.installmentsExcess(formatEuro(-difference), formatEuro(totalCents))}
        </WarningText>
      ) : null}
      <Row>
        <Button
          compact
          label={p.addInstallment}
          icon={<MaterialIcons name="add" size={18} color={colors.primary} />}
          variant="text"
          onPress={add}
        />
      </Row>
    </View>
  );
}

export interface InstallmentDraft {
  count: number;
  cadence: Cadence;
  firstDue: string;
  /** Righe modificate a mano; `null` finché vale la proposta. */
  rows: InstallmentRow[] | null;
}

export const newInstallmentDraft = (firstDueOn: LocalDate): InstallmentDraft => ({
  count: 2,
  cadence: { kind: 'monthly' },
  firstDue: formatItalianDate(firstDueOn),
  rows: null,
});

export function draftInstallments(draft: InstallmentDraft, totalCents: Cents) {
  if (draft.rows) return fromRows(draft.rows);
  const first = parseItalianDate(draft.firstDue);
  if (!first || totalCents <= 0) return [];
  return proposeInstallments(totalCents, draft.count, draft.cadence, first).map((i) => ({
    dueOn: i.dueOn,
    amountCents: i.amountCents,
  }));
}

export function InstallmentsSetup({
  draft,
  onChange,
  totalCents,
}: {
  draft: InstallmentDraft;
  onChange: (draft: InstallmentDraft) => void;
  totalCents: Cents;
}) {
  const { count, cadence, firstDue, rows } = draft;
  if (rows)
    return (
      <>
        <InstallmentRows
          rows={rows}
          onChange={(next) => onChange({ ...draft, rows: next })}
          totalCents={totalCents}
        />
        <Row>
          <Button
            compact
            label={p.backToProposal}
            variant="text"
            onPress={() => onChange({ ...draft, rows: null })}
          />
        </Row>
      </>
    );
  const proposal = draftInstallments(draft, totalCents);
  return (
    <>
      <Body small muted>
        {p.installmentsCount}
      </Body>
      <Row wrap>
        {[2, 3, 4, 6, 10, 12].map((n) => (
          <Chip
            key={n}
            label={String(n)}
            selected={count === n}
            onPress={() => onChange({ ...draft, count: n })}
          />
        ))}
      </Row>
      <Body small muted>
        {p.cadence}
      </Body>
      <Row wrap>
        <Chip
          label={p.monthly}
          selected={cadence.kind === 'monthly'}
          onPress={() => onChange({ ...draft, cadence: { kind: 'monthly' } })}
        />
        {[2, 4].map((w) => (
          <Chip
            key={w}
            label={p.everyWeeks(w)}
            selected={cadence.kind === 'weeks' && cadence.weeks === w}
            onPress={() => onChange({ ...draft, cadence: { kind: 'weeks', weeks: w } })}
          />
        ))}
      </Row>
      <DateField
        label={p.firstDue}
        value={firstDue}
        onChange={(v) => onChange({ ...draft, firstDue: v })}
      />
      {proposal.map((i, k) => (
        <Body key={k} small>
          {p.installmentRow(k + 1, formatLocalDateShort(i.dueOn), formatEuro(i.amountCents))}
        </Body>
      ))}
      {proposal.length ? (
        <Row>
          <Button
            compact
            label={p.customizeInstallments}
            variant="text"
            onPress={() => onChange({ ...draft, rows: toRows(proposal) })}
          />
        </Row>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
});
