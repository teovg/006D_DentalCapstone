import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ToothStatus } from '../../domain/teeth/types';
import { budget, clinical, color, radius, space } from '../tokens';
import { Text } from './Text';

export type StatusBadgeKind = ToothStatus | 'budget';
export type StatusBadgeSize = 'sm' | 'md';

export interface StatusBadgeProps {
  kind: StatusBadgeKind;
  size?: StatusBadgeSize;
  withLabel?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const HEALTHY_DEFAULT_LABEL = 'Sin hallazgos registrados';

export function StatusBadge({
  kind,
  size = 'md',
  withLabel = true,
  label,
  style,
  testID,
}: StatusBadgeProps) {
  const isSmall = size === 'sm';
  const textVariant = isSmall ? 'caption' : 'footnote';

  if (kind === 'healthy') {
    if (!withLabel) return null;
    return (
      <View
        testID={testID}
        style={[
          styles.pill,
          isSmall ? styles.pillSm : styles.pillMd,
          styles.healthyPill,
          style,
        ]}
      >
        <Text variant={textVariant} tone="secondary" numberOfLines={1}>
          {label ?? HEALTHY_DEFAULT_LABEL}
        </Text>
      </View>
    );
  }

  const token = kind === 'budget' ? budget : clinical[kind];
  const resolvedLabel = label ?? token.label;
  const swatchSize = isSmall ? space[2] + 2 : space[3];

  return (
    <View
      testID={testID}
      accessible={!withLabel}
      {...(!withLabel ? { accessibilityLabel: resolvedLabel } : {})}
      style={[
        styles.pill,
        isSmall
          ? withLabel
            ? styles.pillSm
            : styles.pillSmCompact
          : withLabel
            ? styles.pillMd
            : styles.pillMdCompact,
        { backgroundColor: token.soft },
        style,
      ]}
    >
      <View
        style={[
          styles.swatch,
          {
            width: swatchSize,
            height: swatchSize,
            backgroundColor: token.mark,
          },
        ]}
      />
      {withLabel ? (
        <Text variant={textVariant} style={{ color: token.ink }} numberOfLines={1}>
          {resolvedLabel}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  swatch: {
    borderRadius: space[1] - 1,
    borderCurve: 'continuous',
    flexShrink: 0,
  },
  pillSm: {
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    gap: space[1] + 2,
  },
  pillSmCompact: {
    paddingHorizontal: space[1],
    paddingVertical: space[1],
  },
  pillMd: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    gap: space[2],
  },
  pillMdCompact: {
    paddingHorizontal: space[2],
    paddingVertical: space[1],
  },
  healthyPill: {
    backgroundColor: color.sunken,
  },
});
