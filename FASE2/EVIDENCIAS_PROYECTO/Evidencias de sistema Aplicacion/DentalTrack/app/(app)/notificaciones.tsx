import { useState } from 'react';
import { router } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import type { DesignReminder } from '@/design/mobile/model';
import { formatDateTimeSpanish } from '@/features/followup/followupHelpers';
import { Icon, ListRow, Screen, Section, StateView, Text } from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

export default function NotificationsScreen() {
  const { activePatient, workspace, commitWorkspace } = useAppSession();
  const [markingAll, setMarkingAll] = useState(false);
  const [missingSourceMessage, setMissingSourceMessage] = useState<string | null>(null);

  const reminders = activePatient?.reminders ?? [];
  const notificationsEnabled = workspace?.notificationsEnabled ?? true;
  const readIds = new Set(workspace?.readNotificationIds ?? []);

  const unreadIds = reminders
    .filter((reminder) => reminder.enabled !== false && !readIds.has(reminder.id))
    .map((reminder) => reminder.id);

  const markIdsRead = async (ids: readonly string[]) => {
    if (!workspace || ids.length === 0) return;
    await commitWorkspace((current) => {
      const merged = Array.from(new Set([...(current.readNotificationIds ?? []), ...ids]));
      return { ...current, readNotificationIds: merged };
    });
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadIds.length === 0) return;
    setMarkingAll(true);
    setMissingSourceMessage(null);
    try {
      await markIdsRead(unreadIds);
    } catch {
      // No se bloquea la bandeja si falla el marcado local
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenReminder = async (reminder: DesignReminder) => {
    setMissingSourceMessage(null);
    if (!readIds.has(reminder.id)) {
      try {
        await markIdsRead([reminder.id]);
      } catch {
        // Conserva navegación incluso si el marcado de leído falla
      }
    }

    if (!activePatient) return;

    if (reminder.kind === 'medicine' && reminder.sourceId) {
      const rxExists = activePatient.prescriptions.some(
        (item) => item.id === reminder.sourceId,
      );
      if (rxExists) {
        router.push(`/receta/${reminder.sourceId}` as never);
        return;
      }
      setMissingSourceMessage(
        'La receta de origen ya no está disponible en este perfil. Puedes gestionar el aviso en Recordatorios.',
      );
      return;
    }

    if (reminder.kind === 'care' && reminder.sourceId) {
      const sessionExists = activePatient.sessions.some(
        (item) => item.id === reminder.sourceId,
      );
      if (sessionExists) {
        router.push(`/sesion/${reminder.sourceId}` as never);
        return;
      }
    }

    router.push('/(app)/recordatorios');
  };

  return (
    <Screen scroll>
      <StateView
        kind="empty"
        icon="bell"
        inline
        title={notificationsEnabled ? 'Avisos en la app activados' : 'Avisos en la app pausados'}
        body="Esta bandeja muestra los avisos registrados para el paciente activo. Los permisos y alarmas del sistema se gestionan en Ajustes del dispositivo."
        action={{
          label: 'Ir a preferencias',
          onPress: () => router.push('/(app)/perfil'),
        }}
      />

      {missingSourceMessage ? (
        <StateView
          kind="empty"
          icon="info"
          inline
          title="Registro de origen no disponible"
          body={missingSourceMessage}
          action={{
            label: 'Abrir recordatorios',
            onPress: () => router.push('/(app)/recordatorios'),
          }}
        />
      ) : null}

      {reminders.length === 0 ? (
        <StateView
          kind="empty"
          icon="timer"
          title="No tienes avisos registrados"
          body="Cuando configures un temporizador o un horario de medicamento para este perfil, lo verás aquí."
          action={{
            label: 'Ir a Recordatorios',
            onPress: () => router.push('/(app)/recordatorios'),
          }}
        />
      ) : (
        <Section
          title={`Avisos de ${activePatient?.name ?? 'este perfil'}`}
          action={
            unreadIds.length > 0
              ? {
                  label: markingAll ? 'Marcando…' : 'Marcar leídos',
                  onPress: () => {
                    void handleMarkAllRead();
                  },
                }
              : undefined
          }
          inset
        >
          {reminders.map((reminder, index) => {
            const iconName =
              reminder.kind === 'medicine'
                ? 'pill'
                : reminder.kind === 'care'
                  ? 'note'
                  : 'timer';
            const isUnread = reminder.enabled !== false && !readIds.has(reminder.id);
            const statusText =
              reminder.enabled === false
                ? 'Pausado'
                : Platform.OS === 'web'
                  ? 'Plan guardado en web'
                  : reminder.nativeStatus === 'scheduled'
                    ? 'Programado en dispositivo'
                    : 'Plan guardado';
            const whenText = formatDateTimeSpanish(reminder.at);

            return (
              <ListRow
                key={reminder.id}
                title={reminder.title}
                subtitle={`${statusText} · ${whenText}`}
                leading={
                  <View style={styles.leadingWrap}>
                    <Icon
                      name={iconName}
                      size={size.iconSmall}
                      tone={isUnread ? 'brand' : 'muted'}
                    />
                    {isUnread ? <View style={styles.unreadDot} /> : null}
                  </View>
                }
                trailing="chevron"
                onPress={() => {
                  void handleOpenReminder(reminder);
                }}
                divider={index < reminders.length - 1}
              />
            );
          })}
        </Section>
      )}

      <Text variant="footnote" tone="muted">
        Cambiar de paciente en la cabecera muestra únicamente los avisos correspondientes al perfil elegido.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  leadingWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: -space[1],
    right: -space[1],
    width: space[2],
    height: space[2],
    borderRadius: radius.pill,
    backgroundColor: color.brand,
  },
});
