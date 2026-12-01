import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  countDemoMonthlyScans,
  PLAN_QUOTAS,
  summarizePlan,
  type PlanId,
} from '@/features/profile/profileHelpers';
import {
  Button,
  Icon,
  ListRow,
  Progress,
  Screen,
  Section,
  Segmented,
  StateView,
  Text,
  type SegmentedOption,
} from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

const DEMO_PLAN_OPTIONS: readonly SegmentedOption<PlanId>[] = [
  { value: 'free', label: 'Free (6/mes)' },
  { value: 'premium', label: 'Premium (20/mes)' },
];

export default function PlanScreen() {
  const { workspace, mode, commitWorkspace } = useAppSession();
  const [updatingDemoPlan, setUpdatingDemoPlan] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentPlan: PlanId = workspace?.plan === 'premium' ? 'premium' : 'free';
  const demoUsedCount = useMemo(
    () => countDemoMonthlyScans(workspace),
    [workspace],
  );
  const summary = useMemo(
    () => summarizePlan(currentPlan, mode, demoUsedCount),
    [currentPlan, demoUsedCount, mode],
  );

  const handleDemoPlanSwitch = async (nextPlan: PlanId) => {
    if (mode !== 'local-demo' || updatingDemoPlan || !workspace || nextPlan === currentPlan) {
      return;
    }
    setError(null);
    setNotice(null);

    if (nextPlan === 'free' && workspace.patients.length > 1) {
      setNotice(
        'Conservamos los perfiles familiares existentes; cambiar a Free no elimina dependientes ni sus registros. Puedes volver a Premium cuando quieras explorar el alta.',
      );
    }

    setUpdatingDemoPlan(true);
    try {
      await commitWorkspace((current) => ({
        ...current,
        plan: nextPlan,
      }));
      if (nextPlan === 'premium') {
        setNotice('Vista cambiada a Plan Premium en modo demostración local (sin cobros).');
      } else if (workspace.patients.length <= 1) {
        setNotice('Vista cambiada a Plan Free en modo demostración local.');
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos actualizar la vista del plan de demostración.',
      );
    } finally {
      setUpdatingDemoPlan(false);
    }
  };

  return (
    <Screen scroll>
      {mode === 'local-demo' ? (
        <StateView
          kind="offline"
          icon="device"
          inline
          title="Demostración local de planes"
          body="Puedes explorar las vistas Free y Premium aquí sin cobros ni conexión. El plan y el cupo mensual reales se controlan en servidor."
        />
      ) : null}

      {error ? (
        <StateView
          kind="error"
          inline
          title="No pudimos cambiar la vista"
          body={error}
        />
      ) : null}

      {notice ? (
        <Text variant="footnote" tone="brand">
          {notice}
        </Text>
      ) : null}

      <Section title="Tu plan actual">
        <View style={styles.planHeader}>
          <Text variant="title">{summary.label}</Text>
          <View style={styles.planBadge}>
            <Text variant="footnote" tone="brand" numeric>
              {summary.monthlyLimit} lecturas/mes
            </Text>
          </View>
        </View>

        <Text variant="callout" tone="secondary">
          {summary.plan === 'premium'
            ? 'Incluye 20 lecturas OCR combinadas por mes, Modo Familiar y experiencia sin anuncios.'
            : 'Incluye 6 lecturas OCR combinadas por mes y tu perfil dental individual completo.'}
        </Text>

        <View style={styles.quotaGrid}>
          <View style={styles.quotaCell}>
            <Text variant="footnote" tone="muted">
              Cupo mensual
            </Text>
            <Text variant="headline" numeric>
              {summary.monthlyLimit}
            </Text>
          </View>
          <View style={styles.quotaCell}>
            <Text variant="footnote" tone="muted">
              Usadas este mes
            </Text>
            <Text variant="headline" numeric>
              {summary.used !== null ? String(summary.used) : '—'}
            </Text>
          </View>
          <View style={styles.quotaCell}>
            <Text variant="footnote" tone="muted">
              Restantes
            </Text>
            <Text variant="headline" numeric>
              {summary.remaining !== null ? String(summary.remaining) : '—'}
            </Text>
          </View>
        </View>

        {summary.used !== null && summary.remaining !== null ? (
          <Progress
            value={summary.used}
            max={summary.monthlyLimit}
            label={`${summary.used} de ${summary.monthlyLimit} lecturas usadas · ${summary.remaining} restantes (demostración local)`}
          />
        ) : (
          <Text variant="footnote" tone="muted">
            El contador mensual de servidor todavía no está habilitado para esta cuenta; cuando esté activo, verás aquí tus lecturas usadas y restantes.
          </Text>
        )}

        <Text variant="footnote" tone="secondary" numeric>
          Renovación mensual: {summary.renewalLabel} (zona America/Santiago). Presupuestos y recetas comparten el mismo cupo por cuenta.
        </Text>

        {summary.familyEnabled ? (
          <Button
            variant="secondary"
            icon="family"
            label="Administrar perfiles familiares"
            onPress={() => router.push('/(app)/perfil/familia')}
          />
        ) : null}
      </Section>

      {mode === 'local-demo' ? (
        <Section title="Explorar vista de plan (demostración)">
          <Segmented
            options={DEMO_PLAN_OPTIONS}
            value={currentPlan}
            onChange={(next) => {
              void handleDemoPlanSwitch(next);
            }}
            role="choice"
            accessibilityLabel="Explorar vista de plan en demostración local"
            disabled={updatingDemoPlan}
          />
          <Text variant="footnote" tone="muted">
            Solo cambia la vista local para evaluar los recorridos Free y Premium. No existe pasarela de pago ni activación comercial.
          </Text>
        </Section>
      ) : null}

      <Section title="Plan Free" inset>
        <ListRow
          title="Perfil individual"
          subtitle="Un perfil personal con odontograma, agenda, tratamientos, pagos, recetas y ayuda contextual."
          leading={<Icon name="user" size={size.iconSmall} tone="muted" />}
          trailing="none"
          divider
        />
        <ListRow
          title={`${PLAN_QUOTAS.free} lecturas OCR al mes`}
          subtitle="Presupuestos y recetas combinados por cuenta. El registro manual permanece disponible sin cuota."
          leading={<Icon name="documents" size={size.iconSmall} tone="muted" />}
          trailing="none"
          divider
        />
        <ListRow
          title="Publicidad"
          subtitle="Puede incorporar anuncios no intrusivos en versiones futuras; nunca sobre datos clínicos ni al revisar OCR."
          leading={<Icon name="info" size={size.iconSmall} tone="muted" />}
          trailing="none"
        />
      </Section>

      <Section title="Plan Premium" inset>
        <ListRow
          title="Modo Familiar"
          subtitle="Administra tu perfil personal y perfiles dependientes con fichas dentales completamente separadas."
          leading={<Icon name="family" size={size.iconSmall} tone="brand" />}
          trailing="none"
          divider
        />
        <ListRow
          title={`${PLAN_QUOTAS.premium} lecturas OCR al mes`}
          subtitle="Cupo mensual combinado por cuenta para presupuestos y recetas."
          leading={<Icon name="documents" size={size.iconSmall} tone="brand" />}
          trailing="none"
          divider
        />
        <ListRow
          title="Sin anuncios"
          subtitle="Experiencia sin publicidad y con la misma privacidad local ADR-001 para tus originales."
          leading={<Icon name="shield" size={size.iconSmall} tone="brand" />}
          trailing="none"
        />
      </Section>

      <Section title="Condiciones del servicio">
        <Text variant="footnote" tone="secondary">
          El plan efectivo se asigna desde el servidor. Esta versión no incluye precios comerciales ni pasarela de compra, y ningún plan ofrece lecturas sin límite ni respaldo en la nube de archivos originales.
        </Text>
        <Text variant="footnote" tone="secondary">
          Si tu cuenta vuelve a Plan Free, tus perfiles familiares, registros confirmados y copias locales nunca se eliminan automáticamente.
        </Text>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    flexWrap: 'wrap',
  },
  planBadge: {
    backgroundColor: color.brandSoft,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  quotaGrid: {
    flexDirection: 'row',
    gap: space[2],
  },
  quotaCell: {
    flex: 1,
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
    gap: space[1],
  },
});
