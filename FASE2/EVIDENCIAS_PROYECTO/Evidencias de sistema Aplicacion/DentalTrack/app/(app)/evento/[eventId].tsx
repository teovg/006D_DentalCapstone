import { useMemo, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { useAppSession } from '@/app/AppSessionProvider';
import { codesFor } from '@/design/mobile/model';
import {
  buildTimelineEvents,
  formatDateTimeSpanish,
  readSingleParam,
  type TimelineEvent,
} from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Button,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  type IconName,
} from '@/ui/kit';
import { size } from '@/ui/tokens';

function decodeEventParam(raw: string): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function eventIcon(kind: TimelineEvent['kind']): IconName {
  switch (kind) {
    case 'session':
      return 'check';
    case 'appointment':
      return 'calendar';
    case 'budget':
    case 'payment':
      return 'budget';
    case 'prescription':
      return 'pill';
  }
}

function originActionLabel(kind: TimelineEvent['kind']): string {
  switch (kind) {
    case 'session':
      return 'Abrir atención realizada';
    case 'appointment':
      return 'Abrir detalle de cita';
    case 'budget':
    case 'payment':
      return 'Abrir presupuesto';
    case 'prescription':
      return 'Abrir receta';
  }
}

export default function TimelineEventDetailScreen() {
  const params = useLocalSearchParams<{ eventId?: string | string[] }>();
  const eventId = decodeEventParam(readSingleParam(params.eventId));

  const { activePatient, workspace } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';
  const [nowMs] = useState(() => Date.now());

  const event = useMemo(() => {
    if (!activePatient || !eventId) return null;
    return buildTimelineEvents(activePatient, nowMs).find((item) => item.id === eventId) ?? null;
  }, [activePatient, eventId, nowMs]);

  if (!activePatient || !event) {
    return (
      <>
        <Stack.Screen options={{ title: 'Evento' }} />
        <Screen>
          <StateView
            kind="empty"
            icon="note"
            title="El registro de origen ya no está disponible"
            body="Este evento pudo haber sido eliminado o pertenece a otro paciente. No inventamos datos cuando el origen ya no existe."
            action={{
              label: 'Volver al historial',
              onPress: () => safeBack('/(app)/(tabs)/seguimiento?vista=historial' as never),
            }}
          />
        </Screen>
      </>
    );
  }

  const toothCodes = codesFor(event.toothIds, numbering);

  return (
    <>
      <Stack.Screen options={{ title: event.sourceLabel }} />
      <Screen
        scroll
        footer={
          <Button
            variant="primary"
            label={originActionLabel(event.kind)}
            onPress={() => router.push(event.originRoute as never)}
          />
        }
      >
        <Section title={event.title} inset>
          <ListRow
            title="Tipo de registro"
            value={event.sourceLabel}
            leading={
              <Icon
                name={eventIcon(event.kind)}
                size={size.iconSmall}
                tone={event.kind === 'session' ? 'brand' : 'muted'}
              />
            }
            trailing="value"
            divider
          />
          <ListRow
            title="Fecha"
            value={event.at ? formatDateTimeSpanish(event.at) : 'Sin fecha registrada'}
            trailing="value"
            divider
          />
          <ListRow
            title="Piezas"
            value={toothCodes || 'General / sin piezas'}
            trailing="value"
            divider
          />
          <ListRow
            title="Detalle"
            subtitle={event.detailSubtitle || 'No informado'}
            trailing="none"
          />
        </Section>

        {event.kind === 'budget' || event.kind === 'payment' ? (
          <StateView
            kind="empty"
            inline
            icon="budget"
            title="Presupuestos y pagos son registros independientes"
            body="Un presupuesto o un abono no equivale a una atención realizada ni modifica el estado clínico de tus piezas."
          />
        ) : null}
      </Screen>
    </>
  );
}
