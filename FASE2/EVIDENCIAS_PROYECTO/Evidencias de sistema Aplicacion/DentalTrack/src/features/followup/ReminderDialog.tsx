import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient, type DesignReminder } from '@/design/mobile/model';
import {
  createRecordId,
  formatDateTimeSpanish,
  groupOccurrencesByDay,
  listUnscheduledMedicines,
  localDateTimeInputToIso,
  nowLocalDateTimeInput,
  toLocalDateTimeInput,
} from '@/features/followup/followupHelpers';
import type { LockedMedicineContext, ScheduleMode } from '@/features/followup/ScheduleForm';
import {
  cancelReminder,
  syncDeviceReminders,
} from '@/features/reminders/deviceReminders';
import {
  buildMedicationPlan,
  buildTimerPlan,
  careClockTimes,
  carePreview,
} from '@/features/reminders/reminderPlan';
import {
  Button,
  Dialog,
  Icon,
  ListRow,
  StateView,
  TemporalField,
  Text,
  TextField,
} from '@/ui/kit';
import { hitSlopVertical, useReducedMotion, webOnly } from '@/ui/kit/internal';
import { color, elevation, font, layout, radius, size, space } from '@/ui/tokens';

type UnscheduledMedicineRef = ReturnType<typeof listUnscheduledMedicines>[number];

const MODE_TABS: readonly { readonly value: ScheduleMode; readonly label: string }[] = [
  { value: 'timer', label: 'Temporizador' },
  { value: 'medicine', label: 'Medicamento' },
  { value: 'care', label: 'Cuidado' },
];

const MODE_TAB_HIT_SLOP = hitSlopVertical(40);

const MAX_CARE_TIMES = 6;
const VISIBLE_PREVIEW_DAYS = 3;

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]:not([aria-disabled="true"])',
].join(', ');

interface WebElementLike {
  focus?: () => void;
  querySelectorAll?: (selector: string) => Iterable<WebElementLike>;
  contains?: (node: unknown) => boolean;
}

function getFocusableElements(container: WebElementLike | null): WebElementLike[] {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

function parseNonNegativeInt(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function parsePositiveInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function initialCareTimes(reminder?: DesignReminder): string[] {
  if (reminder?.careSchedule?.times.length) {
    return [...reminder.careSchedule.times];
  }
  return ['08:00'];
}

export interface ReminderDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly initialMode?: ScheduleMode;
  readonly existingReminder?: DesignReminder;
  readonly lockedMedicine?: LockedMedicineContext;
}

export function ReminderDialog({
  open,
  onClose,
  initialMode,
  existingReminder,
  lockedMedicine,
}: ReminderDialogProps) {
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const cardRef = useRef<View | null>(null);
  const previousFocusRef = useRef<WebElementLike | null>(null);
  const recordIdRef = useRef<string>(existingReminder?.id ?? createRecordId('rem'));
  const busyRef = useRef(false);

  const { activePatient, storageScope, commitWorkspace, setDirty } = useAppSession();

  const unscheduled = useMemo(
    () => (activePatient ? listUnscheduledMedicines(activePatient) : []),
    [activePatient],
  );

  const resolvedInitialMode: ScheduleMode = lockedMedicine
    ? 'medicine'
    : existingReminder?.kind ?? initialMode ?? 'timer';

  const [mode, setMode] = useState<ScheduleMode>(resolvedInitialMode);
  const [name, setName] = useState(() => {
    if (lockedMedicine) return lockedMedicine.medicineName;
    if (existingReminder) {
      return existingReminder.title.replace(/\s*·\s*horarios revisados$/i, '');
    }
    return '';
  });
  const [selectedRef, setSelectedRef] = useState<UnscheduledMedicineRef | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Temporizador
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');

  // Medicamento
  const [medStart, setMedStart] = useState(() =>
    existingReminder?.medicationSchedule?.start
      ? toLocalDateTimeInput(existingReminder.medicationSchedule.start)
      : nowLocalDateTimeInput(),
  );
  const [medInterval, setMedInterval] = useState(() => {
    if (existingReminder?.medicationSchedule) {
      return String(existingReminder.medicationSchedule.intervalHours);
    }
    return lockedMedicine?.intervalHours ?? '';
  });
  const [medDays, setMedDays] = useState(() => {
    if (existingReminder?.medicationSchedule) {
      return String(existingReminder.medicationSchedule.days);
    }
    return lockedMedicine?.days ?? '';
  });

  // Cuidado (conserva horarios diarios opcionales de A)
  const [careUseTimes, setCareUseTimes] = useState(() =>
    Boolean(existingReminder?.careSchedule?.times.length),
  );
  const [careTimes, setCareTimes] = useState<string[]>(() =>
    initialCareTimes(existingReminder),
  );

  // Vista previa generada al pulsar "Ver horario" (flujo B)
  const [previewTimes, setPreviewTimes] = useState<readonly string[]>([]);
  const [expandedDays, setExpandedDays] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedReport, setSavedReport] = useState<{
    readonly recordMessage: string;
    readonly deviceMessage: string;
  } | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const isDirty = open && touched && !busy && !savedReport;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const markChanged = (fn: () => void) => {
    fn();
    setPreviewTimes([]);
    setError(null);
    setTouched(true);
  };

  const handleRequestClose = useCallback(() => {
    if (busyRef.current) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  const handleConfirmDiscard = useCallback(() => {
    setConfirmDiscardOpen(false);
    setDirty(false);
    onClose();
  }, [onClose, setDirty]);

  // Foco atrapado, Escape y retorno de foco en web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!open || confirmDiscardOpen) return;

    previousFocusRef.current = document.activeElement as unknown as WebElementLike | null;

    const rafId = requestAnimationFrame(() => {
      const cardNode = cardRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(cardNode);
      const first = focusables[0];
      if (first && typeof first.focus === 'function') {
        first.focus();
      } else {
        cardNode?.focus?.();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleRequestClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const cardNode = cardRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(cardNode);
      if (focusables.length === 0) {
        event.preventDefault();
        cardNode?.focus?.();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as unknown as WebElementLike | null;
      const inside = Boolean(cardNode?.contains?.(active));
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last?.focus?.();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first?.focus?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    };
  }, [confirmDiscardOpen, handleRequestClose, open]);

  const matchingSuggestions = useMemo(() => {
    if (mode !== 'medicine' || lockedMedicine || !showSuggestions) return [];
    const needle = name.trim().toLocaleLowerCase();
    return unscheduled.filter((item) =>
      item.medicine.name.toLocaleLowerCase().includes(needle),
    );
  }, [lockedMedicine, mode, name, showSuggestions, unscheduled]);

  const previewGroups = useMemo(
    () =>
      previewTimes.length > 0 && (mode === 'medicine' || mode === 'care')
        ? groupOccurrencesByDay(previewTimes)
        : [],
    [mode, previewTimes],
  );
  const visibleGroups = expandedDays
    ? previewGroups
    : previewGroups.slice(0, VISIBLE_PREVIEW_DAYS);
  const hiddenDaysCount = Math.max(0, previewGroups.length - VISIBLE_PREVIEW_DAYS);

  const computePreviewOrThrow = (): readonly string[] => {
    const trimmedName = (lockedMedicine ? lockedMedicine.medicineName : name).trim();
    if (!trimmedName) {
      throw new Error(
        mode === 'medicine'
          ? 'Escribe el nombre del medicamento.'
          : 'Escribe qué quieres recordar.',
      );
    }

    if (mode === 'timer') {
      const h = parseNonNegativeInt(hours);
      const m = parseNonNegativeInt(minutes);
      if (h === null || m === null || m > 59) {
        throw new Error('Indica horas enteras y minutos entre 0 y 59.');
      }
      const plan = buildTimerPlan(h * 60 + m);
      return [plan.targetAt];
    }

    if (mode === 'medicine') {
      const startIso = localDateTimeInputToIso(medStart);
      if (!startIso) {
        throw new Error('Elige la fecha y hora de la primera toma.');
      }
      const interval = parsePositiveInt(medInterval);
      const days = parsePositiveInt(medDays);
      if (interval === null || days === null) {
        throw new Error('Indica cada cuántas horas y durante cuántos días.');
      }
      const plan = buildMedicationPlan({ start: startIso, intervalHours: interval, days });
      return plan.occurrences;
    }

    if (careUseTimes) {
      const validClocks = careClockTimes(careTimes);
      return carePreview(validClocks);
    }
    return [];
  };

  const handlePersist = async () => {
    if (!activePatient || busyRef.current) return;
    setError(null);

    let reminder: DesignReminder;
    try {
      const trimmedName = (lockedMedicine ? lockedMedicine.medicineName : name).trim();
      if (!trimmedName) {
        throw new Error(
          mode === 'medicine'
            ? 'Escribe el nombre del medicamento.'
            : 'Escribe qué quieres recordar.',
        );
      }

      if (mode === 'timer') {
        const h = parseNonNegativeInt(hours);
        const m = parseNonNegativeInt(minutes);
        if (h === null || m === null || m > 59) {
          throw new Error('Indica horas enteras y minutos entre 0 y 59.');
        }
        const targetAt = previewTimes[0] ?? buildTimerPlan(h * 60 + m).targetAt;
        reminder = {
          id: recordIdRef.current,
          kind: 'timer',
          enabled: true,
          title: trimmedName,
          at: targetAt,
          destination: 'draft',
          sourceId: existingReminder?.sourceId ?? '',
        };
      } else if (mode === 'medicine') {
        const startIso = localDateTimeInputToIso(medStart);
        if (!startIso) throw new Error('Elige la fecha y hora de la primera toma.');
        const interval = parsePositiveInt(medInterval);
        const days = parsePositiveInt(medDays);
        if (interval === null || days === null) {
          throw new Error('Indica cada cuántas horas y durante cuántos días.');
        }
        const plan = buildMedicationPlan({ start: startIso, intervalHours: interval, days });

        const prescriptionId = lockedMedicine
          ? lockedMedicine.prescriptionId
          : selectedRef
            ? selectedRef.prescription.id
            : existingReminder?.sourceId ?? '';
        const medicineId = lockedMedicine
          ? lockedMedicine.medicineId
          : selectedRef
            ? selectedRef.medicine.id
            : existingReminder?.medicationSchedule?.medicineId ??
              `manual-${recordIdRef.current}`;

        reminder = {
          id: recordIdRef.current,
          kind: 'medicine',
          enabled: true,
          title: `${trimmedName} · horarios revisados`,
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
      } else {
        const validTimes = careUseTimes ? careClockTimes(careTimes) : [];
        reminder = {
          id: recordIdRef.current,
          kind: 'care',
          enabled: true,
          origin: existingReminder?.origin ?? 'personal',
          title: trimmedName,
          at: new Date().toISOString(),
          destination: 'draft',
          sourceId: existingReminder?.sourceId ?? '',
          ...(validTimes.length > 0 ? { careSchedule: { times: validTimes } } : {}),
        };
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'Revisa los datos antes de guardar.',
      );
      return;
    }

    busyRef.current = true;
    setBusy(true);

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const exists = patient.reminders.some((item) => item.id === reminder.id);
          return {
            ...patient,
            reminders: exists
              ? patient.reminders.map((item) =>
                  item.id === reminder.id ? reminder : item,
                )
              : [reminder, ...patient.reminders],
          };
        }),
      );

      const scope = `${storageScope}::${activePatient.id}`;
      const deviceResult = await syncDeviceReminders(reminder, scope);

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

      setDirty(false);
      setSavedReport({
        recordMessage: 'Aviso guardado en tu ficha.',
        deviceMessage: deviceResult.message,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el aviso. Tu borrador sigue aquí para reintentar.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleDeactivate = async () => {
    if (!activePatient || !existingReminder || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          reminders: patient.reminders.map((item) =>
            item.id === existingReminder.id ? { ...item, enabled: false } : item,
          ),
        })),
      );
      const scope = `${storageScope}::${activePatient.id}`;
      await cancelReminder(existingReminder.id, scope);
      setDirty(false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos desactivar este recordatorio.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handlePrimaryPress = () => {
    if (busy) return;
    setError(null);

    if (mode !== 'care' && previewTimes.length === 0) {
      try {
        const computed = computePreviewOrThrow();
        setPreviewTimes(computed);
      } catch (err) {
        setError(
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : 'Revisa los datos antes de continuar.',
        );
      }
      return;
    }

    void handlePersist();
  };

  const handleAddCareTime = () => {
    if (careTimes.length >= MAX_CARE_TIMES || busy) return;
    const candidates = ['08:00', '12:00', '16:00', '20:00', '22:00', '09:00', '14:00', '18:00'];
    const next = candidates.find((item) => !careTimes.includes(item)) ?? '12:00';
    markChanged(() => setCareTimes([...careTimes, next]));
  };

  if (!open) return null;

  const dialogTitle = lockedMedicine
    ? lockedMedicine.medicineName
    : existingReminder
      ? 'Editar recordatorio'
      : 'Recordatorios';

  const primaryLabel =
    mode === 'care' || previewTimes.length > 0 ? 'Guardar' : 'Ver horario';

  return (
    <>
      <Modal
        visible={open}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={handleRequestClose}
        statusBarTranslucent
      >
        <View style={styles.overlay}>
          <Pressable
            testID="reminder-dialog-scrim"
            style={[StyleSheet.absoluteFill, styles.scrim]}
            onPress={handleRequestClose}
            accessible={false}
            importantForAccessibility="no"
            {...webOnly({ 'aria-hidden': true, tabIndex: -1 })}
          />

          <View
            ref={cardRef}
            testID="reminder-dialog"
            accessibilityViewIsModal
            {...webOnly({
              role: 'dialog',
              'aria-modal': true,
              'aria-labelledby': titleId,
              tabIndex: -1,
            })}
            style={styles.card}
          >
            <View style={styles.header}>
              <Text nativeID={titleId} variant="title" tone="default" style={styles.flexOne}>
                {savedReport ? 'Aviso guardado' : dialogTitle}
              </Text>
            </View>

            {savedReport ? (
              <>
                <View style={styles.savedBody}>
                  <StateView
                    kind="empty"
                    icon="check"
                    title={savedReport.recordMessage}
                    body="Puedes revisar, pausar o ajustar tus avisos en cualquier momento desde Recordatorios."
                  />
                  <StateView
                    kind="empty"
                    inline
                    icon={Platform.OS === 'web' ? 'device' : 'bell'}
                    title="Resultado en este dispositivo"
                    body={savedReport.deviceMessage}
                  />
                </View>

                <View style={styles.actionsRow}>
                  <Button
                    testID="reminder-dialog-done"
                    variant="primary"
                    label="Listo"
                    onPress={onClose}
                    style={styles.actionButton}
                  />
                </View>
              </>
            ) : !activePatient ? (
              <>
                <StateView
                  kind="empty"
                  icon="timer"
                  title="Perfil no disponible"
                  body="Vuelve a intentarlo cuando se cargue tu perfil dental."
                />
                <View style={styles.actionsRow}>
                  <Button
                    variant="secondary"
                    label="Cerrar"
                    onPress={onClose}
                    style={styles.actionButton}
                  />
                </View>
              </>
            ) : (
              <>
                {!lockedMedicine && !existingReminder ? (
                  <View
                    testID="reminder-mode-tabs"
                    accessibilityRole="tablist"
                    accessibilityLabel="Tipo de recordatorio"
                    {...webOnly({ role: 'tablist', 'aria-label': 'Tipo de recordatorio' })}
                    style={styles.modeTrack}
                  >
                    {MODE_TABS.map((tab) => {
                      const selected = mode === tab.value;
                      return (
                        <Pressable
                          key={tab.value}
                          disabled={busy}
                          hitSlop={MODE_TAB_HIT_SLOP}
                          accessibilityRole="tab"
                          accessibilityLabel={tab.label}
                          accessibilityState={{ selected, disabled: busy }}
                          {...webOnly({
                            role: 'tab',
                            'aria-selected': selected,
                            'aria-disabled': busy,
                          })}
                          onPress={() => {
                            if (busy || tab.value === mode) return;
                            markChanged(() => {
                              setMode(tab.value);
                              setExpandedDays(false);
                              setShowSuggestions(false);
                            });
                          }}
                          style={({ pressed }) => [
                            styles.modeTab,
                            selected && styles.modeTabSelected,
                            !selected && pressed && !busy && styles.pressedBg,
                          ]}
                        >
                          <Text
                            variant="caption"
                            tone={selected ? 'default' : 'muted'}
                            numberOfLines={1}
                            style={[
                              styles.modeTabLabel,
                              selected && styles.semiboldText,
                            ]}
                          >
                            {tab.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <ScrollView
                  style={styles.bodyScroll}
                  contentContainerStyle={styles.bodyContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator
                >
                  {lockedMedicine ? (
                    lockedMedicine.instruction ? (
                      <View style={styles.literalNote}>
                        <Text variant="caption" tone="muted">
                          Indicación registrada
                        </Text>
                        <Text variant="callout" tone="default">
                          {lockedMedicine.instruction}
                        </Text>
                      </View>
                    ) : null
                  ) : (
                    <TextField
                      testID="reminder-name-input"
                      label={mode === 'medicine' ? 'Medicamento' : 'Qué quieres recordar'}
                      placeholder={
                        mode === 'medicine'
                          ? 'Ej.: Nombre indicado en tu receta'
                          : mode === 'care'
                            ? 'Ej.: Evitar masticar por el lado indicado'
                            : 'Ej.: Retirar compresa'
                      }
                      value={name}
                      editable={!busy}
                      onFocus={() => setShowSuggestions(true)}
                      onChangeText={(value) =>
                        markChanged(() => {
                          setName(value);
                          setSelectedRef(null);
                        })
                      }
                    />
                  )}

                  {matchingSuggestions.length > 0 ? (
                    <View style={styles.suggestionsCard}>
                      {matchingSuggestions.map((item, index) => (
                        <ListRow
                          key={`${item.prescription.id}:${item.medicine.id}`}
                          title={item.medicine.name}
                          subtitle={
                            item.prescription.origin === 'manual'
                              ? 'Medicamento manual · sin horario'
                              : 'Receta guardada · sin horario'
                          }
                          leading={<Icon name="pill" size={size.iconSmall} tone="brand" />}
                          trailing="chevron"
                          divider={index < matchingSuggestions.length - 1}
                          onPress={() => {
                            markChanged(() => {
                              setSelectedRef(item);
                              setName(item.medicine.name);
                              setMedInterval(item.medicine.intervalHours ?? '');
                              setMedDays(item.medicine.days ?? '');
                              setShowSuggestions(false);
                            });
                          }}
                        />
                      ))}
                    </View>
                  ) : null}

                  {mode === 'timer' ? (
                    <View style={styles.twoCol}>
                      <TextField
                        testID="reminder-hours-input"
                        label="Horas"
                        placeholder="0"
                        keyboard="number-pad"
                        value={hours}
                        editable={!busy}
                        onChangeText={(v) =>
                          markChanged(() => setHours(v.replace(/[^0-9]/g, '')))
                        }
                        style={styles.flexOne}
                      />
                      <TextField
                        testID="reminder-minutes-input"
                        label="Minutos"
                        placeholder="0"
                        keyboard="number-pad"
                        value={minutes}
                        editable={!busy}
                        onChangeText={(v) =>
                          markChanged(() => setMinutes(v.replace(/[^0-9]/g, '')))
                        }
                        style={styles.flexOne}
                      />
                    </View>
                  ) : null}

                  {mode === 'medicine' ? (
                    <>
                      <TemporalField
                        mode="datetime"
                        label="Primera toma"
                        value={medStart}
                        disabled={busy}
                        onChange={(next) => markChanged(() => setMedStart(next))}
                      />

                      <View style={styles.twoCol}>
                        <TextField
                          testID="reminder-interval-input"
                          label="Cada (horas)"
                          placeholder="Ej.: 12"
                          keyboard="number-pad"
                          value={medInterval}
                          editable={!busy}
                          onChangeText={(v) =>
                            markChanged(() => setMedInterval(v.replace(/[^0-9]/g, '')))
                          }
                          style={styles.flexOne}
                        />
                        <TextField
                          testID="reminder-days-input"
                          label="Durante (días)"
                          placeholder="Ej.: 7"
                          keyboard="number-pad"
                          value={medDays}
                          editable={!busy}
                          onChangeText={(v) =>
                            markChanged(() => setMedDays(v.replace(/[^0-9]/g, '')))
                          }
                          style={styles.flexOne}
                        />
                      </View>
                    </>
                  ) : null}

                  {mode === 'care' ? (
                    <View style={styles.careBlock}>
                      <View style={styles.careToggleCard}>
                        <ListRow
                          title="Definir horarios diarios"
                          subtitle="Opcional · entre 1 y 6 horas al día"
                          trailing="switch"
                          switchValue={careUseTimes}
                          disabled={busy}
                          onSwitchChange={(next) =>
                            markChanged(() => {
                              setCareUseTimes(next);
                              if (next && careTimes.length === 0) {
                                setCareTimes(['08:00']);
                              }
                            })
                          }
                        />
                      </View>

                      {careUseTimes ? (
                        <View style={styles.careTimesStack}>
                          {careTimes.map((clock, index) => (
                            <View key={`care-time-${index}`} style={styles.careTimeRow}>
                              <TemporalField
                                mode="time"
                                label={`Hora ${index + 1}`}
                                value={clock}
                                disabled={busy}
                                onChange={(next) =>
                                  markChanged(() => {
                                    const updated = [...careTimes];
                                    updated[index] = next;
                                    setCareTimes(updated);
                                  })
                                }
                                style={styles.flexOne}
                              />
                              {careTimes.length > 1 ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Quitar hora ${index + 1}`}
                                  disabled={busy}
                                  onPress={() =>
                                    markChanged(() =>
                                      setCareTimes(careTimes.filter((_, i) => i !== index)),
                                    )
                                  }
                                  style={({ pressed }) => [
                                    styles.removeTimeBtn,
                                    pressed && styles.pressedBg,
                                  ]}
                                >
                                  <Icon name="trash" size={size.iconSmall} tone="danger" />
                                </Pressable>
                              ) : null}
                            </View>
                          ))}

                          {careTimes.length < MAX_CARE_TIMES ? (
                            <Button
                              variant="secondary"
                              icon="plus"
                              label="Añadir otra hora"
                              disabled={busy}
                              onPress={handleAddCareTime}
                            />
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Vista previa tras pulsar "Ver horario" */}
                  {previewTimes.length > 0 ? (
                    mode === 'timer' ? (
                      <View style={styles.previewBox} testID="reminder-schedule-preview">
                        <Text variant="footnote" tone="muted">
                          Termina el
                        </Text>
                        <Text variant="label" tone="brand" numeric style={styles.semiboldText}>
                          {formatDateTimeSpanish(previewTimes[0]!)}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.previewBox} testID="reminder-schedule-preview">
                        <Text variant="label" tone="default" style={styles.semiboldText}>
                          Horario de tomas
                        </Text>
                        {visibleGroups.map((group) => (
                          <View key={group.dayKey} style={styles.previewDay}>
                            <Text variant="footnote" tone="default" style={styles.semiboldText}>
                              {group.dayLabel}
                            </Text>
                            <Text variant="footnote" tone="secondary" numeric>
                              {group.times.join(' · ')}
                            </Text>
                          </View>
                        ))}
                        {hiddenDaysCount > 0 ? (
                          <Button
                            variant="ghost"
                            label={
                              expandedDays
                                ? 'Ocultar días restantes'
                                : hiddenDaysCount === 1
                                  ? 'Ver 1 día restante'
                                  : `Ver los ${hiddenDaysCount} días restantes`
                            }
                            onPress={() => setExpandedDays((prev) => !prev)}
                          />
                        ) : null}
                      </View>
                    )
                  ) : null}

                  {error ? (
                    <StateView
                      kind="error"
                      inline
                      title="Revisa los datos"
                      body={error}
                    />
                  ) : null}
                </ScrollView>

                <View style={styles.footer}>
                  <View style={styles.actionsRow}>
                    <Button
                      testID="reminder-dialog-cancel"
                      variant="secondary"
                      label="Cancelar"
                      disabled={busy}
                      onPress={handleRequestClose}
                      style={styles.actionButton}
                    />
                    <Button
                      testID="reminder-dialog-primary"
                      variant="primary"
                      label={primaryLabel}
                      loading={busy}
                      disabled={busy}
                      onPress={handlePrimaryPress}
                      style={styles.actionButton}
                    />
                  </View>

                  {existingReminder && existingReminder.enabled !== false ? (
                    <Button
                      variant="ghost"
                      label="Desactivar recordatorio"
                      disabled={busy}
                      onPress={() => {
                        void handleDeactivate();
                      }}
                    />
                  ) : null}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Dialog
        variant="confirm"
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        title="¿Descartar aviso sin guardar?"
        destructive
        secondaryAction={{
          label: 'Seguir editando',
          onPress: () => setConfirmDiscardOpen(false),
        }}
        primaryAction={{
          label: 'Descartar',
          onPress: handleConfirmDiscard,
        }}
      >
        <Text variant="body" tone="secondary">
          Se perderán los cambios que todavía no guardaste.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space[4],
  },
  scrim: {
    backgroundColor: color.scrim,
  },
  card: {
    width: '100%',
    maxWidth: layout.maxForm,
    maxHeight: '88%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.overlay,
    padding: space[5],
    gap: space[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  modeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    padding: space[1],
    gap: 2,
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  modeTab: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: space[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  modeTabSelected: {
    backgroundColor: color.raised,
    boxShadow: elevation.raised,
  },
  modeTabLabel: {
    textAlign: 'center',
  },
  bodyScroll: {
    flexShrink: 1,
    maxHeight: 380,
  },
  bodyContent: {
    gap: space[3],
    paddingBottom: space[1],
  },
  savedBody: {
    gap: space[3],
  },
  twoCol: {
    flexDirection: 'row',
    gap: space[3],
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  literalNote: {
    borderLeftWidth: 3,
    borderLeftColor: color.brand,
    backgroundColor: color.canvas,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderTopRightRadius: radius.control,
    borderBottomRightRadius: radius.control,
    gap: 2,
  },
  suggestionsCard: {
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  careBlock: {
    gap: space[3],
  },
  careToggleCard: {
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  careTimesStack: {
    gap: space[2],
  },
  careTimeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
  },
  removeTimeBtn: {
    width: size.control,
    height: size.control,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.line,
  },
  pressedBg: {
    backgroundColor: color.sunken,
  },
  previewBox: {
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.canvas,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
    gap: space[2],
  },
  previewDay: {
    gap: 2,
  },
  footer: {
    gap: space[2],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  actionButton: {
    flex: 1,
  },
});
