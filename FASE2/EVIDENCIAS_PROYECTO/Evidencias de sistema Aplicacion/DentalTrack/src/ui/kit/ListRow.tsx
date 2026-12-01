import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';
import { color, radius, size as tokenSize, space } from '../tokens';
import { Icon } from './Icon';
import { webOnly } from './internal';
import { Text } from './Text';

export type ListRowTrailing = 'chevron' | 'value' | 'switch' | 'badge' | 'none';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ListRowTrailing;
  value?: string;
  badge?: ReactNode;
  onPress?: () => void;
  switchValue?: boolean;
  onSwitchChange?: (nextValue: boolean) => void;
  divider?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const DISABLED_OPACITY = 0.45;
const TRACK_COLORS = { false: color.line, true: color.brand };

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  value,
  badge,
  onPress,
  switchValue,
  onSwitchChange,
  divider = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ListRowProps) {
  const resolvedTrailing: ListRowTrailing =
    trailing ??
    (onSwitchChange !== undefined || switchValue !== undefined
      ? 'switch'
      : badge !== undefined
        ? 'badge'
        : value !== undefined
          ? 'value'
          : onPress !== undefined
            ? 'chevron'
            : 'none');

  const isSwitch = resolvedTrailing === 'switch';
  const isInteractive = isSwitch || onPress !== undefined;
  const checked = Boolean(switchValue);

  const handlePress = () => {
    if (disabled) return;
    if (isSwitch) {
      onSwitchChange?.(!checked);
    }
    onPress?.();
  };

  const renderTrailing = () => {
    switch (resolvedTrailing) {
      case 'chevron':
        return <Icon name="chevron" size={tokenSize.iconSmall} tone="muted" />;
      case 'value':
        return value !== undefined ? (
          <Text variant="callout" tone="secondary" numeric style={styles.valueText}>
            {value}
          </Text>
        ) : null;
      case 'switch':
        if (Platform.OS === 'web') {
          return (
            <View
              accessible={false}
              {...webOnly({ 'aria-hidden': true })}
              style={[styles.webSwitchTrack, checked && styles.webSwitchTrackOn, styles.noPointerEvents]}
            >
              <View style={[styles.webSwitchThumb, checked && styles.webSwitchThumbOn]} />
            </View>
          );
        }
        return (
          <View
            style={styles.noPointerEvents}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            <Switch
              value={checked}
              disabled={disabled}
              trackColor={TRACK_COLORS}
              thumbColor={color.raised}
              ios_backgroundColor={color.line}
              accessible={false}
            />
          </View>
        );
      case 'badge':
        return badge ?? null;
      case 'none':
        return null;
    }
  };

  const rowContent = (
    <>
      {leading !== undefined && leading !== null ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.textColumn}>
        <Text variant="label" tone="default">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.trailing}>{renderTrailing()}</View>
    </>
  );

  const dividerNode = divider ? (
    <View style={[styles.divider, leading ? styles.dividerWithLeading : styles.dividerPlain]} />
  ) : null;

  if (!isInteractive) {
    return (
      <View style={[styles.outer, style]} testID={testID}>
        <View style={[styles.row, disabled && styles.disabled]}>{rowContent}</View>
        {dividerNode}
      </View>
    );
  }

  return (
    <View style={[styles.outer, style]}>
      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={handlePress}
        accessibilityRole={isSwitch ? 'switch' : 'button'}
        {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
        {...(accessibilityHint !== undefined ? { accessibilityHint } : {})}
        accessibilityState={isSwitch ? { checked, disabled } : { disabled }}
        aria-disabled={disabled}
        {...(isSwitch ? { 'aria-checked': checked } : {})}
        {...(isSwitch
          ? webOnly({
              onKeyDown: (event: { key: string; preventDefault: () => void }) => {
                if (event.key === ' ' || event.key === 'Enter') {
                  event.preventDefault();
                  handlePress();
                }
              },
            })
          : {})}
        style={({ pressed }) => [
          styles.row,
          pressed && !disabled && styles.pressed,
          disabled && styles.disabled,
        ]}
      >
        {rowContent}
      </Pressable>
      {dividerNode}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: tokenSize.row,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[3],
    backgroundColor: 'transparent',
  },
  pressed: {
    backgroundColor: color.sunken,
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
  leading: {
    width: space[10],
    minHeight: space[10],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textColumn: {
    flex: 1,
    gap: space[1],
  },
  trailing: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  valueText: {
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: color.line,
  },
  dividerPlain: {
    marginLeft: space[4],
  },
  dividerWithLeading: {
    marginLeft: space[4] + space[10] + space[3],
  },
  webSwitchTrack: {
    width: 44,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: color.line,
    padding: 3,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  webSwitchTrackOn: {
    backgroundColor: color.brand,
    alignItems: 'flex-end',
  },
  webSwitchThumb: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: color.raised,
  },
  webSwitchThumbOn: {},
  noPointerEvents: {
    pointerEvents: 'none',
  },
});
