import { useMemo, useRef, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { clp, codesFor, updatePatient } from '@/design/mobile/model';
import {
  findBudgetProcedure,
  formatShortDate,
  readSingleParam,
  TREATMENT_STATUS_OPTIONS,
  treatmentStatusLabel,
  type TreatmentStatus,
} from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Button,
  Chip,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  Text,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

export default function TreatmentDetailScreen() {
  const params = useLocalSearchParams<{ treatmentId?: string | string[] }>();
  const treatmentId = readSingleParam(params.treatmentId);

  const { activePatient, workspace, commitWorkspace } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const busyRef = useRef(false);

  const treatment = useMemo(
    () => activePatient?.treatments.find((item) => item.id === treatmentId) ?? null,
    [activePatient, treatmentId],
  );

  const budgetSource = useMemo(
    () =>
      activePatient && treatment?.procedureId
        ? findBudgetProcedure(activePatient, treatment.procedureId)
        : null,
    [activePatient, treatment],
  );

  const linkedSessions = useMemo(() => {
    if (!activePatient || !treatment) return [];
    return activePatient.sessions
      .filter((item) => item.treatmentId === treatment.id)
      .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  }, [activePatient, treatment]);

  const linkedAppointments = useMemo(() => {
    if (!activePatient || !treatment) return [];
    return activePatient.appointments
      .filter((item) => item.treatmentId === treatment.id && item.status === 'scheduled')
      .sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
  }, [activePatient, treatment]);

  const handleChangeStatus = async (nextStatus: TreatmentStatus) => {
    if (!activePatient || !treatment || treatment.status === nextStatus || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setSavingStatus(true);
    setStatusError(null);
    setStatusNotice(null);

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          treatments: patient.treatments.map((item) =>
            item.id === treatment.id ? { ...item, status: nextStatus } : item,
          ),
        })),
      );
      setStatusNotice(`Estado actualizado a ${treatmentStatusLabel(nextStatus).toLowerCase()}.`);
    } catch (err) {
      setStatusError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos actualizar el estado del tratamiento.',
      );
    } finally {
      busyRef.current = false;
      setSavingStatus(false);
    }
  };

  if (!activePatient || !treatment) {
    return (
      <>
        <Stack.Screen options={{ title: 'Tratamiento' }} />
        <Screen>
          <StateView
            kind="empty"
            icon="tooth"
            title="Tratamiento no disponible"
            body="Este tratamiento no se encontró en el perfil activo."
            action={{
              label: 'Volver',
              onPress: () => safeBack('/(app)/(tabs)/seguimiento?vista=tratamientos' as never),
            }}
          />
        </Screen>
      </>
    );
  }

  const toothCodes = codesFor(treatment.toothIds, numbering);
  const teethCsv = treatment.toothIds.join(',');

  return (
    <>
      <Stack.Screen options={{ title: treatment.title }} />
      <Screen
        scroll
        footer={
          <View style={styles.dockActions}>
            <Button
              variant="secondary"
              label="Registrar atención"
              onPress={() =>
                router.push({
                  pathname: '/(app)/sesion/registrar',
                  params: {
                    tratamientoId: treatment.id,
                    ...(teethCsv ? { piezas: teethCsv } : {}),
                  },
                })
              }
              style={styles.dockButton}
            />
            <Button
              variant="primary"
              label="Agendar cita"
              onPress={() =>
                router.push({
                  pathname: '/(app)/cita/editar',
                  params: {
                    tratamientoId: treatment.id,
                    ...(teethCsv ? { piezas: teethCsv } : {}),
                  },
                })
              }
              style={styles.dockButton}
            />
          </View>
        }
      >
        <Section title="Resumen" inset>
          <ListRow
            title="Piezas vinculadas"
            value={toothCodes || 'General / sin piezas'}
            trailing="value"
            divider
          />
          <ListRow
            title="Origen"
            value={budgetSource ? 'Presupuesto' : 'Tratamiento sin presupuesto'}
            trailing="value"
            divider={Boolean(budgetSource)}
          />
          {budgetSource ? (
            <ListRow
              title={budgetSource.budget.title}
              subtitle={`${budgetSource.row.title} · ${clp(budgetSource.row.amount)}`}
              leading={<Icon name="budget" size={size.iconSmall} tone="muted" />}
              trailing="chevron"
              onPress={() => router.push(`/presupuesto/${budgetSource.budget.id}` as never)}
            />
          ) : null}
        </Section>

        <Section title="Estado del tratamiento">
          <View style={styles.chipWrap}>
            {TREATMENT_STATUS_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={treatment.status === option.value}
                disabled={savingStatus}
                onPress={() => {
                  void handleChangeStatus(option.value);
                }}
              />
            ))}
          </View>

          <Text variant="footnote" tone="muted">
            Cambiar este estado es una decisión tuya: no registra pagos ni modifica el estado clínico de las piezas.
          </Text>

          {statusNotice ? (
            <Text variant="footnote" tone="brand">
              {statusNotice}
            </Text>
          ) : null}

          {statusError ? (
            <StateView
              kind="error"
              inline
              title="No pudimos guardar el estado"
              body={statusError}
            />
          ) : null}
        </Section>

        {linkedAppointments.length > 0 ? (
          <Section title="Citas vinculadas" inset>
            {linkedAppointments.map((appointment, index) => (
              <ListRow
                key={appointment.id}
                title={appointment.title}
                subtitle={`${formatShortDate(appointment.at)} · ${appointment.place || 'Lugar no informado'}`}
                leading={<Icon name="calendar" size={size.iconSmall} tone="brand" />}
                trailing="chevron"
                onPress={() => router.push(`/cita/${appointment.id}` as never)}
                divider={index < linkedAppointments.length - 1}
              />
            ))}
          </Section>
        ) : null}

        <Section
          title="Sesiones realizadas"
          inset={linkedSessions.length > 0}
        >
          {linkedSessions.length > 0 ? (
            linkedSessions.map((sessionItem, index) => (
              <ListRow
                key={sessionItem.id}
                title={sessionItem.title}
                subtitle={`${formatShortDate(sessionItem.at)} · ${sessionItem.professional || 'No informado'}`}
                leading={<Icon name="check" size={size.iconSmall} tone="brand" />}
                trailing="chevron"
                onPress={() => router.push(`/sesion/${sessionItem.id}` as never)}
                divider={index < linkedSessions.length - 1}
              />
            ))
          ) : (
            <Text variant="callout" tone="secondary">
              Aún no hay sesiones registradas en este tratamiento. Cada sesión conserva su propio profesional.
            </Text>
          )}
        </Section>

        {!budgetSource ? (
          <Button
            variant="ghost"
            icon="edit"
            label="Editar título o piezas"
            onPress={() =>
              router.push({
                pathname: '/(app)/tratamiento/nuevo',
                params: { id: treatment.id },
              })
            }
          />
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  dockActions: {
    flexDirection: 'row',
    gap: space[2],
  },
  dockButton: {
    flex: 1,
  },
});
