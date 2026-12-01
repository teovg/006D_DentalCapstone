import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { webOnly } from '@/ui/kit/internal';
import { budget as budgetTokens, color, radius, space } from '@/ui/tokens';

export interface BudgetStepBarProps {
  readonly doneCount: number;
  readonly totalCount: number;
  readonly completed?: boolean;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const MAX_DISCRETE_STEPS = 8;
const STEP_HEIGHT = 5;

export function BudgetStepBar({
  doneCount,
  totalCount,
  completed = false,
  accessibilityLabel,
  style,
  testID,
}: BudgetStepBarProps) {
  const safeTotal = Math.max(0, Math.floor(totalCount));
  const safeDone = Math.min(Math.max(0, Math.floor(doneCount)), safeTotal);
  const isCompleted = completed || (safeTotal > 0 && safeDone >= safeTotal);
  const fillColor = isCompleted ? color.brand : budgetTokens.mark;
  const resolvedLabel =
    accessibilityLabel ??
    (safeTotal > 0
      ? `${safeDone} de ${safeTotal} prestaciones realizadas`
      : 'Sin prestaciones registradas');

  const a11yProps = {
    accessible: true as const,
    accessibilityRole: 'progressbar' as const,
    accessibilityLabel: resolvedLabel,
    accessibilityValue: {
      min: 0,
      max: Math.max(1, safeTotal),
      now: safeDone,
    },
    ...webOnly({
      role: 'progressbar',
      'aria-valuemin': 0,
      'aria-valuemax': Math.max(1, safeTotal),
      'aria-valuenow': safeDone,
      'aria-valuetext': resolvedLabel,
    }),
  };

  if (safeTotal >= 1 && safeTotal <= MAX_DISCRETE_STEPS) {
    return (
      <View testID={testID} {...a11yProps} style={[styles.stepsRow, style]}>
        {Array.from({ length: safeTotal }, (_, index) => {
          const isFilled = index < safeDone;
          return (
            <View
              key={index}
              style={[
                styles.step,
                isFilled ? { backgroundColor: fillColor } : styles.stepTrack,
              ]}
            />
          );
        })}
      </View>
    );
  }

  const ratio = safeTotal > 0 ? safeDone / safeTotal : 0;
  const fillWidth = `${Math.round(ratio * 1000) / 10}%` as DimensionValue;

  return (
    <View testID={testID} {...a11yProps} style={[styles.continuousTrack, style]}>
      <View style={[styles.continuousFill, { width: fillWidth, backgroundColor: fillColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  stepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 1,
    width: '100%',
  },
  step: {
    flex: 1,
    height: STEP_HEIGHT,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  stepTrack: {
    backgroundColor: color.line,
  },
  continuousTrack: {
    width: '100%',
    height: STEP_HEIGHT,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: color.line,
    overflow: 'hidden',
  },
  continuousFill: {
    height: '100%',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
});
