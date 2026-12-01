import { Text as RNText, StyleSheet, type TextProps as RNTextProps } from 'react-native';
import { type, type TypeVariant } from '../tokens';
import { toneColor, webOnly, type Tone } from './internal';

export type TextVariant = TypeVariant;
export type TextTone = Tone;

export interface TextProps extends Omit<RNTextProps, 'allowFontScaling'> {
  variant?: TextVariant;
  tone?: TextTone;
  numeric?: boolean;
  selectable?: boolean;
}

const HEADER_LEVEL: Partial<Record<TextVariant, 1 | 2 | 3>> = {
  display: 1,
  title: 2,
  headline: 3,
};

const variantStyles = StyleSheet.create({
  display: type.display,
  title: type.title,
  headline: type.headline,
  body: type.body,
  callout: type.callout,
  label: type.label,
  footnote: type.footnote,
  caption: type.caption,
});

const styles = StyleSheet.create({
  numeric: {
    fontVariant: ['tabular-nums'],
  },
});

export function Text({
  variant = 'body',
  tone = 'default',
  numeric = false,
  selectable,
  accessibilityRole,
  style,
  ...rest
}: TextProps) {
  const headingLevel = HEADER_LEVEL[variant];
  const resolvedRole = accessibilityRole ?? (headingLevel ? 'header' : undefined);
  const webHeadingProps =
    resolvedRole === 'header' && headingLevel ? webOnly({ 'aria-level': headingLevel }) : undefined;

  return (
    <RNText
      {...rest}
      {...webHeadingProps}
      {...(resolvedRole !== undefined ? { accessibilityRole: resolvedRole } : {})}
      {...(selectable !== undefined ? { selectable } : {})}
      style={[variantStyles[variant], { color: toneColor(tone) }, numeric && styles.numeric, style]}
    />
  );
}
