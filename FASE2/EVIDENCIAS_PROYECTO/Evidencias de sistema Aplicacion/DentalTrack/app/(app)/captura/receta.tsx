import { usePairedFieldLabels } from '@/ui/kit/TextField';
import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  updatePatient,
  type DesignPrescription,
  type Medicine,
} from '@/design/mobile/model';
import { localOcrAvailable, recognizeBudget } from '@/features/documents/budgetOcr';
import { CaptureLayout } from '@/features/documents/CaptureLayout';
import {
  clearCaptureHandoff,
  getCaptureHandoff,
  persistDocumentOriginal,
} from '@/features/documents/documentHelpers';
import { pickDocumentImage } from '@/features/documents/pickDocumentImage';
import { proposePrescription } from '@/features/documents/prescriptionProposal';
import { createRecordId, readSingleParam } from '@/features/followup/followupHelpers';
import {
  Button,
  Icon,
  InfoTip,
  ListRow,
  Section,
  StateView,
  TemporalField,
  Text,
  TextField,
} from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

type CaptureStep = 'capturar' | 'revisar' | 'preparar';

interface EditableMedicineRow {
  readonly key: string;
  readonly name: string;
  readonly strength: string;
  readonly quantity: string;
  readonly intervalHours: string;
  readonly days: string;
  readonly instruction: string;
}

const STEP_INDEX: Record<CaptureStep, 0 | 1 | 2> = {
  capturar: 0,
  revisar: 1,
  preparar: 2,
};

function parseStep(raw: string): CaptureStep {
  if (raw === 'revisar') return 'revisar';
  if (raw === 'preparar') return 'preparar';
  return 'capturar';
}

function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyMedicine(): EditableMedicineRow {
  return {
    key: createRecordId('med'),
    name: '',
    strength: '',
    quantity: '',
    intervalHours: '',
    days: '',
    instruction: '',
  };
}

function createSampleMedicines(): EditableMedicineRow[] {
  return [
    {
      key: createRecordId('med'),
      name: 'Medicamento de ejemplo A',
      strength: '',
      quantity: '',
      intervalHours: '',
      days: '',
      instruction: 'Pauta de ejemplo, sin recomendación médica.',
    },
    {
      key: createRecordId('med'),
      name: 'Medicamento de ejemplo B',
      strength: '',
      quantity: '',
      intervalHours: '',
      days: '',
      instruction: 'Pauta literal de prueba.',
    },
  ];
}

function validateMedicineRow(row: EditableMedicineRow): string | null {
  if (!row.name.trim()) {
    return 'Indica el nombre del medicamento tal como aparece en la receta.';
  }
  const interval = row.intervalHours.trim();
  if (interval.length > 0) {
    const parsed = Number(interval);
    if (!/^\d+$/.test(interval) || parsed < 1 || parsed > 48) {
      return 'El intervalo debe ser un número entero entre 1 y 48 horas (o déjalo vacío si no figura en la receta).';
    }
  }
  const days = row.days.trim();
  if (days.length > 0) {
    const parsed = Number(days);
    if (!/^\d+$/.test(days) || parsed < 1 || parsed > 30) {
      return 'La duración debe ser un número entero entre 1 y 30 días (o déjala vacía si no figura en la receta).';
    }
  }
  return null;
}

function summarizeMedicineLiteral(row: EditableMedicineRow): string {
  const parts = [
    row.strength.trim() || null,
    row.quantity.trim() || null,
    row.intervalHours.trim() ? `cada ${row.intervalHours.trim()} h` : null,
    row.days.trim() ? `por ${row.days.trim()} días` : null,
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(' · ');
  if (row.instruction.trim()) return row.instruction.trim();
  return 'Sin pauta numérica registrada';
}

export default function PrescriptionCaptureScreen() {
  const rowLabels2 = usePairedFieldLabels();
  const rowLabels1 = usePairedFieldLabels();
  const params = useLocalSearchParams<{
    token?: string | string[];
    paso?: string | string[];
    uri?: string | string[];
  }>();

  const token = readSingleParam(params.token);
  const initialStep = parseStep(readSingleParam(params.paso));
  const uriParam = readSingleParam(params.uri);

  const { activePatient, storageScope, commitWorkspace, setDirty } = useAppSession();
  const initialHandoff = useMemo(() => getCaptureHandoff(token), [token]);
  const initialUri = initialHandoff?.uri ?? uriParam ?? '';
  const initialIsSample = initialUri.startsWith('sample:');

  const [step, setStep] = useState<CaptureStep>(initialStep);
  const [imageUri, setImageUri] = useState<string>(initialUri);
  const [title, setTitle] = useState('Receta dental');
  const [dateInput, setDateInput] = useState(() => todayDateInput());
  const [showMeta, setShowMeta] = useState(false);

  const [rows, setRows] = useState<EditableMedicineRow[]>(() =>
    initialIsSample ? createSampleMedicines() : [createEmptyMedicine()],
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const [ocrStatus, setOcrStatus] = useState<
    'idle' | 'reading' | 'done' | 'empty' | 'error'
  >('idle');
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [touched, setTouched] = useState(Boolean(initialUri));
  const busyRef = useRef(false);

  const isDirty = touched && !saving;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  useEffect(() => {
    return () => {
      ocrAbortRef.current?.abort();
    };
  }, []);

  const safeIndex = Math.min(activeIndex, Math.max(0, rows.length - 1));
  const currentRow = rows[safeIndex] ?? rows[0]!;
  const isSample = imageUri.startsWith('sample:');

  const updateRow = (index: number, patch: Partial<EditableMedicineRow>) => {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
    setTouched(true);
    setValidationError(null);
  };

  const handlePickPhoto = async (camera: boolean) => {
    setOcrMessage(null);
    setOcrStatus('idle');
    try {
      const picked = await pickDocumentImage(camera);
      if (!picked) return;
      setImageUri(picked.uri);
      setStep('capturar');
      setRows([createEmptyMedicine()]);
      setActiveIndex(0);
      setValidationError(null);
      setTouched(true);
    } catch (err) {
      setOcrStatus('error');
      setOcrMessage(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos obtener la foto. Puedes reintentar o ingresar la receta manualmente.',
      );
    }
  };

  const handleRunOcr = async () => {
    if (!imageUri || ocrStatus === 'reading') return;
    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;

    setOcrStatus('reading');
    setOcrMessage(null);
    setValidationError(null);

    try {
      const ocrDoc = await recognizeBudget(imageUri, controller.signal);
      if (controller.signal.aborted) return;

      const proposal = proposePrescription(ocrDoc.text);
      if (proposal.length === 0) {
        setOcrStatus('empty');
        setOcrMessage(
          'No se reconocieron pautas completas. Puedes añadirlas manualmente mirando el original.',
        );
        return;
      }

      setRows(
        proposal.map((item) => {
          const strengthMatch = item.name.match(
            /\b(\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ml)\b|\d+(?:[.,]\d+)?\s*%)/i,
          );
          const strength = strengthMatch ? strengthMatch[1]! : '';
          const cleanName = strength
            ? item.name.replace(strength, '').replace(/\s+/g, ' ').trim()
            : item.name;
          return {
            key: createRecordId('med'),
            name: cleanName || item.name,
            strength,
            quantity: item.dose,
            intervalHours: item.everyHours,
            days: item.days,
            instruction: item.sourceInstructions,
          };
        }),
      );
      setActiveIndex(0);
      setTouched(true);
      setOcrStatus('done');
      setOcrMessage(
        `Propuesta lista con ${proposal.length} ${
          proposal.length === 1 ? 'medicamento' : 'medicamentos'
        }. Revisa cada campo literal antes de confirmar.`,
      );
      setStep('revisar');
    } catch (err) {
      if (controller.signal.aborted) {
        setOcrStatus('idle');
        setOcrMessage('Lectura cancelada. Puedes reintentar o continuar manualmente.');
        return;
      }
      setOcrStatus('error');
      setOcrMessage(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'El lector local no respondió. Puedes continuar ingresando la receta manualmente.',
      );
    }
  };

  const handleCancelOcr = () => {
    ocrAbortRef.current?.abort();
    setOcrStatus('idle');
    setOcrMessage('Lectura cancelada. Puedes reintentar o continuar manualmente.');
  };

  const handleAddRow = () => {
    const err = validateMedicineRow(currentRow);
    if (err) {
      setValidationError(err);
      return;
    }
    const nextRows = [...rows, createEmptyMedicine()];
    setRows(nextRows);
    setActiveIndex(nextRows.length - 1);
    setTouched(true);
    setValidationError(null);
  };

  const handleRemoveRow = () => {
    if (rows.length <= 1) return;
    const nextRows = rows.filter((_, index) => index !== safeIndex);
    setRows(nextRows);
    setActiveIndex(Math.min(safeIndex, nextRows.length - 1));
    setTouched(true);
    setValidationError(null);
  };

  const handlePrevReview = () => {
    if (safeIndex === 0) {
      setValidationError(null);
      setStep('capturar');
      return;
    }
    const err = validateMedicineRow(currentRow);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    setActiveIndex(safeIndex - 1);
  };

  const handleNextReview = () => {
    const err = validateMedicineRow(currentRow);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    if (safeIndex < rows.length - 1) {
      setActiveIndex(safeIndex + 1);
      return;
    }
    for (let i = 0; i < rows.length; i += 1) {
      const rowErr = validateMedicineRow(rows[i]!);
      if (rowErr) {
        setActiveIndex(i);
        setValidationError(`Medicamento ${i + 1} de ${rows.length}: ${rowErr}`);
        return;
      }
    }
    setStep('preparar');
  };

  const handleConfirmAndSave = async () => {
    if (!activePatient || busyRef.current) return;

    for (let i = 0; i < rows.length; i += 1) {
      const err = validateMedicineRow(rows[i]!);
      if (err) {
        setActiveIndex(i);
        setStep('revisar');
        setValidationError(`Medicamento ${i + 1} de ${rows.length}: ${err}`);
        return;
      }
    }

    busyRef.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      const prescriptionId = createRecordId('rx');
      const localImageRef = imageUri
        ? await persistDocumentOriginal(
            storageScope,
            'prescription',
            prescriptionId,
            imageUri,
          )
        : '';

      const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
        ? new Date(`${dateInput}T12:00:00`).toISOString()
        : new Date().toISOString();

      const medicines: Medicine[] = rows.map((row) => ({
        id: createRecordId('med'),
        name: row.name.trim(),
        ...(row.strength.trim() ? { strength: row.strength.trim() } : {}),
        ...(row.quantity.trim() ? { quantity: row.quantity.trim() } : {}),
        ...(row.intervalHours.trim() ? { intervalHours: row.intervalHours.trim() } : {}),
        ...(row.days.trim() ? { days: row.days.trim() } : {}),
        instruction: row.instruction.trim(),
      }));

      const newPrescription: DesignPrescription = {
        id: prescriptionId,
        origin: imageUri ? 'scan' : 'manual',
        title: title.trim() || 'Receta dental',
        date: isoDate,
        image: localImageRef,
        medicines,
      };

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          prescriptions: [newPrescription, ...patient.prescriptions],
        })),
      );

      clearCaptureHandoff(token);
      setDirty(false);
      router.replace(`/receta/${prescriptionId}` as never);
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar la receta. Tu borrador sigue disponible para reintentar.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const handleCloseCapture = () => {
    clearCaptureHandoff(token);
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(app)/(tabs)/documentos');
  };

  const footer =
    step === 'capturar' ? (
      <View style={styles.footerStack}>
        {imageUri && !isSample ? (
          ocrStatus === 'reading' ? (
            <Button
              testID="rx-ocr-cancel"
              variant="secondary"
              label="Cancelar lectura"
              onPress={handleCancelOcr}
            />
          ) : (
            <Button
              testID="rx-ocr-run"
              variant="primary"
              icon="search"
              label="Leer con OCR"
              onPress={() => {
                void handleRunOcr();
              }}
            />
          )
        ) : null}

        <Button
          testID="rx-step0-continue"
          variant={imageUri && !isSample ? 'secondary' : 'primary'}
          disabled={ocrStatus === 'reading'}
          label={
            isSample
              ? 'Revisar lectura de ejemplo'
              : 'Añadir datos manualmente'
          }
          onPress={() => {
            setValidationError(null);
            setStep('revisar');
            setTouched(true);
          }}
        />
      </View>
    ) : step === 'revisar' ? (
      <View style={styles.footerRow}>
        <Button
          testID="rx-step1-prev"
          variant="secondary"
          label="Anterior"
          onPress={handlePrevReview}
          style={styles.flexOne}
        />
        <Button
          testID="rx-step1-next"
          variant="primary"
          label={safeIndex === rows.length - 1 ? 'Revisar datos' : 'Siguiente'}
          onPress={handleNextReview}
          style={styles.flexOne}
        />
      </View>
    ) : (
      <Button
        testID="rx-confirm-save"
        variant="primary"
        label="Confirmar datos y guardar"
        loading={saving}
        disabled={saving}
        onPress={() => {
          void handleConfirmAndSave();
        }}
      />
    );

  return (
    <CaptureLayout
      testID="prescription-capture-screen"
      title="Digitalizar receta"
      stepIndex={STEP_INDEX[step]}
      scrollResetKey={`${step}-${safeIndex}`}
      imageUri={imageUri}
      originalLabel="Original de la receta"
      dirty={isDirty}
      onCancel={handleCloseCapture}
      footer={footer}
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar la receta"
          body={saveError}
        />
      ) : null}

      {step === 'capturar' ? (
        <>
          <Text variant="title" tone="default">
            Prepara tu receta
          </Text>

          <Section inset>
            <ListRow
              title="Datos de la receta"
              subtitle={`${title.trim() || 'Receta dental'} · ${dateInput}`}
              trailing="value"
              value={showMeta ? 'Ocultar' : 'Editar'}
              onPress={() => setShowMeta((prev) => !prev)}
            />
          </Section>

          {showMeta ? (
            <View style={styles.fieldGroup}>
              <TextField
                label="Título"
                value={title}
                placeholder="Receta dental"
                onChangeText={(next) => {
                  setTitle(next);
                  setTouched(true);
                }}
              />
              <TemporalField
                mode="date"
                label="Fecha de emisión"
                value={dateInput}
                onChange={(next) => {
                  setDateInput(next);
                  setTouched(true);
                }}
              />
            </View>
          ) : null}

          {ocrStatus === 'reading' ? (
            <StateView kind="loading" inline title="Leyendo texto de la receta…" />
          ) : null}

          {ocrMessage ? (
            <StateView
              kind={ocrStatus === 'error' ? 'error' : 'empty'}
              inline
              icon={ocrStatus === 'error' ? 'warning-triangle' : 'info'}
              title={
                ocrStatus === 'error'
                  ? 'Lectura local no disponible'
                  : ocrStatus === 'empty'
                    ? 'Sin medicamentos detectados'
                    : 'Propuesta lista para revisar'
              }
              body={ocrMessage}
              {...(ocrStatus === 'error'
                ? {
                    action: {
                      label: 'Reintentar lectura',
                      onPress: () => {
                        void handleRunOcr();
                      },
                    },
                    secondaryAction: {
                      label: 'Continuar manualmente',
                      onPress: () => setStep('revisar'),
                    },
                  }
                : {})}
            />
          ) : null}

          {imageUri ? (
            <Button
              variant="ghost"
              icon="image"
              label="Elegir otra imagen"
              disabled={ocrStatus === 'reading'}
              onPress={() => {
                void handlePickPhoto(false);
              }}
            />
          ) : (
            <View style={styles.footerRow}>
              <Button
                variant="secondary"
                icon="camera"
                label="Tomar foto"
                onPress={() => {
                  void handlePickPhoto(true);
                }}
                style={styles.flexOne}
              />
              <Button
                variant="secondary"
                icon="image"
                label="Elegir imagen"
                onPress={() => {
                  void handlePickPhoto(false);
                }}
                style={styles.flexOne}
              />
            </View>
          )}

          {imageUri && !isSample ? (
            <Text variant="footnote" tone="muted">
              {localOcrAvailable()
                ? 'El OCR local solo propone borradores; nunca inventa dosis ni guarda sin tu revisión.'
                : 'Si el lector local no está disponible, continúa al siguiente paso para transcribir la receta.'}
            </Text>
          ) : null}
        </>
      ) : null}

      {step === 'revisar' ? (
        <>
          <View style={styles.reviewHeaderRow}>
            <Text variant="headline" tone="default" numeric style={styles.flexOne}>
              {`Medicamento ${safeIndex + 1} de ${rows.length}`}
            </Text>
            <View style={styles.rowIconActions}>
              <Pressable
                testID="rx-row-remove"
                accessibilityRole="button"
                accessibilityLabel="Quitar medicamento actual"
                disabled={rows.length <= 1}
                onPress={handleRemoveRow}
                style={({ pressed }) => [
                  styles.iconActionBtn,
                  rows.length <= 1 && styles.disabledBtn,
                  pressed && rows.length > 1 && styles.pressedBg,
                ]}
              >
                <Icon name="minus" size={size.iconSmall} tone="default" />
              </Pressable>
              <Pressable
                testID="rx-row-add"
                accessibilityRole="button"
                accessibilityLabel="Añadir otro medicamento"
                onPress={handleAddRow}
                style={({ pressed }) => [
                  styles.iconActionBtn,
                  pressed && styles.pressedBg,
                ]}
              >
                <Icon name="plus" size={size.iconSmall} tone="brand" />
              </Pressable>
            </View>
          </View>

          <TextField
            testID="rx-med-name"
            label="Nombre del medicamento"
            value={currentRow.name}
            placeholder="Ej.: Amoxicilina (concentración abajo)"
            onChangeText={(next) => updateRow(safeIndex, { name: next })}
          />

          <View style={styles.twoCol}>
            <TextField
              testID="rx-med-strength"
              labelLayout={rowLabels1[0]}
              label="Concentración"
              value={currentRow.strength}
              placeholder="Ej.: 875 mg"
              onChangeText={(next) => updateRow(safeIndex, { strength: next })}
              style={styles.flexOne}
            />
            <TextField
              testID="rx-med-quantity"
              labelLayout={rowLabels1[1]}
              label="Por toma"
              value={currentRow.quantity}
              placeholder="Ej.: 1 comprimido"
              onChangeText={(next) => updateRow(safeIndex, { quantity: next })}
              style={styles.flexOne}
            />
          </View>

          <View style={styles.twoCol}>
            <TextField
              testID="rx-med-interval"
              labelLayout={rowLabels2[0]}
              label="Cada (horas)"
              value={currentRow.intervalHours}
              keyboard="number-pad"
              placeholder="Según receta"
              onChangeText={(next) =>
                updateRow(safeIndex, { intervalHours: next.replace(/\D/g, '') })
              }
              style={styles.flexOne}
            />
            <TextField
              testID="rx-med-days"
              labelLayout={rowLabels2[1]}
              label="Durante (días)"
              value={currentRow.days}
              keyboard="number-pad"
              placeholder="Según receta"
              onChangeText={(next) =>
                updateRow(safeIndex, { days: next.replace(/\D/g, '') })
              }
              style={styles.flexOne}
            />
          </View>

          <TextField
            testID="rx-med-instruction"
            label="Indicación literal de la receta"
            optional
            multiline
            value={currentRow.instruction}
            placeholder="Texto literal tal como fue indicado por tu profesional"
            onChangeText={(next) => updateRow(safeIndex, { instruction: next })}
          />

          <View style={styles.helperRow}>
            <Text variant="footnote" tone="secondary" style={styles.flexOne}>
              Datos según tu receta
            </Text>
            <InfoTip
              title="Datos según tu receta"
              body="Copia la pauta del original. La aplicación no completa ni recomienda una dosis."
              accessibilityLabel="Información sobre datos de la receta"
            />
          </View>

          {validationError ? (
            <StateView
              kind="error"
              inline
              title="Revisa este medicamento"
              body={validationError}
            />
          ) : null}
        </>
      ) : null}

      {step === 'preparar' ? (
        <>
          <Text variant="title" tone="default">
            Datos que vas a guardar
          </Text>

          <Section inset>
            {rows.map((row, idx) => (
              <ListRow
                key={row.key}
                title={row.name.trim()}
                subtitle={summarizeMedicineLiteral(row)}
                leading={<Icon name="pill" size={size.iconSmall} tone="brand" />}
                trailing="chevron"
                divider={idx < rows.length - 1}
                onPress={() => {
                  setActiveIndex(idx);
                  setStep('revisar');
                }}
              />
            ))}
          </Section>

          <StateView
            kind="empty"
            inline
            icon="shield"
            title="Horarios separados de la receta"
            body="Confirmar y guardar registra únicamente los datos revisados de tu receta. Al guardarla podrás configurar los horarios de cada medicamento. La foto original queda solo en este dispositivo."
          />

          <Button
            variant="ghost"
            label="Volver a editar"
            disabled={saving}
            onPress={() => setStep('revisar')}
          />
        </>
      ) : null}
    </CaptureLayout>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    gap: space[3],
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  rowIconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  iconActionBtn: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.35,
  },
  pressedBg: {
    backgroundColor: color.sunken,
  },
  twoCol: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  helperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  footerStack: {
    gap: space[2],
  },
  footerRow: {
    flexDirection: 'row',
    gap: space[2],
  },
});
