import type { ReactNode } from 'react';
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { size as tokenSize } from '../tokens';
import { toneColor, webOnly, type Tone } from './internal';

export type IconName =
  | 'home'
  | 'tooth'
  | 'calendar'
  | 'documents'
  | 'user'
  | 'bell'
  | 'camera'
  | 'image'
  | 'search'
  | 'filter'
  | 'plus'
  | 'minus'
  | 'check'
  | 'close'
  | 'chevron'
  | 'back'
  | 'info'
  | 'pill'
  | 'xray'
  | 'budget'
  | 'timer'
  | 'clock'
  | 'note'
  | 'mic'
  | 'play'
  | 'trash'
  | 'edit'
  | 'expand'
  | 'shield'
  | 'family'
  | 'device'
  | 'offline'
  | 'warning-triangle'
  | 'list'
  | 'map';

export type IconSize = 20 | 24;

export interface IconProps {
  name: IconName;
  size?: IconSize;
  tone?: Tone;
  color?: string;
  filled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const STROKE_WIDTH = 1.8;
const STROKE_WIDTH_FILLED = 2.1;

function renderGlyph(name: IconName, stroke: string, filled: boolean): ReactNode {
  const fill = filled ? stroke : 'none';
  const softFill = filled ? stroke : 'none';
  const softOpacity = filled ? 0.18 : 1;

  switch (name) {
    case 'home':
      return filled ? (
        <Path
          d="M12 3 3 10.5h2V21h5v-7h4v7h5V10.5h2L12 3Z"
          fill={stroke}
          stroke={stroke}
        />
      ) : (
        <Path d="M3 10.5 12 3l9 7.5M5 9v12h5v-7h4v7h5V9" />
      );

    case 'tooth':
      return filled ? (
        <Path
          d="M12 5c-3-2-7-2-8 2-1 4 1 6 2 10 .5 3 2 5 3 3l1-5c.4-2 3-2 3.5 0l1 5c1 2 2.5 0 3-3 1-4 3-6 2-10-1-4-5-4-8-2Z"
          fill={stroke}
          stroke={stroke}
        />
      ) : (
        <Path d="M12 5c-3-2-7-2-8 2-1 4 1 6 2 10 .5 3 2 5 3 3l1-5c.4-2 3-2 3.5 0l1 5c1 2 2.5 0 3-3 1-4 3-6 2-10-1-4-5-4-8-2Zm-4 1c2 1 4 1 6 0" />
      );

    case 'calendar':
      return (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={3} fill={softFill} fillOpacity={softOpacity} />
          {filled ? <Path d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v3H3V8Z" fill={stroke} /> : null}
          <Path d="M7 3v4m10-4v4M3 11h18M7 15h3m4 0h3m-10 3h3" />
        </>
      );

    case 'documents':
      return (
        <>
          <Path d="M7 3h8l4 4v14H5V3h2Z" fill={softFill} fillOpacity={softOpacity} />
          <Path d="M15 3v5h4M8 12h8M8 16h6" />
        </>
      );

    case 'user':
      return (
        <>
          <Circle cx={12} cy={7} r={4} fill={fill} />
          <Path d="M4 21v-2a8 8 0 0 1 16 0v2Z" fill={fill} />
        </>
      );

    case 'bell':
      return (
        <>
          <Path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Z" fill={fill} />
          <Path d="M10 21h4M12 3V2" />
        </>
      );

    case 'camera':
      return (
        <>
          <Path d="M3 7h4l2-3h6l2 3h4v14H3V7Z" fill={softFill} fillOpacity={softOpacity} />
          <Circle cx={12} cy={13} r={4} fill={fill} />
        </>
      );

    case 'image':
      return (
        <>
          <Rect x={3} y={4} width={18} height={16} rx={3} fill={softFill} fillOpacity={softOpacity} />
          <Circle cx={8.5} cy={9.5} r={1.5} fill={fill} />
          <Path d="m21 16-5-5-4.5 4.5L9 13l-6 6" />
        </>
      );

    case 'search':
      return (
        <>
          <Circle cx={10.5} cy={10.5} r={6.5} fill={softFill} fillOpacity={softOpacity} />
          <Path d="m16 16 5 5" />
        </>
      );

    case 'filter':
      return <Path d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" fill={fill} />;

    case 'plus':
      return <Path d="M12 5v14M5 12h14" />;

    case 'minus':
      return <Path d="M5 12h14" />;

    case 'check':
      return <Path d="m5 12 4 4L19 6" />;

    case 'close':
      return <Path d="M6 6l12 12M18 6 6 18" />;

    case 'chevron':
      return <Path d="m9 5 7 7-7 7" />;

    case 'back':
      return <Path d="m15 5-7 7 7 7" />;

    case 'info':
      return (
        <>
          <Circle cx={12} cy={12} r={9} fill={softFill} fillOpacity={softOpacity} />
          <Path d="M12 11v6m0-10v.1" />
        </>
      );

    case 'pill':
      return (
        <>
          <Path
            d="M5 19a6 6 0 0 1 0-8l6-6a6 6 0 0 1 8 8l-6 6a6 6 0 0 1-8 0Z"
            fill={softFill}
            fillOpacity={softOpacity}
          />
          <Path d="m9 9 6 6" />
        </>
      );

    case 'xray':
      return (
        <>
          <Rect x={4} y={3} width={16} height={18} rx={2} fill={softFill} fillOpacity={softOpacity} />
          <Path d="m8 7 8 10m0-10L8 17" />
        </>
      );

    case 'budget':
      return (
        <>
          <Path
            d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"
            fill={softFill}
            fillOpacity={softOpacity}
          />
          <Path d="M9 8h6M9 12h6M9 16h4" />
        </>
      );

    case 'timer':
      return (
        <>
          <Circle cx={12} cy={13} r={8} fill={softFill} fillOpacity={softOpacity} />
          <Path d="M9 2h6M12 8v5l3 2" />
        </>
      );

    case 'clock':
      return (
        <>
          <Circle cx={12} cy={12} r={9} fill={softFill} fillOpacity={softOpacity} />
          <Path d="M12 7v5l3 2" />
        </>
      );

    case 'note':
      return (
        <>
          <Path d="M5 4h14v11l-5 5H5V4Z" fill={softFill} fillOpacity={softOpacity} />
          <Path d="M14 20v-5h5M8 9h8M8 13h4" />
        </>
      );

    case 'mic':
      return (
        <>
          <Rect x={9} y={3} width={6} height={11} rx={3} fill={fill} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
        </>
      );

    case 'play':
      return <Path d="M7 5.5 19 12 7 18.5V5.5Z" fill={fill} />;

    case 'trash':
      return (
        <>
          <Path d="M6 7h12l-1 13a2 2 0 0 1-2 1H9a2 2 0 0 1-2-1L6 7Z" fill={softFill} fillOpacity={softOpacity} />
          <Path d="M4 7h16M9 7V4h6v3M10 11v6M14 11v6" />
        </>
      );

    case 'edit':
      return (
        <>
          <Path
            d="M4 20h4l11-11a2.1 2.1 0 0 0-3-3L5 17l-1 3Z"
            fill={softFill}
            fillOpacity={softOpacity}
          />
          <Path d="m14 6 4 4" />
        </>
      );

    case 'expand':
      return <Path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6" />;

    case 'shield':
      return (
        <>
          <Path
            d="M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7l-9-4Z"
            fill={softFill}
            fillOpacity={softOpacity}
          />
          <Path d="m8 12 3 3 5-6" />
        </>
      );

    case 'family':
      return (
        <>
          <Circle cx={9} cy={8} r={3.2} fill={fill} />
          <Path d="M3 20v-1.5a5.5 5.5 0 0 1 11 0V20" fill={softFill} fillOpacity={softOpacity} />
          <Circle cx={17} cy={9.5} r={2.4} fill={fill} />
          <Path d="M16 20v-1a4.2 4.2 0 0 1 5-4.1" />
        </>
      );

    case 'device':
      return (
        <>
          <Rect x={6} y={2.5} width={12} height={19} rx={2.5} fill={softFill} fillOpacity={softOpacity} />
          <Line x1={10} y1={18.5} x2={14} y2={18.5} />
        </>
      );

    case 'offline':
      return (
        <>
          <Path d="M6.5 18H17a4 4 0 0 0 1.4-7.7M8.2 8.2A5.5 5.5 0 0 1 18 10" />
          <Path d="M6.5 18a3.8 3.8 0 0 1-.8-7.5M3 3l18 18" />
        </>
      );

    case 'warning-triangle':
      return (
        <>
          <Path
            d="M10.4 4.2a1.85 1.85 0 0 1 3.2 0l7.3 12.6A1.85 1.85 0 0 1 19.3 19.5H4.7a1.85 1.85 0 0 1-1.6-2.7l7.3-12.6Z"
            fill={softFill}
            fillOpacity={softOpacity}
          />
          <Path d="M12 9.5v4.2M12 16.6v.1" />
        </>
      );

    case 'list':
      return (
        <>
          <Path d="M9 6h12M9 12h12M9 18h12" />
          <Circle cx={4.5} cy={6} r={1} fill={stroke} />
          <Circle cx={4.5} cy={12} r={1} fill={stroke} />
          <Circle cx={4.5} cy={18} r={1} fill={stroke} />
        </>
      );

    case 'map':
      return (
        <>
          <Path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" fill={softFill} fillOpacity={softOpacity} />
          <Path d="M9 4v13.5M15 6.5V20" />
        </>
      );
  }
}

const styles = StyleSheet.create({
  svg: {
    flexShrink: 0,
  },
});

export function Icon({
  name,
  size = tokenSize.icon,
  tone = 'default',
  color: colorOverride,
  filled = false,
  accessibilityLabel,
  style,
}: IconProps) {
  const strokeColor = colorOverride ?? toneColor(tone);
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
      stroke={strokeColor}
      strokeWidth={filled ? STROKE_WIDTH_FILLED : STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={[styles.svg, style]}
      {...a11yProps}
    >
      {renderGlyph(name, strokeColor, filled)}
    </Svg>
  );
}
