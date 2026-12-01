import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { anatomy, budget, clinical, color, space, type GlyphShape } from '../tokens';
import { webOnly } from './internal';

export interface ClinicalGlyphProps {
  shape: GlyphShape;
  size?: number;
  color?: string;
  /** Añade halo blanco (`anatomy.halo`) para contraste sobre la encía del odontograma. */
  halo?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_MARK: Record<GlyphShape, string> = {
  ring: clinical.observation.mark,
  'half-disc': clinical.in_treatment.mark,
  triangle: clinical.urgent.mark,
  ghost: clinical.missing.mark,
  tag: budget.mark,
};

const TRIANGLE_PATH =
  'M10.4 4.2a1.85 1.85 0 0 1 3.2 0l7.3 12.6A1.85 1.85 0 0 1 19.3 19.5H4.7a1.85 1.85 0 0 1-1.6-2.7l7.3-12.6Z';

const styles = StyleSheet.create({
  svg: {
    flexShrink: 0,
  },
});

export function ClinicalGlyph({
  shape,
  size = space[4],
  color: colorOverride,
  halo = false,
  accessibilityLabel,
  style,
}: ClinicalGlyphProps) {
  const markColor = colorOverride ?? DEFAULT_MARK[shape];
  const isDecorative = !accessibilityLabel;

  const a11yProps = isDecorative
    ? Platform.OS === 'web'
      ? webOnly({ 'aria-hidden': true })
      : { accessible: false as const }
    : {
        ...(Platform.OS === 'web' ? {} : { accessible: true as const }),
        accessibilityRole: 'image' as const,
        accessibilityLabel,
      };

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={[styles.svg, style]}
      {...a11yProps}
    >
      {shape === 'ring' ? (
        <>
          {halo ? <Circle cx={12} cy={12} r={8} fill={anatomy.halo} stroke={anatomy.halo} strokeWidth={5} /> : null}
          <Circle cx={12} cy={12} r={7.5} fill="none" stroke={markColor} strokeWidth={3} />
        </>
      ) : null}

      {shape === 'half-disc' ? (
        <>
          {halo ? <Circle cx={12} cy={12} r={8.5} fill={anatomy.halo} stroke={anatomy.halo} strokeWidth={4.5} /> : null}
          <Circle
            cx={12}
            cy={12}
            r={8}
            fill={halo ? anatomy.halo : 'none'}
            stroke={markColor}
            strokeWidth={2.2}
          />
          <Path d="M12 4a8 8 0 0 0 0 16Z" fill={markColor} />
        </>
      ) : null}

      {shape === 'triangle' ? (
        <>
          {halo ? (
            <Path
              d={TRIANGLE_PATH}
              fill={anatomy.halo}
              stroke={anatomy.halo}
              strokeWidth={5}
              strokeLinejoin="round"
            />
          ) : null}
          <Path d={TRIANGLE_PATH} fill={markColor} />
          <Path d="M12 9.2v4.3" stroke={color.inkInverse} strokeWidth={2.2} strokeLinecap="round" />
          <Circle cx={12} cy={16.3} r={1.15} fill={color.inkInverse} />
        </>
      ) : null}

      {shape === 'ghost' ? (
        <>
          {halo ? (
            <Rect
              x={4.5}
              y={4.5}
              width={15}
              height={15}
              rx={4}
              fill={anatomy.halo}
              stroke={anatomy.halo}
              strokeWidth={4.5}
            />
          ) : null}
          <Rect
            x={4.5}
            y={4.5}
            width={15}
            height={15}
            rx={4}
            fill={anatomy.halo}
            fillOpacity={0.35}
            stroke={markColor}
            strokeWidth={2.4}
            strokeDasharray="4 3"
          />
        </>
      ) : null}

      {shape === 'tag' ? (
        <>
          {halo ? (
            <Rect
              x={4.5}
              y={4.5}
              width={15}
              height={15}
              rx={3}
              fill={anatomy.halo}
              stroke={anatomy.halo}
              strokeWidth={4.5}
            />
          ) : null}
          <Rect x={4.5} y={4.5} width={15} height={15} rx={3} fill={markColor} />
        </>
      ) : null}
    </Svg>
  );
}
