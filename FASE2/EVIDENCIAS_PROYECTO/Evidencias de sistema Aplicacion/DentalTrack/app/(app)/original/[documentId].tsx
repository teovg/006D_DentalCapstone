import { useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  documentKindLabel,
  formatDocumentDate,
  resolveDocumentOriginal,
  resolvePatientDocumentById,
} from '@/features/documents/documentHelpers';
import { ZoomableOriginalCanvas } from '@/features/documents/OriginalPane';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import { Button, StateView, Text } from '@/ui/kit';
import { color, elevation, radius, size, space } from '@/ui/tokens';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.5;

type ViewerState =
  | { readonly status: 'loading' }
  | { readonly status: 'missing' }
  | { readonly status: 'ready'; readonly uri: string }
  | { readonly status: 'error' };

export default function LocalOriginalViewerScreen() {
  const params = useLocalSearchParams<{
    documentId?: string | string[];
    tipo?: string | string[];
  }>();

  const documentId = readSingleParam(params.documentId);
  const hintType = readSingleParam(params.tipo);

  const insets = useSafeAreaInsets();
  const { activePatient, storageScope } = useAppSession();

  const doc = useMemo(
    () =>
      activePatient
        ? resolvePatientDocumentById(activePatient, documentId, hintType)
        : null,
    [activePatient, documentId, hintType],
  );

  const [viewerResult, setViewerResult] = useState<{
    readonly key: string;
    readonly state: ViewerState;
  } | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [resetSignal, setResetSignal] = useState(0);
  const [reloadCount, setReloadCount] = useState(0);

  const loadKey = doc
    ? `${storageScope}:${doc.recordKey}:${doc.rawImage}:${reloadCount}`
    : '';
  const viewerState: ViewerState = !doc
    ? { status: 'missing' }
    : viewerResult && viewerResult.key === loadKey
      ? viewerResult.state
      : { status: 'loading' };

  useEffect(() => {
    let mounted = true;
    if (!doc) return;

    void resolveDocumentOriginal(storageScope, doc.recordKey, doc.rawImage)
      .then((resolved) => {
        if (!mounted) return;
        setViewerResult({
          key: loadKey,
          state: resolved.uri
            ? { status: 'ready', uri: resolved.uri }
            : { status: 'missing' },
        });
      })
      .catch(() => {
        if (!mounted) return;
        setViewerResult({ key: loadKey, state: { status: 'error' } });
      });

    return () => {
      mounted = false;
    };
  }, [doc, loadKey, storageScope]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        safeBack('/(app)/(tabs)/documentos');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const headerTitle = doc ? documentKindLabel(doc.kind) : 'Original local';
  const headerSubtitle = doc
    ? [doc.title, doc.dateIso ? formatDocumentDate(doc.dateIso) : null]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const isReady = viewerState.status === 'ready';

  return (
    <GestureHandlerRootView style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, space[3]) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar visor"
          onPress={() => safeBack('/(app)/(tabs)/documentos')}
          style={({ pressed }) => [styles.closeButton, pressed && styles.closePressed]}
        >
          <Text variant="label" tone="brand">
            Cerrar
          </Text>
        </Pressable>

        <View style={styles.titleBlock}>
          <Text variant="headline" tone="default" numberOfLines={1}>
            {headerTitle}
          </Text>
          {headerSubtitle ? (
            <Text variant="footnote" tone="muted" numberOfLines={1}>
              {headerSubtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        {viewerState.status === 'loading' ? (
          <View style={styles.stateWrap}>
            <StateView kind="loading" title="Abriendo original local…" />
          </View>
        ) : viewerState.status === 'missing' ? (
          <View style={styles.stateWrap}>
            <StateView
              kind="missing-original"
              action={{
                label: 'Volver',
                onPress: () => safeBack('/(app)/(tabs)/documentos'),
              }}
            />
          </View>
        ) : viewerState.status === 'error' ? (
          <View style={styles.stateWrap}>
            <StateView
              kind="error"
              title="No pudimos leer este archivo"
              body="La imagen puede estar dañada o sin permiso de acceso en este dispositivo. Los datos confirmados siguen disponibles."
              action={{
                label: 'Reintentar',
                onPress: () => setReloadCount((prev) => prev + 1),
              }}
              secondaryAction={{
                label: 'Cerrar',
                onPress: () => safeBack('/(app)/(tabs)/documentos'),
              }}
            />
          </View>
        ) : (
          <ZoomableOriginalCanvas
            uri={viewerState.uri}
            zoomScale={zoomScale}
            onZoomScaleChange={setZoomScale}
            resetSignal={resetSignal}
            onImageError={() =>
              setViewerResult({ key: loadKey, state: { status: 'error' } })
            }
            accessibilityLabel={headerSubtitle ? `${headerTitle}: ${headerSubtitle}` : headerTitle}
          />
        )}
      </View>

      {isReady ? (
        <View
          style={[
            styles.controlsDock,
            { paddingBottom: Math.max(insets.bottom, space[4]) },
          ]}
        >
          {doc?.kind === 'xray' ? (
            <Text variant="footnote" tone="muted" style={styles.xrayNote}>
              Visualización de referencia local. DentalTrack no interpreta radiografías.
            </Text>
          ) : null}

          <View style={styles.zoomButtons}>
            <Button
              variant="secondary"
              icon="minus"
              iconOnly
              accessibilityLabel="Alejar"
              disabled={zoomScale <= MIN_SCALE}
              onPress={() =>
                setZoomScale((prev) =>
                  Math.max(MIN_SCALE, Math.round((prev - ZOOM_STEP) * 10) / 10),
                )
              }
            />
            <Button
              variant="secondary"
              label={`${Math.round(zoomScale * 100)}%`}
              accessibilityLabel={`Restablecer zoom al 100 por ciento. Actual ${Math.round(zoomScale * 100)} por ciento`}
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
              disabled={zoomScale >= MAX_SCALE}
              onPress={() =>
                setZoomScale((prev) =>
                  Math.min(MAX_SCALE, Math.round((prev + ZOOM_STEP) * 10) / 10),
                )
              }
            />
          </View>
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[5],
    paddingBottom: space[3],
    backgroundColor: color.raised,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  closeButton: {
    minHeight: size.touch,
    minWidth: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space[2],
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  closePressed: {
    backgroundColor: color.sunken,
  },
  titleBlock: {
    flex: 1,
    gap: space[1],
  },
  body: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  stateWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: space[5],
  },
  controlsDock: {
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
    paddingTop: space[3],
    paddingHorizontal: space[5],
    gap: space[2],
  },
  xrayNote: {
    textAlign: 'center',
  },
  zoomButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
  },
});
