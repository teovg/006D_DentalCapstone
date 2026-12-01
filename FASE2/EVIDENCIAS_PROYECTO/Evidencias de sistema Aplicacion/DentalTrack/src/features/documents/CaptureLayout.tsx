import { useCallback, useEffect, useRef, useState, type ReactNode, type PointerEvent as WebPointerEvent, type KeyboardEvent as WebKeyboardEvent } from 'react';
import {
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { webOnly } from '@/ui/kit/internal';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  SampleDocumentGraphic,
  ZoomableOriginalCanvas,
} from '@/features/documents/OriginalPane';
import { Button, Dialog, Icon, StateView, Text } from '@/ui/kit';
import { color, elevation, font, layout, radius, size, space } from '@/ui/tokens';

const STEP_LABELS = ['Capturar', 'Revisar', 'Preparar'] as const;
const SPLIT_FRACTIONS = [0.22, 0.4, 0.56] as const;

export interface CaptureLayoutProps {
  readonly title: string;
  readonly stepIndex: 0 | 1 | 2;
  readonly scrollResetKey?: string | number;
  readonly imageUri: string;
  readonly originalLabel: string;
  readonly dirty?: boolean;
  readonly onCancel: () => void;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
  readonly testID?: string;
}

export function CaptureLayout({
  title,
  stepIndex,
  scrollResetKey,
  imageUri,
  originalLabel,
  dirty = false,
  onCancel,
  footer,
  children,
  testID,
}: CaptureLayoutProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<ScrollView | null>(null);

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [resetSignal, setResetSignal] = useState(0);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [previewBox, setPreviewBox] = useState({ width: 320, height: 200 });
  const [splitOverride, setSplitOverride] = useState<{ step: number; height: number } | null>(null);
  const drag = useRef<{ y: number; height: number; moved: boolean } | null>(null);

  // Volver arriba al cambiar de paso o ítem revisado (comportamiento B)
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [stepIndex, scrollResetKey]);

  const handleRequestCancel = useCallback(() => {
    if (dirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onCancel();
  }, [dirty, onCancel]);

  const handleConfirmDiscard = useCallback(() => {
    setConfirmDiscardOpen(false);
    onCancel();
  }, [onCancel]);

  useEffect(() => {
    if (!dirty || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setConfirmDiscardOpen(true);
      return true;
    });
    return () => sub.remove();
  }, [dirty]);

  useEffect(() => {
    if (!dirty || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!viewerOpen || Platform.OS !== 'web') return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setViewerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [viewerOpen]);

  const trimmedUri = imageUri.trim();
  const hasImage = trimmedUri.length > 0;
  const isSample = trimmedUri.startsWith('sample:');
  const imageError = hasImage && failedUri === trimmedUri;

  const availableSplitHeight = Math.max(360, windowHeight - 180);
  const minHeight = 112;
  const maxHeight = Math.min(380, availableSplitHeight - 160);
  const clamp = (height: number) => Math.max(minHeight, Math.min(maxHeight, Math.round(height)));
  const presets = SPLIT_FRACTIONS.map((fraction) => clamp(availableSplitHeight * fraction));
  const topPaneHeight = clamp(splitOverride?.step === stepIndex
    ? splitOverride.height : presets[stepIndex === 0 ? 1 : 0]!);
  const resize = (height: number) => setSplitOverride({ step: stepIndex, height: clamp(height) });
  const cycle = () => resize(presets.find((height) => height > topPaneHeight) ?? presets[0]!);
  const startDrag = (y: number) => { drag.current = { y, height: topPaneHeight, moved: false }; };
  const moveDrag = (y: number) => {
    const start = drag.current;
    if (!start) return;
    const delta = y - start.y;
    if (Math.abs(delta) > 3) start.moved = true;
    if (start.moved) resize(start.height + delta);
  };
  const endDrag = () => {
    if (drag.current && !drag.current.moved) cycle();
    drag.current = null;
  };

  const webDragHandlers: Record<string, unknown> = {
    tabIndex: 0,
    onPointerDown: (event: WebPointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      startDrag(event.clientY);
    },
    onPointerMove: (event: WebPointerEvent) => { if (event.isPrimary) moveDrag(event.clientY); },
    onPointerUp: (event: WebPointerEvent) => { if (event.isPrimary) endDrag(); },
    onLostPointerCapture: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
    onKeyDown: (event: WebKeyboardEvent) => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowDown') resize(topPaneHeight + 16);
      else if (event.key === 'ArrowUp') resize(topPaneHeight - 16);
      else cycle();
    },
  };

  const openViewer = () => {
    if (!hasImage || imageError) return;
    setZoomScale(1);
    setResetSignal((prev) => prev + 1);
    setViewerOpen(true);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
      testID={testID}
    >
      {/* Cabecera compacta + Stepper 3 pasos (Capturar · Revisar · Preparar) */}
      <View style={[styles.topChrome, { paddingTop: Math.max(insets.top, space[2]) }]}>
        <View style={styles.topChromeInner}>
          <View style={styles.titleRow}>
            <Text variant="headline" tone="default" numberOfLines={1} style={styles.flexOne}>
              {title}
            </Text>
            <Pressable
              testID="capture-cancel-button"
              accessibilityRole="button"
              accessibilityLabel="Cancelar captura"
              onPress={handleRequestCancel}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressedOpacity]}
            >
              <Text variant="label" tone="brand">
                Cancelar
              </Text>
            </Pressable>
          </View>

          <View
            style={styles.stepperRow}
            testID="capture-stepper"
            accessibilityLabel={`Paso ${stepIndex + 1} de 3: ${STEP_LABELS[stepIndex]}`}
          >
            {STEP_LABELS.map((label, idx) => {
              const isDone = idx < stepIndex;
              const isCurrent = idx === stepIndex;
              return (
                <View key={label} style={styles.stepItem}>
                  {idx < STEP_LABELS.length - 1 ? (
                    <View
                      style={[
                        styles.stepConnector,
                        isDone && styles.stepConnectorDone,
                      ]}
                    />
                  ) : null}
                  <View
                    style={[
                      styles.stepCircle,
                      isDone && styles.stepCircleDone,
                      isCurrent && styles.stepCircleCurrent,
                    ]}
                  >
                    {isDone ? (
                      <Icon name="check" size={size.iconSmall} color={color.inkInverse} />
                    ) : (
                      <Text
                        variant="caption"
                        tone={isCurrent ? 'inverse' : 'muted'}
                        numeric
                        style={styles.semiboldText}
                      >
                        {String(idx + 1)}
                      </Text>
                    )}
                  </View>
                  <Text
                    variant="caption"
                    tone={isCurrent ? 'brand' : isDone ? 'default' : 'muted'}
                    style={isCurrent ? styles.semiboldText : undefined}
                  >
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* SplitView: Original arriba + tirador ajustable + Panel abajo */}
      <View style={styles.splitContainer}>
        {hasImage ? (
          <>
            <View
              testID="capture-original-pane"
              style={[styles.originalViewport, { height: topPaneHeight }]}
              onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                if (width > 0 && height > 0) {
                  setPreviewBox({ width, height });
                }
              }}
            >
              {imageError ? (
                <View style={styles.originalErrorWrap}>
                  <StateView
                    kind="error"
                    inline
                    title="No pudimos mostrar el original"
                    body="Puedes continuar ingresando los datos manualmente."
                    action={{
                      label: 'Reintentar',
                      onPress: () => setFailedUri(null),
                    }}
                  />
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${originalLabel}. Toca para ampliar.`}
                  onPress={openViewer}
                  style={styles.originalTouchArea}
                >
                  {isSample ? (
                    <SampleDocumentGraphic
                      uri={trimmedUri}
                      width={Math.max(160, previewBox.width - space[4])}
                      height={Math.max(96, previewBox.height - space[3])}
                    />
                  ) : (
                    <Image
                      source={{ uri: trimmedUri }}
                      resizeMode="contain"
                      onError={() => setFailedUri(trimmedUri)}
                      style={styles.originalImage}
                      accessibilityLabel={originalLabel}
                    />
                  )}
                </Pressable>
              )}

              {!imageError ? (
                <Pressable
                  testID="capture-expand-original"
                  accessibilityRole="button"
                  accessibilityLabel="Ampliar original"
                  onPress={openViewer}
                  style={({ pressed }) => [
                    styles.expandFab,
                    pressed && styles.expandFabPressed,
                  ]}
                >
                  <Icon name="expand" size={size.iconSmall} color={color.inkInverse} />
                </Pressable>
              ) : null}
            </View>

            <View
              testID="capture-split-handle"
              accessible
              focusable
              accessibilityRole="adjustable"
              accessibilityLabel="Cambiar espacio del original y la revisión"
              accessibilityValue={{ min: minHeight, max: maxHeight, now: topPaneHeight }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={({ nativeEvent }) =>
                resize(topPaneHeight + (nativeEvent.actionName === 'increment' ? 16 : -16))}
              {...(Platform.OS === 'web' ? webDragHandlers : {
                onStartShouldSetResponder: () => true,
                onResponderGrant: (event) => startDrag(event.nativeEvent.pageY),
                onResponderMove: (event) => moveDrag(event.nativeEvent.pageY),
                onResponderRelease: endDrag,
                onResponderTerminate: () => { drag.current = null; },
              })}
              style={[styles.seamHandleBar, Platform.OS === 'web' && webOnly({
                cursor: 'ns-resize', touchAction: 'none', userSelect: 'none',
              })]}
            >
              <View style={styles.seamPill} />
            </View>
          </>
        ) : null}

        <View style={styles.panelArea}>
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator
            style={styles.panelScroll}
            contentContainerStyle={[
              styles.panelContent,
              {
                paddingBottom: footer ? space[6] : Math.max(insets.bottom, space[6]),
              },
            ]}
          >
            {children}
          </ScrollView>

          {footer ? (
            <View
              style={[
                styles.dock,
                { paddingBottom: Math.max(insets.bottom, space[3]) },
              ]}
            >
              <View style={styles.dockInner}>{footer}</View>
            </View>
          ) : null}
        </View>
      </View>

      {/* Visor de original a pantalla completa */}
      <Modal
        visible={viewerOpen}
        animationType="fade"
        onRequestClose={() => setViewerOpen(false)}
      >
        <GestureHandlerRootView style={styles.viewerRoot}>
          <View
            style={[
              styles.viewerHeader,
              { paddingTop: Math.max(insets.top, space[3]) },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar original"
              onPress={() => setViewerOpen(false)}
              style={({ pressed }) => [styles.viewerClose, pressed && styles.pressedBg]}
            >
              <Text variant="label" tone="brand">
                Cerrar
              </Text>
            </Pressable>
            <Text variant="headline" tone="default" numberOfLines={1} style={styles.flexOne}>
              {originalLabel}
            </Text>
          </View>

          <View style={styles.viewerBody}>
            {hasImage ? (
              <ZoomableOriginalCanvas
                uri={trimmedUri}
                zoomScale={zoomScale}
                onZoomScaleChange={setZoomScale}
                resetSignal={resetSignal}
                onImageError={() => setFailedUri(trimmedUri)}
                accessibilityLabel={originalLabel}
              />
            ) : null}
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
              disabled={zoomScale <= 1}
              onPress={() =>
                setZoomScale((prev) => Math.max(1, Math.round((prev - 0.5) * 10) / 10))
              }
            />
            <Button
              variant="secondary"
              label={`${Math.round(zoomScale * 100)}%`}
              accessibilityLabel="Restablecer zoom"
              onPress={() => {
                setZoomScale(1);
                setResetSignal((prev) => prev + 1);
              }}
            />
            <Button
              variant="secondary"
              icon="plus"
              iconOnly
              accessibilityLabel="Acercar"
              disabled={zoomScale >= 4}
              onPress={() =>
                setZoomScale((prev) => Math.min(4, Math.round((prev + 0.5) * 10) / 10))
              }
            />
          </View>
        </GestureHandlerRootView>
      </Modal>

      <Dialog
        variant="confirm"
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        title="¿Descartar esta digitalización?"
        destructive
        secondaryAction={{
          label: 'Seguir revisando',
          onPress: () => setConfirmDiscardOpen(false),
        }}
        primaryAction={{
          label: 'Descartar',
          onPress: handleConfirmDiscard,
        }}
      >
        <Text variant="body" tone="secondary">
          Se perderán los cambios y el borrador en curso de este documento.
        </Text>
      </Dialog>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  topChrome: {
    flexShrink: 0,
    backgroundColor: color.raised,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  topChromeInner: {
    width: '100%',
    maxWidth: layout.maxContent,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    paddingBottom: space[3],
    gap: space[2],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minHeight: size.touch,
  },
  cancelBtn: {
    minHeight: size.touch,
    paddingHorizontal: space[2],
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  pressedOpacity: {
    opacity: 0.6,
  },
  stepperRow: {
    flexDirection: 'row',
    width: '100%',
  },
  stepItem: {
    flex: 1,
    alignItems: 'center',
    gap: space[1],
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: color.sunken,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepCircleCurrent: {
    backgroundColor: color.brand,
  },
  stepCircleDone: {
    backgroundColor: color.brand,
  },
  stepConnector: {
    position: 'absolute',
    top: 11,
    left: '50%',
    width: '100%',
    height: 2,
    borderRadius: radius.pill,
    backgroundColor: color.line,
  },
  stepConnectorDone: {
    backgroundColor: color.brand,
  },
  splitContainer: {
    flex: 1,
    minHeight: 0,
  },
  originalViewport: {
    width: '100%',
    maxWidth: layout.maxContent,
    alignSelf: 'center',
    backgroundColor: color.sunken,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  originalTouchArea: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[2],
  },
  originalImage: {
    width: '100%',
    height: '100%',
  },
  originalErrorWrap: {
    width: '100%',
    padding: space[3],
  },
  expandFab: {
    position: 'absolute',
    right: space[3],
    bottom: space[3],
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    borderWidth: 2,
    borderColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: elevation.overlay,
  },
  expandFabPressed: {
    backgroundColor: color.brandPressed,
  },
  seamHandleBar: {
    width: '100%',
    height: 24,
    backgroundColor: color.raised,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seamPill: {
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
  },
  panelArea: {
    flex: 1,
    minHeight: 0,
    backgroundColor: color.raised,
  },
  panelScroll: {
    flex: 1,
  },
  panelContent: {
    width: '100%',
    maxWidth: layout.maxForm,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    paddingTop: space[4],
    gap: space[4],
  },
  dock: {
    flexShrink: 0,
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
    paddingTop: space[3],
  },
  dockInner: {
    width: '100%',
    maxWidth: layout.maxForm,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    gap: space[2],
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  viewerRoot: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: layout.gutter,
    paddingBottom: space[3],
    backgroundColor: color.raised,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  viewerClose: {
    minHeight: size.touch,
    minWidth: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space[2],
    borderRadius: radius.control,
  },
  pressedBg: {
    backgroundColor: color.sunken,
  },
  viewerBody: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  zoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    paddingTop: space[3],
    paddingHorizontal: layout.gutter,
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
  },
});
