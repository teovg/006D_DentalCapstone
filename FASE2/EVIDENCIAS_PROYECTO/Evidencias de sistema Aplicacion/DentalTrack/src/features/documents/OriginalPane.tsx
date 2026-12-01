import { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';

import { Button, Icon, StateView, Text } from '@/ui/kit';
import { color, elevation, motion, radius, size, space } from '@/ui/tokens';

export interface OriginalPaneProps {
  readonly uri: string | null | undefined;
  readonly label?: string;
  readonly subtitle?: string;
  readonly onExpand?: () => void;
  readonly initialMinimized?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export interface ZoomableOriginalCanvasProps {
  readonly uri: string;
  readonly onImageError?: () => void;
  readonly accessibilityLabel?: string;
  readonly zoomScale: number;
  readonly onZoomScaleChange: (nextScale: number) => void;
  readonly resetSignal: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.5;
const EASE_OUT = Easing.bezier(
  motion.easing[0],
  motion.easing[1],
  motion.easing[2],
  motion.easing[3],
);

function buildSampleXml(uri: string): string {
  const isPrescription = uri === 'sample:prescription';
  const isXray = uri === 'sample:xray';
  const docTitle = isPrescription
    ? 'Receta de ejemplo'
    : isXray
      ? 'Radiografía de ejemplo'
      : 'Plan de tratamiento';
  const line1Title = isPrescription
    ? 'Medicamento de ejemplo A'
    : isXray
      ? 'Imagen de referencia'
      : 'Pieza FDI 16';
  const line1Body = isPrescription
    ? 'Pauta de ejemplo, sin recomendación médica.'
    : isXray
      ? 'Sin interpretación automática.'
      : 'Restauración de resina · $58.000';
  const line2Title = isPrescription
    ? 'Medicamento de ejemplo B'
    : isXray
      ? 'Conservada solo en este dispositivo'
      : 'Toda la dentición';
  const line2Body = isPrescription
    ? 'Pauta literal de prueba.'
    : isXray
      ? 'Documento local ADR-001.'
      : 'Aplicación de flúor barniz · $30.000';
  const footerLine = isPrescription
    ? 'Solo para explorar la interfaz'
    : isXray
      ? 'Referencia visual local'
      : 'Total de ejemplo: $88.000';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">`,
    `<rect width="600" height="800" fill="${color.raised}"/>`,
    `<g fill="${color.ink}" font-family="sans-serif">`,
    `<text x="42" y="68" font-size="22" font-weight="600">Clínica de ejemplo</text>`,
    `<text x="42" y="98" font-size="13" fill="${color.inkMuted}">DOCUMENTO FICTICIO DE REFERENCIA LOCAL</text>`,
    `<path d="M42 120H558" stroke="${color.line}" stroke-width="2"/>`,
    `<text x="42" y="172" font-size="28" font-weight="600">${docTitle}</text>`,
    `<text x="42" y="212" font-size="16" fill="${color.inkSecondary}">Paciente de ejemplo · Demo local</text>`,
    `<text x="42" y="278" font-size="19" font-weight="600">${line1Title}</text>`,
    `<text x="42" y="314" font-size="17" fill="${color.inkSecondary}">${line1Body}</text>`,
    `<path d="M42 356H558" stroke="${color.line}" stroke-width="1.5"/>`,
    `<text x="42" y="414" font-size="19" font-weight="600">${line2Title}</text>`,
    `<text x="42" y="450" font-size="17" fill="${color.inkSecondary}">${line2Body}</text>`,
    `<path d="M42 510H558" stroke="${color.line}" stroke-width="1.5"/>`,
    `<text x="42" y="570" font-size="22" font-weight="600">${footerLine}</text>`,
    `<text x="42" y="736" font-size="13" fill="${color.inkMuted}">Sin datos clínicos reales · DentalTrack</text>`,
    `</g></svg>`,
  ].join('');
}

export function SampleDocumentGraphic({
  uri,
  width,
  height,
}: {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}) {
  return (
    <SvgXml
      xml={buildSampleXml(uri)}
      width={width}
      height={height}
      preserveAspectRatio="xMidYMid meet"
    />
  );
}

export function ZoomableOriginalCanvas({
  uri,
  onImageError,
  accessibilityLabel = 'Original del documento',
  zoomScale,
  onZoomScaleChange,
  resetSignal,
}: ZoomableOriginalCanvasProps) {
  const reducedMotion = useReducedMotion();
  const [box, setBox] = useState({ width: 320, height: 420 });

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  useEffect(() => {
    const duration = reducedMotion ? motion.fast : motion.base;
    scale.set(withTiming(zoomScale, { duration, easing: EASE_OUT }));
    savedScale.set(zoomScale);
    if (zoomScale <= 1) {
      translateX.set(withTiming(0, { duration, easing: EASE_OUT }));
      translateY.set(withTiming(0, { duration, easing: EASE_OUT }));
      savedX.set(0);
      savedY.set(0);
    }
  }, [reducedMotion, scale, savedScale, savedX, savedY, translateX, translateY, zoomScale]);

  useEffect(() => {
    const duration = reducedMotion ? motion.fast : motion.base;
    scale.set(withTiming(1, { duration, easing: EASE_OUT }));
    translateX.set(withTiming(0, { duration, easing: EASE_OUT }));
    translateY.set(withTiming(0, { duration, easing: EASE_OUT }));
    savedScale.set(1);
    savedX.set(0);
    savedY.set(0);
  }, [reducedMotion, resetSignal, scale, savedScale, savedX, savedY, translateX, translateY]);

  const maxOffsetX = (box.width * (Math.max(1, zoomScale) - 1)) / 2;
  const maxOffsetY = (box.height * (Math.max(1, zoomScale) - 1)) / 2;

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      const currentScale = scale.get();
      if (currentScale <= 1.02) {
        translateX.set(0);
        translateY.set(0);
        return;
      }
      const limitX = (box.width * (currentScale - 1)) / 2;
      const limitY = (box.height * (currentScale - 1)) / 2;
      const nextX = savedX.get() + event.translationX;
      const nextY = savedY.get() + event.translationY;
      translateX.set(Math.max(-limitX, Math.min(limitX, nextX)));
      translateY.set(Math.max(-limitY, Math.min(limitY, nextY)));
    })
    .onEnd(() => {
      savedX.set(translateX.get());
      savedY.set(translateY.get());
    });

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, savedScale.get() * event.scale));
      scale.set(next);
    })
    .onEnd(() => {
      const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(scale.get() * 10) / 10));
      savedScale.set(clamped);
      if (clamped <= 1) {
        translateX.set(withTiming(0, { duration: motion.fast }));
        translateY.set(withTiming(0, { duration: motion.fast }));
        savedX.set(0);
        savedY.set(0);
      }
    });

  const composed = Gesture.Simultaneous(panGesture, pinchGesture);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { translateY: translateY.get() },
      { scale: scale.get() },
    ],
  }));

  const handleToggleDoubleZoom = useCallback(() => {
    const next = zoomScale > 1.25 ? 1 : 2;
    onZoomScaleChange(next);
  }, [onZoomScaleChange, zoomScale]);

  const isSample = uri.startsWith('sample:');

  return (
    <View
      style={styles.zoomStage}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setBox({ width, height });
        }
      }}
    >
      <GestureDetector gesture={composed}>
        <Animated.View style={[styles.zoomTarget, animatedStyle]}>
          {isSample ? (
            <SampleDocumentGraphic
              uri={uri}
              width={Math.max(200, box.width - space[6])}
              height={Math.max(240, box.height - space[6])}
            />
          ) : (
            <Pressable
              onLongPress={handleToggleDoubleZoom}
              accessibilityRole="image"
              accessibilityLabel={accessibilityLabel}
              style={styles.zoomImageWrap}
            >
              <Image
                source={{ uri }}
                resizeMode="contain"
                onError={onImageError}
                style={{
                  width: Math.max(200, box.width - space[4]),
                  height: Math.max(240, box.height - space[4]),
                }}
                accessibilityLabel={accessibilityLabel}
              />
            </Pressable>
          )}
        </Animated.View>
      </GestureDetector>

      {maxOffsetX > 0 || maxOffsetY > 0 ? (
        <View style={styles.panHint}>
          <Text variant="caption" tone="muted">
            Arrastra para recorrer el documento
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function OriginalPane({
  uri,
  label = 'Original del documento',
  subtitle,
  onExpand,
  initialMinimized = false,
  style,
  testID,
}: OriginalPaneProps) {
  const insets = useSafeAreaInsets();
  const [minimized, setMinimized] = useState(initialMinimized);
  const [expandedModal, setExpandedModal] = useState(false);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(320);
  const [zoomScale, setZoomScale] = useState(1);
  const [resetSignal, setResetSignal] = useState(0);

  const trimmedUri = uri?.trim() ?? '';
  const hasOriginal = trimmedUri.length > 0;
  const isSample = trimmedUri.startsWith('sample:');
  const imageError = hasOriginal && failedUri === trimmedUri;

  useEffect(() => {
    if (!expandedModal || Platform.OS !== 'web') return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setExpandedModal(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [expandedModal]);

  const handleOpenFullscreen = () => {
    if (!hasOriginal || imageError) return;
    if (onExpand) {
      onExpand();
      return;
    }
    setZoomScale(1);
    setResetSignal((prev) => prev + 1);
    setExpandedModal(true);
  };

  const handleZoomOut = () => {
    setZoomScale((prev) => Math.max(MIN_SCALE, Math.round((prev - ZOOM_STEP) * 10) / 10));
  };

  const handleZoomReset = () => {
    setZoomScale(1);
    setResetSignal((prev) => prev + 1);
  };

  const handleZoomIn = () => {
    setZoomScale((prev) => Math.min(MAX_SCALE, Math.round((prev + ZOOM_STEP) * 10) / 10));
  };

  if (!hasOriginal) {
    return (
      <StateView
        kind="missing-original"
        inline
        {...(style !== undefined ? { style } : {})}
        {...(testID !== undefined ? { testID } : {})}
      />
    );
  }

  const previewHeight = Math.min(300, Math.max(180, Math.round(containerWidth * 0.625)));

  return (
    <>
      <View
        style={[styles.card, style]}
        testID={testID}
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (width > 0) setContainerWidth(width);
        }}
      >
        <View style={styles.toolbar}>
          <View style={styles.titleColumn}>
            <Text variant="label" tone="default" numberOfLines={1}>
              {label}
            </Text>
            {subtitle ? (
              <Text variant="footnote" tone="muted" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          <View style={styles.toolbarActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={minimized ? 'Mostrar original' : 'Minimizar original'}
              onPress={() => setMinimized((prev) => !prev)}
              style={({ pressed }) => [styles.toolButton, pressed && styles.toolButtonPressed]}
            >
              <Icon
                name={minimized ? 'plus' : 'minus'}
                size={size.iconSmall}
                tone="brand"
              />
              <Text variant="footnote" tone="brand">
                {minimized ? 'Mostrar' : 'Minimizar'}
              </Text>
            </Pressable>

            {!imageError ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ampliar original a pantalla completa"
                onPress={handleOpenFullscreen}
                style={({ pressed }) => [styles.toolButton, pressed && styles.toolButtonPressed]}
              >
                <Icon name="expand" size={size.iconSmall} tone="brand" />
                <Text variant="footnote" tone="brand">
                  Ampliar
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {!minimized ? (
          imageError ? (
            <View style={styles.errorWrap}>
              <StateView
                kind="error"
                inline
                title="No pudimos mostrar este archivo"
                body="El archivo puede estar dañado o haber perdido acceso. Tus datos estructurados siguen disponibles."
                action={{
                  label: 'Reintentar',
                  onPress: () => setFailedUri(null),
                }}
              />
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label}. Toca para ampliar a pantalla completa.`}
              onPress={handleOpenFullscreen}
              style={[styles.previewBox, { height: previewHeight }]}
            >
              {isSample ? (
                <SampleDocumentGraphic
                  uri={trimmedUri}
                  width={Math.max(180, containerWidth - space[6])}
                  height={previewHeight - space[4]}
                />
              ) : (
                <Image
                  source={{ uri: trimmedUri }}
                  resizeMode="contain"
                  onError={() => setFailedUri(trimmedUri)}
                  style={styles.previewImage}
                  accessibilityLabel={label}
                />
              )}
            </Pressable>
          )
        ) : null}
      </View>

      <Modal
        visible={expandedModal}
        animationType="fade"
        onRequestClose={() => setExpandedModal(false)}
      >
        <GestureHandlerRootView style={styles.modalRoot}>
          <View
            style={[
              styles.modalHeader,
              { paddingTop: Math.max(insets.top, space[3]) },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar visor de original"
              onPress={() => setExpandedModal(false)}
              style={({ pressed }) => [
                styles.modalCloseButton,
                pressed && styles.toolButtonPressed,
              ]}
            >
              <Text variant="label" tone="brand">
                Cerrar
              </Text>
            </Pressable>

            <View style={styles.modalTitleWrap}>
              <Text variant="headline" tone="default" numberOfLines={1}>
                {label}
              </Text>
              {subtitle ? (
                <Text variant="footnote" tone="muted" numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.modalBody}>
            {imageError ? (
              <View style={styles.modalErrorCenter}>
                <StateView
                  kind="error"
                  title="No pudimos abrir el original"
                  body="El archivo no se puede leer en este dispositivo."
                  action={{
                    label: 'Cerrar',
                    onPress: () => setExpandedModal(false),
                  }}
                />
              </View>
            ) : (
              <ZoomableOriginalCanvas
                uri={trimmedUri}
                zoomScale={zoomScale}
                onZoomScaleChange={setZoomScale}
                resetSignal={resetSignal}
                onImageError={() => setFailedUri(trimmedUri)}
                accessibilityLabel={label}
              />
            )}
          </View>

          <View
            style={[
              styles.zoomBar,
              { paddingBottom: Math.max(insets.bottom, space[4]) },
            ]}
          >
            <Button
              variant="secondary"
              icon="minus"
              iconOnly
              accessibilityLabel="Alejar"
              disabled={zoomScale <= MIN_SCALE}
              onPress={handleZoomOut}
            />
            <Button
              variant="secondary"
              label={`${Math.round(zoomScale * 100)}%`}
              accessibilityLabel={`Restablecer zoom al 100 por ciento. Actual ${Math.round(zoomScale * 100)} por ciento`}
              onPress={handleZoomReset}
            />
            <Button
              variant="secondary"
              icon="plus"
              iconOnly
              accessibilityLabel="Acercar"
              disabled={zoomScale >= MAX_SCALE}
              onPress={handleZoomIn}
            />
          </View>
        </GestureHandlerRootView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    overflow: 'hidden',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  titleColumn: {
    flex: 1,
    gap: space[1],
  },
  toolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    flexShrink: 0,
  },
  toolButton: {
    minHeight: size.touch,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  toolButtonPressed: {
    backgroundColor: color.sunken,
  },
  previewBox: {
    width: '100%',
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[2],
  },
  previewImage: {
    width: '100%',
    height: '100%',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  errorWrap: {
    padding: space[3],
  },
  modalRoot: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[5],
    paddingBottom: space[3],
    backgroundColor: color.raised,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  modalCloseButton: {
    minHeight: size.touch,
    minWidth: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space[2],
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  modalTitleWrap: {
    flex: 1,
    gap: space[1],
  },
  modalBody: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  modalErrorCenter: {
    flex: 1,
    justifyContent: 'center',
    padding: space[5],
  },
  zoomStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: color.raised,
  },
  zoomTarget: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomImageWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  panHint: {
    position: 'absolute',
    bottom: space[3],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: color.sunken,
    pointerEvents: 'none',
  },
  zoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    paddingTop: space[3],
    paddingHorizontal: space[5],
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
  },
});
