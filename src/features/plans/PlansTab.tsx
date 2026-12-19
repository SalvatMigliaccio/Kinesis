/**
 * Tab "Percorsi" della scheda paziente (RF-SCH-04 CA2, RF-PIA-04, RF-PIA-07, RF-PAG-05):
 * elenco con avanzamento, rate, incassi sul percorso, generazione delle sedute e nuovo percorso.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  addSessionsToLine,
  deletePlanPayment,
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
  WarningText,
} from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { useDbQuery } from '../shared/useDbQuery';
import { GeneratePanel } from './GeneratePanel';
import { PlanForm } from './PlanForm';

const p = it.plans;

function Bar({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <View
      style={styles.bar}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <View style={[styles.barFill, { width: `${pct}%` }]} />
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

function PlanCard({
  detail,
  onRenewed,
}: {
  detail: PlanDetail;
  onRenewed: (planId: string) => void;
}) {
  const [mode, setMode] = useState<'view' | 'generate' | 'pay' | 'add' | 'renew'>('view');
  const [renewFrom, setRenewFrom] = useState(formatItalianDate(instantToLocalDate(new Date())));
  const [message, setMessage] = useState<string | null>(null);
  const { plan, progress, lines } = detail;
  const active = plan.status === 'active';
  const advanceLabel = plan.paymentMode === 'installments' ? p.recordInstallment : p.recordAdvance;

  return (
    <Card>
      <View style={styles.header}>
        <Text style={styles.title}>{plan.title}</Text>
        <Text style={styles.badge}>
          {p.status[plan.status]} · {p.modes[plan.paymentMode]}
        </Text>
      </View>
      <Body small>{p.progressSessions(progress.done, progress.total)}</Body>
      <Bar value={progress.done} total={progress.total} />
      <Body small>
        {p.progressMoney(formatEuro(detail.paidCents), formatEuro(detail.totalCents))}
      </Body>
      <Bar value={detail.paidCents} total={detail.totalCents} />
      {lines.map((l) => {
        const lp = progress.lines.find((x) => x.lineId === l.id);
        return (
          <Body key={l.id} small muted>
            {l.treatmentName}: {lp?.done ?? 0}/{l.sessionsCount} · {p.booked(lp?.booked ?? 0)} ·{' '}
            {p.toBook(lp?.toBook ?? 0)} · {formatEuro(l.agreedPriceCents)}
          </Body>
        );
      })}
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
              label={detail.savedSlots.length ? p.generateNext : p.generate}
              variant="tonal"
              onPress={() => {
                setMessage(null);
                setMode('generate');
              }}
            />
          ) : null}
          <Button label={advanceLabel} variant="secondary" onPress={() => setMode('pay')} />
          <Button
            label={p.addSessions}
            variant="text"
            onPress={() => {
              setMessage(null);
              setMode('add');
            }}
          />
          <Button label={p.renew} variant="text" onPress={() => setMode('renew')} />
        </Row>
      )}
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
      <Card>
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
        <Card>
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
      <Row>
        <Button label={p.new} variant="tonal" onPress={() => setCreating(true)} />
      </Row>
      {plans.length === 0 ? (
        <Card>
          <Body muted>{p.none}</Body>
        </Card>
      ) : null}
      {plans.map((d) => (
        <PlanCard key={d.plan.id} detail={d} onRenewed={(id) => setGenerateFor(id)} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  title: { flex: 1, fontFamily: fontFamily.semibold, fontSize: font.heading, color: colors.text },
  badge: {
    fontFamily: fontFamily.medium,
    fontSize: font.small,
    color: colors.primary,
    backgroundColor: colors.primaryContainer,
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.divider, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.primary },
  section: {
    marginTop: spacing.xs,
    fontFamily: fontFamily.medium,
    fontSize: font.small,
    color: colors.textMuted,
  },
  payment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inner: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
