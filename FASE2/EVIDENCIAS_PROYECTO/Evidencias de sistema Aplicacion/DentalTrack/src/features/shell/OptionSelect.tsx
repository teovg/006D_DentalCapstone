import { useId, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, Text } from '@/ui/kit';
import { webOnly } from '@/ui/kit/internal';
import { color, radius, size, space } from '@/ui/tokens';

export interface OptionSelectSwatch {
  readonly fillColor: string;
  readonly outlineColor: string;
}

export interface OptionSelectItem<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly subtitle?: string;
  readonly swatch?: OptionSelectSwatch;
}

export interface OptionSelectProps<T extends string = string> {
  readonly label?: string;
  readonly optional?: boolean;
  readonly hint?: string;
  readonly placeholder?: string;
  readonly options: readonly OptionSelectItem<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly disabled?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly optionsTestID?: string;
  readonly optionTestIdPrefix?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function OptionSelect<T extends string = string>({
  label,
  optional = false,
  hint,
  placeholder = 'Selecciona una opción',
  options,
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
  testID,
  optionsTestID,
  optionTestIdPrefix,
  style,
}: OptionSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const labelId = useId();

  const current = options.find((item) => item.value === value) ?? null;
  const displayLabel = current?.label ?? placeholder;
  const resolvedA11yLabel =
    accessibilityLabel ??
    (label ? `${label}: ${displayLabel}` : displayLabel);

  return (
    <View style={[styles.root, style]}>
      {label ? (
        <View style={styles.labelRow}>
          <Text nativeID={labelId} variant="label" tone="default">
            {label}
          </Text>
          {optional ? (
            <Text variant="footnote" tone="muted">
              (opcional)
            </Text>
          ) : null}
        </View>
      ) : null}

      <Pressable
        testID={testID}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={resolvedA11yLabel}
        accessibilityState={{ expanded: open, disabled }}
        {...webOnly({
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          onKeyDown: (event: { key: string; preventDefault: () => void }) => {
            if (event.key === 'Escape' && open) {
              event.preventDefault();
              setOpen(false);
            }
          },
        })}
        onPress={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        style={({ pressed }) => [
          styles.trigger,
          open && styles.triggerOpen,
          disabled && styles.disabled,
          pressed && !disabled && styles.rowPressed,
        ]}
      >
        <View style={styles.valueRow}>
          {current?.swatch ? (
            <View
              style={[
                styles.swatch,
                {
                  backgroundColor: current.swatch.fillColor,
                  borderColor: current.swatch.outlineColor,
                },
              ]}
            />
          ) : null}
          <Text
            variant="label"
            tone={current ? 'default' : 'muted'}
            numberOfLines={2}
            style={styles.flexOne}
          >
            {displayLabel}
          </Text>
        </View>
        <View style={[styles.chevron, open && styles.chevronOpen]}>
          <Icon name="chevron" size={size.iconSmall} tone="muted" />
        </View>
      </Pressable>

      {open ? (
        <View
          testID={optionsTestID}
          style={styles.menu}
          {...webOnly({
            role: 'listbox',
            'aria-label': label ?? accessibilityLabel ?? 'Opciones',
          })}
        >
          {options.map((option, index) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                testID={
                  optionTestIdPrefix
                    ? `${optionTestIdPrefix}-${option.value}`
                    : undefined
                }
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected, disabled }}
                {...webOnly({
                  role: 'option',
                  'aria-selected': selected,
                  onKeyDown: (event: { key: string; preventDefault: () => void }) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setOpen(false);
                    }
                  },
                })}
                onPress={() => {
                  if (disabled) return;
                  onChange(option.value);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.option,
                  index > 0 && styles.optionDivider,
                  selected && styles.optionSelected,
                  pressed && !disabled && styles.rowPressed,
                ]}
              >
                <View style={styles.optionContent}>
                  {option.swatch ? (
                    <View
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: option.swatch.fillColor,
                          borderColor: option.swatch.outlineColor,
                        },
                      ]}
                    />
                  ) : null}
                  <View style={styles.flexOne}>
                    <Text
                      variant="label"
                      tone={selected ? 'brand' : 'default'}
                      numberOfLines={2}
                    >
                      {option.label}
                    </Text>
                    {option.subtitle ? (
                      <Text variant="footnote" tone="muted" numberOfLines={1}>
                        {option.subtitle}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {selected ? (
                  <Icon name="check" size={size.iconSmall} tone="brand" />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {hint ? (
        <Text variant="footnote" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    gap: space[2],
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space[1],
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minHeight: size.control,
    paddingHorizontal: space[3],
    paddingVertical: space[2] + 2,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.raised,
  },
  triggerOpen: {
    borderColor: color.focus,
  },
  disabled: {
    opacity: 0.45,
  },
  valueRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  swatch: {
    width: space[4],
    height: space[4],
    borderRadius: space[1],
    borderCurve: 'continuous',
    borderWidth: 1.5,
    flexShrink: 0,
  },
  chevron: {
    transform: [{ rotate: '90deg' }],
    flexShrink: 0,
  },
  chevronOpen: {
    transform: [{ rotate: '-90deg' }],
  },
  menu: {
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.raised,
    overflow: 'hidden',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minHeight: size.touch,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    backgroundColor: color.raised,
  },
  optionDivider: {
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  optionSelected: {
    backgroundColor: color.brandSoft,
  },
  optionContent: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  rowPressed: {
    backgroundColor: color.sunken,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
});
