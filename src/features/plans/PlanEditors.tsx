/**
 * Modifiche a un percorso in corso: prestazioni, sedute e prezzi (RF-PIA-05 CA1–CA3), modalità di
 * pagamento (CA4) e rate (RF-PIA-07 CA1, CA4).
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  addPlanLine,
  changePaymentMode,
  removePlanLine,
  setInstallments,
  updatePlanLine,
  type PlanDetail,
} from '../../application/plans';
import { runCommand } from '../../application/runtime';
import { listTreatments, type TreatmentRow } from '../../data/repositories/treatments';
import { formatCadence, recalcInstallments } from '../../domain/installments';
import { formatEuro, parseEuro } from '../../domain/money';
import type { PlanPaymentMode } from '../../domain/plans';
import { instantToLocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Chip,
  ErrorText,
  Field,
  Heading,
  IconButton,
  Row,
  SwitchRow,
} from '../../ui/components';
import { colors, font, fontFamily, spacing } from '../../ui/theme';
import { useDbQuery } from '../shared/useDbQuery';
import {
  draftInstallments,
  fromRows,
  InstallmentRows,
  InstallmentsSetup,
  newInstallmentDraft,
  toRows,
} from './InstallmentsEditor';

const p = it.plans;
const toInput = (c: number) => (c / 100).toFixed(2).replace('.', ',');

interface LineDraft {
  /** `null` per una prestazione appena aggiunta. */
  id: string | null;
  treatmentTypeId: string;
  name: string;
  sessions: number;
  price: string;
  durationMin: number;
  /** Sedute già svolte o prenotate: sotto non si scende. */
  used: number;
  removed: boolean;
}

export function LinesEditor({
  detail,
  onDone,
}: {
  detail: PlanDetail;
  onDone: (message?: string) => void;
}) {
  const treatments = useDbQuery(['treatment_type'], (db) => listTreatments(db), []);
  const [values, setValues] = useState<LineDraft[]>(() =>
    detail.lines.map((l) => {
      const lp = detail.progress.lines.find((x) => x.lineId === l.id);
      return {
        id: l.id,
        treatmentTypeId: l.treatmentTypeId,
        name: l.treatmentName,
        sessions: l.sessionsCount,
        price: toInput(l.agreedPriceCents),
        durationMin: l.durationMin,
        used: (lp?.done ?? 0) + (lp?.booked ?? 0),
        removed: false,
      };
    }),
  );
  const [applyFuture, setApplyFuture] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const shown = values.filter((v) => !v.removed);
  const available = treatments.filter(
    (t) => t.isActive && t.planEligible && !shown.some((v) => v.treatmentTypeId === t.id),
  );
  const total = shown.reduce((s, v) => s + v.sessions * (parseEuro(v.price) ?? 0), 0);

  const patch = (target: LineDraft, v: Partial<LineDraft>) =>
    setValues((vs) =>
      vs.map((x) => (x.treatmentTypeId === target.treatmentTypeId ? { ...x, ...v } : x)),
    );
  const remove = (v: LineDraft) =>
    v.id === null
      ? setValues((vs) => vs.filter((x) => x.treatmentTypeId !== v.treatmentTypeId))
      : patch(v, { removed: true });
  const add = (t: TreatmentRow) =>
    setValues((vs) =>
      vs.some((x) => x.treatmentTypeId === t.id)
        ? vs.map((x) => (x.treatmentTypeId === t.id ? { ...x, removed: false } : x))
        : [
            ...vs,
            {
              id: null,
              treatmentTypeId: t.id,
              name: t.name,
              sessions: t.kind === 'visit' ? 1 : 10,
              price: toInput(t.priceCents),
              durationMin: t.usualDurationMin,
              used: 0,
              removed: false,
            },
          ],
    );

  function save() {
    if (shown.some((v) => parseEuro(v.price) == null)) {
      setError(p.errors.price_invalid);
      return;
    }
    const r = runCommand(['treatment_plan', 'appointment', 'payment'], (ctx) => {
      let repriced = 0;
      // Prima le aggiunte: così una prestazione si può anche sostituire con un'altra.
      for (const v of shown.filter((x) => x.id === null)) {
        const res = addPlanLine(ctx, detail.plan.id, {
          treatmentTypeId: v.treatmentTypeId,
          sessionsCount: v.sessions,
          agreedPriceCents: parseEuro(v.price)!,
          durationMin: v.durationMin,
        });
        if (!res.ok) return res;
      }
      for (const v of shown) {
        if (v.id === null) continue;
        const res = updatePlanLine(ctx, v.id, {
          sessionsCount: v.sessions,
          agreedPriceCents: parseEuro(v.price)!,
          applyToFutureUnpaid: applyFuture,
        });
        if (!res.ok) return res;
        repriced += res.repricedSessions;
      }
      for (const v of values.filter((x) => x.removed && x.id !== null)) {
        const res = removePlanLine(ctx, v.id!);
        if (!res.ok) return res;
      }
      return { ok: true as const, repriced };
    });
    if (r.ok) onDone(p.linesSaved(r.repriced));
    else setError(p.editErrors[r.reason]);
  }

  return (
    <View style={styles.box}>
      <Heading>{p.editLines}</Heading>
      {shown.map((v) => (
        <View key={v.treatmentTypeId} style={styles.line}>
          <View style={styles.lineHead}>
            <Text style={styles.lineName}>{v.name}</Text>
            {v.used === 0 && shown.length > 1 ? (
              <Button compact label={p.removeLine} variant="text" onPress={() => remove(v)} />
            ) : null}
          </View>
          <View style={styles.lineFields}>
            <View>
              <Text style={styles.label}>{p.sessions}</Text>
              <Row>
                <IconButton
                  icon="remove"
                  label={`− ${v.name}`}
                  onPress={() => patch(v, { sessions: Math.max(1, v.used, v.sessions - 1) })}
                />
                <Text style={styles.count}>{v.sessions}</Text>
                <IconButton
                  icon="add"
                  label={`+ ${v.name}`}
                  onPress={() => patch(v, { sessions: Math.min(200, v.sessions + 1) })}
                />
              </Row>
            </View>
            <View style={styles.flex}>
              <Field
                label={p.unitPrice}
                value={v.price}
                keyboardType="decimal-pad"
                onChangeText={(price) => patch(v, { price })}
              />
            </View>
          </View>
          {v.used > 0 ? (
            <Body small muted>
              {p.minUsed(v.used)}
            </Body>
          ) : null}
        </View>
      ))}
      {available.length ? (
        <>
          <Body small muted>
            {p.addLineHint}
          </Body>
          <Row wrap>
            {available.map((t) => (
              <Chip key={t.id} label={`+ ${t.name}`} selected={false} onPress={() => add(t)} />
            ))}
          </Row>
        </>
      ) : null}
      <SwitchRow label={p.applyFuture} value={applyFuture} onChange={setApplyFuture} />
      <Text style={styles.lineName}>{p.newTotal(formatEuro(total))}</Text>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Row>
        <Button label={p.saveChanges} onPress={save} />
        <Button label={p.cancel} variant="text" onPress={() => onDone()} />
      </Row>
    </View>
  );
}

/** Cambio di modalità: solo finché non c'è nessun incasso, altrimenti si spiega perché (CA4). */
export function PaymentModeEditor({ detail, onDone }: { detail: PlanDetail; onDone: () => void }) {
  const [mode, setMode] = useState<PlanPaymentMode>(detail.plan.paymentMode);
  const [draft, setDraft] = useState(() => newInstallmentDraft(instantToLocalDate(new Date())));
  const [error, setError] = useState<string | null>(null);

  if (!detail.canChangeMode)
    return (
      <View style={styles.box}>
        <Heading>{p.changeMode}</Heading>
        <Body>{p.modeLocked}</Body>
        <Row>
          <Button label={it.calendar.close} variant="text" onPress={onDone} />
        </Row>
      </View>
    );

  function save() {
    const r = runCommand(['treatment_plan', 'payment'], (ctx) =>
      changePaymentMode(
        ctx,
        detail.plan.id,
        mode,
        mode === 'installments' ? draftInstallments(draft, detail.totalCents) : [],
        formatCadence(draft.cadence),
      ),
    );
    if (r.ok) onDone();
    else setError(p.editErrors[r.reason]);
  }

  return (
    <View style={styles.box}>
      <Heading>{p.changeMode}</Heading>
      <Row wrap>
        {(['per_session', 'upfront', 'installments'] as const).map((m) => (
          <Chip key={m} label={p.modes[m]} selected={mode === m} onPress={() => setMode(m)} />
        ))}
      </Row>
      <Body small muted>
        {p.modeHint[mode]}
      </Body>
      {mode === 'installments' ? (
        <InstallmentsSetup draft={draft} onChange={setDraft} totalCents={detail.totalCents} />
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Row>
        <Button
          label={p.saveChanges}
          disabled={mode === detail.plan.paymentMode && mode !== 'installments'}
          onPress={save}
        />
        <Button label={p.cancel} variant="text" onPress={onDone} />
      </Row>
    </View>
  );
}

/** Rate a mano; se il totale è cambiato si parte già dal ricalcolo delle rate non pagate (CA4). */
export function PlanInstallmentsEditor({
  detail,
  onDone,
}: {
  detail: PlanDetail;
  onDone: () => void;
}) {
  const [rows, setRows] = useState(() =>
    toRows(
      detail.installmentsGapCents === 0
        ? detail.installments
        : recalcInstallments(detail.installments, detail.totalCents),
    ),
  );
  const [error, setError] = useState<string | null>(null);

  function save() {
    const r = runCommand(['treatment_plan', 'payment'], (ctx) =>
      setInstallments(ctx, detail.plan.id, fromRows(rows)),
    );
    if (r.ok) onDone();
    else setError(p.editErrors[r.reason]);
  }

  return (
    <View style={styles.box}>
      <Heading>{p.editInstallments}</Heading>
      <Body small muted>
        {detail.installmentsGapCents === 0 ? p.editInstallmentsHint : p.recalcHint}
      </Body>
      <InstallmentRows rows={rows} onChange={setRows} totalCents={detail.totalCents} min={1} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Row>
        <Button label={p.saveInstallments} onPress={save} />
        <Button label={p.cancel} variant="text" onPress={onDone} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  line: { gap: spacing.xs },
  lineHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lineFields: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  lineName: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  label: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.textSecondary },
  count: {
    minWidth: 40,
    textAlign: 'center',
    fontFamily: fontFamily.semibold,
    fontSize: font.heading,
    color: colors.text,
  },
});
