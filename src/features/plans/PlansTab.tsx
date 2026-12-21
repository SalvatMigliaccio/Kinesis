/**
 * Tab "Percorsi" della scheda paziente (RF-SCH-04 CA2, RF-PIA-04, RF-PIA-07, RF-PAG-05):
 * elenco con avanzamento, rate, incassi sul percorso, generazione delle sedute e nuovo percorso.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  addSessionsToLine,
  closePlan,
  deletePlanPayment,
  futureSessionsOfPlan,
  planChanges,
  reopenPlan,
  updatePlanLine,
  patientPlans,
  recordPlanPayment,
  renewPlan,
  type PlanDetail,
} from '../../application/plans';
import { appContext, runCommand } from '../../application/runtime';
import { lastPaymentMethod } from '../../data/repositories/payments';
import { formatEuro, parseEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, type PaymentMethod } from '../../domain/payments';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  parseItalianDate,
} from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { it } from '../../i18n/it';
import {
  Body,
  Button,
  Card,
  Chip,
  ConfirmButton,
  ErrorText,
  Field,
  Heading,
  Row,
  SwitchRow,
  WarningText,
} from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { useDbQuery } from '../shared/useDbQuery';
import { GeneratePanel } from './GeneratePanel';
import { PlanForm } from './PlanForm';

const p = it.plans;

function Progress({
  label,
  text,
  value,
  total,
  color,
}: {
  label: string;
  text: string;
  value: number;
  total: number;
  color: string;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <View style={styles.progress}>
      <View style={styles.progressHead}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressText}>{text}</Text>
      </View>
      <View
        style={styles.bar}
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: pct }}
      >
        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Incasso sul percorso: anticipo o rata, solo come annotazione di quanto ricevuto. */
function PlanPaymentForm({ detail, onDone }: { detail: PlanDetail; onDone: () => void }) {
  const proposed =
    detail.plan.paymentMode === 'installments' && detail.nextInstallment
      ? detail.nextInstallment.amountCents - detail.nextInstallment.coveredCents
      : Math.max(0, detail.totalCents - detail.paidCents);
  const [amount, setAmount] = useState(
    proposed > 0 ? (proposed / 100).toFixed(2).replace('.', ',') : '',
  );
  const [paidOn, setPaidOn] = useState(formatItalianDate(instantToLocalDate(new Date())));
  const [method, setMethod] = useState<PaymentMethod>(lastPaymentMethod(appContext().db) ?? 'cash');
  const [error, setError] = useState<string | null>(null);

  function save() {
    const r = runCommand(['payment', 'treatment_plan'], (ctx) =>
      recordPlanPayment(ctx, detail.plan.id, {
        amountCents: parseEuro(amount) ?? -1,
        paidOn: parseItalianDate(paidOn) ?? 'invalid',
        method,
      }),
    );
    if (r.ok) onDone();
    else
      setError(
        r.errors.includes('amount_invalid')
          ? it.payments.errors.amount_invalid
          : it.payments.errors.date_invalid,
      );
  }

  return (
    <View style={styles.inner}>
      <Body small muted>
        {it.payments.registerOnly}
      </Body>
      <Row gap={spacing.md}>
        <View style={styles.flex}>
          <Field
            label={p.payAmount}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.flex}>
          <DateField label={it.payments.paidOn} value={paidOn} onChange={setPaidOn} />
        </View>
      </Row>
      <Row wrap>
        {PAYMENT_METHODS.map((m) => (
          <Chip
            key={m}
            label={PAYMENT_METHOD_LABEL[m]}
            selected={method === m}
            onPress={() => setMethod(m)}
          />
        ))}
      </Row>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Row>
        <Button label={it.payments.save} onPress={save} />
        <Button label={it.payments.cancel} variant="text" onPress={onDone} />
      </Row>
    </View>
  );
}

/** Modifica di sedute e prezzo concordato delle righe (RF-PIA-05 CA1, CA3). */
function LinesEditor({
  detail,
  onDone,
}: {
  detail: PlanDetail;
  onDone: (message?: string) => void;
}) {
  const [values, setValues] = useState(() =>
    detail.lines.map((l) => ({
      id: l.id,
      name: l.treatmentName,
      sessions: l.sessionsCount,
      price: (l.agreedPriceCents / 100).toFixed(2).replace('.', ','),
      min:
        (detail.progress.lines.find((x) => x.lineId === l.id)?.done ?? 0) +
        (detail.progress.lines.find((x) => x.lineId === l.id)?.booked ?? 0),
    })),
  );
  const [applyFuture, setApplyFuture] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function save() {
    let repriced = 0;
    for (const v of values) {
      const r = runCommand(['treatment_plan', 'appointment', 'payment'], (ctx) =>
        updatePlanLine(ctx, v.id, {
          sessionsCount: v.sessions,
          agreedPriceCents: parseEuro(v.price) ?? -1,
          applyToFutureUnpaid: applyFuture,
        }),
      );
      if (!r.ok) {
        setError(r.reason === 'below_used' ? p.belowUsed : it.payments.errors.amount_invalid);
        return;
      }
      repriced += r.repricedSessions;
    }
    onDone(p.linesSaved(repriced));
  }

  return (
    <View style={styles.inner}>
      <Heading>{p.editLines}</Heading>
      {values.map((v, i) => (
        <View key={v.id} style={styles.editLine}>
          <Text style={styles.editName}>{v.name}</Text>
          <Row>
            <Button
              label="−"
              variant="tonal"
              disabled={v.sessions <= Math.max(1, v.min)}
              onPress={() =>
                setValues((vs) =>
                  vs.map((x, j) => (j === i ? { ...x, sessions: x.sessions - 1 } : x)),
                )
              }
            />
            <Text style={styles.editCount}>{v.sessions}</Text>
            <Button
              label="+"
              variant="tonal"
              onPress={() =>
                setValues((vs) =>
                  vs.map((x, j) => (j === i ? { ...x, sessions: x.sessions + 1 } : x)),
                )
              }
            />
          </Row>
          <Body small muted>
            {p.minUsed(v.min)}
          </Body>
          <Field
            label={p.unitPrice}
            value={v.price}
            keyboardType="decimal-pad"
            onChangeText={(price) =>
              setValues((vs) => vs.map((x, j) => (j === i ? { ...x, price } : x)))
            }
          />
        </View>
      ))}
      <SwitchRow label={p.applyFuture} value={applyFuture} onChange={setApplyFuture} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Row>
        <Button label={p.save} onPress={save} />
        <Button label={p.cancel} variant="text" onPress={() => onDone()} />
      </Row>
    </View>
  );
}

function PlanCard({
  detail,
  onRenewed,
}: {
  detail: PlanDetail;
  onRenewed: (planId: string) => void;
}) {
  const [mode, setMode] = useState<
    'view' | 'generate' | 'pay' | 'add' | 'renew' | 'edit' | 'history'
  >('view');
  const [renewFrom, setRenewFrom] = useState(formatItalianDate(instantToLocalDate(new Date())));
  const [message, setMessage] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const { plan, progress, lines } = detail;
  const active = plan.status === 'active';
  function close(how: 'completed' | 'interrupted') {
    const r = runCommand(['treatment_plan', 'appointment', 'payment'], (ctx) =>
      closePlan(ctx, plan.id, how),
    );
    if (r.ok)
      setMessage(p.closed(r.creditCents > 0 ? p.creditLeft(formatEuro(r.creditCents)) : ''));
  }
  const advanceLabel = plan.paymentMode === 'installments' ? p.recordInstallment : p.recordAdvance;

  return (
    <Card outline>
      <View style={styles.header}>
        <Text style={styles.title}>{plan.title}</Text>
        <Text style={[styles.badge, !active && styles.badgeClosed]}>{p.status[plan.status]}</Text>
        <Text style={styles.meta}>
          {p.meta(
            formatLocalDateShort(plan.startOn),
            plan.weeklyFrequency,
            p.modes[plan.paymentMode],
          )}
        </Text>
      </View>
      <View>
        {lines.map((l) => {
          const lp = progress.lines.find((x) => x.lineId === l.id);
          return (
            <View key={l.id} style={styles.line}>
              <View style={[styles.swatch, { backgroundColor: serviceColor(l.color).bg }]} />
              <View style={styles.lineName}>
                <Text style={styles.lineStrong}>{l.treatmentName}</Text>
                <Text style={styles.lineSub}>
                  {p.lineStatus(lp?.done ?? 0, l.sessionsCount)} · {p.booked(lp?.booked ?? 0)}
                  {lp?.toBook ? ` · ${p.toBook(lp.toBook)}` : ''}
                </Text>
              </View>
              <Text style={styles.lineSub}>
                {l.sessionsCount} × {formatEuro(l.agreedPriceCents)}
              </Text>
              <Text style={styles.lineTotal}>
                {formatEuro(l.sessionsCount * l.agreedPriceCents)}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.progressRow}>
        <Progress
          label={p.done}
          text={p.doneOf(progress.done, progress.total)}
          value={progress.done}
          total={progress.total}
          color={colors.primary}
        />
        <Progress
          label={p.paid}
          text={`${formatEuro(detail.paidCents)} di ${formatEuro(detail.totalCents)}`}
          value={detail.paidCents}
          total={detail.totalCents}
          color={colors.primaryBright}
        />
      </View>
      {progress.completed ? (
        <Body small>{p.completedHint}</Body>
      ) : progress.fullyBooked ? (
        <Body small>{p.fullyBooked}</Body>
      ) : null}
      {detail.availableCents > 0 ? (
        <Body small>{p.available(formatEuro(detail.availableCents))}</Body>
      ) : null}
      {detail.installmentsOpen.overdue > 0 ? (
        <WarningText>{p.overdue(formatEuro(detail.installmentsOpen.overdue))}</WarningText>
      ) : null}
      {detail.installments.map((i) => (
        <Body key={i.number} small muted>
          {p.installmentRow(i.number, formatLocalDateShort(i.dueOn), formatEuro(i.amountCents))} ·{' '}
          {p.installmentState[i.state]}
        </Body>
      ))}
      {detail.payments.length ? <Text style={styles.section}>{p.paymentsOnPlan}</Text> : null}
      {detail.payments.map((pay) => (
        <View key={pay.id} style={styles.payment}>
          <Body small>
            {formatLocalDateShort(pay.paidOn)} · {PAYMENT_METHOD_LABEL[pay.method]} ·{' '}
            {formatEuro(pay.amountCents)}
          </Body>
          <ConfirmButton
            label={p.deletePayment}
            confirmLabel={it.payments.deleteConfirm}
            variant="text"
            onConfirm={() =>
              runCommand(['payment', 'treatment_plan'], (ctx) => deletePlanPayment(ctx, pay.id))
            }
          />
        </View>
      ))}
      {message ? <Body small>{message}</Body> : null}

      {mode === 'generate' ? (
        <View style={styles.inner}>
          <Heading>{p.genTitle}</Heading>
          <GeneratePanel
            planId={plan.id}
            frequency={plan.weeklyFrequency}
            startOn={plan.startOn}
            savedSlots={detail.savedSlots}
            onDone={(n) => {
              setMode('view');
              setMessage(p.genCreated(n));
            }}
            onCancel={() => setMode('view')}
          />
        </View>
      ) : mode === 'edit' ? (
        <LinesEditor
          detail={detail}
          onDone={(msg) => {
            setMode('view');
            if (msg) setMessage(msg);
          }}
        />
      ) : mode === 'history' ? (
        <View style={styles.inner}>
          <Heading>{p.history}</Heading>
          {planChanges(appContext(), plan.id).map((ch) => (
            <Body key={ch.id} small muted>
              {p.historyRow(
                formatLocalDateShort(instantToLocalDate(ch.changedAt)),
                `${lines.find((l) => l.id === ch.planLineId)?.treatmentName ?? ''} ${p.fields[ch.field] ?? ch.field}`.trim(),
                ch.field === 'agreed_price_cents'
                  ? formatEuro(Number(ch.oldValue))
                  : ch.field === 'status'
                    ? p.status[ch.oldValue as 'active']
                    : (ch.oldValue ?? ''),
                ch.field === 'agreed_price_cents'
                  ? formatEuro(Number(ch.newValue))
                  : ch.field === 'status'
                    ? p.status[ch.newValue as 'active']
                    : (ch.newValue ?? ''),
              )}
            </Body>
          ))}
          <Row>
            <Button label={it.calendar.close} variant="text" onPress={() => setMode('view')} />
          </Row>
        </View>
      ) : mode === 'add' ? (
        <View style={styles.inner}>
          <Heading>{p.addSessions}</Heading>
          {lines.map((l) => (
            <View key={l.id} style={styles.payment}>
              <Body small>
                {l.treatmentName} · {l.sessionsCount}
              </Body>
              <Row>
                {[1, 5, 10].map((n) => (
                  <Button
                    key={n}
                    label={p.addN(n)}
                    variant="tonal"
                    onPress={() => {
                      runCommand(['treatment_plan', 'payment'], (ctx) =>
                        addSessionsToLine(ctx, l.id, n),
                      );
                      setMessage(p.addedSessions(n, l.treatmentName));
                    }}
                  />
                ))}
              </Row>
            </View>
          ))}
          <Row>
            <Button label={it.calendar.close} variant="text" onPress={() => setMode('view')} />
          </Row>
        </View>
      ) : mode === 'renew' ? (
        <View style={styles.inner}>
          <Heading>{p.renew}</Heading>
          <Body small muted>
            {p.renewHint}
          </Body>
          <DateField label={p.renewFrom} value={renewFrom} onChange={setRenewFrom} />
          <Row>
            <Button
              label={p.renewConfirm}
              onPress={() => {
                const start = parseItalianDate(renewFrom);
                if (!start) return;
                const r = runCommand(['treatment_plan'], (ctx) => renewPlan(ctx, plan.id, start));
                if (r.ok) {
                  setMode('view');
                  onRenewed(r.id);
                }
              }}
            />
            <Button label={p.cancel} variant="text" onPress={() => setMode('view')} />
          </Row>
        </View>
      ) : mode === 'pay' ? (
        <PlanPaymentForm
          detail={detail}
          onDone={() => {
            setMode('view');
          }}
        />
      ) : (
        <Row wrap>
          {active && progress.toBook > 0 ? (
            <Button
              compact
              label={detail.savedSlots.length ? p.generateNext : p.generate}
              variant="tonal"
              onPress={() => {
                setMessage(null);
                setMode('generate');
              }}
            />
          ) : null}
          <Button compact label={advanceLabel} variant="secondary" onPress={() => setMode('pay')} />
          <Button
            compact
            label={more ? p.less : p.more}
            icon={
              <MaterialIcons
                name={more ? 'expand-less' : 'expand-more'}
                size={20}
                color={colors.primary}
              />
            }
            variant="text"
            onPress={() => setMore((v) => !v)}
          />
        </Row>
      )}
      {mode === 'view' && more ? (
        <View style={styles.moreRow}>
          <Button
            compact
            label={p.addSessions}
            variant="text"
            onPress={() => {
              setMessage(null);
              setMode('add');
            }}
          />
          <Button compact label={p.renew} variant="text" onPress={() => setMode('renew')} />
          {active ? (
            <Button compact label={p.editLines} variant="text" onPress={() => setMode('edit')} />
          ) : null}
          <Button compact label={p.history} variant="text" onPress={() => setMode('history')} />
          {active ? (
            <>
              <ConfirmButton
                label={p.complete}
                confirmLabel={p.completeConfirm}
                variant="secondary"
                onConfirm={() => close('completed')}
              />
              <ConfirmButton
                label={p.interrupt}
                confirmLabel={p.interruptConfirm(futureSessionsOfPlan(appContext(), plan.id))}
                onConfirm={() => close('interrupted')}
              />
            </>
          ) : (
            <Button
              compact
              label={p.reopen}
              variant="secondary"
              onPress={() =>
                runCommand(['treatment_plan', 'payment'], (ctx) => reopenPlan(ctx, plan.id))
              }
            />
          )}
        </View>
      ) : null}
    </Card>
  );
}

export function PlansTab({ patientId }: { patientId: string }) {
  const plans = useDbQuery(
    ['treatment_plan', 'appointment', 'payment', 'treatment_type'],
    () => patientPlans(appContext(), patientId),
    [patientId],
  );
  const [creating, setCreating] = useState(false);
  const [generateFor, setGenerateFor] = useState<string | null>(null);
  const generating = plans.find((d) => d.plan.id === generateFor);

  if (creating)
    return (
      <Card outline>
        <Heading>{p.new}</Heading>
        <PlanForm
          patientId={patientId}
          onSaved={(id, generate) => {
            setCreating(false);
            if (generate) setGenerateFor(id);
          }}
          onCancel={() => setCreating(false)}
        />
      </Card>
    );

  return (
    <>
      {generating ? (
        <Card outline>
          <Heading>
            {p.genTitle} · {generating.plan.title}
          </Heading>
          <GeneratePanel
            planId={generating.plan.id}
            frequency={generating.plan.weeklyFrequency}
            startOn={generating.plan.startOn}
            savedSlots={generating.savedSlots}
            onDone={() => setGenerateFor(null)}
            onCancel={() => setGenerateFor(null)}
          />
        </Card>
      ) : null}
      <View style={styles.top}>
        <Text style={styles.intro}>{plans.length ? p.intro : p.none}</Text>
        <Button
          label={p.new}
          icon={<MaterialIcons name="add" size={20} color={colors.primary} />}
          variant="tonal"
          onPress={() => setCreating(true)}
        />
      </View>
      {plans.map((d) => (
        <PlanCard key={d.plan.id} detail={d} onRenewed={(id) => setGenerateFor(id)} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  intro: {
    flexShrink: 1,
    fontFamily: fontFamily.regular,
    fontSize: font.label,
    color: colors.textMuted,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  title: { flexShrink: 1, fontFamily: fontFamily.bold, fontSize: 16, color: colors.text },
  badge: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    color: colors.primary,
    backgroundColor: colors.primaryContainer,
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  badgeClosed: {
    color: colors.status.scheduled.fg,
    backgroundColor: colors.status.scheduled.bg,
  },
  meta: {
    marginLeft: 'auto',
    fontFamily: fontFamily.regular,
    fontSize: font.small,
    color: colors.textMuted,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  lineName: { flex: 1, minWidth: 0 },
  lineStrong: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.text },
  lineSub: { fontFamily: fontFamily.regular, fontSize: font.small, color: colors.textMuted },
  lineTotal: {
    minWidth: 76,
    textAlign: 'right',
    fontFamily: fontFamily.semibold,
    fontSize: font.label,
    color: colors.text,
  },
  progressRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  progress: { flexGrow: 1, flexBasis: 220, gap: 6 },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  progressLabel: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted },
  progressText: { fontFamily: fontFamily.semibold, fontSize: 13, color: colors.text },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#E8F0FE', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  section: {
    marginTop: spacing.xs,
    fontFamily: fontFamily.medium,
    fontSize: font.small,
    color: colors.textMuted,
  },
  payment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    padding: 8,
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  editLine: { gap: spacing.xs },
  editName: { fontFamily: fontFamily.semibold, fontSize: font.body, color: colors.text },
  editCount: {
    minWidth: 40,
    textAlign: 'center',
    fontFamily: fontFamily.semibold,
    fontSize: font.heading,
    color: colors.text,
  },
  inner: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
