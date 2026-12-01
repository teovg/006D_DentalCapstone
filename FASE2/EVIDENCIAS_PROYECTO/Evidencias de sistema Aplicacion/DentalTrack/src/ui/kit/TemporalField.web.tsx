import { useCallback, useId, useRef, useState, type CSSProperties } from 'react';
import { StyleSheet, View } from 'react-native';
import { color, radius, size as tokenSize, space, type } from '../tokens';
import { Icon } from './Icon';
import {
  defaultPlaceholderFor,
  formatTemporalDisplay,
  htmlInputTypeFor,
  normalizeHtmlTemporalValue,
  type TemporalFieldProps,
  type TemporalMode,
} from './temporal';
import { Text } from './Text';

export type { TemporalFieldProps, TemporalMode };

export function TemporalField({
  mode,
  label,
  value,
  onChange,
  min,
  max,
  error,
  hint,
  optional = false,
  disabled = false,
  placeholder,
  style,
  testID,
}: TemporalFieldProps) {
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);

  const inputId = `${fieldId}-input`;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const hasError = Boolean(error);
  const describedBy = [hasError ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  const displayText = formatTemporalDisplay(mode, value);
  const resolvedPlaceholder = placeholder ?? defaultPlaceholderFor(mode);
  const htmlValue = normalizeHtmlTemporalValue(mode, value);
  const htmlType = htmlInputTypeFor(mode);
  const borderColor = hasError ? color.danger : focused ? color.focus : color.lineStrong;

  const handleOpenPicker = useCallback(() => {
    if (disabled) return;
    const node = inputRef.current;
    if (!node || typeof node.showPicker !== 'function') return;
    try {
      node.showPicker();
    } catch {
      // Algunos navegadores lanzan si no permiten abrir el selector programáticamente; el foco nativo basta.
    }
  }, [disabled]);

  const labelStyle: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'baseline',
    gap: space[1],
    fontFamily: type.label.fontFamily,
    fontSize: type.label.fontSize,
    lineHeight: `${type.label.lineHeight}px`,
    color: color.ink,
    cursor: disabled ? 'default' : 'pointer',
  };

  const optionalStyle: CSSProperties = {
    fontFamily: type.footnote.fontFamily,
    fontSize: type.footnote.fontSize,
    lineHeight: `${type.footnote.lineHeight}px`,
    color: color.inkMuted,
  };

  const nativeInputStyle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    minHeight: tokenSize.control,
    boxSizing: 'border-box',
    paddingLeft: space[3],
    paddingRight: space[3],
    border: 'none',
    borderRadius: radius.control,
    backgroundColor: disabled ? color.sunken : color.raised,
    color: disabled ? color.inkMuted : color.ink,
    fontFamily: type.body.fontFamily,
    fontSize: type.body.fontSize,
    lineHeight: `${type.body.lineHeight}px`,
    fontVariantNumeric: 'tabular-nums',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: focused ? 1 : 0,
    outline: 'none',
  };

  return (
    <View style={[styles.container, style]}>
      <label htmlFor={inputId} style={labelStyle}>
        <span>{label}</span>
        {optional ? <span style={optionalStyle}>(opcional)</span> : null}
      </label>

      <View
        style={[
          styles.fieldBox,
          disabled && styles.fieldBoxDisabled,
          { borderColor },
        ]}
      >
        <View
          style={[styles.displayLayer, focused && styles.displayLayerHidden]}
        >
          <Text
            variant="body"
            numeric
            tone={displayText ? (disabled ? 'muted' : 'default') : 'muted'}
            style={[styles.displayText, !displayText && styles.placeholderText]}
            numberOfLines={1}
          >
            {displayText ?? resolvedPlaceholder}
          </Text>
          <Icon name={mode === 'time' ? 'clock' : 'calendar'} size={tokenSize.iconSmall} tone="muted" />
        </View>

        <input
          ref={inputRef}
          id={inputId}
          data-testid={testID}
          type={htmlType}
          value={htmlValue}
          min={min}
          max={max}
          disabled={disabled}
          aria-invalid={hasError}
          aria-describedby={describedBy || undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={handleOpenPicker}
          onChange={(event) => onChange(event.currentTarget.value)}
          style={nativeInputStyle}
        />
      </View>

      {focused && displayText ? (
        <Text variant="footnote" tone="brand" numeric>
          {displayText}
        </Text>
      ) : null}

      {hasError ? (
        <View nativeID={errorId} role="alert" style={styles.errorRow}>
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
  fieldBox: {
    position: 'relative',
    minHeight: tokenSize.control,
    backgroundColor: color.raised,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fieldBoxDisabled: {
    backgroundColor: color.sunken,
  },
  displayLayer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    pointerEvents: 'none',
  },
  displayLayerHidden: {
    opacity: 0,
  },
  displayText: {
    flex: 1,
  },
  placeholderText: {
    color: color.inkPlaceholder,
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
