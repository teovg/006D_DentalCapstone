import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { DesignPatient, DesignReminder } from '@/design/mobile/model';
import {
  buildMedicationPlan,
  buildTimerPlan,
  careClockTimes,
  carePreview,
} from '@/features/reminders/reminderPlan';
import {
  Button,
  Chip,
  Icon,
  ListRow,
  Section,
  StateView,
  TemporalField,
  Text,
  TextField,
  type IconName,
} from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';
import {
  createRecordId,
  formatDateTimeSpanish,
  groupOccurrencesByDay,
  listUnscheduledMedicines,
  localDateTimeInputToIso,
  nowLocalDateTimeInput,
  toLocalDateTimeInput,
} from './followupHelpers';

export type ScheduleMode = 'timer' | 'medicine' | 'care';

export interface LockedMedicineContext {
  readonly prescriptionId: string;
  readonly medicineId: string;
  readonly medicineName: string;
  readonly instruction?: string;
  readonly intervalHours?: string;
  readonly days?: string;
}

export interface ScheduleDraftSnapshot {
  readonly dirty: boolean;
  readonly canSubmit: boolean;
  readonly validationError: string | null;
  readonly mode: ScheduleMode;
  readonly buildReminder: () => DesignReminder;
}

export interface ScheduleFormProps {
  readonly patient: DesignPatient;
  readonly initialMode?: ScheduleMode;
  readonly initialReminder?: DesignReminder;
  readonly lockedMedicine?: LockedMedicineContext;
  readonly disabled?: boolean;
  readonly onDraftChange: (snapshot: ScheduleDraftSnapshot) => void;
}

const MODE_OPTIONS: readonly {
  readonly value: ScheduleMode;
  readonly label: string;
  readonly icon: IconName;
}[] = [
  { value: 'timer', label: 'Temporizador', icon: 'timer' },
  { value: 'medicine', label: 'Medicamento', icon: 'pill' },
  { value: 'care', label: 'Cuidado', icon: 'check' },
];

const TIMER_PRESETS: readonly { readonly label: string; readonly hours: string; readonly minutes: string }[] = [
  { label: '15 min', hours: '0', minutes: '15' },
  { label: '30 min', hours: '0', minutes: '30' },
  { label: '1 h', hours: '1', minutes: '0' },
  { label: '2 h', hours: '2', minutes: '0' },
];

const VISIBLE_PREVIEW_DAYS = 3;
const MAX_CARE_TIMES = 6;

function parsePositiveInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function defaultCareTimes(reminder?: DesignReminder): string[] {
  if (reminder?.careSchedule?.times.length) {
    return [...reminder.careSchedule.times];
  }
  return ['08:00'];
}

export function ScheduleForm({
  patient,
  initialMode,
  initialReminder,
  lockedMedicine,
  disabled = false,
  onDraftChange,
}: ScheduleFormProps) {
  const recordIdRef = useRef<string>(initialReminder?.id ?? createRecordId('rem'));

  const resolvedInitialMode: ScheduleMode = lockedMedicine
    ? 'medicine'
    : initialReminder?.kind ?? initialMode ?? 'timer';

  const unscheduled = useMemo(() => listUnscheduledMedicines(patient), [patient]);

  const [mode, setMode] = useState<ScheduleMode>(resolvedInitialMode);

  // Temporizador
  const [timerTitle, setTimerTitle] = useState(
    initialReminder?.kind === 'timer' ? initialReminder.title : 'Temporizador dental',
  );
  const [timerHours, setTimerHours] = useState('0');
  const [timerMinutes, setTimerMinutes] = useState('30');

  // Medicamento
  const initialSelectedKey = lockedMedicine
    ? `${lockedMedicine.prescriptionId}::${lockedMedicine.medicineId}`
    : initialReminder?.medicationSchedule
      ? `${initialReminder.sourceId}::${initialReminder.medicationSchedule.medicineId}`
      : unscheduled[0]
        ? `${unscheduled[0].prescription.id}::${unscheduled[0].medicine.id}`
        : 'manual';

  const [selectedMedicineKey, setSelectedMedicineKey] = useState(initialSelectedKey);
  const [manualMedicineName, setManualMedicineName] = useState(
    initialReminder?.kind === 'medicine' && !initialReminder.sourceId
      ? initialReminder.title
      : '',
  );
  const [medStart, setMedStart] = useState(() =>
    initialReminder?.medicationSchedule?.start
      ? toLocalDateTimeInput(initialReminder.medicationSchedule.start)
      : nowLocalDateTimeInput(),
  );
  const [medInterval, setMedInterval] = useState(() => {
    if (initialReminder?.medicationSchedule) {
      return String(initialReminder.medicationSchedule.intervalHours);
    }
    if (lockedMedicine?.intervalHours) return lockedMedicine.intervalHours;
    return unscheduled[0]?.medicine.intervalHours ?? '';
  });
  const [medDays, setMedDays] = useState(() => {
    if (initialReminder?.medicationSchedule) {
      return String(initialReminder.medicationSchedule.days);
    }
    if (lockedMedicine?.days) return lockedMedicine.days;
    return unscheduled[0]?.medicine.days ?? '';
  });

  // Cuidado
  const [careTitle, setCareTitle] = useState(
    initialReminder?.kind === 'care' ? initialReminder.title : '',
  );
  const [careUseTimes, setCareUseTimes] = useState(
    initialReminder?.kind === 'care'
      ? Boolean(initialReminder.careSchedule?.times.length)
      : true,
  );
  const [careTimes, setCareTimes] = useState<string[]>(() => defaultCareTimes(initialReminder));

  const [expandedDays, setExpandedDays] = useState(false);
  const [dirty, setDirty] = useState(false);

  const selectedUnscheduled = useMemo(
    () =>
      unscheduled.find(
        (item) => `${item.prescription.id}::${item.medicine.id}` === selectedMedicineKey,
      ) ?? null,
    [selectedMedicineKey, unscheduled],
  );

  const handleSelectMedicineOption = (key: string) => {
    setSelectedMedicineKey(key);
    setDirty(true);
    const found = unscheduled.find(
      (item) => `${item.prescription.id}::${item.medicine.id}` === key,
    );
    if (found) {
      if (found.medicine.intervalHours) setMedInterval(found.medicine.intervalHours);
      if (found.medicine.days) setMedDays(found.medicine.days);
    }
  };

  // Cálculo de vista previa y validación en tiempo real
  const evaluation = useMemo(() => {
    if (mode === 'timer') {
      const h = parsePositiveInt(timerHours || '0');
      const m = parsePositiveInt(timerMinutes || '0');
      if (h === null || m === null || m > 59) {
        return {
          error: 'Indica horas enteras y minutos entre 0 y 59.',
          timerPlan: null,
          medPlan: null,
          careDates: null,
        };
      }
      const totalMinutes = h * 60 + m;
      try {
        const plan = buildTimerPlan(totalMinutes);
        return { error: null, timerPlan: plan, medPlan: null, careDates: null };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : 'Revisa la duración del temporizador.',
          timerPlan: null,
          medPlan: null,
          careDates: null,
        };
      }
    }

    if (mode === 'medicine') {
      const medicineName = lockedMedicine
        ? lockedMedicine.medicineName
        : selectedUnscheduled
          ? selectedUnscheduled.medicine.name
          : manualMedicineName.trim();

      if (!medicineName) {
        return {
          error: 'Elige un medicamento de una receta o indica su nombre.',
          timerPlan: null,
          medPlan: null,
          careDates: null,
        };
      }

      const startIso = localDateTimeInputToIso(medStart);
      if (!startIso) {
        return {
          error: 'Elige la fecha y hora de la primera toma.',
          timerPlan: null,
          medPlan: null,
          careDates: null,
        };
      }

      const interval = parsePositiveInt(medInterval);
      const days = parsePositiveInt(medDays);
      if (interval === null || days === null) {
        return {
          error: 'Indica cada cuántas horas y durante cuántos días tomarás este medicamento.',
          timerPlan: null,
          medPlan: null,
          careDates: null,
        };
      }

      try {
        const plan = buildMedicationPlan({ start: startIso, intervalHours: interval, days });
        return { error: null, timerPlan: null, medPlan: plan, careDates: null };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : 'Revisa los horarios del medicamento.',
          timerPlan: null,
          medPlan: null,
          careDates: null,
        };
      }
    }

    // mode === 'care'
    if (!careTitle.trim()) {
      return {
        error: 'Escribe la indicación o cuidado que quieres recordar.',
        timerPlan: null,
        medPlan: null,
        careDates: null,
      };
    }

    if (!careUseTimes) {
      return { error: null, timerPlan: null, medPlan: null, careDates: [] as string[] };
    }

    try {
      const validClocks = careClockTimes(careTimes);
      const dates = carePreview(validClocks);
      return { error: null, timerPlan: null, medPlan: null, careDates: dates };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Revisa los horarios diarios del cuidado.',
        timerPlan: null,
        medPlan: null,
        careDates: null,
      };
    }
  }, [
    careTimes,
    careTitle,
    careUseTimes,
    lockedMedicine,
    manualMedicineName,
    medDays,
    medInterval,
    medStart,
    mode,
    selectedUnscheduled,
    timerHours,
    timerMinutes,
  ]);

  useEffect(() => {
    const buildReminder = (): DesignReminder => {
      if (mode === 'timer') {
        const h = parsePositiveInt(timerHours || '0') ?? 0;
        const m = parsePositiveInt(timerMinutes || '0') ?? 0;
        const plan = buildTimerPlan(h * 60 + m);
        return {
          id: recordIdRef.current,
          kind: 'timer',
          enabled: true,
          title: timerTitle.trim() || 'Temporizador dental',
          at: plan.targetAt,
          destination: 'draft',
          sourceId: initialReminder?.sourceId ?? '',
        };
      }

      if (mode === 'medicine') {
        const startIso = localDateTimeInputToIso(medStart);
        if (!startIso) throw new Error('Elige una fecha y hora válida.');
        const intervalHours = parsePositiveInt(medInterval) ?? 0;
        const days = parsePositiveInt(medDays) ?? 0;
        const plan = buildMedicationPlan({ start: startIso, intervalHours, days });

        const prescriptionId = lockedMedicine
          ? lockedMedicine.prescriptionId
          : selectedUnscheduled
            ? selectedUnscheduled.prescription.id
            : initialReminder?.sourceId ?? '';
        const medicineId = lockedMedicine
          ? lockedMedicine.medicineId
          : selectedUnscheduled
            ? selectedUnscheduled.medicine.id
            : initialReminder?.medicationSchedule?.medicineId ?? `manual-${recordIdRef.current}`;
        const medicineName = lockedMedicine
          ? lockedMedicine.medicineName
          : selectedUnscheduled
            ? selectedUnscheduled.medicine.name
            : manualMedicineName.trim() || 'Medicamento';

        return {
          id: recordIdRef.current,
          kind: 'medicine',
          enabled: true,
          title: `${medicineName} · horarios revisados`,
          at: plan.start,
          destination: 'draft',
          sourceId: prescriptionId,
          medicationSchedule: {
            medicineId,
            start: plan.start,
            intervalHours: plan.intervalHours,
            days: plan.days,
          },
        };
      }

      const validTimes = careUseTimes ? careClockTimes(careTimes) : [];
      return {
        id: recordIdRef.current,
        kind: 'care',
        enabled: true,
        origin: initialReminder?.origin ?? 'personal',
        title: careTitle.trim(),
        at: new Date().toISOString(),
        destination: 'draft',
        sourceId: initialReminder?.sourceId ?? '',
        ...(validTimes.length > 0 ? { careSchedule: { times: validTimes } } : {}),
      };
    };

    onDraftChange({
      dirty,
      canSubmit: evaluation.error === null,
      validationError: evaluation.error,
      mode,
      buildReminder,
    });
  }, [
    careTimes,
    careTitle,
    careUseTimes,
    dirty,
    evaluation.error,
    initialReminder,
    lockedMedicine,
    manualMedicineName,
    medDays,
    medInterval,
    medStart,
    mode,
    onDraftChange,
    selectedUnscheduled,
    timerHours,
    timerMinutes,
    timerTitle,
  ]);

  const previewGroups = useMemo(() => {
    if (mode === 'medicine' && evaluation.medPlan) {
      return groupOccurrencesByDay(evaluation.medPlan.occurrences);
    }
    if (mode === 'care' && evaluation.careDates && evaluation.careDates.length > 0) {
      return groupOccurrencesByDay(evaluation.careDates);
    }
    return [];
  }, [evaluation.careDates, evaluation.medPlan, mode]);

  const visibleGroups = expandedDays
    ? previewGroups
    : previewGroups.slice(0, VISIBLE_PREVIEW_DAYS);
  const hiddenDaysCount = Math.max(0, previewGroups.length - VISIBLE_PREVIEW_DAYS);

  const handleAddCareTime = () => {
    if (careTimes.length >= MAX_CARE_TIMES || disabled) return;
    const candidates = ['08:00', '12:00', '16:00', '20:00', '22:00', '09:00', '14:00', '18:00'];
    const next = candidates.find((item) => !careTimes.includes(item)) ?? '12:00';
    setCareTimes([...careTimes, next]);
    setDirty(true);
  };

  return (
    <View style={styles.root}>
      {!lockedMedicine && !initialReminder ? (
        <View style={styles.chipWrap} accessibilityRole="radiogroup" accessibilityLabel="Tipo de aviso">
          {MODE_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              icon={option.icon}
              selected={mode === option.value}
              disabled={disabled}
              onPress={() => {
                setMode(option.value);
                setExpandedDays(false);
                setDirty(true);
              }}
            />
          ))}
        </View>
      ) : null}

      {mode === 'timer' ? (
        <Section title="Temporizador">
          <TextField
            label="Descripción"
            optional
            value={timerTitle}
            editable={!disabled}
            placeholder="Ejemplo: Enjuague o compresa fría"
            onChangeText={(text) => {
              setTimerTitle(text);
              setDirty(true);
            }}
          />

          <View style={styles.presetRow}>
            {TIMER_PRESETS.map((preset) => {
              const isSelected =
                timerHours === preset.hours && timerMinutes === preset.minutes;
              return (
                <Chip
                  key={preset.label}
                  label={preset.label}
                  selected={isSelected}
                  disabled={disabled}
                  onPress={() => {
                    setTimerHours(preset.hours);
                    setTimerMinutes(preset.minutes);
                    setDirty(true);
                  }}
                />
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <TextField
              label="Horas"
              value={timerHours}
              editable={!disabled}
              keyboard="number-pad"
              onChangeText={(text) => {
                setTimerHours(text.replace(/[^0-9]/g, ''));
                setDirty(true);
              }}
              style={styles.flexOne}
            />
            <TextField
              label="Minutos"
              value={timerMinutes}
              editable={!disabled}
              keyboard="number-pad"
              onChangeText={(text) => {
                setTimerMinutes(text.replace(/[^0-9]/g, ''));
                setDirty(true);
              }}
              style={styles.flexOne}
            />
          </View>

          {evaluation.timerPlan ? (
            <View style={styles.previewBox}>
              <Text variant="footnote" tone="muted">
                Termina el
              </Text>
              <Text variant="label" tone="brand" numeric>
                {formatDateTimeSpanish(evaluation.timerPlan.targetAt)}
              </Text>
            </View>
          ) : null}
        </Section>
      ) : null}

      {mode === 'medicine' ? (
        <>
          <Section title="Medicamento">
            {lockedMedicine ? (
              <View style={styles.lockedBlock}>
                <Text variant="label" tone="default">
                  {lockedMedicine.medicineName}
                </Text>
                {lockedMedicine.instruction ? (
                  <Text variant="footnote" tone="secondary">
                    {`Indicación registrada: ${lockedMedicine.instruction}`}
                  </Text>
                ) : null}
              </View>
            ) : (
              <>
                {unscheduled.length > 0 ? (
                  <View style={styles.suggestionsBlock}>
                    <Text variant="footnote" tone="secondary">
                      Medicamentos de tus recetas sin horario configurado:
                    </Text>
                    <View style={styles.chipWrap}>
                      {unscheduled.map(({ prescription, medicine }) => {
                        const key = `${prescription.id}::${medicine.id}`;
                        return (
                          <Chip
                            key={key}
                            label={medicine.name}
                            icon="pill"
                            selected={selectedMedicineKey === key}
                            disabled={disabled}
                            onPress={() => handleSelectMedicineOption(key)}
                          />
                        );
                      })}
                      <Chip
                        label="Otro nombre"
                        selected={selectedMedicineKey === 'manual'}
                        disabled={disabled}
                        onPress={() => handleSelectMedicineOption('manual')}
                      />
                    </View>
                  </View>
                ) : (
                  <Text variant="footnote" tone="secondary">
                    No hay medicamentos de recetas pendientes de horario. Puedes registrar uno manualmente indicando la pauta que te dieron.
                  </Text>
                )}

                {selectedUnscheduled?.medicine.instruction ? (
                  <View style={styles.instructionNote}>
                    <Text variant="footnote" tone="muted">
                      Pauta literal de la receta
                    </Text>
                    <Text variant="callout" tone="default">
                      {selectedUnscheduled.medicine.instruction}
                    </Text>
                  </View>
                ) : null}

                {selectedMedicineKey === 'manual' || unscheduled.length === 0 ? (
                  <TextField
                    label="Nombre del medicamento"
                    value={manualMedicineName}
                    editable={!disabled}
                    placeholder="Indica el nombre que aparece en tu receta"
                    onChangeText={(text) => {
                      setManualMedicineName(text);
                      setDirty(true);
                    }}
                  />
                ) : null}
              </>
            )}

            <TemporalField
              mode="datetime"
              label="Primera toma"
              value={medStart}
              disabled={disabled}
              onChange={(next) => {
                setMedStart(next);
                setDirty(true);
              }}
            />

            <View style={styles.twoCol}>
              <TextField
                label="Cada cuántas horas"
                value={medInterval}
                editable={!disabled}
                keyboard="number-pad"
                placeholder="Ej. 8"
                hint="Entre 1 y 48 h"
                onChangeText={(text) => {
                  setMedInterval(text.replace(/[^0-9]/g, ''));
                  setDirty(true);
                }}
                style={styles.flexOne}
              />
              <TextField
                label="Durante cuántos días"
                value={medDays}
                editable={!disabled}
                keyboard="number-pad"
                placeholder="Ej. 7"
                hint="Entre 1 y 30 días"
                onChangeText={(text) => {
                  setMedDays(text.replace(/[^0-9]/g, ''));
                  setDirty(true);
                }}
                style={styles.flexOne}
              />
            </View>
          </Section>

          {evaluation.medPlan ? (
            <Section title="Vista previa de tomas">
              <View style={styles.summaryGrid}>
                <View style={styles.summaryItem}>
                  <Text variant="footnote" tone="muted">
                    Primera toma
                  </Text>
                  <Text variant="label" tone="default" numeric>
                    {evaluation.medPlan.first
                      ? formatDateTimeSpanish(evaluation.medPlan.first)
                      : '—'}
                  </Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text variant="footnote" tone="muted">
                    Siguiente toma
                  </Text>
                  <Text variant="label" tone="brand" numeric>
                    {evaluation.medPlan.next
                      ? formatDateTimeSpanish(evaluation.medPlan.next)
                      : '—'}
                  </Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text variant="footnote" tone="muted">
                    Última toma
                  </Text>
                  <Text variant="label" tone="default" numeric>
                    {evaluation.medPlan.last
                      ? formatDateTimeSpanish(evaluation.medPlan.last)
                      : '—'}
                  </Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text variant="footnote" tone="muted">
                    Total de tomas
                  </Text>
                  <Text variant="label" tone="default" numeric>
                    {String(evaluation.medPlan.total)}
                  </Text>
                </View>
              </View>

              {visibleGroups.length > 0 ? (
                <View style={styles.dayList}>
                  {visibleGroups.map((group) => (
                    <View key={group.dayKey} style={styles.dayRow}>
                      <Text variant="label" tone="default">
                        {group.dayLabel}
                      </Text>
                      <Text variant="callout" tone="secondary" numeric>
                        {group.times.join(' · ')}
                      </Text>
                    </View>
                  ))}
                  {hiddenDaysCount > 0 ? (
                    <Button
                      variant="ghost"
                      label={
                        expandedDays
                          ? 'Ocultar días adicionales'
                          : hiddenDaysCount === 1
                            ? 'Ver 1 día más'
                            : `Ver ${hiddenDaysCount} días más`
                      }
                      onPress={() => setExpandedDays((prev) => !prev)}
                    />
                  ) : null}
                </View>
              ) : null}
            </Section>
          ) : null}
        </>
      ) : null}

      {mode === 'care' ? (
        <>
          <Section title="Cuidado o indicación">
            <TextField
              label="Indicación a recordar"
              value={careTitle}
              editable={!disabled}
              multiline
              placeholder="Ejemplo: Enjuague bucal sin alcohol o dieta blanda"
              onChangeText={(text) => {
                setCareTitle(text);
                setDirty(true);
              }}
            />
          </Section>

          <Section inset>
            <ListRow
              title="Definir horarios diarios"
              subtitle="Elige entre 1 y 6 horas explícitas al día"
              trailing="switch"
              switchValue={careUseTimes}
              disabled={disabled}
              onSwitchChange={(next) => {
                setCareUseTimes(next);
                if (next && careTimes.length === 0) {
                  setCareTimes(['08:00']);
                }
                setDirty(true);
              }}
            />
          </Section>

          {careUseTimes ? (
            <Section title="Horarios diarios">
              <View style={styles.careTimesList}>
                {careTimes.map((clock, index) => (
                  <View key={`care-time-${index}`} style={styles.careTimeRow}>
                    <TemporalField
                      mode="time"
                      label={`Hora ${index + 1}`}
                      value={clock}
                      disabled={disabled}
                      onChange={(next) => {
                        const updated = [...careTimes];
                        updated[index] = next;
                        setCareTimes(updated);
                        setDirty(true);
                      }}
                      style={styles.flexOne}
                    />
                    {careTimes.length > 1 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Quitar hora ${index + 1}`}
                        disabled={disabled}
                        onPress={() => {
                          setCareTimes(careTimes.filter((_, i) => i !== index));
                          setDirty(true);
                        }}
                        style={({ pressed }) => [
                          styles.removeTimeButton,
                          pressed && styles.removeTimePressed,
                        ]}
                      >
                        <Icon name="trash" size={size.iconSmall} tone="danger" />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </View>

              {careTimes.length < MAX_CARE_TIMES ? (
                <Button
                  variant="secondary"
                  icon="plus"
                  label="Añadir otra hora"
                  disabled={disabled}
                  onPress={handleAddCareTime}
                />
              ) : null}

              {visibleGroups.length > 0 ? (
                <View style={styles.dayList}>
                  <Text variant="footnote" tone="muted">
                    Próximos 3 días según tu reloj local
                  </Text>
                  {visibleGroups.map((group) => (
                    <View key={group.dayKey} style={styles.dayRow}>
                      <Text variant="label" tone="default">
                        {group.dayLabel}
                      </Text>
                      <Text variant="callout" tone="secondary" numeric>
                        {group.times.join(' · ')}
                      </Text>
                    </View>
                  ))}
                  {hiddenDaysCount > 0 ? (
                    <Button
                      variant="ghost"
                      label={
                        expandedDays
                          ? 'Ocultar días adicionales'
                          : `Ver ${hiddenDaysCount} días más`
                      }
                      onPress={() => setExpandedDays((prev) => !prev)}
                    />
                  ) : null}
                </View>
              ) : null}
            </Section>
          ) : (
            <View style={styles.previewBox}>
              <Text variant="footnote" tone="secondary">
                Este cuidado se guardará como cuidado activo sin hora fija. Puedes añadir horarios cuando lo necesites.
              </Text>
            </View>
          )}
        </>
      ) : null}

      {evaluation.error && dirty ? (
        <StateView
          kind="error"
          inline
          title="Revisa los datos antes de guardar"
          body={evaluation.error}
        />
      ) : null}

      <StateView
        kind="empty"
        inline
        icon={Platform.OS === 'web' ? 'device' : 'bell'}
        title={
          Platform.OS === 'web'
            ? 'Plan guardado en la web'
            : 'Guardado y alarma del teléfono'
        }
        body={
          Platform.OS === 'web'
            ? 'En la web se guarda el plan; no suena una alarma del teléfono.'
            : 'Al guardar, conservamos el plan en tu ficha e intentamos programar la alarma en este dispositivo. La entrega depende de permisos y ahorro de batería.'
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space[4],
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  twoCol: {
    flexDirection: 'row',
    gap: space[3],
  },
  flexOne: {
    flex: 1,
  },
  previewBox: {
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
    gap: space[1],
  },
  lockedBlock: {
    gap: space[1],
  },
  suggestionsBlock: {
    gap: space[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  instructionNote: {
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
    gap: space[1],
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  summaryItem: {
    minWidth: '45%',
    flex: 1,
    gap: space[1],
  },
  dayList: {
    gap: space[2],
    paddingTop: space[2],
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  dayRow: {
    gap: space[1],
    paddingVertical: space[1],
  },
  careTimesList: {
    gap: space[3],
  },
  careTimeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
  },
  removeTimeButton: {
    minWidth: size.touch,
    minHeight: size.touch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.dangerSoft,
  },
  removeTimePressed: {
    opacity: 0.75,
  },
});
