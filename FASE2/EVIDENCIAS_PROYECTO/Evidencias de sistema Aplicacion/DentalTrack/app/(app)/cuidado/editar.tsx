import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient, type DesignReminder } from '@/design/mobile/model';
import {
  createRecordId,
  formatShortDate,
  groupOccurrencesByDay,
  readSingleParam,
} from '@/features/followup/followupHelpers';
import { syncDeviceReminders } from '@/features/reminders/deviceReminders';
import { careClockTimes, carePreview } from '@/features/reminders/reminderPlan';
import { safeBack } from '@/features/shell/navigation';
import {
  Button,
  Chip,
  Icon,
  ListRow,
  Section,
  Segmented,
  SheetScaffold,
  StateView,
  TemporalField,
  Text,
  TextField,
  type SegmentedOption,
} from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

type CareOrigin = 'personal' | 'professional';
type CareValidity = 'active' | 'finished';

const ORIGIN_OPTIONS: readonly SegmentedOption<CareOrigin>[] = [
  { value: 'personal', label: 'Personal', accessibilityLabel: 'Nota personal' },
  {
    value: 'professional',
    label: 'Profesional',
    accessibilityLabel: 'Indicación profesional',
  },
];

const VALIDITY_OPTIONS: readonly SegmentedOption<CareValidity>[] = [
  { value: 'active', label: 'Vigente' },
  { value: 'finished', label: 'Finalizada' },
];

const MAX_CARE_TIMES = 6;

export default function EditCareScreen() {
  const params = useLocalSearchParams<{
    sesionId?: string | string[];
    id?: string | string[];
  }>();

  const sessionParam = readSingleParam(params.sesionId);
  const editId = readSingleParam(params.id);

  const { activePatient, storageScope, commitWorkspace, setDirty } = useAppSession();

  const existing = useMemo(
    () =>
      editId
        ? activePatient?.reminders.find((item) => item.id === editId && item.kind === 'care') ?? null
        : null,
    [activePatient, editId],
  );

  const initialSessionId = existing?.sourceId || sessionParam;
  const linkedSessionInitial = useMemo(
    () =>
      initialSessionId
        ? activePatient?.sessions.find((item) => item.id === initialSessionId) ?? null
        : null,
    [activePatient, initialSessionId],
  );

  const recordIdRef = useRef(existing?.id ?? createRecordId('care'));
  const busyRef = useRef(false);

  const [text, setText] = useState(existing?.title ?? linkedSessionInitial?.care ?? '');
  const [origin, setOrigin] = useState<CareOrigin>(existing?.origin ?? 'professional');
  const [validity, setValidity] = useState<CareValidity>(
    existing?.enabled === false ? 'finished' : 'active',
  );
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);
  const [useDailyTimes, setUseDailyTimes] = useState(
    Boolean(existing?.careSchedule?.times.length),
  );
  const [times, setTimes] = useState<string[]>(() =>
    existing?.careSchedule?.times.length ? [...existing.careSchedule.times] : ['08:00'],
  );

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedReport, setSavedReport] = useState<{
    readonly recordMessage: string;
    readonly deviceMessage: string;
  } | null>(null);
  const [touched, setTouched] = useState(false);

  const isDirty = touched && !saving && !savedReport;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const scheduleEvaluation = useMemo(() => {
    if (!useDailyTimes || validity === 'finished') {
      return { error: null, groups: [] };
    }
    try {
      const clocks = careClockTimes(times);
      const preview = carePreview(clocks);
      return { error: null, groups: groupOccurrencesByDay(preview) };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Revisa los horarios diarios.',
        groups: [],
      };
    }
  }, [times, useDailyTimes, validity]);

  const handleAddTime = () => {
    if (times.length >= MAX_CARE_TIMES || saving) return;
    const candidates = ['08:00', '12:00', '16:00', '20:00', '22:00', '09:00', '14:00', '18:00'];
    const next = candidates.find((item) => !times.includes(item)) ?? '12:00';
    setTimes([...times, next]);
    setTouched(true);
  };

  const handleSave = async () => {
    if (!activePatient || busyRef.current) return;
    if (!text.trim()) {
      setSaveError('Escribe la indicación o cuidado antes de guardar.');
      return;
    }
    if (useDailyTimes && validity === 'active' && scheduleEvaluation.error) {
      setSaveError(scheduleEvaluation.error);
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setSaveError(null);

    const validClocks = useDailyTimes ? careClockTimes(times) : [];
    const baseReminder: DesignReminder = {
      id: recordIdRef.current,
      kind: 'care',
      origin,
      enabled: validity === 'active',
      title: text.trim(),
      at: existing?.at || new Date().toISOString(),
      destination: 'draft',
      sourceId: selectedSessionId,
      ...(validClocks.length > 0 ? { careSchedule: { times: validClocks } } : {}),
    };

    try {
      // Paso 1: persistir el registro clínico/plan en el workspace
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const exists = patient.reminders.some((item) => item.id === baseReminder.id);
          return {
            ...patient,
            reminders: exists
              ? patient.reminders.map((item) =>
                  item.id === baseReminder.id ? baseReminder : item,
                )
              : [baseReminder, ...patient.reminders],
            sessions: selectedSessionId
              ? patient.sessions.map((sessionItem) =>
                  sessionItem.id === selectedSessionId
                    ? { ...sessionItem, care: baseReminder.title }
                    : sessionItem,
                )
              : patient.sessions,
          };
        }),
      );

      // Paso 2: sincronizar alarma nativa (operación separada y honesta)
      const scope = `${storageScope}::${activePatient.id}`;
      const deviceResult = await syncDeviceReminders(baseReminder, scope);

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          reminders: patient.reminders.map((item) =>
            item.id === baseReminder.id
              ? { ...item, nativeStatus: deviceResult.status }
              : item,
          ),
        })),
      );

      setDirty(false);
      setSavedReport({
        recordMessage:
          validity === 'active'
            ? 'Indicación guardada en tu ficha.'
            : 'Indicación guardada como finalizada.',
        deviceMessage: deviceResult.message,
      });
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar esta indicación. Tu borrador sigue abierto.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const allSessions = useMemo(
    () =>
      [...(activePatient?.sessions ?? [])].sort(
        (a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0),
      ),
    [activePatient],
  );

  if (savedReport) {
    return (
      <SheetScaffold
        title="Indicación guardada"
        cancelLabel="Cerrar"
        onCancel={() => safeBack('/(app)/(tabs)/seguimiento')}
        primary={{
          label: 'Listo',
          onPress: () => safeBack('/(app)/(tabs)/seguimiento'),
        }}
      >
        <StateView
          kind="empty"
          icon="check"
          title={savedReport.recordMessage}
          body="El registro quedó guardado en el perfil activo."
        />
        <StateView
          kind="empty"
          inline
          icon={Platform.OS === 'web' ? 'device' : 'bell'}
          title="Estado del aviso en este dispositivo"
          body={savedReport.deviceMessage}
        />
      </SheetScaffold>
    );
  }

  return (
    <SheetScaffold
      title={existing ? 'Editar cuidado' : 'Indicación y cuidado'}
      dirty={isDirty}
      onCancel={() => safeBack('/(app)/(tabs)/seguimiento')}
      primary={{
        label: 'Guardar indicación',
        loading: saving,
        disabled: saving,
        onPress: () => {
          void handleSave();
        },
      }}
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar el cuidado"
          body={saveError}
        />
      ) : null}

      <Section title="Indicación">
        <TextField
          label="Texto del cuidado o indicación"
          multiline
          numberOfLines={3}
          value={text}
          editable={!saving}
          placeholder="Ejemplo: Enjuague suave después de cepillar, no morder alimentos duros"
          onChangeText={(next) => {
            setText(next);
            setTouched(true);
            setSaveError(null);
          }}
        />

        <View style={styles.fieldGroup}>
          <Text variant="label" tone="default">
            Procedencia
          </Text>
          <Segmented
            options={ORIGIN_OPTIONS}
            value={origin}
            disabled={saving}
            role="choice"
            accessibilityLabel="Procedencia de la indicación"
            onChange={(next) => {
              setOrigin(next);
              setTouched(true);
            }}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text variant="label" tone="default">
            Estado
          </Text>
          <Segmented
            options={VALIDITY_OPTIONS}
            value={validity}
            disabled={saving}
            role="choice"
            accessibilityLabel="Vigencia del cuidado"
            onChange={(next) => {
              setValidity(next);
              setTouched(true);
            }}
          />
        </View>
      </Section>

      {allSessions.length > 0 ? (
        <Section title="Atención relacionada (opcional)">
          <Text variant="footnote" tone="secondary">
            {`Perfil activo: ${activePatient?.name ?? 'Paciente'}. Elige la atención correspondiente si aplica.`}
          </Text>
          <View style={styles.chipWrap}>
            <Chip
              label="Sin atención vinculada"
              selected={selectedSessionId === ''}
              disabled={saving}
              onPress={() => {
                setSelectedSessionId('');
                setTouched(true);
              }}
            />
            {allSessions.map((sessionItem) => (
              <Chip
                key={sessionItem.id}
                label={`${sessionItem.title} · ${formatShortDate(sessionItem.at)}`}
                selected={selectedSessionId === sessionItem.id}
                disabled={saving}
                onPress={() => {
                  setSelectedSessionId(sessionItem.id);
                  setTouched(true);
                }}
              />
            ))}
          </View>
        </Section>
      ) : null}

      <Section inset>
        <ListRow
          title="Horarios diarios (opcional)"
          subtitle="Elige entre 1 y 6 horas al día. Si está apagado, sigue como cuidado activo sin hora."
          trailing="switch"
          switchValue={useDailyTimes}
          disabled={saving || validity === 'finished'}
          onSwitchChange={(next) => {
            setUseDailyTimes(next);
            if (next && times.length === 0) setTimes(['08:00']);
            setTouched(true);
          }}
        />
      </Section>

      {useDailyTimes && validity === 'active' ? (
        <Section title="Horas elegidas (1–6)">
          <View style={styles.timesStack}>
            {times.map((clock, index) => (
              <View key={`time-${index}`} style={styles.timeRow}>
                <TemporalField
                  mode="time"
                  label={`Hora ${index + 1}`}
                  value={clock}
                  disabled={saving}
                  onChange={(next) => {
                    const updated = [...times];
                    updated[index] = next;
                    setTimes(updated);
                    setTouched(true);
                  }}
                  style={styles.flexOne}
                />
                {times.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar hora ${index + 1}`}
                    disabled={saving}
                    onPress={() => {
                      setTimes(times.filter((_, i) => i !== index));
                      setTouched(true);
                    }}
                    style={({ pressed }) => [
                      styles.removeBtn,
                      pressed && styles.removeBtnPressed,
                    ]}
                  >
                    <Icon name="trash" size={size.iconSmall} tone="danger" />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>

          {times.length < MAX_CARE_TIMES ? (
            <Button
              variant="secondary"
              icon="plus"
              label="Añadir hora"
              disabled={saving}
              onPress={handleAddTime}
            />
          ) : null}

          {scheduleEvaluation.error ? (
            <Text variant="footnote" tone="danger">
              {scheduleEvaluation.error}
            </Text>
          ) : scheduleEvaluation.groups.length > 0 ? (
            <View style={styles.previewList}>
              <Text variant="footnote" tone="muted">
                Vista previa de próximos avisos diarios
              </Text>
              {scheduleEvaluation.groups.map((group) => (
                <View key={group.dayKey} style={styles.previewRow}>
                  <Text variant="label" tone="default">
                    {group.dayLabel}
                  </Text>
                  <Text variant="callout" tone="secondary" numeric>
                    {group.times.join(' · ')}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}

      <StateView
        kind="empty"
        inline
        icon={Platform.OS === 'web' ? 'device' : 'bell'}
        title={Platform.OS === 'web' ? 'Plan guardado en la web' : 'Aviso del dispositivo'}
        body={
          Platform.OS === 'web'
            ? 'En la web se guarda el plan; no suena una alarma del teléfono.'
            : 'Guardamos la indicación en tu ficha e intentamos actualizar las notificaciones locales por separado.'
        }
      />
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    gap: space[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  timesStack: {
    gap: space[3],
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
  },
  flexOne: {
    flex: 1,
  },
  removeBtn: {
    minWidth: size.touch,
    minHeight: size.touch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.dangerSoft,
  },
  removeBtnPressed: {
    opacity: 0.75,
  },
  previewList: {
    gap: space[2],
    paddingTop: space[2],
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  previewRow: {
    gap: space[1],
  },
});
