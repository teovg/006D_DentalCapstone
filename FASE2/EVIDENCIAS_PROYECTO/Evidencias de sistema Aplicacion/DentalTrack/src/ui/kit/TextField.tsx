import { useCallback, useId, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type FocusEvent,
  type KeyboardTypeOptions,
  type LayoutChangeEvent,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { color, radius, size as tokenSize, space, type } from '../tokens';
import { Icon } from './Icon';
import { webOnly } from './internal';
import { Text } from './Text';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  multiline?: boolean;
  numberOfLines?: number;
  secure?: boolean;
  keyboard?: KeyboardTypeOptions;
  autoComplete?: TextInputProps['autoComplete'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
  onFocus?: TextInputProps['onFocus'];
  onBlur?: TextInputProps['onBlur'];
  maxLength?: number;
  editable?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  labelLayout?: { minHeight: number; onLayout: (event: LayoutChangeEvent) => void };
  inputStyle?: StyleProp<TextStyle>;
  testID?: string;
}

const MULTILINE_MIN_HEIGHT = tokenSize.control * 2;
const DEFAULT_MULTILINE_LINES = 3;
const PRESSED_TOGGLE_OPACITY = 0.6;

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  optional = false,
  multiline = false,
  numberOfLines,
  secure = false,
  keyboard,
  autoComplete,
  autoCapitalize,
  autoCorrect,
  returnKeyType,
  onSubmitEditing,
  onFocus,
  onBlur,
  maxLength,
  editable = true,
  accessibilityLabel,
  style,
  labelLayout,
  inputStyle,
  testID,
}: TextFieldProps) {
  const fieldId = useId();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const labelId = `${fieldId}-label`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const hasError = Boolean(error);
  const describedBy = [hasError ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  const handleFocus = useCallback(
    (event: FocusEvent) => {
      setFocused(true);
      onFocus?.(event);
    },
    [onFocus],
  );

  const handleBlur = useCallback(
    (event: FocusEvent) => {
      setFocused(false);
      onBlur?.(event);
    },
    [onBlur],
  );

  const toggleReveal = useCallback(() => {
    setRevealed((prev) => !prev);
  }, []);

  const borderColor = hasError ? color.danger : focused ? color.focus : color.lineStrong;
  const resolvedA11yLabel = accessibilityLabel ?? (optional ? `${label} (opcional)` : label);
  const resolvedKeyboard = keyboard ?? (secure ? 'default' : undefined);
  const resolvedAutoCapitalize = autoCapitalize ?? (secure ? 'none' : undefined);
  const resolvedAutoCorrect = autoCorrect ?? (secure ? false : undefined);

  const fieldLabel = (
    <Text onLayout={labelLayout?.onLayout} nativeID={labelId} variant="label" tone="default" style={styles.label}>
      {label}
      {optional ? (
        <Text variant="footnote" tone="muted">
          {' (opcional)'}
        </Text>
      ) : null}
    </Text>
  );

  return (
    <View style={[styles.container, style]}>
      {labelLayout ? <View style={{ minHeight: labelLayout.minHeight }}>{fieldLabel}</View> : fieldLabel}

      <View
        style={[
          styles.fieldBox,
          multiline && styles.fieldBoxMultiline,
          !editable && styles.fieldBoxDisabled,
          { borderColor },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          multiline={multiline}
          secureTextEntry={secure && !revealed}
          placeholderTextColor={color.inkPlaceholder}
          selectionColor={color.focus}
          cursorColor={color.focus}
          onFocus={handleFocus}
          onBlur={handleBlur}
          accessibilityLabel={resolvedA11yLabel}
          accessibilityState={{ disabled: !editable }}
          {...(placeholder !== undefined ? { placeholder } : {})}
          {...(multiline ? { numberOfLines: numberOfLines ?? DEFAULT_MULTILINE_LINES, textAlignVertical: 'top' as const } : {})}
          {...(resolvedKeyboard !== undefined ? { keyboardType: resolvedKeyboard } : {})}
          {...(autoComplete !== undefined ? { autoComplete } : {})}
          {...(resolvedAutoCapitalize !== undefined ? { autoCapitalize: resolvedAutoCapitalize } : {})}
          {...(resolvedAutoCorrect !== undefined ? { autoCorrect: resolvedAutoCorrect } : {})}
          {...(returnKeyType !== undefined ? { returnKeyType } : {})}
          {...(onSubmitEditing !== undefined ? { onSubmitEditing } : {})}
          {...(maxLength !== undefined ? { maxLength } : {})}
          {...(testID !== undefined ? { testID } : {})}
          {...webOnly({
            'aria-labelledby': labelId,
            'aria-invalid': hasError,
            ...(describedBy ? { 'aria-describedby': describedBy } : {}),
          })}
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            !editable && styles.inputDisabled,
            inputStyle,
          ]}
        />

        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`}
            accessibilityState={{ disabled: !editable }}
            disabled={!editable}
            onPress={toggleReveal}
            style={({ pressed }) => [styles.secureButton, pressed && editable && styles.secureButtonPressed]}
          >
            <Text variant="footnote" tone={editable ? 'brand' : 'muted'}>
              {revealed ? 'Ocultar' : 'Ver'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {hasError ? (
        <View
          nativeID={errorId}
          accessibilityLiveRegion="polite"
          {...webOnly({ role: 'alert' })}
          style={styles.errorRow}
        >
          <Icon name="warning-triangle" size={tokenSize.iconSmall} tone="danger" />
          <Text variant="footnote" tone="danger" style={styles.feedbackText}>
            {error}
          </Text>
        </View>
      ) : null}

      {hint ? (
        <Text nativeID={hintId} variant="footnote" tone="muted" style={styles.feedbackText}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: space[2],
  },
  label: {
    alignSelf: 'flex-start',
  },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: tokenSize.control,
    backgroundColor: color.raised,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fieldBoxMultiline: {
    alignItems: 'flex-start',
    minHeight: MULTILINE_MIN_HEIGHT,
  },
  fieldBoxDisabled: {
    backgroundColor: color.sunken,
  },
  input: {
    flex: 1,
    minHeight: tokenSize.control,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    color: color.ink,
    ...type.body,
  },
  inputMultiline: {
    minHeight: MULTILINE_MIN_HEIGHT,
    paddingTop: space[3],
    paddingBottom: space[3],
  },
  inputDisabled: {
    color: color.inkMuted,
  },
  secureButton: {
    minWidth: tokenSize.touch,
    minHeight: tokenSize.touch,
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  secureButtonPressed: {
    opacity: PRESSED_TOGGLE_OPACITY,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
  },
  feedbackText: {
    flex: 1,
  },
});


// Keep input tops aligned when one label wraps, independently of hints or errors below.
export function usePairedFieldLabels() {
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(0);
  const minHeight = Math.max(first, second);
  const labelLayout = (setHeight: (height: number) => void) => ({
    minHeight,
    onLayout: (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height),
  });
  return [labelLayout(setFirst), labelLayout(setSecond)] as const;
}
