import { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import {
  calendarDays,
  localDateKey,
  shiftMonth,
} from '@/features/history/calendar';
import { Icon, Text } from '@/ui/kit';
import { hitSlopFor, hitSlopVertical, webOnly } from '@/ui/kit/internal';
import {
  clinical,
  color,
  elevation,
  font,
  radius,
  size,
  space,
} from '@/ui/tokens';
import {
  formatLongDayHeading,
  splitMonthTitle,
  type DayMarkerSummary,
} from './followupHelpers';

const WEEKDAYS = [
  { short: 'L', full: 'Lunes' },
  { short: 'M', full: 'Martes' },
  { short: 'M', full: 'Miércoles' },
  { short: 'J', full: 'Jueves' },
  { short: 'V', full: 'Viernes' },
  { short: 'S', full: 'Sábado' },
  { short: 'D', full: 'Domingo' },
] as const;

export interface MonthCalendarProps {
  readonly month: string;
  readonly selectedDate: string;
  readonly markers: Readonly<Record<string, DayMarkerSummary>>;
  readonly onChangeMonth: (nextMonth: string) => void;
  readonly onSelectDate: (dateKey: string) => void;
  readonly testID?: string;
}

const ARROW_BUTTON_SIZE = 32;
const ARROW_HIT_SLOP = hitSlopFor(ARROW_BUTTON_SIZE);
const TODAY_HIT_SLOP = hitSlopVertical(32);

export function MonthCalendar({
  month,
  selectedDate,
  markers,
  onChangeMonth,
  onSelectDate,
  testID,
}: MonthCalendarProps) {
  const todayKey = localDateKey(new Date());
  const todayMonth = todayKey.slice(0, 7);
  const days = useMemo(() => calendarDays(month), [month]);
  const { monthName, year } = useMemo(() => splitMonthTitle(month), [month]);

  const handleToday = () => {
    onChangeMonth(todayMonth);
    onSelectDate(todayKey);
  };

  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.clip}>
        {/* Cabecera editorial: mes destacado + año atenuado a la izquierda, Hoy y flechas a la derecha */}
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Text
              variant="headline"
              tone="default"
              style={styles.monthName}
            >
              {monthName}
            </Text>
            {year ? (
              <Text
                variant="headline"
                tone="muted"
                numeric
                numberOfLines={1}
                style={styles.yearText}
              >
                {year}
              </Text>
            ) : null}
          </View>

          <View style={styles.controlsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ir al día de hoy"
              hitSlop={TODAY_HIT_SLOP}
              onPress={handleToday}
              style={({ pressed }) => [
                styles.todayLink,
                pressed && styles.todayLinkPressed,
              ]}
            >
              <Text variant="footnote" tone="brand" style={styles.todayLinkText}>
                Hoy
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              hitSlop={ARROW_HIT_SLOP}
              onPress={() => onChangeMonth(shiftMonth(month, -1))}
              style={({ pressed }) => [
                styles.arrowButton,
                pressed && styles.arrowButtonPressed,
              ]}
            >
              <Icon name="back" size={size.iconSmall} tone="default" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              hitSlop={ARROW_HIT_SLOP}
              onPress={() => onChangeMonth(shiftMonth(month, 1))}
              style={({ pressed }) => [
                styles.arrowButton,
                pressed && styles.arrowButtonPressed,
              ]}
            >
              <Icon name="chevron" size={size.iconSmall} tone="default" />
            </Pressable>
          </View>
        </View>

        {/* Banda semanal en superficie porcelana con L M M J V S D */}
        <View style={styles.weekdayBand}>
          {WEEKDAYS.map((weekday) => (
            <View
              key={weekday.full}
              {...(Platform.OS !== 'web'
                ? { accessible: true, accessibilityLabel: weekday.full }
                : {})}
              {...webOnly({ title: weekday.full })}
              style={styles.weekdayCell}
            >
              <Text
                variant="caption"
                tone="muted"
                style={styles.weekdayLabel}
              >
                {weekday.short}
              </Text>
            </View>
          ))}
        </View>

        {/* Grilla mensual de 6 semanas con guiones horizontales */}
        <View style={styles.grid}>
          {days.map((cell) => {
            const isSelected = cell.key === selectedDate;
            const isToday = cell.key === todayKey;
            const marker = markers[cell.key];
            const hasUpcoming = Boolean(marker?.hasUpcoming);
            const hasRealized = Boolean(marker?.hasRealized);
            const hasPast = Boolean(marker?.hasPast);

            const statusDescriptions: string[] = [];
            if (isToday) statusDescriptions.push('Hoy');
            if (hasUpcoming) statusDescriptions.push('Próxima cita');
            if (hasRealized) statusDescriptions.push('Atención realizada');
            if (hasPast) statusDescriptions.push('Cita pasada sin atención registrada');

            const a11yLabel =
              statusDescriptions.length > 0
                ? `${formatLongDayHeading(cell.key)}. ${statusDescriptions.join('. ')}.`
                : formatLongDayHeading(cell.key);

            const dashKind: 'upcoming' | 'realized' | 'past' | null = hasUpcoming
              ? 'upcoming'
              : hasRealized
                ? 'realized'
                : hasPast
                  ? 'past'
                  : null;

            const numberTone = isSelected
              ? 'inverse'
              : !cell.inMonth
                ? 'muted'
                : isToday
                  ? 'brand'
                  : 'default';

            return (
              <View key={cell.key} style={styles.cellSlot}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={a11yLabel}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    const cellMonth = cell.key.slice(0, 7);
                    if (cellMonth !== month) {
                      onChangeMonth(cellMonth);
                    }
                    onSelectDate(cell.key);
                  }}
                  style={({ pressed }) => [
                    styles.dayCell,
                    isSelected && styles.dayCellSelected,
                    !isSelected && isToday && styles.dayCellToday,
                    !isSelected && pressed && styles.dayCellPressed,
                    !cell.inMonth && !isSelected && styles.dayCellOutside,
                  ]}
                >
                  <Text
                    variant="footnote"
                    tone={numberTone}
                    numeric
                    style={[
                      styles.dayNumber,
                      (isSelected || isToday) && styles.dayNumberStrong,
                      !cell.inMonth && !isSelected && styles.dayNumberOutside,
                    ]}
                  >
                    {String(cell.day)}
                  </Text>
                  <View
                    style={[
                      styles.dashMark,
                      dashKind === null && styles.dashHidden,
                      dashKind === 'upcoming' &&
                        (isSelected ? styles.dashUpcomingOnSelected : styles.dashUpcoming),
                      dashKind === 'realized' &&
                        (isSelected ? styles.dashRealizedOnSelected : styles.dashRealized),
                      dashKind === 'past' &&
                        (isSelected ? styles.dashPastOnSelected : styles.dashPast),
                    ]}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Leyenda con guiones horizontales */}
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDash, styles.dashUpcoming]} />
            <Text variant="caption" tone="secondary">
              Próxima cita
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDash, styles.dashRealized]} />
            <Text variant="caption" tone="secondary">
              Atención
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDash, styles.dashPast]} />
            <Text variant="caption" tone="secondary">
              Pasada
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
  },
  clip: {
    borderRadius: radius.container,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingTop: space[3] + 2,
    paddingBottom: space[2] + 2,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space[1] + 2,
    minWidth: 0,
  },
  monthName: {
    fontFamily: font.semibold,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  yearText: {
    fontFamily: font.regular,
    flexShrink: 0,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 2,
    flexShrink: 0,
  },
  todayLink: {
    paddingHorizontal: space[2],
    paddingVertical: space[1] + 2,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayLinkPressed: {
    backgroundColor: color.sunken,
  },
  todayLinkText: {
    fontFamily: font.semibold,
  },
  arrowButton: {
    width: ARROW_BUTTON_SIZE,
    height: ARROW_BUTTON_SIZE,
    borderRadius: space[2],
    borderCurve: 'continuous',
    backgroundColor: color.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowButtonPressed: {
    backgroundColor: color.sunken,
  },
  weekdayBand: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.canvas,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.sunken,
    paddingHorizontal: space[2] + 2,
    paddingVertical: space[1] + 2,
  },
  weekdayCell: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayLabel: {
    fontFamily: font.semibold,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: space[2] + 2,
    paddingTop: space[1] + 2,
    paddingBottom: space[2],
  },
  cellSlot: {
    width: '14.2857%',
    padding: 1,
  },
  dayCell: {
    height: space[10],
    borderRadius: space[2] + 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
  },
  dayCellSelected: {
    backgroundColor: color.ink,
  },
  dayCellToday: {
    backgroundColor: color.brandSoft,
  },
  dayCellPressed: {
    backgroundColor: color.canvas,
  },
  dayCellOutside: {
    backgroundColor: color.canvas,
  },
  dayNumber: {
    fontFamily: font.medium,
  },
  dayNumberStrong: {
    fontFamily: font.semibold,
  },
  dayNumberOutside: {
    fontFamily: font.regular,
  },
  dashMark: {
    width: space[3],
    height: 3,
    borderRadius: radius.pill,
  },
  dashHidden: {
    opacity: 0,
  },
  dashUpcoming: {
    backgroundColor: color.brand,
  },
  dashUpcomingOnSelected: {
    backgroundColor: color.brandSoft,
  },
  dashRealized: {
    backgroundColor: clinical.in_treatment.mark,
  },
  dashRealizedOnSelected: {
    backgroundColor: clinical.in_treatment.soft,
  },
  dashPast: {
    backgroundColor: color.lineStrong,
  },
  dashPastOnSelected: {
    backgroundColor: color.line,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[3] + 2,
    rowGap: space[2],
    paddingHorizontal: space[3] + 2,
    paddingVertical: space[2] + 2,
    borderTopWidth: 1,
    borderTopColor: color.sunken,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 1,
  },
  legendDash: {
    width: space[3],
    height: 3,
    borderRadius: radius.pill,
  },
});
