import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient } from '@/design/mobile/model';
import {
  documentKindLabel,
  persistDocumentOriginal,
  setCaptureHandoff,
  type DocumentKind,
} from '@/features/documents/documentHelpers';
import { OriginalPane } from '@/features/documents/OriginalPane';
import { pickDocumentImage } from '@/features/documents/pickDocumentImage';
import { createRecordId } from '@/features/followup/followupHelpers';
import {
  Button,
  Dialog,
  Icon,
  StateView,
  TemporalField,
  Text,
  TextField,
  type IconName,
} from '@/ui/kit';
import { useReducedMotion, webOnly } from '@/ui/kit/internal';
import { color, elevation, font, layout, radius, size, space } from '@/ui/tokens';

const DOCUMENT_TYPES: readonly {
  readonly value: DocumentKind;
  readonly label: string;
  readonly description: string;
  readonly icon: IconName;
}[] = [
  {
    value: 'budget',
    label: 'Presupuesto dental',
    description: 'Prestaciones, piezas e importes revisables antes de guardar.',
    icon: 'budget',
  },
  {
    value: 'prescription',
    label: 'Receta médica',
    description: 'Medicamentos e indicaciones literales para configurar horarios.',
    icon: 'pill',
  },
  {
    value: 'xray',
    label: 'Radiografía (imagen)',
    description: 'Referencia visual local. Sin análisis automático.',
    icon: 'xray',
  },
  {
    value: 'other',
    label: 'Otra imagen',
    description: 'Informes, órdenes o comprobantes guardados en este dispositivo.',
    icon: 'documents',
  },
];

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
].join(', ');

interface WebElementLike {
  focus?: () => void;
  querySelectorAll?: (selector: string) => Iterable<WebElementLike>;
  contains?: (node: unknown) => boolean;
}

function getFocusableElements(container: WebElementLike | null): WebElementLike[] {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface CaptureSourceSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly initialKind?: DocumentKind;
}

export function CaptureSourceSheet({
  open,
  onClose,
  initialKind = 'budget',
}: CaptureSourceSheetProps) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const sheetRef = useRef<View | null>(null);
  const previousFocusRef = useRef<WebElementLike | null>(null);
  const busyRef = useRef(false);

  const { activePatient, persistence, storageScope, commitWorkspace, setDirty } =
    useAppSession();

  const [docKind, setDocKind] = useState<DocumentKind>(initialKind);
  const [picking, setPicking] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Confirmación humana explícita para Radiografía / Otra imagen
  const [attachmentUri, setAttachmentUri] = useState<string | null>(null);
  const [attachmentTitle, setAttachmentTitle] = useState('');
  const [attachmentDate, setAttachmentDate] = useState(() => todayDateInput());
  const [savingAttachment, setSavingAttachment] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const isStructured = docKind === 'budget' || docKind === 'prescription';
  const hasUnsavedAttachment =
    open && !isStructured && Boolean(attachmentUri) && !savingAttachment;

  useEffect(() => {
    setDirty(hasUnsavedAttachment);
    return () => setDirty(false);
  }, [hasUnsavedAttachment, setDirty]);

  const resetLocalState = useCallback(() => {
    setAttachmentUri(null);
    setAttachmentTitle('');
    setAttachmentDate(todayDateInput());
    setErrorMessage(null);
    setPermissionDenied(false);
  }, []);

  const handleRequestClose = useCallback(() => {
    if (busyRef.current || picking || savingAttachment) return;
    if (hasUnsavedAttachment) {
      setConfirmDiscardOpen(true);
      return;
    }
    resetLocalState();
    onClose();
  }, [hasUnsavedAttachment, onClose, picking, resetLocalState, savingAttachment]);

  const handleConfirmDiscard = useCallback(() => {
    setConfirmDiscardOpen(false);
    setDirty(false);
    resetLocalState();
    onClose();
  }, [onClose, resetLocalState, setDirty]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!open || confirmDiscardOpen) return;

    previousFocusRef.current = document.activeElement as unknown as WebElementLike | null;

    const rafId = requestAnimationFrame(() => {
      const sheetNode = sheetRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(sheetNode);
      const first = focusables[0];
      if (first && typeof first.focus === 'function') {
        first.focus();
      } else {
        sheetNode?.focus?.();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleRequestClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const sheetNode = sheetRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(sheetNode);
      if (focusables.length === 0) {
        event.preventDefault();
        sheetNode?.focus?.();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as unknown as WebElementLike | null;
      const inside = Boolean(sheetNode?.contains?.(active));
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last?.focus?.();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first?.focus?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    };
  }, [confirmDiscardOpen, handleRequestClose, open]);

  const navigateToStructured = (uri: string | null, fileName: string) => {
    const token = createRecordId('cap');
    if (uri) {
      setCaptureHandoff(token, { uri, fileName });
    }
    const pathname =
      docKind === 'budget'
        ? '/(app)/captura/presupuesto'
        : '/(app)/captura/receta';
    resetLocalState();
    onClose();
    router.push({
      pathname,
      params: uri ? { token, paso: 'capturar' } : { paso: 'revisar' },
    });
  };

  const handlePickImage = async (useCamera: boolean) => {
    if (picking || savingAttachment) return;
    setPicking(true);
    setErrorMessage(null);
    setPermissionDenied(false);
    try {
      const picked = await pickDocumentImage(useCamera);
      if (!picked) return;
      if (isStructured) {
        navigateToStructured(picked.uri, picked.fileName ?? '');
      } else {
        setAttachmentUri(picked.uri);
        if (picked.fileName && !attachmentTitle.trim()) {
          setAttachmentTitle(picked.fileName.replace(/\.[^.]+$/, ''));
        }
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos obtener la imagen. Puedes intentarlo nuevamente o elegir desde galería.';
      if (useCamera && /permiso|c[aá]mara/i.test(message)) {
        setPermissionDenied(true);
      }
      setErrorMessage(message);
    } finally {
      setPicking(false);
    }
  };

  const handleExploreSample = () => {
    if (!isStructured || picking || savingAttachment) return;
    const sampleUri = docKind === 'budget' ? 'sample:budget' : 'sample:prescription';
    navigateToStructured(sampleUri, '');
  };

  const handleSaveAttachment = async () => {
    if (!activePatient || !attachmentUri || busyRef.current) return;
    busyRef.current = true;
    setSavingAttachment(true);
    setErrorMessage(null);

    try {
      const id = createRecordId('att');
      const localRef = await persistDocumentOriginal(
        storageScope,
        'attachment',
        id,
        attachmentUri,
      );
      const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(attachmentDate)
        ? new Date(`${attachmentDate}T12:00:00`).toISOString()
        : new Date().toISOString();
      const resolvedTitle =
        attachmentTitle.trim() ||
        (docKind === 'xray' ? 'Radiografía dental' : 'Documento dental');

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          attachments: [
            {
              id,
              title: resolvedTitle,
              type: docKind === 'xray' ? 'xray' : 'other',
              image: localRef,
              date: isoDate,
            },
            ...patient.attachments,
          ],
        })),
      );

      setDirty(false);
      resetLocalState();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el archivo local. Tu imagen sigue aquí para reintentar.',
      );
    } finally {
      busyRef.current = false;
      setSavingAttachment(false);
    }
  };

  if (!open) return null;

  const isAttachmentConfirmStep = !isStructured && Boolean(attachmentUri);

  return (
    <>
      <Modal
        visible={open}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={handleRequestClose}
        statusBarTranslucent
      >
        <View style={styles.overlay}>
          <Pressable
            testID="capture-source-scrim"
            style={[StyleSheet.absoluteFill, styles.scrim]}
            onPress={handleRequestClose}
            accessible={false}
            importantForAccessibility="no"
            {...webOnly({ 'aria-hidden': true, tabIndex: -1 })}
          />

          <View
            ref={sheetRef}
            testID="capture-source-sheet"
            accessibilityViewIsModal
            {...webOnly({
              role: 'dialog',
              'aria-modal': true,
              'aria-labelledby': titleId,
              tabIndex: -1,
            })}
            style={styles.sheet}
          >
            <View style={styles.grabberRow} accessible={false}>
              <View style={styles.grabber} />
            </View>

            <View style={styles.header}>
              <Text nativeID={titleId} variant="title" tone="default" style={styles.flexOne}>
                {isAttachmentConfirmStep
                  ? `Confirmar ${documentKindLabel(docKind).toLowerCase()}`
                  : 'Añadir documento'}
              </Text>
              <Pressable
                testID="capture-source-close"
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                onPress={handleRequestClose}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
              >
                <Icon name="close" size={size.iconSmall} tone="secondary" />
              </Pressable>
            </View>

            <ScrollView
              style={styles.bodyScroll}
              contentContainerStyle={[
                styles.bodyContent,
                {
                  paddingBottom: isAttachmentConfirmStep
                    ? space[4]
                    : Math.max(insets.bottom, space[5]),
                },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {isAttachmentConfirmStep && attachmentUri ? (
                <>
                  <OriginalPane
                    uri={attachmentUri}
                    label={documentKindLabel(docKind)}
                    subtitle="Solo se guardará en este dispositivo"
                  />

                  <TextField
                    testID="capture-attachment-title"
                    label="Título"
                    optional
                    value={attachmentTitle}
                    editable={!savingAttachment}
                    placeholder={
                      docKind === 'xray'
                        ? 'Ej. Radiografía panorámica'
                        : 'Ej. Orden o informe dental'
                    }
                    onChangeText={setAttachmentTitle}
                  />

                  <TemporalField
                    mode="date"
                    label="Fecha del documento"
                    value={attachmentDate}
                    disabled={savingAttachment}
                    onChange={setAttachmentDate}
                  />

                  {docKind === 'xray' ? (
                    <Text variant="footnote" tone="muted">
                      DentalTrack conserva la imagen solo como referencia visual; no realiza análisis automático de radiografías.
                    </Text>
                  ) : null}

                  <Button
                    variant="ghost"
                    icon="image"
                    label="Elegir otra imagen"
                    disabled={savingAttachment}
                    onPress={() => {
                      void handlePickImage(false);
                    }}
                  />
                </>
              ) : (
                <>
                  <Text variant="label" tone="default">
                    ¿Qué vas a añadir?
                  </Text>

                  <View
                    style={styles.typeList}
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Tipo de documento a añadir"
                    {...webOnly({ role: 'radiogroup' })}
                  >
                    {DOCUMENT_TYPES.map((item, index) => {
                      const selected = docKind === item.value;
                      return (
                        <Pressable
                          key={item.value}
                          testID={`capture-type-${item.value}`}
                          disabled={picking || savingAttachment}
                          accessibilityRole="radio"
                          accessibilityLabel={item.label}
                          accessibilityState={{ selected, checked: selected, disabled: picking }}
                          {...webOnly({
                            role: 'radio',
                            'aria-checked': selected,
                          })}
                          onPress={() => {
                            setDocKind(item.value);
                            setErrorMessage(null);
                            setPermissionDenied(false);
                          }}
                          style={({ pressed }) => [
                            styles.typeRow,
                            index > 0 && styles.typeRowDivider,
                            selected && styles.typeRowSelected,
                            pressed && !picking && styles.typeRowPressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.radioDot,
                              selected && styles.radioDotSelected,
                            ]}
                          >
                            {selected ? <View style={styles.radioDotInner} /> : null}
                          </View>

                          <Icon
                            name={item.icon}
                            size={size.iconSmall}
                            tone={selected ? 'brand' : 'secondary'}
                          />

                          <View style={styles.flexOne}>
                            <Text
                              variant="label"
                              tone={selected ? 'brand' : 'default'}
                              style={selected ? styles.semiboldText : undefined}
                            >
                              {item.label}
                            </Text>
                            <Text variant="footnote" tone="muted" numberOfLines={2}>
                              {item.description}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.actionRow}>
                    <Button
                      testID="capture-source-camera"
                      variant="primary"
                      icon="camera"
                      label="Tomar foto"
                      loading={picking}
                      disabled={picking || savingAttachment}
                      onPress={() => {
                        void handlePickImage(true);
                      }}
                      style={styles.actionBtn}
                    />
                    <Button
                      testID="capture-source-gallery"
                      variant="secondary"
                      icon="image"
                      label="Elegir imagen"
                      disabled={picking || savingAttachment}
                      onPress={() => {
                        void handlePickImage(false);
                      }}
                      style={styles.actionBtn}
                    />
                  </View>

                  {isStructured ? (
                    <View style={styles.secondaryStack}>
                      <Button
                        testID="capture-source-manual"
                        variant="ghost"
                        icon="edit"
                        label={
                          docKind === 'budget'
                            ? 'Ingresar presupuesto manualmente'
                            : 'Ingresar receta manualmente'
                        }
                        disabled={picking}
                        onPress={() => navigateToStructured(null, '')}
                      />

                      {persistence === 'local' ? (
                        <Button
                          testID="capture-source-sample"
                          variant="ghost"
                          icon="documents"
                          label="Explorar con documento de ejemplo"
                          disabled={picking}
                          onPress={handleExploreSample}
                        />
                      ) : null}
                    </View>
                  ) : null}

                  <Text variant="footnote" tone="muted">
                    Recorta la imagen: deja solo lo necesario y oculta datos personales innecesarios. La foto original se conserva solo en este dispositivo; nunca se sube a la nube.
                  </Text>
                </>
              )}

              {errorMessage ? (
                <StateView
                  kind="error"
                  inline
                  title={
                    permissionDenied
                      ? 'Permiso de cámara denegado'
                      : 'No pudimos completar esta acción'
                  }
                  body={errorMessage}
                  {...(permissionDenied && Platform.OS !== 'web'
                    ? {
                        action: {
                          label: 'Abrir ajustes',
                          onPress: () => {
                            void Linking.openSettings();
                          },
                        },
                        secondaryAction: {
                          label: 'Elegir de galería',
                          onPress: () => {
                            void handlePickImage(false);
                          },
                        },
                      }
                    : {})}
                />
              ) : null}
            </ScrollView>

            {isAttachmentConfirmStep ? (
              <View
                style={[
                  styles.dock,
                  { paddingBottom: Math.max(insets.bottom, space[4]) },
                ]}
              >
                <Button
                  variant="secondary"
                  label="Volver"
                  disabled={savingAttachment}
                  onPress={() => {
                    setAttachmentUri(null);
                    setErrorMessage(null);
                  }}
                  style={styles.actionBtn}
                />
                <Button
                  testID="capture-attachment-save"
                  variant="primary"
                  label="Confirmar y guardar"
                  loading={savingAttachment}
                  disabled={savingAttachment}
                  onPress={() => {
                    void handleSaveAttachment();
                  }}
                  style={styles.actionBtn}
                />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <Dialog
        variant="confirm"
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        title="¿Descartar imagen sin guardar?"
        destructive
        secondaryAction={{
          label: 'Seguir editando',
          onPress: () => setConfirmDiscardOpen(false),
        }}
        primaryAction={{
          label: 'Descartar',
          onPress: handleConfirmDiscard,
        }}
      >
        <Text variant="body" tone="secondary">
          La imagen seleccionada todavía no se ha guardado en tu carpeta de Documentos.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  scrim: {
    backgroundColor: color.scrim,
  },
  sheet: {
    width: '100%',
    maxWidth: layout.maxContent,
    maxHeight: '88%',
    backgroundColor: color.raised,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: 'continuous',
    boxShadow: elevation.overlay,
    overflow: 'hidden',
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: space[2] + 2,
    paddingBottom: space[1],
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
    opacity: 0.45,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingLeft: layout.gutter,
    paddingRight: space[3],
    paddingBottom: space[2],
  },
  closeBtn: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    flexShrink: 0,
  },
  closeBtnPressed: {
    backgroundColor: color.sunken,
  },
  bodyScroll: {
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: layout.gutter,
    paddingTop: space[1],
    gap: space[3] + 2,
  },
  typeList: {
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: color.raised,
  },
  typeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: size.row,
    paddingHorizontal: space[3] + 2,
    paddingVertical: space[3],
    backgroundColor: color.raised,
  },
  typeRowDivider: {
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  typeRowSelected: {
    backgroundColor: color.brandSoft,
  },
  typeRowPressed: {
    backgroundColor: color.sunken,
  },
  radioDot: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: color.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  radioDotSelected: {
    borderColor: color.brand,
  },
  radioDotInner: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
  },
  actionRow: {
    flexDirection: 'row',
    gap: space[3],
  },
  actionBtn: {
    flex: 1,
  },
  secondaryStack: {
    gap: space[1],
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  dock: {
    flexShrink: 0,
    flexDirection: 'row',
    gap: space[2],
    paddingHorizontal: layout.gutter,
    paddingTop: space[3],
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
  },
});
