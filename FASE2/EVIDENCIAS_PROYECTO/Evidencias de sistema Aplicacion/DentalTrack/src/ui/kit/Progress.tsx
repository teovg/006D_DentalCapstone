import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { color, radius, space } from '../tokens';
import { webOnly } from './internal';
import { Text } from './Text';

export type ProgressTone = 'brand';

export interface ProgressProps {
  value: number;
  max: number;
  label?: string;
  tone?: ProgressTone;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const FILL_COLORS: Record<ProgressTone, string> = {
  brand: color.brand,
};

export function Progress({
  value,
  max,
  label,
  tone = 'brand',
  accessibilityLabel,
  style,
  testID,
}: ProgressProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 0;
  const safeValue = Number.isFinite(value) ? Math.min(Math.max(0, value), safeMax) : 0;
  const ratio = safeMax > 0 ? safeValue / safeMax : 0;
  const fillWidth = `${Math.round(ratio * 1000) / 10}%` as DimensionValue;
  const resolvedLabel = accessibilityLabel ?? label;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: safeMax, now: safeValue }}
      {...(resolvedLabel !== undefined ? { accessibilityLabel: resolvedLabel } : {})}
      {...webOnly({
        role: 'progressbar',
        'aria-valuemin': 0,
        'aria-valuemax': safeMax,
        'aria-valuenow': safeValue,
        ...(label !== undefined ? { 'aria-valuetext': label } : {}),
      })}
      style={[styles.container, style]}
    >
      {label ? (
        <Text variant="footnote" tone="secondary" numeric>
          {label}
        </Text>
      ) : null}

      <View style={styles.track}>
        <View style={[styles.fill, { width: fillWidth, backgroundColor: FILL_COLORS[tone] }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: space[2],
  },
  track: {
    width: '100%',
    height: space[2],
    backgroundColor: color.sunken,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
});
