import { useCallback, useId, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { color, radius, size as tokenSize, space } from '../tokens';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { hitSlopVertical, webOnly } from './internal';
import {
  buildCalendarMonth,
  CALENDAR_WEEKDAY_NAMES,
  CALENDAR_WEEKDAYS,
  defaultPlaceholderFor,
  extractDateBound,
  formatDateISO,
  formatMonthTitle,
  formatSpanishDate,
  formatTemporalDisplay,
  formatTimeISO,
  pad2,
  parseDateParts,
  parseTimeParts,
  shiftMonthParts,
  splitDateTime,
  todayDateParts,
  type DateParts,
  type TemporalFieldProps,
  type TemporalMode,
  type TimeParts,
} from './temporal';
import { Text } from './Text';

export type { TemporalFieldProps, TemporalMode };

const CELL_HEIGHT = space[10];
const CELL_HIT_SLOP = hitSlopVertical(CELL_HEIGHT);
const DISABLED_OPACITY = 0.38;
const DEFAULT_TIME: TimeParts = { hour: 9, minute: 0 };

function resolveInitialDraft(mode: TemporalMode, value: string): { date: DateParts; time: TimeParts } {
  const today = todayDateParts();
  if (mode === 'date') {
    return { date: parseDateParts(value) ?? today, time: DEFAULT_TIME };
  }
  if (mode === 'time') {
    return { date: today, time: parseTimeParts(value) ?? DEFAULT_TIME };
  }
  const parsed = splitDateTime(value);
  return {
    date: parsed.date ?? today,
    time: parsed.time ?? DEFAULT_TIME,
  };
}

function serializeDraft(mode: TemporalMode, date: DateParts, time: TimeParts): string {
  if (mode === 'date') return formatDateISO(date);
  if (mode === 'time') return formatTimeISO(time);
  return `${formatDateISO(date)}T${formatTimeISO(time)}`;
}

export function TemporalField({
  mode,
  label,
  value,
  onChange,
  min,
  max,
  error,
  hint,
  optional = false,
  disabled = false,
  placeholder,
  style,
  testID,
}: TemporalFieldProps) {
  const fieldId = useId();
  const [open, setOpen] = useState(false);

  const initial = useMemo(() => resolveInitialDraft(mode, value), [mode, value]);
  const [draftDate, setDraftDate] = useState<DateParts>(initial.date);
  const [draftTime, setDraftTime] = useState<TimeParts>(initial.time);
  const [viewYear, setViewYear] = useState(initial.date.year);
  const [viewMonth, setViewMonth] = useState(initial.date.month);

  const labelId = `${fieldId}-label`;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const hasError = Boolean(error);

  const displayText = formatTemporalDisplay(mode, value);
  const resolvedPlaceholder = placeholder ?? defaultPlaceholderFor(mode);
  const minDate = extractDateBound(min);
  const maxDate = extractDateBound(max);
  const todayISO = useMemo(() => formatDateISO(todayDateParts()), []);

  const openPicker = useCallback(() => {
    if (disabled) return;
    const next = resolveInitialDraft(mode, value);
    setDraftDate(next.date);
    setDraftTime(next.time);
    setViewYear(next.date.year);
    setViewMonth(next.date.month);
    setOpen(true);
  }, [disabled, mode, value]);

  const closePicker = useCallback(() => {
    setOpen(false);
  }, []);

  const handleConfirm = useCallback(() => {
    onChange(serializeDraft(mode, draftDate, draftTime));
    setOpen(false);
  }, [draftDate, draftTime, mode, onChange]);

  const handleStepMonth = useCallback(
    (delta: number) => {
      const shifted = shiftMonthParts(viewYear, viewMonth, delta);
      setViewYear(shifted.year);
      setViewMonth(shifted.month);
    },
    [viewMonth, viewYear],
  );

  const handleStepYear = useCallback((delta: number) => {
    setViewYear((prev) => Math.max(1900, Math.min(2100, prev + delta)));
  }, []);

  const handleSelectDay = useCallback((dateISO: string) => {
    const parsed = parseDateParts(dateISO);
    if (!parsed) return;
    setDraftDate(parsed);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }, []);

  const handleStepHour = useCallback((delta: number) => {
    setDraftTime((prev) => ({
      hour: (prev.hour + delta + 24) % 24,
      minute: prev.minute,
    }));
  }, []);

  const handleStepMinute = useCallback((delta: number) => {
    setDraftTime((prev) => ({
      hour: prev.hour,
      minute: (prev.minute + delta + 60) % 60,
    }));
  }, []);

  const cells = useMemo(
    () => (mode === 'time' ? [] : buildCalendarMonth(viewYear, viewMonth, minDate, maxDate)),
    [maxDate, minDate, mode, viewMonth, viewYear],
  );

  const selectedISO = formatDateISO(draftDate);
  const draftPreview =
    mode === 'date'
      ? formatSpanishDate(draftDate)
      : mode === 'time'
        ? formatTimeISO(draftTime)
        : `${formatSpanishDate(draftDate)} · ${formatTimeISO(draftTime)}`;

  const showDate = mode === 'date' || mode === 'datetime';
  const showTime = mode === 'time' || mode === 'datetime';

  return (
    <View style={[styles.container, style]}>
      <Text nativeID={labelId} variant="label" tone="default" style={styles.label}>
        {label}
        {optional ? (
          <Text variant="footnote" tone="muted">
            {' (opcional)'}
          </Text>
        ) : null}
      </Text>

      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={`${label}${optional ? ' (opcional)' : ''}: ${displayText ?? resolvedPlaceholder}`}
        accessibilityState={{ disabled }}
        {...webOnly({
          'aria-labelledby': labelId,
          'aria-invalid': hasError,
        })}
        style={({ pressed }) => [
          styles.trigger,
          { borderColor: hasError ? color.danger : color.lineStrong },
          pressed && !disabled && styles.triggerPressed,
          disabled && styles.triggerDisabled,
        ]}
      >
        <Text
          variant="body"
          numeric
          tone={displayText ? (disabled ? 'muted' : 'default') : 'muted'}
          style={[styles.triggerText, !displayText && styles.placeholderText]}
          numberOfLines={1}
        >
          {displayText ?? resolvedPlaceholder}
        </Text>
        <Icon name={mode === 'time' ? 'clock' : 'calendar'} size={tokenSize.iconSmall} tone="muted" />
      </Pressable>

      {hasError ? (
        <View
          nativeID={errorId}
          accessibilityLiveRegion="polite"
          {...webOnly({ role: 'alert' })}
          style={styles.errorRow}
        >
          <Icon name="warning-triangle" size={tokenSize.iconSmall} tone="danger" />
          <Text variant="footnote" tone="danger" style={styles.feedbackText}>
            {error}
          </Text>
        </View>
      ) : null}

      {hint ? (
        <Text nativeID={hintId} variant="footnote" tone="muted" style={styles.feedbackText}>
          {hint}
        </Text>
      ) : null}

      <Dialog
        variant="form"
        title={label}
        open={open}
        onClose={closePicker}
        secondaryAction={{ label: 'Cancelar', onPress: closePicker }}
        primaryAction={{ label: 'Confirmar', onPress: handleConfirm }}
      >
        <View style={styles.previewPill}>
          <Text variant="label" tone="brand" numeric>
            {draftPreview}
          </Text>
        </View>

        {showDate ? (
          <View style={styles.calendarSection}>
            <View style={styles.navRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Año anterior"
                onPress={() => handleStepYear(-1)}
                style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
              >
                <Icon name="minus" size={tokenSize.iconSmall} tone="default" />
              </Pressable>
              <Text variant="label" numeric style={styles.navTitle}>
                {String(viewYear)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Año siguiente"
                onPress={() => handleStepYear(1)}
                style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
              >
                <Icon name="plus" size={tokenSize.iconSmall} tone="default" />
              </Pressable>
            </View>

            <View style={styles.navRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mes anterior"
                onPress={() => handleStepMonth(-1)}
                style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
              >
                <Icon name="back" size={tokenSize.iconSmall} tone="default" />
              </Pressable>
              <Text variant="headline" style={styles.navTitle}>
                {formatMonthTitle(viewYear, viewMonth)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mes siguiente"
                onPress={() => handleStepMonth(1)}
                style={({ pressed }) => [styles.navButton, pressed && styles.navButtonPressed]}
              >
                <Icon name="chevron" size={tokenSize.iconSmall} tone="default" />
              </Pressable>
            </View>

            <View style={styles.weekdayRow}>
              {CALENDAR_WEEKDAYS.map((weekday, index) => {
                const fullName = CALENDAR_WEEKDAY_NAMES[index] ?? weekday;
                return (
                  <View
                    key={fullName}
                    accessible
                    accessibilityLabel={fullName}
                    {...webOnly({ 'aria-label': fullName, title: fullName })}
                    style={styles.weekdayCell}
                  >
                    <Text variant="caption" tone="muted" {...webOnly({ 'aria-hidden': true })}>
                      {weekday}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.dayGrid}>
              {cells.map((cell) => {
                const isSelected = cell.key === selectedISO;
                const isToday = cell.key === todayISO;
                return (
                  <Pressable
                    key={cell.key}
                    disabled={cell.disabled}
                    hitSlop={CELL_HIT_SLOP}
                    onPress={() => handleSelectDay(cell.key)}
                    accessibilityRole="button"
                    accessibilityLabel={cell.accessibleLabel}
                    accessibilityState={{ selected: isSelected, disabled: cell.disabled }}
                    style={({ pressed }) => [
                      styles.dayCell,
                      isSelected && styles.dayCellSelected,
                      !isSelected && isToday && styles.dayCellToday,
                      !isSelected && pressed && !cell.disabled && styles.dayCellPressed,
                      cell.disabled && styles.dayCellDisabled,
                    ]}
                  >
                    <Text
                      variant="label"
                      numeric
                      tone={
                        isSelected
                          ? 'inverse'
                          : isToday
                            ? 'brand'
                            : cell.inMonth
                              ? 'default'
                              : 'muted'
                      }
                    >
                      {String(cell.day)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {showTime ? (
          <View style={styles.timeSection}>
            <View style={styles.stepperRow}>
              <Text variant="label" tone="secondary" style={styles.stepperLabel}>
                Hora
              </Text>
              <View style={styles.stepperControls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Disminuir hora"
                  onPress={() => handleStepHour(-1)}
                  style={({ pressed }) => [styles.stepperButton, pressed && styles.navButtonPressed]}
                >
                  <Icon name="minus" size={tokenSize.iconSmall} tone="default" />
                </Pressable>
                <Text variant="headline" numeric style={styles.stepperValue}>
                  {pad2(draftTime.hour)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Aumentar hora"
                  onPress={() => handleStepHour(1)}
                  style={({ pressed }) => [styles.stepperButton, pressed && styles.navButtonPressed]}
                >
                  <Icon name="plus" size={tokenSize.iconSmall} tone="default" />
                </Pressable>
              </View>
            </View>

            <View style={styles.stepperRow}>
              <Text variant="label" tone="secondary" style={styles.stepperLabel}>
                Minutos
              </Text>
              <View style={styles.stepperControls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Disminuir minutos"
                  onPress={() => handleStepMinute(-1)}
                  style={({ pressed }) => [styles.stepperButton, pressed && styles.navButtonPressed]}
                >
                  <Icon name="minus" size={tokenSize.iconSmall} tone="default" />
                </Pressable>
                <Text variant="headline" numeric style={styles.stepperValue}>
                  {pad2(draftTime.minute)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Aumentar minutos"
                  onPress={() => handleStepMinute(1)}
                  style={({ pressed }) => [styles.stepperButton, pressed && styles.navButtonPressed]}
                >
                  <Icon name="plus" size={tokenSize.iconSmall} tone="default" />
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: space[2],
  },
  label: {
    alignSelf: 'flex-start',
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minHeight: tokenSize.control,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    backgroundColor: color.raised,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  triggerPressed: {
    backgroundColor: color.sunken,
  },
  triggerDisabled: {
    backgroundColor: color.sunken,
  },
  triggerText: {
    flex: 1,
  },
  placeholderText: {
    color: color.inkPlaceholder,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
  },
  feedbackText: {
    flex: 1,
  },
  previewPill: {
    alignSelf: 'flex-start',
    backgroundColor: color.brandSoft,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  calendarSection: {
    gap: space[2],
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  navButton: {
    minWidth: tokenSize.touch,
    minHeight: tokenSize.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.sunken,
  },
  navButtonPressed: {
    backgroundColor: color.line,
  },
  navTitle: {
    flex: 1,
    textAlign: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weekdayCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: space[1],
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    minHeight: CELL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  dayCellSelected: {
    backgroundColor: color.brand,
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: color.brand,
  },
  dayCellPressed: {
    backgroundColor: color.sunken,
  },
  dayCellDisabled: {
    opacity: DISABLED_OPACITY,
  },
  timeSection: {
    gap: space[2],
    paddingTop: space[2],
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  stepperLabel: {
    flex: 1,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  stepperButton: {
    minWidth: tokenSize.touch,
    minHeight: tokenSize.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.sunken,
  },
  stepperValue: {
    minWidth: space[10],
    textAlign: 'center',
  },
});
