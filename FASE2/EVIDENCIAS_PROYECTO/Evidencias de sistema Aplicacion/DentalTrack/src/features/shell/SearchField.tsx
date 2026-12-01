import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Icon } from '@/ui/kit';
import { webOnly } from '@/ui/kit/internal';
import { color, radius, size, space, type } from '@/ui/tokens';

export interface SearchFieldProps {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder: string;
  readonly accessibilityLabel: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  style,
  testID,
}: SearchFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.box,
        { borderColor: focused ? color.focus : color.lineStrong },
        style,
      ]}
    >
      <Icon name="search" size={size.iconSmall} tone={focused ? 'brand' : 'muted'} />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.inkPlaceholder}
        selectionColor={color.focus}
        cursorColor={color.focus}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={accessibilityLabel}
        {...webOnly({ role: 'searchbox', 'aria-label': accessibilityLabel })}
        style={styles.input}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Limpiar ${accessibilityLabel.toLowerCase()}`}
          onPress={() => onChangeText('')}
          style={({ pressed }) => [styles.clearBtn, pressed && styles.clearBtnPressed]}
        >
          <Icon name="close" size={size.iconSmall} tone="muted" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: size.control,
    paddingLeft: space[3],
    paddingRight: space[2],
    backgroundColor: color.raised,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  input: {
    flex: 1,
    minHeight: size.control - 2,
    paddingVertical: space[2],
    color: color.ink,
    ...type.body,
  },
  clearBtn: {
    minWidth: space[10],
    minHeight: space[10],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  clearBtnPressed: {
    backgroundColor: color.sunken,
  },
});
