import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { color, radius, size as tokenSize, space } from '../tokens';
import { Icon, type IconName } from './Icon';
import { hitSlopFor, hitSlopVertical, webOnly } from './internal';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  onRemove?: () => void;
  removeAccessibilityLabel?: string;
  icon?: IconName;
  leading?: ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const DISABLED_OPACITY = 0.45;
const REMOVE_BUTTON_VISUAL = space[6];
const CHIP_HIT_SLOP = hitSlopVertical(tokenSize.chip);
const REMOVE_HIT_SLOP = hitSlopFor(REMOVE_BUTTON_VISUAL);

export function Chip({
  label,
  selected = false,
  onPress,
  onRemove,
  removeAccessibilityLabel,
  icon,
  leading,
  disabled = false,
  accessibilityLabel,
  style,
  testID,
}: ChipProps) {
  const isInteractive = onPress !== undefined;
  const isRemovable = onRemove !== undefined;
  const contentTone = selected ? 'brand' : 'default';
  const iconTone = selected ? 'brand' : 'muted';

  const leadingNode =
    leading !== undefined && leading !== null ? (
      <View style={styles.leadingSlot}>{leading}</View>
    ) : icon ? (
      <Icon name={icon} size={tokenSize.iconSmall} tone={iconTone} />
    ) : null;

  const labelNode = (
    <Text
      variant="label"
      tone={contentTone}
      numberOfLines={1}
      style={styles.labelText}
    >
      {label}
    </Text>
  );

  // Modo filtro puro: toda la píldora es un único botón con aria-pressed / selected
  if (isInteractive && !isRemovable) {
    return (
      <Pressable
        testID={testID}
        disabled={disabled}
        hitSlop={CHIP_HIT_SLOP}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected, disabled }}
        aria-disabled={disabled}
        {...webOnly({ 'aria-pressed': selected })}
        style={({ pressed }) => [
          styles.pill,
          selected ? styles.pillSelected : styles.pillDefault,
          pressed && !disabled && (selected ? styles.pillSelectedPressed : styles.pillPressed),
          disabled && styles.disabled,
          style,
        ]}
      >
        {leadingNode}
        {labelNode}
      </Pressable>
    );
  }

  // Modo etiqueta eliminable (con o sin acción principal separada para evitar botones anidados)
  if (isRemovable) {
    const resolvedRemoveLabel = removeAccessibilityLabel ?? `Quitar ${label}`;
    return (
      <View
        testID={testID}
        style={[
          styles.pill,
          styles.pillRemovable,
          selected ? styles.pillSelected : styles.pillDefault,
          disabled && styles.disabled,
          style,
        ]}
      >
        {isInteractive ? (
          <Pressable
            disabled={disabled}
            hitSlop={CHIP_HIT_SLOP}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ selected, disabled }}
            {...webOnly({ 'aria-pressed': selected })}
            style={styles.removableMainPressable}
          >
            {leadingNode}
            {labelNode}
          </Pressable>
        ) : (
          <View style={styles.removableMainStatic}>
            {leadingNode}
            {labelNode}
          </View>
        )}

        <Pressable
          disabled={disabled}
          hitSlop={REMOVE_HIT_SLOP}
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={resolvedRemoveLabel}
          accessibilityState={{ disabled }}
          aria-disabled={disabled}
          style={({ pressed }) => [
            styles.removeButton,
            pressed && !disabled && styles.removeButtonPressed,
          ]}
        >
          <Icon name="close" size={tokenSize.iconSmall} tone={iconTone} />
        </Pressable>
      </View>
    );
  }

  // Modo informativo (leyendas de odontograma o calendario)
  return (
    <View
      testID={testID}
      accessible={Boolean(accessibilityLabel)}
      {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
      style={[
        styles.pill,
        selected ? styles.pillSelected : styles.pillDefault,
        disabled && styles.disabled,
        style,
      ]}
    >
      {leadingNode}
      {labelNode}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: tokenSize.chip,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    gap: space[2],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  pillDefault: {
    backgroundColor: color.raised,
    borderColor: color.line,
  },
  pillSelected: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  pillPressed: {
    backgroundColor: color.sunken,
  },
  pillSelectedPressed: {
    backgroundColor: color.brandSoft,
    opacity: 0.85,
  },
  pillRemovable: {
    paddingRight: space[2],
  },
  removableMainPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: space[2],
  },
  removableMainStatic: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: space[2],
  },
  labelText: {
    flexShrink: 1,
  },
  leadingSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  removeButton: {
    width: REMOVE_BUTTON_VISUAL,
    height: REMOVE_BUTTON_VISUAL,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  removeButtonPressed: {
    backgroundColor: color.sunken,
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
});
