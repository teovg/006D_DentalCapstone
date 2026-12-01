import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Dialog, Icon, Text } from '@/ui/kit';
import { color, font, radius, size, space } from '@/ui/tokens';

const MONTHS = [
  { num: '01', short: 'Ene', full: 'Enero' },
  { num: '02', short: 'Feb', full: 'Febrero' },
  { num: '03', short: 'Mar', full: 'Marzo' },
  { num: '04', short: 'Abr', full: 'Abril' },
  { num: '05', short: 'May', full: 'Mayo' },
  { num: '06', short: 'Jun', full: 'Junio' },
  { num: '07', short: 'Jul', full: 'Julio' },
  { num: '08', short: 'Ago', full: 'Agosto' },
  { num: '09', short: 'Sep', full: 'Septiembre' },
  { num: '10', short: 'Oct', full: 'Octubre' },
  { num: '11', short: 'Nov', full: 'Noviembre' },
  { num: '12', short: 'Dic', full: 'Diciembre' },
] as const;

export interface MonthYearPickerDialogProps {
  readonly open: boolean;
  readonly selectedPeriod: string; // 'all' or 'YYYY-MM'
  readonly periodsWithRecords: readonly string[];
  readonly onSelectPeriod: (nextPeriod: string) => void;
  readonly onClose: () => void;
}

function initialYearFor(selectedPeriod: string, periodsWithRecords: readonly string[]): number {
  const match = /^(\d{4})-\d{2}$/.exec(selectedPeriod);
  if (match) return Number(match[1]);
  const latest = periodsWithRecords[0];
  const latestMatch = latest ? /^(\d{4})-\d{2}$/.exec(latest) : null;
  if (latestMatch) return Number(latestMatch[1]);
  return new Date().getFullYear();
}

export function MonthYearPickerDialog({
  open,
  selectedPeriod,
  periodsWithRecords,
  onSelectPeriod,
  onClose,
}: MonthYearPickerDialogProps) {
  const defaultYear = initialYearFor(selectedPeriod, periodsWithRecords);
  const [yearState, setYearState] = useState<{
    readonly anchor: string;
    readonly value: number;
  } | null>(null);
  const year = yearState && yearState.anchor === selectedPeriod ? yearState.value : defaultYear;

  const setYear = (updater: (prev: number) => number) => {
    setYearState({ anchor: selectedPeriod, value: updater(year) });
  };

  const recordSet = useMemo(() => new Set(periodsWithRecords), [periodsWithRecords]);

  return (
    <Dialog
      variant="form"
      open={open}
      onClose={onClose}
      title="Filtrar por mes y año"
      testID="history-month-year-dialog"
      secondaryAction={{
        label: 'Todos los meses',
        onPress: () => {
          onSelectPeriod('all');
          onClose();
        },
      }}
      primaryAction={{
        label: 'Cerrar',
        onPress: onClose,
      }}
    >
      <View style={styles.yearRow}>
        <Pressable
          testID="history-picker-prev-year"
          accessibilityRole="button"
          accessibilityLabel={`Año anterior (${year - 1})`}
          onPress={() => setYear((prev) => Math.max(2000, prev - 1))}
          style={({ pressed }) => [styles.yearBtn, pressed && styles.yearBtnPressed]}
        >
          <Icon name="back" size={size.iconSmall} tone="default" />
        </Pressable>

        <Text variant="title" tone="default" numeric style={styles.yearLabel}>
          {String(year)}
        </Text>

        <Pressable
          testID="history-picker-next-year"
          accessibilityRole="button"
          accessibilityLabel={`Año siguiente (${year + 1})`}
          onPress={() => setYear((prev) => Math.min(2100, prev + 1))}
          style={({ pressed }) => [styles.yearBtn, pressed && styles.yearBtnPressed]}
        >
          <Icon name="chevron" size={size.iconSmall} tone="default" />
        </Pressable>
      </View>

      <View style={styles.monthGrid}>
        {MONTHS.map((item) => {
          const key = `${year}-${item.num}`;
          const isSelected = selectedPeriod === key;
          const hasRecords = recordSet.has(key);

          return (
            <View key={key} style={styles.monthSlot}>
              <Pressable
                testID={`history-picker-month-${key}`}
                accessibilityRole="button"
                accessibilityLabel={
                  hasRecords
                    ? `${item.full} de ${year}, con registros`
                    : `${item.full} de ${year}`
                }
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onSelectPeriod(key);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.monthCell,
                  isSelected && styles.monthCellSelected,
                  !isSelected && pressed && styles.monthCellPressed,
                ]}
              >
                <Text
                  variant="label"
                  tone={isSelected ? 'brand' : 'default'}
                  style={isSelected ? styles.monthSelectedText : undefined}
                >
                  {item.short}
                </Text>
                <View
                  style={[
                    styles.recordDot,
                    !hasRecords && styles.recordDotHidden,
                    isSelected && styles.recordDotSelected,
                  ]}
                />
              </Pressable>
            </View>
          );
        })}
      </View>

      <Text variant="footnote" tone="muted">
        El punto indica meses con registros guardados.
      </Text>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  yearBtn: {
    minWidth: size.touch,
    minHeight: size.touch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.canvas,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearBtnPressed: {
    backgroundColor: color.sunken,
  },
  yearLabel: {
    flex: 1,
    textAlign: 'center',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -space[1],
  },
  monthSlot: {
    width: '25%',
    padding: space[1],
  },
  monthCell: {
    minHeight: size.touch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: space[2],
  },
  monthCellSelected: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  monthCellPressed: {
    backgroundColor: color.canvas,
  },
  monthSelectedText: {
    fontFamily: font.semibold,
  },
  recordDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
  },
  recordDotSelected: {
    backgroundColor: color.brandInk,
  },
  recordDotHidden: {
    opacity: 0,
  },
});
