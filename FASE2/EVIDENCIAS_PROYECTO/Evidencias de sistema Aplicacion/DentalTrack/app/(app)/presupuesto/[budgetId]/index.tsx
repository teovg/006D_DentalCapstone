import { useEffect, useMemo, useRef, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { clp, codesFor, updatePatient } from '@/design/mobile/model';
import {
  formatDocumentDate,
  originalRecordId,
  originalStatusLabel,
  resolveDocumentOriginal,
  summarizeBudget,
  summarizeProcedurePayments,
  voidBudgetPayment,
  type OriginalAvailability,
} from '@/features/documents/documentHelpers';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Button,
  Dialog,
  Icon,
  ListRow,
  Progress,
  Screen,
  Section,
  StateView,
  StatusBadge,
  Text,
} from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

export default function BudgetDetailScreen() {
  const params = useLocalSearchParams<{ budgetId?: string | string[] }>();
  const budgetId = readSingleParam(params.budgetId);

  const { activePatient, workspace, storageScope, commitWorkspace } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const budget = useMemo(
    () => activePatient?.budgets.find((item) => item.id === budgetId) ?? null,
    [activePatient, budgetId],
  );

  const [originalCheck, setOriginalCheck] = useState<{
    readonly key: string;
    readonly availability: OriginalAvailability;
  } | null>(null);
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const originalCheckKey = budget
    ? `${storageScope}:${budget.id}:${budget.image}`
    : '';
  const originalAvailability: OriginalAvailability = !budget
    ? 'confirmed-only'
    : originalCheck && originalCheck.key === originalCheckKey
      ? originalCheck.availability
      : 'checking';

  useEffect(() => {
    let mounted = true;
    if (!budget) return;

    void resolveDocumentOriginal(
      storageScope,
      originalRecordId('budget', budget.id),
      budget.image,
    ).then((resolved) => {
      if (!mounted) return;
      setOriginalCheck({
        key: originalCheckKey,
        availability:
          resolved.status === 'device'
            ? 'device'
            : resolved.status === 'sample'
              ? 'sample'
              : 'confirmed-only',
      });
    });

    return () => {
      mounted = false;
    };
  }, [budget, originalCheckKey, storageScope]);

  const summary = useMemo(() => (budget ? summarizeBudget(budget) : null), [budget]);

  const voidTargetPayment = useMemo(
    () =>
      budget && voidTargetId
        ? budget.payments.find((payment) => payment.id === voidTargetId) ?? null
        : null,
    [budget, voidTargetId],
  );

  const handleConfirmVoidPayment = async () => {
    if (!activePatient || !budget || !voidTargetPayment || busyRef.current) return;
    busyRef.current = true;
    setVoiding(true);
    setActionError(null);

    try {
      const voidedAt = new Date().toISOString();
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          budgets: patient.budgets.map((item) =>
            item.id === budget.id
              ? voidBudgetPayment(item, voidTargetPayment.id, voidedAt)
              : item,
          ),
        })),
      );
      setVoidTargetId(null);
    } catch (err) {
      setActionError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos anular este abono. Inténtalo nuevamente.',
      );
    } finally {
      busyRef.current = false;
      setVoiding(false);
    }
  };

  if (!budget || !summary) {
    return (
      <>
        <Stack.Screen options={{ title: 'Presupuesto' }} />
        <Screen scroll>
          <StateView
            kind="empty"
            icon="budget"
            title="Presupuesto no disponible"
            body="No encontramos este presupuesto en el perfil activo."
            action={{
              label: 'Volver a Documentos',
              onPress: () => safeBack('/(app)/(tabs)/documentos'),
            }}
          />
        </Screen>
      </>
    );
  }

  const headerTitle = budget.title || 'Presupuesto';

  const hasOriginalOnDevice =
    originalAvailability === 'device' || originalAvailability === 'sample';

  return (
    <>
      <Stack.Screen options={{ title: headerTitle }} />

      <Screen
        scroll
        footer={
          <View style={styles.dockContent}>
            <Button
              variant="primary"
              label={
                summary.balance > 0 ? 'Registrar abono' : 'Presupuesto saldado'
              }
              disabled={summary.balance <= 0}
              onPress={() =>
                router.push({
                  pathname: '/(app)/presupuesto/[budgetId]/abono',
                  params: { budgetId: budget.id },
                })
              }
            />
          </View>
        }
      >
        {actionError ? (
          <StateView
            kind="error"
            inline
            title="No pudimos actualizar el presupuesto"
            body={actionError}
          />
        ) : null}

        {/* Resumen financiero (V25 + V26) */}
        <Section title={budget.clinic ? `Resumen · ${budget.clinic}` : 'Resumen financiero'}>
          <View style={styles.figuresRow}>
            <View style={styles.figureCol}>
              <Text variant="footnote" tone="muted">
                Total
              </Text>
              <Text variant="headline" tone="default" numeric>
                {clp(summary.total)}
              </Text>
            </View>
            <View style={styles.figureCol}>
              <Text variant="footnote" tone="muted">
                Pagado
              </Text>
              <Text variant="headline" tone="brand" numeric>
                {clp(summary.paid)}
              </Text>
            </View>
            <View style={styles.figureCol}>
              <Text variant="footnote" tone="muted">
                Saldo
              </Text>
              <Text variant="headline" tone="default" numeric>
                {clp(summary.balance)}
              </Text>
            </View>
          </View>

          {summary.paid > 0 ? (
            <View style={styles.breakdownRow}>
              <Text variant="footnote" tone="secondary" numeric>
                {`Abonos generales: ${clp(summary.generalPaid)} · Asignados a prestaciones: ${clp(summary.assignedPaid)}`}
              </Text>
            </View>
          ) : null}

          <Text variant="footnote" tone="muted">
            Los abonos son registros personales de pagos y no cambian el avance clínico ni la realización de las prestaciones.
          </Text>
        </Section>

        {/* Realización (V38) */}
        <Section title="Realización">
          <Progress
            value={summary.doneCount}
            max={Math.max(1, summary.totalProcedures)}
            label={`${summary.doneCount} de ${summary.totalProcedures} realizadas`}
          />
          <Text variant="footnote" tone="muted">
            Cada prestación se marca realizada al registrar su atención efectivamente efectuada.
          </Text>
        </Section>

        {/* Prestaciones (V25 + V38 + V37) */}
        <Section title={`Prestaciones (${budget.rows.length})`} inset>
          {budget.rows.map((row, index) => {
            const { assignedPaid } = summarizeProcedurePayments(budget, row);
            const scopeLabel = row.general
              ? 'Toda la dentición (General)'
              : `Pieza ${codesFor(row.toothIds, numbering) || '—'}`;

            return (
              <View key={row.id}>
                <View style={styles.procedureBlock}>
                  <View style={styles.procedureHeader}>
                    <View style={styles.flexOne}>
                      <Text variant="label" tone="default">
                        {row.title}
                      </Text>
                      <Text variant="footnote" tone="secondary" numeric>
                        {`${scopeLabel} · ${clp(row.amount)}`}
                      </Text>
                    </View>

                    {row.done ? (
                      <View style={styles.doneBadge}>
                        <Icon
                          name="check"
                          size={size.iconSmall}
                          tone="brand"
                          style={styles.doneBadgeIcon}
                        />
                        <Text variant="caption" tone="brand" numberOfLines={1}>
                          Realizada
                        </Text>
                      </View>
                    ) : (
                      <StatusBadge
                        kind="healthy"
                        size="sm"
                        label="Pendiente"
                      />
                    )}
                  </View>

                  {assignedPaid > 0 ? (
                    <Text variant="footnote" tone="brand" numeric>
                      {`Pago asignado explícitamente: ${clp(assignedPaid)}`}
                    </Text>
                  ) : null}

                  <View style={styles.procedureActions}>
                    {row.done && row.sessionId ? (
                      <Button
                        variant="secondary"
                        icon="check"
                        label="Ver atención"
                        onPress={() =>
                          router.push(`/sesion/${row.sessionId}` as never)
                        }
                        style={styles.flexOne}
                      />
                    ) : (
                      <Button
                        variant="secondary"
                        icon="check"
                        label="Registrar atención"
                        onPress={() =>
                          router.push({
                            pathname: '/(app)/sesion/registrar',
                            params: { prestacionId: row.id },
                          })
                        }
                        style={styles.flexOne}
                      />
                    )}

                    <Button
                      variant="ghost"
                      icon="info"
                      iconOnly
                      accessibilityLabel={`Qué significa ${row.title}`}
                      onPress={() =>
                        router.push({
                          pathname: '/(app)/que-significa',
                          params: {
                            termino: row.title,
                            origen: 'presupuesto',
                          },
                        })
                      }
                    />
                  </View>
                </View>

                {index < budget.rows.length - 1 ? (
                  <View style={styles.divider} />
                ) : null}
              </View>
            );
          })}
        </Section>

        {/* Abonos (V26) */}
        <Section title="Abonos registrados" inset={budget.payments.length > 0}>
          {budget.payments.length === 0 ? (
            <Text variant="callout" tone="secondary">
              No has registrado abonos para este presupuesto todavía.
            </Text>
          ) : (
            budget.payments.map((payment, index) => {
              const assignedRow = payment.procedureId
                ? budget.rows.find((row) => row.id === payment.procedureId)
                : null;
              const scopeText = assignedRow
                ? `Asignado a: ${assignedRow.title}`
                : 'Abono general al presupuesto';
              const isVoided = Boolean(payment.voidedAt);

              return (
                <View key={payment.id}>
                  <View style={styles.paymentBlock}>
                    <View style={styles.paymentTop}>
                      <View style={styles.flexOne}>
                        <Text
                          variant="label"
                          tone={isVoided ? 'muted' : 'default'}
                          numeric
                        >
                          {`${clp(payment.amount)} · ${formatDocumentDate(payment.date)}`}
                        </Text>
                        <Text variant="footnote" tone="secondary">
                          {scopeText}
                        </Text>
                        {payment.note ? (
                          <Text variant="footnote" tone="muted">
                            {payment.note}
                          </Text>
                        ) : null}
                        {isVoided ? (
                          <Text variant="footnote" tone="danger" numeric>
                            {`Abono anulado el ${formatDocumentDate(payment.voidedAt ?? '')}`}
                          </Text>
                        ) : null}
                      </View>

                      {!isVoided ? (
                        <Button
                          variant="ghost"
                          label="Anular abono"
                          onPress={() => setVoidTargetId(payment.id)}
                        />
                      ) : null}
                    </View>
                  </View>

                  {index < budget.payments.length - 1 ? (
                    <View style={styles.divider} />
                  ) : null}
                </View>
              );
            })
          )}
        </Section>

        {/* Original local ADR-001 (V29) */}
        <Section title="Original local" inset={hasOriginalOnDevice}>
          {hasOriginalOnDevice ? (
            <ListRow
              title="Ver original"
              subtitle={originalStatusLabel(originalAvailability)}
              leading={<Icon name="image" size={size.iconSmall} tone="brand" />}
              trailing="chevron"
              onPress={() =>
                router.push({
                  pathname: '/(app)/original/[documentId]',
                  params: { documentId: budget.id, tipo: 'budget' },
                })
              }
            />
          ) : originalAvailability === 'checking' ? (
            <StateView kind="loading" inline title="Comprobando original local…" />
          ) : (
            <StateView kind="missing-original" inline />
          )}
        </Section>
      </Screen>

      <Dialog
        variant="confirm"
        open={Boolean(voidTargetPayment)}
        onClose={() => {
          if (!voiding) setVoidTargetId(null);
        }}
        title="¿Anular este abono?"
        destructive
        secondaryAction={{
          label: 'Conservar',
          disabled: voiding,
          onPress: () => setVoidTargetId(null),
        }}
        primaryAction={{
          label: 'Anular abono',
          loading: voiding,
          disabled: voiding,
          onPress: () => {
            void handleConfirmVoidPayment();
          },
        }}
      >
        <Text variant="body" tone="secondary">
          {voidTargetPayment
            ? `El registro de ${clp(voidTargetPayment.amount)} quedará marcado como anulado para conservar la trazabilidad y se recalculará el saldo del presupuesto.`
            : ''}
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  dockContent: {
    width: '100%',
  },
  figuresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  figureCol: {
    flex: 1,
    minWidth: 92,
    gap: space[1],
  },
  breakdownRow: {
    paddingTop: space[2],
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  procedureBlock: {
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    gap: space[3],
  },
  procedureHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: color.brandSoft,
  },
  doneBadgeIcon: {
    transform: [{ scale: 0.72 }],
    marginHorizontal: -2,
  },
  procedureActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  paymentBlock: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[2],
  },
  paymentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  flexOne: {
    flex: 1,
    gap: space[1],
  },
  divider: {
    height: 1,
    backgroundColor: color.line,
    marginLeft: space[4],
  },
});
