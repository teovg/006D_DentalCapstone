import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient, type DesignReminder } from '@/design/mobile/model';
import { formatDateTimeSpanish } from '@/features/followup/followupHelpers';
import { ReminderDialog } from '@/features/followup/ReminderDialog';
import { syncDeviceReminders } from '@/features/reminders/deviceReminders';
import { upcomingReminderTimes } from '@/features/reminders/reminderPlan';
import {
  Button,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  Text,
  type IconName,
} from '@/ui/kit';
import { color, size, space } from '@/ui/tokens';

function reminderIcon(reminder: DesignReminder): IconName {
  if (reminder.kind === 'medicine' || reminder.medicationSchedule) return 'pill';
  if (reminder.kind === 'care') return 'clock';
  return 'timer';
}

function reminderSummary(reminder: DesignReminder, nowMs: number): string {
  const parts: string[] = [];

  if (reminder.kind === 'care') {
    if (reminder.careSchedule?.times.length) {
      parts.push(`Diario: ${reminder.careSchedule.times.join(', ')}`);
    } else {
      parts.push('Cuidado activo sin hora fija');
    }
  } else if (reminder.medicationSchedule) {
    parts.push(
      `Cada ${reminder.medicationSchedule.intervalHours} h · ${reminder.medicationSchedule.days} días`,
    );
  } else {
    parts.push('Temporizador');
  }

  if (reminder.enabled !== false) {
    try {
      const next = upcomingReminderTimes(reminder, nowMs)[0];
      if (next) {
        parts.push(`Próximo: ${formatDateTimeSpanish(next)}`);
      }
    } catch {
      parts.push('Revisa horario');
    }
  } else {
    parts.push('Desactivado');
  }

  if (Platform.OS === 'web') {
    parts.push('Plan guardado en web');
  } else if (reminder.nativeStatus === 'scheduled') {
    parts.push('Programado en dispositivo');
  } else if (reminder.nativeStatus === 'denied') {
    parts.push('Permiso pendiente');
  } else if (reminder.nativeStatus === 'error') {
    parts.push('Revisar alarma');
  }

  return parts.join(' · ');
}

export default function RemindersListScreen() {
  const { activePatient, storageScope, commitWorkspace } = useAppSession();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{
    readonly open: boolean;
    readonly reminder?: DesignReminder;
  }>({ open: false });
  const [nowMs] = useState(() => Date.now());

  const { activeItems, pausedItems } = useMemo(() => {
    const all = activePatient?.reminders ?? [];
    return {
      activeItems: all.filter((item) => item.enabled !== false),
      pausedItems: all.filter((item) => item.enabled === false),
    };
  }, [activePatient]);

  const handleToggle = async (reminder: DesignReminder, nextEnabled: boolean) => {
    if (!activePatient || busyId !== null) return;
    setBusyId(reminder.id);
    setError(null);
    setFeedback(null);

    const updatedReminder: DesignReminder = {
      ...reminder,
      enabled: nextEnabled,
    };

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          reminders: patient.reminders.map((item) =>
            item.id === reminder.id ? updatedReminder : item,
          ),
        })),
      );

      const scope = `${storageScope}::${activePatient.id}`;
      const deviceResult = await syncDeviceReminders(updatedReminder, scope);

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          reminders: patient.reminders.map((item) =>
            item.id === reminder.id
              ? { ...item, nativeStatus: deviceResult.status }
              : item,
          ),
        })),
      );

      setFeedback(
        `${nextEnabled ? 'Aviso activado' : 'Aviso desactivado'}. ${deviceResult.message}`,
      );
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos cambiar el estado de este aviso.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const openEditor = (reminder: DesignReminder) => {
    if (reminder.kind === 'care') {
      router.push({
        pathname: '/(app)/cuidado/editar',
        params: { id: reminder.id },
      });
    } else {
      setDialogState({ open: true, reminder });
    }
  };

  const reminderGroups = useMemo(
    () =>
      [
        { key: 'active', title: 'Activos', items: activeItems },
        { key: 'paused', title: 'Desactivados', items: pausedItems },
      ].filter((group) => group.items.length > 0),
    [activeItems, pausedItems],
  );

  const hasAny = reminderGroups.length > 0;

  return (
    <>
      <Screen
        scroll
        footer={
          <Button
            testID="reminders-new-button"
            variant="primary"
            icon="plus"
            label="Nuevo aviso"
            onPress={() => setDialogState({ open: true })}
          />
        }
      >
      <StateView
        kind="empty"
        inline
        icon={Platform.OS === 'web' ? 'device' : 'bell'}
        title={Platform.OS === 'web' ? 'Planes en versión web' : 'Avisos del dispositivo'}
        body={
          Platform.OS === 'web'
            ? 'En la web se guarda el plan; no suena una alarma del teléfono.'
            : 'Activar o pausar aquí actualiza tu ficha e intenta sincronizar las alarmas locales de este dispositivo.'
        }
      />

      {feedback ? (
        <Text variant="footnote" tone="brand">
          {feedback}
        </Text>
      ) : null}

      {error ? (
        <StateView
          kind="error"
          inline
          title="No pudimos actualizar el aviso"
          body={error}
        />
      ) : null}

      {!hasAny ? (
        <StateView
          kind="empty"
          icon="timer"
          title="Sin recordatorios ni cuidados"
          body="Crea un temporizador, configura el horario de un medicamento o guarda un cuidado diario."
        />
      ) : (
        reminderGroups.map((group) => (
          <Section key={group.key} title={group.title} inset>
            {group.items.map((reminder, index) => (
              <View key={reminder.id}>
                <ListRow
                  title={reminder.title}
                  subtitle={reminderSummary(reminder, nowMs)}
                  leading={
                    <Icon
                      name={reminderIcon(reminder)}
                      size={size.iconSmall}
                      tone={reminder.enabled === false ? 'muted' : 'brand'}
                    />
                  }
                  trailing="switch"
                  switchValue={reminder.enabled !== false}
                  disabled={busyId === reminder.id}
                  onSwitchChange={(next) => {
                    void handleToggle(reminder, next);
                  }}
                />
                <View style={styles.editRow}>
                  <Button
                    variant="ghost"
                    icon="edit"
                    label="Editar horario o detalle"
                    disabled={busyId === reminder.id}
                    onPress={() => openEditor(reminder)}
                  />
                </View>
                {index < group.items.length - 1 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </Section>
        ))
      )}
      </Screen>

      {dialogState.open ? (
        <ReminderDialog
          key={dialogState.reminder?.id ?? 'new'}
          open
          onClose={() => setDialogState({ open: false })}
          {...(dialogState.reminder ? { existingReminder: dialogState.reminder } : {})}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  editRow: {
    alignItems: 'flex-start',
    paddingHorizontal: space[4],
    paddingBottom: space[2],
  },
  divider: {
    height: 1,
    backgroundColor: color.line,
    marginLeft: space[4],
  },
});
