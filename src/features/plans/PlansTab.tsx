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
  futureSessionsOfPlan,
  planChanges,
  reopenPlan,
  patientPlans,
  renewPlan,
  type PlanDetail,
} from '../../application/plans';
import { appContext, runCommand } from '../../application/runtime';
import type { PaymentRow } from '../../data/repositories/payments';
import { formatEuro } from '../../domain/money';
import { PAYMENT_METHOD_LABEL } from '../../domain/payments';
import {
  formatItalianDate,
  formatLocalDateShort,
  instantToLocalDate,
  parseItalianDate,
} from '../../domain/time';
import { serviceColor } from '../../domain/treatments';
import { it } from '../../i18n/it';
import { Body, Button, Card, ConfirmButton, Heading, Row, WarningText } from '../../ui/components';
import { colors, fontFamily, font, radius, spacing } from '../../ui/theme';
import { DateField } from '../shared/DateField';
import { useDbQuery } from '../shared/useDbQuery';
import { GeneratePanel } from './GeneratePanel';
import { LinesEditor, PaymentModeEditor, PlanInstallmentsEditor } from './PlanEditors';
import { PlanForm } from './PlanForm';
import { PlanPaymentForm } from './PlanPaymentForm';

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

/** Una riga dello storico delle modifiche (RF-PIA-05 CA5). */
function changeText(
  ch: ReturnType<typeof planChanges>[number],
  lines: PlanDetail['lines'],
): string {
  const date = formatLocalDateShort(instantToLocalDate(ch.changedAt));
  if (ch.field === 'line_added') return p.lineAdded(date, ch.newValue ?? '');
  if (ch.field === 'line_removed') return p.lineRemoved(date, ch.oldValue ?? '');
  const show = (v: string | null) => {
    if (v === null) return '';
    if (ch.field === 'agreed_price_cents') return formatEuro(Number(v));
    if (ch.field === 'status') return p.status[v as 'active'];
    if (ch.field === 'payment_mode') return p.modes[v as 'upfront'];
    return v;
  };
  const treatment = lines.find((l) => l.id === ch.planLineId)?.treatmentName ?? '';
  return p.historyRow(
    date,
    `${treatment} ${p.fields[ch.field] ?? ch.field}`.trim(),
    show(ch.oldValue),
    show(ch.newValue),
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
    'view' | 'generate' | 'pay' | 'add' | 'renew' | 'edit' | 'history' | 'mode' | 'installments'
  >('view');
  // Incasso da correggere; senza, il modulo ne registra uno nuovo.
  const [editingPayment, setEditingPayment] = useState<PaymentRow | undefined>();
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
      {active && detail.availableCents > 0 ? (
        <Body small>{p.available(formatEuro(detail.availableCents))}</Body>
      ) : null}
      {active && detail.installmentsOpen.overdue > 0 ? (
        <WarningText>{p.overdue(formatEuro(detail.installmentsOpen.overdue))}</WarningText>
      ) : null}
      {(active ? detail.installments : []).map((i) => (
        <Body key={i.number} small muted>
          {p.installmentRow(i.number, formatLocalDateShort(i.dueOn), formatEuro(i.amountCents))} ·{' '}
          {p.installmentState[i.state]}
        </Body>
      ))}
      {detail.installmentsGapCents !== 0 && mode === 'view' ? (
        <View style={styles.payment}>
          <View style={styles.flex}>
            <WarningText>
              {p.recalcNeeded(
                `${detail.installmentsGapCents > 0 ? '+' : '−'}${formatEuro(Math.abs(detail.installmentsGapCents))}`,
              )}
            </WarningText>
          </View>
          <Button
            compact
            label={p.recalc}
            variant="tonal"
            onPress={() => {
              setMessage(null);
              setMode('installments');
            }}
          />
        </View>
      ) : null}
      {detail.payments.length ? <Text style={styles.section}>{p.paymentsOnPlan}</Text> : null}
      {detail.payments.map((pay) => (
        <View key={pay.id} style={styles.payment}>
          <Body small>
            {formatLocalDateShort(pay.paidOn)} · {PAYMENT_METHOD_LABEL[pay.method]} ·{' '}
            {formatEuro(pay.amountCents)}
          </Body>
          <Button
            compact
            label={it.payments.edit}
            variant="text"
            onPress={() => {
              setMessage(null);
              setEditingPayment(pay);
              setMode('pay');
            }}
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
      ) : mode === 'mode' ? (
        <PaymentModeEditor detail={detail} onDone={() => setMode('view')} />
      ) : mode === 'installments' ? (
        <PlanInstallmentsEditor detail={detail} onDone={() => setMode('view')} />
      ) : mode === 'history' ? (
        <View style={styles.inner}>
          <Heading>{p.history}</Heading>
          {planChanges(appContext(), plan.id).map((ch) => (
            <Body key={ch.id} small muted>
              {changeText(ch, lines)}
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
        <View style={styles.inner}>
          <Heading>{editingPayment ? p.editPayment : advanceLabel}</Heading>
          <PlanPaymentForm
            key={editingPayment?.id ?? 'new'}
            detail={detail}
            payment={editingPayment}
            onDone={() => setMode('view')}
          />
        </View>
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
          {active ? (
            <Button
              compact
              label={advanceLabel}
              variant="secondary"
              onPress={() => {
                setMessage(null);
                setEditingPayment(undefined);
                setMode('pay');
              }}
            />
          ) : null}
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
            <>
              <Button compact label={p.editLines} variant="text" onPress={() => setMode('edit')} />
              {plan.paymentMode === 'installments' ? (
                <Button
                  compact
                  label={p.editInstallments}
                  variant="text"
                  onPress={() => setMode('installments')}
                />
              ) : null}
              <Button compact label={p.changeMode} variant="text" onPress={() => setMode('mode')} />
            </>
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
  inner: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
