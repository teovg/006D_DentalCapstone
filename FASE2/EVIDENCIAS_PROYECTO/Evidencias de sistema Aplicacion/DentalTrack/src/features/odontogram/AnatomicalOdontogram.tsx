import { memo, useCallback, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import type { ToothConditionGroup } from 'react-native-odontogram';
import Svg, {
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import type { PatientTooth } from '@/domain/teeth/types';
import { webOnly } from '@/ui/kit/internal';
import {
  anatomy,
  color,
  font,
  layout,
  radius,
  space,
  type,
} from '@/ui/tokens';
import {
  buildOdontogramConditions,
  computeOdontogramViewport,
  computeToothHitRects,
  ODONTOGRAM_GEOMETRY,
  ODONTOGRAM_VIEWBOX,
  STAGE_PADDING,
  STAGE_VIEWBOX,
  toothAccessibleDescription,
  type OdontogramNotation,
  type ToothGeometry,
} from './odontogramAdapter';
import { CIRCLE_CROWN_PATHS, CIRCLE_QUADRANT_TRANSFORMS } from './toothCrownPaths';

export interface AnatomicalOdontogramProps {
  readonly teeth: readonly PatientTooth[];
  readonly notation: OdontogramNotation;
  readonly selectedId: string | null;
  readonly onSelectTooth: (toothId: string) => void;
  readonly testID?: string;
}

interface WebFocusableLike {
  focus?: () => void;
  parentElement?: WebFocusableLike | null;
  querySelectorAll?: (selector: string) => Iterable<WebFocusableLike>;
}

interface WebKeyboardEventLike {
  key: string;
  currentTarget?: WebFocusableLike | null;
  preventDefault: () => void;
}

const STAGE_VIEWBOX_STRING = `${STAGE_VIEWBOX.minX} ${STAGE_VIEWBOX.minY} ${STAGE_VIEWBOX.width} ${STAGE_VIEWBOX.height}`;
const CROWNS_VIEWBOX_STRING = `0 0 ${ODONTOGRAM_VIEWBOX.width} ${ODONTOGRAM_VIEWBOX.height}`;

const ToothCrownsLayer = memo(function ToothCrownsLayer({
  conditions,
}: {
  readonly conditions: readonly ToothConditionGroup[];
}) {
  const conditionByLibId = useMemo(() => {
    const map = new Map<string, ToothConditionGroup>();
    for (const group of conditions) {
      for (const id of group.teeth) {
        map.set(id, group);
      }
    }
    return map;
  }, [conditions]);

  return (
    <Svg
      viewBox={CROWNS_VIEWBOX_STRING}
      width="100%"
      height="100%"
      fill="none"
      {...(Platform.OS === 'web'
        ? webOnly({ 'aria-hidden': true })
        : { accessible: false as const })}
    >
      {CIRCLE_QUADRANT_TRANSFORMS.map((quadrant) => (
        <G key={quadrant.name} transform={quadrant.transform}>
          {CIRCLE_CROWN_PATHS.map((crown) => {
            const libId = `${quadrant.prefix}${crown.name}`;
            const condition = conditionByLibId.get(libId);
            const strokeColor = condition?.outlineColor ?? anatomy.fissure;
            const fillColor = condition?.fillColor ?? anatomy.enamel;

            return (
              <G key={libId}>
                <Path
                  d={crown.outlinePath}
                  stroke={strokeColor}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                />
                <Path d={crown.shadowPath} fill={fillColor} />
                {typeof crown.lineHighlightPath === 'string' ? (
                  <Path
                    d={crown.lineHighlightPath}
                    stroke={strokeColor}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  crown.lineHighlightPath.map((pathD) => (
                    <Path
                      key={pathD}
                      d={pathD}
                      stroke={strokeColor}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))
                )}
              </G>
            );
          })}
        </G>
      ))}
    </Svg>
  );
});

const INNER_LEFT_PCT = `${(STAGE_PADDING.x / STAGE_VIEWBOX.width) * 100}%` as const;
const INNER_TOP_PCT = `${(STAGE_PADDING.y / STAGE_VIEWBOX.height) * 100}%` as const;
const INNER_WIDTH_PCT = `${(ODONTOGRAM_VIEWBOX.width / STAGE_VIEWBOX.width) * 100}%` as const;
const INNER_HEIGHT_PCT = `${(ODONTOGRAM_VIEWBOX.height / STAGE_VIEWBOX.height) * 100}%` as const;

/**
 * Capa 1 (estática y memoizada): anatomía oral Porcelana.
 * - Arcada superior con paladar rosado (degradado radial suave, rafe medio y 6 pares de rugas palatinas).
 * - Banda central con línea media y orientación anatómica («Derecha» / «Izquierda» del paciente).
 * - Arcada inferior en herradura gingival abierta (espacio lingual vacío sobre `canvas`).
 * - Base blanca de esmalte detrás de las 32 coronas (sin omitir ausentes) para que la encía nunca sangre en el borde.
 */
const AnatomyBackdropLayer = memo(function AnatomyBackdropLayer() {
  return (
    <Svg
      viewBox={STAGE_VIEWBOX_STRING}
      width="100%"
      height="100%"
      fill="none"
      {...(Platform.OS === 'web'
        ? webOnly({ 'aria-hidden': true })
        : { accessible: false as const })}
    >
      <Defs>
        <RadialGradient id="palateVault" cx="50%" cy="54%" rx="48%" ry="46%">
          <Stop offset="0%" stopColor={anatomy.palate} stopOpacity="0.96" />
          <Stop offset="58%" stopColor={anatomy.gingiva} stopOpacity="0.95" />
          <Stop offset="100%" stopColor={anatomy.gingivaLight} stopOpacity="0.96" />
        </RadialGradient>
        <RadialGradient id="lowerGingiva" cx="50%" cy="62%" rx="56%" ry="52%">
          <Stop offset="0%" stopColor={anatomy.gingivaLight} stopOpacity="0.95" />
          <Stop offset="65%" stopColor={anatomy.gingiva} stopOpacity="0.96" />
          <Stop offset="100%" stopColor={anatomy.palate} stopOpacity="0.72" />
        </RadialGradient>
      </Defs>

      {/* Arcada superior: reborde alveolar y paladar duro con borde posterior festoneado */}
      <Path
        d={[
          'M 204.5 14',
          'C 122 14, 42 58, 22 148',
          'C 10 202, 8 260, 14 312',
          'C 16 323, 30 327, 46 325',
          'C 84 320, 142 308, 178 313',
          'C 192 315, 198 323, 204.5 326',
          'C 211 323, 217 315, 231 313',
          'C 267 308, 325 320, 363 325',
          'C 379 327, 393 323, 395 312',
          'C 401 260, 399 202, 387 148',
          'C 367 58, 287 14, 204.5 14 Z',
        ].join(' ')}
        fill="url(#palateVault)"
        stroke={anatomy.gingivaLight}
        strokeWidth={2}
      />

      {/* Sombra interior suave de la bóveda palatina */}
      <Path
        d={[
          'M 204.5 64',
          'C 150 64, 102 98, 86 168',
          'C 76 212, 74 260, 79 298',
          'C 118 294, 166 290, 204.5 304',
          'C 243 290, 291 294, 330 298',
          'C 335 260, 333 212, 323 168',
          'C 307 98, 259 64, 204.5 64 Z',
        ].join(' ')}
        fill={anatomy.palate}
        fillOpacity={0.28}
      />

      {/* Rafe palatino medio */}
      <Path
        d="M 204.5 58 C 204.5 124, 204.5 224, 204.5 318"
        stroke={anatomy.gingivaLight}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeOpacity={0.55}
      />
      <Path
        d="M 204.5 64 L 204.5 314"
        stroke={anatomy.palate}
        strokeWidth={1.2}
        strokeLinecap="round"
        strokeOpacity={0.42}
      />

      {/* Rugas palatinas transversales (6 pares simétricos) */}
      <G stroke={anatomy.rugae} strokeLinecap="round" fill="none" strokeOpacity={0.62}>
        <Path d="M 196 92 C 174 88, 150 96, 134 112" strokeWidth={5.2} />
        <Path d="M 213 92 C 235 88, 259 96, 275 112" strokeWidth={5.2} />
        <Path d="M 196 124 C 169 120, 140 130, 118 148" strokeWidth={5.4} />
        <Path d="M 213 124 C 240 120, 269 130, 291 148" strokeWidth={5.4} />
        <Path d="M 196 158 C 166 156, 134 166, 108 186" strokeWidth={5.0} />
        <Path d="M 213 158 C 243 156, 275 166, 301 186" strokeWidth={5.0} />
        <Path d="M 196 194 C 166 194, 134 205, 106 224" strokeWidth={4.6} />
        <Path d="M 213 194 C 243 194, 275 205, 303 224" strokeWidth={4.6} />
        <Path d="M 196 232 C 168 232, 138 242, 112 258" strokeWidth={4.2} />
        <Path d="M 213 232 C 241 232, 271 242, 297 258" strokeWidth={4.2} />
        <Path d="M 196 268 C 172 269, 146 277, 124 289" strokeWidth={3.6} />
        <Path d="M 213 268 C 237 269, 263 277, 285 289" strokeWidth={3.6} />
      </G>

      {/* Arcada inferior: herradura gingival abierta con espacio lingual vacío */}
      <Path
        d={[
          'M 15 384',
          'C 12 371, 27 365, 44 366',
          'C 59 367, 68 377, 70 392',
          'C 76 446, 86 512, 106 560',
          'C 128 612, 162 634, 204.5 634',
          'C 247 634, 281 612, 303 560',
          'C 323 512, 333 446, 339 392',
          'C 341 377, 350 367, 365 366',
          'C 382 365, 397 371, 394 384',
          'C 400 436, 401 494, 387 548',
          'C 365 636, 287 680, 204.5 680',
          'C 122 680, 44 636, 22 548',
          'C 8 494, 9 436, 15 384 Z',
        ].join(' ')}
        fill="url(#lowerGingiva)"
        stroke={anatomy.gingivaLight}
        strokeWidth={2}
      />

      {/* Borde interno suave de la herradura inferior */}
      <Path
        d={[
          'M 68 394',
          'C 75 450, 86 514, 107 562',
          'C 129 613, 163 635, 204.5 635',
          'C 246 635, 280 613, 302 562',
          'C 323 514, 334 450, 341 394',
        ].join(' ')}
        stroke={anatomy.gingivaLight}
        strokeWidth={3}
        strokeLinecap="round"
        strokeOpacity={0.85}
      />

      {/* Base blanca de esmalte bajo las 32 coronas para evitar sangrado gingival */}
      <G>
        {ODONTOGRAM_GEOMETRY.map((geo) => (
          <Ellipse
            key={geo.canonicalId}
            cx={geo.cx}
            cy={geo.cy}
            rx={geo.width * 0.4}
            ry={geo.height * 0.4}
            fill={anatomy.enamel}
          />
        ))}
      </G>

      {/* Banda central de orientación anatómica */}
      <Line
        x1={-10}
        y1={347}
        x2={419}
        y2={347}
        stroke={color.line}
        strokeWidth={1}
        strokeDasharray="4 4"
      />
      <Line
        x1={204.5}
        y1={336}
        x2={204.5}
        y2={358}
        stroke={color.line}
        strokeWidth={1}
      />
      <SvgText
        x={-10}
        y={342}
        fill={color.inkMuted}
        fontFamily={font.regular}
        fontSize={type.footnote.fontSize}
        textAnchor="start"
      >
        Derecha
      </SvgText>
      <SvgText
        x={419}
        y={342}
        fill={color.inkMuted}
        fontFamily={font.regular}
        fontSize={type.footnote.fontSize}
        textAnchor="end"
      >
        Izquierda
      </SvgText>
    </Svg>
  );
});

const ToothNumberLabel = memo(function ToothNumberLabel({
  geometry,
  tooth,
  notation,
  selected,
  focused,
}: {
  readonly geometry: ToothGeometry;
  readonly tooth: PatientTooth;
  readonly notation: OdontogramNotation;
  readonly selected: boolean;
  readonly focused: boolean;
}) {
  const code = tooth[notation];
  const highlighted = selected || focused;

  return (
    <SvgText
      x={geometry.labelX}
      y={geometry.labelY + 4}
      fill={focused ? color.focus : selected ? color.ink : color.inkSecondary}
      fontFamily={highlighted ? font.semibold : font.medium}
      fontSize={type.footnote.fontSize}
      textAnchor="middle"
    >
      {code}
    </SvgText>
  );
});

export function AnatomicalOdontogram({
  teeth,
  notation,
  selectedId,
  onSelectTooth,
  testID,
}: AnatomicalOdontogramProps) {
  const [stageWidth, setStageWidth] = useState(320);
  const [focusedToothId, setFocusedToothId] = useState<string | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.floor(event.nativeEvent.layout.width);
    if (nextWidth > 0) {
      setStageWidth((prev) => (Math.abs(prev - nextWidth) >= 2 ? nextWidth : prev));
    }
  }, []);

  const teethById = useMemo(() => {
    const map = new Map<string, PatientTooth>();
    for (const tooth of teeth) {
      map.set(tooth.id, tooth);
    }
    return map;
  }, [teeth]);

  const conditions = useMemo(() => buildOdontogramConditions(teeth), [teeth]);
  const viewport = useMemo(() => computeOdontogramViewport(null, stageWidth), [stageWidth]);
  const toothHitRects = useMemo(() => computeToothHitRects(null, stageWidth), [stageWidth]);

  const interactiveTeethOrder = useMemo(
    () => toothHitRects.map((rect) => rect.canonicalId),
    [toothHitRects],
  );

  const activeTabbableId = useMemo(() => {
    if (focusedToothId && interactiveTeethOrder.includes(focusedToothId)) {
      return focusedToothId;
    }
    if (selectedId && interactiveTeethOrder.includes(selectedId)) {
      return selectedId;
    }
    return interactiveTeethOrder[0] ?? null;
  }, [focusedToothId, interactiveTeethOrder, selectedId]);

  const handleToothKeyDown = useCallback(
    (index: number, toothId: string, event: WebKeyboardEventLike) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelectTooth(toothId);
        return;
      }

      const count = interactiveTeethOrder.length;
      if (count === 0) return;

      let nextIndex = -1;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = (index + 1) % count;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (index - 1 + count) % count;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = count - 1;
      }

      if (nextIndex >= 0) {
        event.preventDefault();
        const nextId = interactiveTeethOrder[nextIndex];
        if (nextId) {
          setFocusedToothId(nextId);
          if (Platform.OS === 'web') {
            const parent = event.currentTarget?.parentElement;
            if (parent && typeof parent.querySelectorAll === 'function') {
              const items = Array.from(parent.querySelectorAll('[role="button"]'));
              items[nextIndex]?.focus?.();
            }
          }
        }
      }
    },
    [interactiveTeethOrder, onSelectTooth],
  );

  return (
    <View style={styles.root} testID={testID}>
      <View
        onLayout={handleLayout}
        style={[styles.viewport, { height: viewport.viewportHeight }]}
      >
        <View
          style={[
            styles.stage,
            {
              width: viewport.fullWidth,
              height: viewport.fullHeight,
            },
          ]}
        >
          {/* Capa 1: Anatomía rosada (paladar + rugas + herradura inferior + orientación) */}
          <View style={[StyleSheet.absoluteFill, styles.noPointerEvents]}>
            <AnatomyBackdropLayer />
          </View>

          {/* Capa 2: 32 coronas anatómicas con color de pieza entera */}
          <View
            style={[styles.nativeOdontogramBox, styles.noPointerEvents]}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            {...webOnly({ 'aria-hidden': true })}
          >
            <ToothCrownsLayer conditions={conditions} />
          </View>

          {/* Capa 3: Números externos de las 32 piezas (sin marcas, puntos ni círculos sobre coronas) */}
          <View style={[StyleSheet.absoluteFill, styles.noPointerEvents]}>
            <Svg
              viewBox={STAGE_VIEWBOX_STRING}
              width="100%"
              height="100%"
              fill="none"
              {...(Platform.OS === 'web'
                ? webOnly({ 'aria-hidden': true })
                : { accessible: false as const })}
            >
              {ODONTOGRAM_GEOMETRY.map((geo) => {
                const tooth = teethById.get(geo.canonicalId);
                if (!tooth) return null;
                return (
                  <ToothNumberLabel
                    key={geo.canonicalId}
                    geometry={geo}
                    tooth={tooth}
                    notation={notation}
                    selected={selectedId === geo.canonicalId}
                    focused={focusedToothId === geo.canonicalId}
                  />
                );
              })}
            </Svg>
          </View>
        </View>

        {/* Capa 4: 32 botones RN Pressable directos sobre cada pieza (sin zoom por cuadrante) */}
        <View style={[StyleSheet.absoluteFill, styles.boxNonePointerEvents]}>
          {toothHitRects.map((rect, index) => {
            const tooth = teethById.get(rect.canonicalId);
            if (!tooth) return null;
            const isSelected = selectedId === rect.canonicalId;
            const isTabbable = rect.canonicalId === activeTabbableId;

            return (
              <Pressable
                key={rect.canonicalId}
                testID={`tooth-hit-${tooth.fdi}`}
                accessibilityRole="button"
                accessibilityLabel={toothAccessibleDescription(tooth, notation)}
                accessibilityState={{ selected: isSelected }}
                onPress={() => onSelectTooth(rect.canonicalId)}
                onFocus={() => setFocusedToothId(rect.canonicalId)}
                onBlur={() =>
                  setFocusedToothId((current) =>
                    current === rect.canonicalId ? null : current,
                  )
                }
                {...webOnly({
                  tabIndex: isTabbable ? 0 : -1,
                  onKeyDown: (event: WebKeyboardEventLike) =>
                    handleToothKeyDown(index, rect.canonicalId, event),
                })}
                style={[
                  styles.hitTarget,
                  {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                  },
                ]}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    maxWidth: layout.maxMap,
    alignSelf: 'center',
    gap: space[3],
  },
  viewport: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    borderRadius: radius.container,
    borderCurve: 'continuous',
    backgroundColor: color.canvas,
  },
  stage: {
    position: 'relative',
  },
  nativeOdontogramBox: {
    position: 'absolute',
    left: INNER_LEFT_PCT,
    top: INNER_TOP_PCT,
    width: INNER_WIDTH_PCT,
    height: INNER_HEIGHT_PCT,
  },
  hitTarget: {
    position: 'absolute',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  noPointerEvents: {
    pointerEvents: 'none',
  },
  boxNonePointerEvents: {
    pointerEvents: 'box-none',
  },
});
