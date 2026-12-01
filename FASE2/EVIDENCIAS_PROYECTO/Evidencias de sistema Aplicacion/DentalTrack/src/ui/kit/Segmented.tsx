import { useCallback } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { color, elevation, radius, space } from '../tokens';
import { hitSlopVertical, webOnly } from './internal';
import { Text } from './Text';

export interface SegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly accessibilityLabel?: string;
  readonly disabled?: boolean;
}

export type SegmentedRole = 'tabs' | 'choice';

export interface SegmentedProps<T extends string = string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  role?: SegmentedRole;
  accessibilityLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface WebFocusableNode {
  focus?: () => void;
  parentElement?: WebFocusableNode | null;
  querySelectorAll?: (selector: string) => Iterable<WebFocusableNode>;
}

interface WebKeyboardEvent {
  key: string;
  currentTarget?: WebFocusableNode | null;
  preventDefault: () => void;
}

const VISUAL_HEIGHT = space[10];
const ITEM_MIN_HEIGHT = space[8];
const DISABLED_OPACITY = 0.45;
const SEGMENT_HIT_SLOP = hitSlopVertical(VISUAL_HEIGHT);
const SEGMENT_ITEM_SELECTOR = '[role="tab"], [role="radio"]';

export function Segmented<T extends string = string>({
  options,
  value,
  onChange,
  role = 'choice',
  accessibilityLabel,
  disabled = false,
  style,
  testID,
}: SegmentedProps<T>) {
  const selectedIndex = options.findIndex((option) => option.value === value);
  const firstEnabledIndex = options.findIndex((option) => !disabled && !option.disabled);
  const focusableIndex = selectedIndex >= 0 ? selectedIndex : Math.max(0, firstEnabledIndex);

  const selectAndFocus = useCallback(
    (index: number, currentTarget?: WebFocusableNode | null) => {
      const target = options[index];
      if (!target || disabled || target.disabled) return;
      if (Platform.OS === 'web') {
        const parent = currentTarget?.parentElement;
        if (parent && typeof parent.querySelectorAll === 'function') {
          const items = Array.from(parent.querySelectorAll(SEGMENT_ITEM_SELECTOR));
          items[index]?.focus?.();
        }
      }
      if (target.value !== value) {
        onChange(target.value);
      }
    },
    [disabled, onChange, options, value],
  );

  const findEnabledIndex = useCallback(
    (startIndex: number, step: 1 | -1): number => {
      const count = options.length;
      if (count === 0) return -1;
      for (let offset = 1; offset <= count; offset += 1) {
        const candidate = (startIndex + step * offset + count) % count;
        const option = options[candidate];
        if (option && !disabled && !option.disabled) {
          return candidate;
        }
      }
      return -1;
    },
    [disabled, options],
  );

  const findEdgeEnabledIndex = useCallback(
    (edge: 'first' | 'last'): number => {
      if (edge === 'first') {
        return options.findIndex((option) => !disabled && !option.disabled);
      }
      for (let index = options.length - 1; index >= 0; index -= 1) {
        const option = options[index];
        if (option && !disabled && !option.disabled) return index;
      }
      return -1;
    },
    [disabled, options],
  );

  const handleKeyDown = useCallback(
    (index: number, event: WebKeyboardEvent) => {
      let nextIndex = -1;
      switch (event.key) {
        case 'ArrowRight':
          nextIndex = findEnabledIndex(index, 1);
          break;
        case 'ArrowLeft':
          nextIndex = findEnabledIndex(index, -1);
          break;
        case 'Home':
          nextIndex = findEdgeEnabledIndex('first');
          break;
        case 'End':
          nextIndex = findEdgeEnabledIndex('last');
          break;
        default:
          return;
      }
      if (nextIndex >= 0) {
        event.preventDefault();
        selectAndFocus(nextIndex, event.currentTarget);
      }
    },
    [findEdgeEnabledIndex, findEnabledIndex, selectAndFocus],
  );

  const containerRole = role === 'tabs' ? 'tablist' : 'radiogroup';
  const itemRole = role === 'tabs' ? 'tab' : 'radio';

  return (
    <View
      testID={testID}
      accessibilityRole={containerRole}
      {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
      {...webOnly({
        role: containerRole,
        ...(accessibilityLabel !== undefined ? { 'aria-label': accessibilityLabel } : {}),
      })}
      style={[styles.track, disabled && styles.disabled, style]}
    >
      {options.map((option, index) => {
        const isSelected = option.value === value;
        const isItemDisabled = disabled || Boolean(option.disabled);
        const isTabbable = index === focusableIndex && !isItemDisabled;

        return (
          <Pressable
            key={option.value}
            disabled={isItemDisabled}
            hitSlop={SEGMENT_HIT_SLOP}
            onPress={() => {
              if (!isItemDisabled && option.value !== value) {
                onChange(option.value);
              }
            }}
            accessibilityRole={itemRole}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={
              role === 'tabs'
                ? { selected: isSelected, disabled: isItemDisabled }
                : { checked: isSelected, disabled: isItemDisabled }
            }
            {...webOnly({
              role: itemRole,
              ...(role === 'tabs' ? { 'aria-selected': isSelected } : { 'aria-checked': isSelected }),
              'aria-disabled': isItemDisabled,
              tabIndex: isTabbable ? 0 : -1,
              onKeyDown: (event: WebKeyboardEvent) => handleKeyDown(index, event),
            })}
            style={({ pressed }) => [
              styles.item,
              isSelected && styles.itemSelected,
              !isSelected && pressed && !isItemDisabled && styles.itemPressed,
              isItemDisabled && styles.itemDisabled,
            ]}
          >
            <Text
              variant="label"
              tone={isSelected ? 'default' : 'muted'}
              style={styles.itemLabel}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: VISUAL_HEIGHT,
    padding: space[1],
    gap: space[1],
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: ITEM_MIN_HEIGHT,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  itemSelected: {
    backgroundColor: color.raised,
    boxShadow: elevation.raised,
  },
  itemPressed: {
    backgroundColor: color.line,
  },
  itemDisabled: {
    opacity: DISABLED_OPACITY,
  },
  itemLabel: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
