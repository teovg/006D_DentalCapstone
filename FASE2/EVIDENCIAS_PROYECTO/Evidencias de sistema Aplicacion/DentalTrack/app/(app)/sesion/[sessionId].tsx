import { useMemo } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { codesFor } from '@/design/mobile/model';
import {
  formatDateTimeSpanish,
  readSingleParam,
} from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Button,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  Text,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

export default function SessionDetailScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = readSingleParam(params.sessionId);

  const { activePatient, workspace } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const sessionItem = useMemo(
    () => activePatient?.sessions.find((item) => item.id === sessionId) ?? null,
    [activePatient, sessionId],
  );

  const linkedTreatment = useMemo(
    () =>
      sessionItem?.treatmentId
        ? activePatient?.treatments.find((item) => item.id === sessionItem.treatmentId) ?? null
        : null,
    [activePatient, sessionItem],
  );

  const linkedCares = useMemo(() => {
    if (!activePatient || !sessionItem) return [];
    return activePatient.reminders.filter(
      (item) => item.kind === 'care' && item.sourceId === sessionItem.id,
    );
  }, [activePatient, sessionItem]);

  if (!activePatient || !sessionItem) {
    return (
      <>
        <Stack.Screen options={{ title: 'Atención' }} />
        <Screen>
          <StateView
            kind="empty"
            icon="note"
            title="Atención no disponible"
            body="No encontramos este registro en el perfil activo."
            action={{
              label: 'Volver',
              onPress: () => safeBack('/(app)/(tabs)/seguimiento'),
            }}
          />
        </Screen>
      </>
    );
  }

  const toothCodes = codesFor(sessionItem.toothIds, numbering);

  return (
    <>
      <Stack.Screen options={{ title: sessionItem.title }} />
      <Screen scroll>
        <Section title="Datos de la atención" inset>
          <ListRow
            title="Fecha y hora"
            value={formatDateTimeSpanish(sessionItem.at)}
            trailing="value"
            leading={<Icon name="check" size={size.iconSmall} tone="brand" />}
            divider
          />
          <ListRow
            title="Profesional"
            value={sessionItem.professional || 'No informado'}
            trailing="value"
            divider
          />
          <ListRow
            title="Clínica o lugar"
            value={sessionItem.place || 'No informado'}
            trailing="value"
            divider
          />
          <ListRow
            title="Piezas atendidas"
            value={toothCodes || 'General / sin piezas'}
            trailing="value"
            divider={Boolean(linkedTreatment)}
          />
          {linkedTreatment ? (
            <ListRow
              title="Tratamiento"
              subtitle={linkedTreatment.title}
              leading={<Icon name="tooth" size={size.iconSmall} tone="brand" />}
              trailing="chevron"
              onPress={() => router.push(`/tratamiento/${linkedTreatment.id}` as never)}
            />
          ) : null}
        </Section>

        {/* Notas personales y audio (V18) */}
        <Section
          title="Notas personales"
          action={{
            label: sessionItem.notes.trim() || sessionItem.audioName ? 'Editar' : 'Añadir',
            onPress: () => router.push(`/nota/${sessionItem.id}` as never),
          }}
        >
          {sessionItem.notes.trim() ? (
            <Text variant="body" tone="default">
              {sessionItem.notes.trim()}
            </Text>
          ) : (
            <Text variant="callout" tone="secondary">
              No has guardado notas escritas para esta atención.
            </Text>
          )}

          {sessionItem.audioName ? (
            <View style={styles.audioSummary}>
              <Icon name="mic" size={size.iconSmall} tone="brand" />
              <Text variant="footnote" tone="secondary" style={styles.flexOne}>
                {`Audio local: ${sessionItem.audioName}`}
              </Text>
            </View>
          ) : null}

          <Button
            variant="secondary"
            icon="note"
            label="Abrir notas y audio"
            onPress={() => router.push(`/nota/${sessionItem.id}` as never)}
          />
        </Section>

        {/* Indicaciones y cuidados (V19) */}
        <Section
          title="Indicaciones y cuidados"
          action={{
            label: 'Añadir',
            onPress: () =>
              router.push({
                pathname: '/(app)/cuidado/editar',
                params: { sesionId: sessionItem.id },
              }),
          }}
          inset={linkedCares.length > 0}
        >
          {linkedCares.length > 0 ? (
            linkedCares.map((care, index) => {
              const originLabel =
                care.origin === 'professional'
                  ? 'Indicación profesional'
                  : 'Nota personal';
              const statusLabel = care.enabled === false ? 'Finalizada' : 'Vigente';
              const scheduleLabel = care.careSchedule?.times.length
                ? `Horarios: ${care.careSchedule.times.join(', ')}`
                : 'Sin horario fijo';

              return (
                <ListRow
                  key={care.id}
                  title={care.title}
                  subtitle={`${statusLabel} · ${originLabel} · ${scheduleLabel}`}
                  leading={
                    <Icon
                      name={care.careSchedule?.times.length ? 'clock' : 'note'}
                      size={size.iconSmall}
                      tone={care.enabled === false ? 'muted' : 'brand'}
                    />
                  }
                  trailing="chevron"
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/cuidado/editar',
                      params: { id: care.id },
                    })
                  }
                  divider={index < linkedCares.length - 1}
                />
              );
            })
          ) : sessionItem.care?.trim() ? (
            <View style={styles.legacyCareBlock}>
              <Text variant="body" tone="default">
                {sessionItem.care.trim()}
              </Text>
              <Button
                variant="secondary"
                label="Gestionar cuidado y horarios"
                onPress={() =>
                  router.push({
                    pathname: '/(app)/cuidado/editar',
                    params: { sesionId: sessionItem.id },
                  })
                }
              />
            </View>
          ) : (
            <View style={styles.legacyCareBlock}>
              <Text variant="callout" tone="secondary">
                No hay indicaciones ni cuidados registrados para esta atención.
              </Text>
              <Button
                variant="secondary"
                icon="plus"
                label="Registrar cuidado"
                onPress={() =>
                  router.push({
                    pathname: '/(app)/cuidado/editar',
                    params: { sesionId: sessionItem.id },
                  })
                }
              />
            </View>
          )}
        </Section>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  audioSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  flexOne: {
    flex: 1,
  },
  legacyCareBlock: {
    gap: space[3],
  },
});
