import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { color, elevation, radius, size as tokenSize, space } from '../tokens';
import { hitSlopVertical } from './internal';
import { Text } from './Text';

export interface SectionAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly accessibilityLabel?: string;
}

export interface SectionProps {
  title?: string;
  action?: SectionAction | ReactNode;
  inset?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ACTION_PRESSED_OPACITY = 0.6;

function isSectionAction(value: SectionAction | ReactNode): value is SectionAction {
  return (
    typeof value === 'object' &&
    value !== null &&
    'label' in value &&
    'onPress' in value &&
    typeof (value as SectionAction).label === 'string' &&
    typeof (value as SectionAction).onPress === 'function'
  );
}

export function Section({ title, action, inset = false, children, style, testID }: SectionProps) {
  const hasHeader = Boolean(title) || action !== undefined;

  const renderAction = () => {
    if (action === undefined || action === null) return null;
    if (!isSectionAction(action)) return action;
    return (
      <Pressable
        accessibilityRole="button"
        {...(action.accessibilityLabel !== undefined ? { accessibilityLabel: action.accessibilityLabel } : {})}
        hitSlop={hitSlopVertical(tokenSize.icon)}
        onPress={action.onPress}
        style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
      >
        <Text variant="label" tone="brand">
          {action.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.surface, style]} testID={testID}>
      <View style={styles.clip}>
        {hasHeader ? (
          <View style={[styles.header, inset && styles.headerInset]}>
            <View style={styles.titleSlot}>
              {title ? <Text variant="headline">{title}</Text> : null}
            </View>
            {renderAction()}
          </View>
        ) : null}
        <View style={[inset ? styles.bodyInset : styles.bodyPadded, !inset && hasHeader && styles.bodyAfterHeader]}>
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingTop: space[4],
    paddingBottom: space[3],
  },
  headerInset: {
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  titleSlot: {
    flex: 1,
  },
  actionButton: {
    flexShrink: 0,
    minHeight: tokenSize.touch,
    marginVertical: -space[2],
    paddingHorizontal: space[1],
    justifyContent: 'center',
  },
  actionPressed: {
    opacity: ACTION_PRESSED_OPACITY,
  },
  bodyPadded: {
    padding: space[4],
    gap: space[3],
  },
  bodyAfterHeader: {
    paddingTop: 0,
  },
  bodyInset: {
    padding: 0,
  },
});
