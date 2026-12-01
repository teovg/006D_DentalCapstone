import { useMemo, useRef, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { codesFor, updatePatient } from '@/design/mobile/model';
import {
  appointmentStatusLabel,
  formatDateTimeSpanish,
  isPastUnconfirmedAppointment,
  readSingleParam,
} from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Button,
  Dialog,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  Text,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

export default function AppointmentDetailScreen() {
  const params = useLocalSearchParams<{ appointmentId?: string | string[] }>();
  const appointmentId = readSingleParam(params.appointmentId);

  const { activePatient, workspace, commitWorkspace } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [nowMs] = useState(() => Date.now());

  const appointment = useMemo(
    () => activePatient?.appointments.find((item) => item.id === appointmentId) ?? null,
    [activePatient, appointmentId],
  );

  const linkedTreatment = useMemo(
    () =>
      appointment?.treatmentId
        ? activePatient?.treatments.find((item) => item.id === appointment.treatmentId) ?? null
        : null,
    [activePatient, appointment],
  );

  const linkedSession = useMemo(
    () =>
      appointment
        ? activePatient?.sessions.find((item) => item.appointmentId === appointment.id) ?? null
        : null,
    [activePatient, appointment],
  );

  const handleConfirmCancel = async () => {
    if (!appointment || !activePatient || busyRef.current) return;
    busyRef.current = true;
    setCancelling(true);
    setCancelError(null);
    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          appointments: patient.appointments.map((item) =>
            item.id === appointment.id ? { ...item, status: 'cancelled' } : item,
          ),
        })),
      );
      setConfirmCancelOpen(false);
    } catch (err) {
      setCancelError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos cancelar esta cita. Intenta nuevamente.',
      );
    } finally {
      busyRef.current = false;
      setCancelling(false);
    }
  };

  if (!activePatient || !appointment) {
    return (
      <>
        <Stack.Screen options={{ title: 'Cita' }} />
        <Screen>
          <StateView
            kind="empty"
            icon="calendar"
            title="Esta cita ya no está disponible"
            body="Puede pertenecer a otro perfil o haber sido eliminada."
            action={{
              label: 'Volver a Seguimiento',
              onPress: () => safeBack('/(app)/(tabs)/seguimiento'),
            }}
          />
        </Screen>
      </>
    );
  }

  const toothCodes = codesFor(appointment.toothIds, numbering);
  const statusText = appointmentStatusLabel(appointment, nowMs);
  const isPastUnconfirmed = isPastUnconfirmedAppointment(appointment, nowMs);
  const canRecordSession = appointment.status === 'scheduled';
  const canEdit = appointment.status !== 'completed';

  return (
    <>
      <Stack.Screen options={{ title: appointment.title }} />
      <Screen
        scroll
        footer={
          canRecordSession ? (
            <Button
              variant="primary"
              icon="check"
              label="Registrar atención"
              onPress={() =>
                router.push({
                  pathname: '/(app)/sesion/registrar',
                  params: { citaId: appointment.id },
                })
              }
            />
          ) : undefined
        }
      >
        {isPastUnconfirmed ? (
          <StateView
            kind="empty"
            inline
            icon="clock"
            title="Fecha pasada sin atención confirmada"
            body="Que la fecha haya pasado no significa que la atención se haya realizado. Regístrala explícitamente si asististe."
          />
        ) : null}

        {cancelError ? (
          <StateView
            kind="error"
            inline
            title="No pudimos actualizar la cita"
            body={cancelError}
          />
        ) : null}

        <Section title="Datos de la cita" inset>
          <ListRow
            title="Fecha y hora"
            value={formatDateTimeSpanish(appointment.at)}
            trailing="value"
            leading={<Icon name="calendar" size={size.iconSmall} tone="brand" />}
            divider
          />
          <ListRow
            title="Estado"
            value={statusText}
            trailing="value"
            divider
          />
          <ListRow
            title="Motivo"
            subtitle={appointment.title}
            trailing="none"
            divider
          />
          <ListRow
            title="Lugar o clínica"
            value={appointment.place || 'No informado'}
            trailing="value"
            divider
          />
          <ListRow
            title="Profesional"
            value={appointment.professional || 'No informado'}
            trailing="value"
            divider
          />
          <ListRow
            title="Piezas vinculadas"
            value={toothCodes || 'General / sin piezas'}
            trailing="value"
          />
        </Section>

        {linkedTreatment ? (
          <Section title="Tratamiento vinculado" inset>
            <ListRow
              title={linkedTreatment.title}
              leading={<Icon name="tooth" size={size.iconSmall} tone="brand" />}
              trailing="chevron"
              onPress={() => router.push(`/tratamiento/${linkedTreatment.id}` as never)}
            />
          </Section>
        ) : null}

        {linkedSession ? (
          <Section title="Atención registrada" inset>
            <ListRow
              title={linkedSession.title}
              subtitle={`${formatDateTimeSpanish(linkedSession.at)} · ${linkedSession.professional || 'Profesional no informado'}`}
              leading={<Icon name="check" size={size.iconSmall} tone="brand" />}
              trailing="chevron"
              onPress={() => router.push(`/sesion/${linkedSession.id}` as never)}
            />
          </Section>
        ) : null}

        <View style={styles.secondaryActions}>
          {canEdit ? (
            <Button
              variant="secondary"
              icon="edit"
              label="Editar cita"
              onPress={() =>
                router.push({
                  pathname: '/(app)/cita/editar',
                  params: { id: appointment.id },
                })
              }
            />
          ) : null}

          {appointment.status === 'scheduled' ? (
            <Button
              variant="destructive"
              label="Cancelar cita"
              onPress={() => setConfirmCancelOpen(true)}
            />
          ) : null}
        </View>
      </Screen>

      <Dialog
        variant="confirm"
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title="¿Cancelar esta cita?"
        destructive
        secondaryAction={{
          label: 'Mantener cita',
          onPress: () => setConfirmCancelOpen(false),
          disabled: cancelling,
        }}
        primaryAction={{
          label: 'Cancelar cita',
          loading: cancelling,
          disabled: cancelling,
          onPress: () => {
            void handleConfirmCancel();
          },
        }}
      >
        <Text variant="body" tone="secondary">
          La cita quedará marcada como cancelada en tu historial y dejará de aparecer como próxima visita.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  secondaryActions: {
    gap: space[3],
  },
});
