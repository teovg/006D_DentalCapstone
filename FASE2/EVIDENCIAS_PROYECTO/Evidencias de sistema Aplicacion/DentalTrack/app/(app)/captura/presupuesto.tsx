import { usePairedFieldLabels } from '@/ui/kit/TextField';
import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  clp,
  codesFor,
  toothIdsFromCodes,
  updatePatient,
  type DesignBudget,
  type Procedure,
} from '@/design/mobile/model';
import {
  findPermanentToothByFdi,
  findPermanentToothByUniversal,
} from '@/domain/teeth/catalog';
import { localOcrAvailable, recognizeBudget } from '@/features/documents/budgetOcr';
import { proposeBudget } from '@/features/documents/budgetProposal';
import { CaptureLayout } from '@/features/documents/CaptureLayout';
import {
  clearCaptureHandoff,
  getCaptureHandoff,
  parseClpDigits,
  persistDocumentOriginal,
} from '@/features/documents/documentHelpers';
import { pickDocumentImage } from '@/features/documents/pickDocumentImage';
import type { DentalNumberingSystem } from '@/features/documents/types';
import { createRecordId, readSingleParam } from '@/features/followup/followupHelpers';
import {
  Button,
  Icon,
  InfoTip,
  ListRow,
  Section,
  Segmented,
  StateView,
  Text,
  TextField,
  type SegmentedOption,
} from '@/ui/kit';
import { color, font, radius, size, space } from '@/ui/tokens';

type CaptureStep = 'capturar' | 'revisar' | 'preparar';

interface EditableBudgetRow {
  readonly key: string;
  readonly description: string;
  readonly toothCode: string;
  readonly amount: string;
  readonly generalConfirmed: boolean;
  readonly fromOcr: boolean;
}

const NUMBERING_OPTIONS: readonly SegmentedOption<DentalNumberingSystem>[] = [
  { value: 'fdi', label: 'FDI' },
  { value: 'universal', label: 'Universal' },
  { value: 'unknown', label: 'No sé' },
];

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

function createEmptyRow(): EditableBudgetRow {
  return {
    key: createRecordId('brow'),
    description: '',
    toothCode: '',
    amount: '',
    generalConfirmed: false,
    fromOcr: false,
  };
}

function createSampleRows(): EditableBudgetRow[] {
  return [
    {
      key: createRecordId('brow'),
      description: 'Restauración de resina',
      toothCode: '16',
      amount: '58000',
      generalConfirmed: false,
      fromOcr: false,
    },
    {
      key: createRecordId('brow'),
      description: 'Aplicación de flúor barniz',
      toothCode: '',
      amount: '30000',
      generalConfirmed: true,
      fromOcr: false,
    },
  ];
}

function parseToothCodes(
  raw: string,
  numbering: DentalNumberingSystem,
): {
  readonly ids: string[];
  readonly invalidToken: string | null;
  readonly needsNumbering: boolean;
} {
  const tokens = raw
    .split(/[,\s]+/)
    .map((item) => item.trim().replace(/^#/, ''))
    .filter(Boolean);
  if (tokens.length === 0) {
    return { ids: [], invalidToken: null, needsNumbering: false };
  }
  if (numbering === 'unknown') {
    return { ids: [], invalidToken: null, needsNumbering: true };
  }
  const ids: string[] = [];
  for (const token of tokens) {
    const found =
      numbering === 'fdi'
        ? findPermanentToothByFdi(token)
        : findPermanentToothByUniversal(token);
    if (!found) {
      return { ids: [], invalidToken: token, needsNumbering: false };
    }
    if (!ids.includes(found.id)) {
      ids.push(found.id);
    }
  }
  return { ids, invalidToken: null, needsNumbering: false };
}

function validateBudgetRow(
  row: EditableBudgetRow,
  numbering: DentalNumberingSystem,
): string | null {
  const description = row.description.trim();
  const amount = parseClpDigits(row.amount);

  if (!description) {
    return 'Indica el nombre de la prestación.';
  }
  if (amount === null || amount <= 0) {
    return 'Indica un importe válido en pesos chilenos.';
  }
  const parsed = parseToothCodes(row.toothCode, numbering);
  if (parsed.needsNumbering) {
    return 'Confirma si el documento usa numeración FDI o Universal para identificar esta pieza.';
  }
  if (parsed.invalidToken) {
    return `El código «${parsed.invalidToken}» no corresponde a una pieza permanente en ${
      numbering === 'fdi' ? 'FDI (11–48)' : 'Universal (1–32)'
    }.`;
  }
  if (parsed.ids.length === 0 && !row.generalConfirmed) {
    return 'Sin piezas: confirma que la prestación corresponde a toda la dentición o ingresa una pieza.';
  }
  return null;
}

export default function BudgetCaptureScreen() {
  const rowLabels1 = usePairedFieldLabels();
  const params = useLocalSearchParams<{
    token?: string | string[];
    paso?: string | string[];
    uri?: string | string[];
  }>();

  const token = readSingleParam(params.token);
  const initialStep = parseStep(readSingleParam(params.paso));
  const uriParam = readSingleParam(params.uri);

  const { activePatient, workspace, storageScope, commitWorkspace, setDirty } =
    useAppSession();
  const appNumbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const initialHandoff = useMemo(() => getCaptureHandoff(token), [token]);
  const initialUri = initialHandoff?.uri ?? uriParam ?? '';
  const initialIsSample = initialUri.startsWith('sample:');

  const [step, setStep] = useState<CaptureStep>(initialStep);
  const [imageUri, setImageUri] = useState<string>(initialUri);
  const [docNumbering, setDocNumbering] = useState<DentalNumberingSystem>(
    initialIsSample ? 'fdi' : appNumbering,
  );
  const [title, setTitle] = useState('Plan de tratamiento');
  const [clinic, setClinic] = useState(initialIsSample ? 'Clínica de ejemplo' : '');
  const [showOptionalClinic, setShowOptionalClinic] = useState(initialIsSample);
  const [declaredTotalRaw, setDeclaredTotalRaw] = useState('');
  const [showDeclaredTotal, setShowDeclaredTotal] = useState(false);

  const [rows, setRows] = useState<EditableBudgetRow[]>(() =>
    initialIsSample ? createSampleRows() : [createEmptyRow()],
  );
  const [activeRowIndex, setActiveRowIndex] = useState(0);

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

  const safeRowIndex = Math.min(activeRowIndex, Math.max(0, rows.length - 1));
  const currentRow = rows[safeRowIndex] ?? rows[0]!;
  const isSample = imageUri.startsWith('sample:');

  const updateRow = (index: number, patch: Partial<EditableBudgetRow>) => {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
    setTouched(true);
    setValidationError(null);
  };

  const handleNumberingChange = (next: DentalNumberingSystem) => {
    if (
      (docNumbering === 'fdi' || docNumbering === 'universal') &&
      (next === 'fdi' || next === 'universal') &&
      docNumbering !== next
    ) {
      setRows((prev) =>
        prev.map((row) => {
          const parsed = parseToothCodes(row.toothCode, docNumbering);
          if (parsed.ids.length === 0) return row;
          return { ...row, toothCode: codesFor(parsed.ids, next) };
        }),
      );
    }
    setDocNumbering(next);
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
      setRows([createEmptyRow()]);
      setActiveRowIndex(0);
      setClinic('');
      setValidationError(null);
      setTouched(true);
    } catch (err) {
      setOcrStatus('error');
      setOcrMessage(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos obtener la foto. Puedes intentarlo otra vez o continuar manualmente.',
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

      const proposal = proposeBudget(ocrDoc);
      if (proposal.clinic && !clinic.trim()) {
        setClinic(proposal.clinic);
        setShowOptionalClinic(true);
      }

      if (proposal.rows.length === 0) {
        setOcrStatus('empty');
        setOcrMessage(
          'No se reconocieron prestaciones. Puedes añadirlas manualmente mirando el original.',
        );
        return;
      }

      setRows(
        proposal.rows.map((item) => ({
          key: createRecordId('brow'),
          description: item.description,
          toothCode: item.toothCode,
          amount: item.amount,
          generalConfirmed: false,
          fromOcr: true,
        })),
      );
      setActiveRowIndex(0);
      setTouched(true);
      setOcrStatus('done');
      setOcrMessage(
        `Propuesta lista con ${proposal.rows.length} ${
          proposal.rows.length === 1 ? 'prestación' : 'prestaciones'
        }. Revisa cada fila antes de confirmar.`,
      );
      setStep('revisar');
    } catch (err) {
      if (controller.signal.aborted) {
        setOcrStatus('idle');
        setOcrMessage(
          'Lectura cancelada. Puedes reintentar o añadir los datos manualmente.',
        );
        return;
      }
      setOcrStatus('error');
      setOcrMessage(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'El lector local no respondió. Puedes continuar ingresando las prestaciones manualmente.',
      );
    }
  };

  const handleCancelOcr = () => {
    ocrAbortRef.current?.abort();
    setOcrStatus('idle');
    setOcrMessage('Lectura cancelada. Puedes reintentar o continuar manualmente.');
  };

  const handleAddRow = () => {
    const err = validateBudgetRow(currentRow, docNumbering);
    if (err) {
      setValidationError(err);
      return;
    }
    const nextRows = [...rows, createEmptyRow()];
    setRows(nextRows);
    setActiveRowIndex(nextRows.length - 1);
    setTouched(true);
    setValidationError(null);
  };

  const handleRemoveCurrentRow = () => {
    if (rows.length <= 1) return;
    const nextRows = rows.filter((_, index) => index !== safeRowIndex);
    setRows(nextRows);
    setActiveRowIndex(Math.min(safeRowIndex, nextRows.length - 1));
    setTouched(true);
    setValidationError(null);
  };

  const handlePrevReview = () => {
    if (safeRowIndex === 0) {
      setValidationError(null);
      setStep('capturar');
      return;
    }
    const err = validateBudgetRow(currentRow, docNumbering);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    setActiveRowIndex(safeRowIndex - 1);
  };

  const handleNextReview = () => {
    const err = validateBudgetRow(currentRow, docNumbering);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    if (safeRowIndex < rows.length - 1) {
      setActiveRowIndex(safeRowIndex + 1);
      return;
    }
    for (let i = 0; i < rows.length; i += 1) {
      const rowErr = validateBudgetRow(rows[i]!, docNumbering);
      if (rowErr) {
        setActiveRowIndex(i);
        setValidationError(`Prestación ${i + 1} de ${rows.length}: ${rowErr}`);
        return;
      }
    }
    setStep('preparar');
  };

  const rowsSum = useMemo(
    () => rows.reduce((sum, row) => sum + (parseClpDigits(row.amount) ?? 0), 0),
    [rows],
  );
  const declaredTotal = parseClpDigits(declaredTotalRaw);
  const totalDifference = declaredTotal !== null ? declaredTotal - rowsSum : 0;

  const handleConfirmAndSave = async () => {
    if (!activePatient || busyRef.current) return;

    for (let i = 0; i < rows.length; i += 1) {
      const err = validateBudgetRow(rows[i]!, docNumbering);
      if (err) {
        setActiveRowIndex(i);
        setStep('revisar');
        setValidationError(`Prestación ${i + 1} de ${rows.length}: ${err}`);
        return;
      }
    }

    busyRef.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      const budgetId = createRecordId('bud');
      const localImageRef = imageUri
        ? await persistDocumentOriginal(storageScope, 'budget', budgetId, imageUri)
        : '';

      const procedures: Procedure[] = rows.map((row) => {
        const parsed = parseToothCodes(row.toothCode, docNumbering);
        const amount = parseClpDigits(row.amount) ?? 0;
        const toothIds =
          parsed.ids.length > 0
            ? parsed.ids
            : docNumbering === 'fdi' || docNumbering === 'universal'
              ? toothIdsFromCodes(row.toothCode, docNumbering)
              : [];
        return {
          id: createRecordId('proc'),
          title: row.description.trim(),
          toothIds,
          amount,
          general: toothIds.length === 0,
          done: false,
        };
      });

      const newBudget: DesignBudget = {
        id: budgetId,
        title: title.trim() || 'Plan de tratamiento',
        clinic: clinic.trim(),
        image: localImageRef,
        rows: procedures,
        payments: [],
      };

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          budgets: [newBudget, ...patient.budgets],
        })),
      );

      clearCaptureHandoff(token);
      setDirty(false);
      router.replace(`/presupuesto/${budgetId}` as never);
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el presupuesto. Tu borrador y las filas revisadas siguen aquí.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const currentParsedCodes = parseToothCodes(currentRow.toothCode, docNumbering);
  const currentHasCodeText = currentRow.toothCode.trim().length > 0;
  const currentCodeError = currentParsedCodes.needsNumbering
    ? 'Selecciona FDI o Universal arriba para validar las piezas.'
    : currentParsedCodes.invalidToken
      ? `No existe la pieza «${currentParsedCodes.invalidToken}» en ${
          docNumbering === 'fdi' ? 'FDI' : 'Universal'
        }.`
      : undefined;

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
              testID="budget-ocr-cancel"
              variant="secondary"
              label="Cancelar lectura"
              onPress={handleCancelOcr}
            />
          ) : (
            <Button
              testID="budget-ocr-run"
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
          testID="budget-step0-continue"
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
          testID="budget-step1-prev"
          variant="secondary"
          label="Anterior"
          onPress={handlePrevReview}
          style={styles.flexOne}
        />
        <Button
          testID="budget-step1-next"
          variant="primary"
          label={safeRowIndex === rows.length - 1 ? 'Revisar datos' : 'Siguiente'}
          onPress={handleNextReview}
          style={styles.flexOne}
        />
      </View>
    ) : (
      <Button
        testID="budget-confirm-save"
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
      testID="budget-capture-screen"
      title="Digitalizar presupuesto"
      stepIndex={STEP_INDEX[step]}
      scrollResetKey={`${step}-${safeRowIndex}`}
      imageUri={imageUri}
      originalLabel="Original del presupuesto"
      dirty={isDirty}
      onCancel={handleCloseCapture}
      footer={footer}
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar el presupuesto"
          body={saveError}
        />
      ) : null}

      {step === 'capturar' ? (
        <>
          <Text variant="title" tone="default">
            Prepara tu presupuesto
          </Text>

          <View style={styles.fieldGroup}>
            <View style={styles.labelWithTip}>
              <Text variant="label" tone="default">
                Numeración que usa el documento
              </Text>
              <InfoTip
                title="Numeración del presupuesto"
                body={`Esta elección aplica solo a cómo está escrito este documento y es independiente de tu preferencia visual (${
                  appNumbering === 'fdi' ? 'FDI' : 'Universal'
                }).`}
                accessibilityLabel="Información sobre numeración del documento"
              />
            </View>
            <Segmented
              testID="budget-doc-numbering"
              options={NUMBERING_OPTIONS}
              value={docNumbering}
              onChange={handleNumberingChange}
              role="choice"
              accessibilityLabel="Sistema de numeración usado en este presupuesto"
            />
          </View>

          <Section inset>
            <ListRow
              title="Añadir clínica y título"
              subtitle={clinic.trim() || 'Opcional'}
              trailing="value"
              value={showOptionalClinic ? 'Ocultar' : 'Mostrar'}
              onPress={() => setShowOptionalClinic((prev) => !prev)}
            />
          </Section>

          {showOptionalClinic ? (
            <View style={styles.fieldGroup}>
              <TextField
                label="Clínica"
                optional
                value={clinic}
                placeholder="Ej. Clínica Norte"
                onChangeText={(next) => {
                  setClinic(next);
                  setTouched(true);
                }}
              />
              <TextField
                label="Título del documento"
                value={title}
                placeholder="Plan de tratamiento"
                onChangeText={(next) => {
                  setTitle(next);
                  setTouched(true);
                }}
              />
            </View>
          ) : null}

          {ocrStatus === 'reading' ? (
            <StateView kind="loading" inline title="Leyendo texto del presupuesto…" />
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
                    ? 'Sin prestaciones detectadas'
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
                ? 'El OCR local solo propone filas revisables; nunca guarda automáticamente.'
                : 'Si el lector local no está activo, puedes ingresar las prestaciones manualmente en el siguiente paso.'}
            </Text>
          ) : null}
        </>
      ) : null}

      {step === 'revisar' ? (
        <>
          <View style={styles.reviewHeaderRow}>
            <Text variant="headline" tone="default" numeric style={styles.flexOne}>
              {`Prestación ${safeRowIndex + 1} de ${rows.length}`}
            </Text>
            <View style={styles.rowIconActions}>
              <Pressable
                testID="budget-row-remove"
                accessibilityRole="button"
                accessibilityLabel="Quitar fila actual"
                disabled={rows.length <= 1}
                onPress={handleRemoveCurrentRow}
                style={({ pressed }) => [
                  styles.iconActionBtn,
                  rows.length <= 1 && styles.disabledBtn,
                  pressed && rows.length > 1 && styles.pressedBg,
                ]}
              >
                <Icon name="minus" size={size.iconSmall} tone="default" />
              </Pressable>
              <Pressable
                testID="budget-row-add"
                accessibilityRole="button"
                accessibilityLabel="Añadir otra fila"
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

          <Segmented
            options={NUMBERING_OPTIONS}
            value={docNumbering}
            onChange={handleNumberingChange}
            role="choice"
            accessibilityLabel="Numeración del presupuesto"
          />

          <TextField
            testID="budget-row-description"
            label="Prestación"
            value={currentRow.description}
            placeholder="Ej.: Restauración de resina o endodoncia"
            onChangeText={(next) => updateRow(safeRowIndex, { description: next })}
          />

          {currentRow.description.trim() ? (
            <Button
              variant="ghost"
              icon="info"
              label="Qué significa esta prestación"
              onPress={() =>
                router.push({
                  pathname: '/(app)/captura/que-significa',
                  params: {
                    termino: currentRow.description.trim(),
                    origen: 'revisión de presupuesto',
                  },
                })
              }
            />
          ) : null}

          <View style={styles.twoCol}>
            <TextField
              testID="budget-row-tooth"
              labelLayout={rowLabels1[0]}
              label={`Piezas (${docNumbering === 'universal' ? 'Universal' : 'FDI'})`}
              optional
              value={currentRow.toothCode}
              placeholder={docNumbering === 'universal' ? 'Ej.: 3, 14' : 'Ej.: 16, 26'}
              {...(currentCodeError ? { error: currentCodeError } : {})}
              onChangeText={(next) =>
                updateRow(safeRowIndex, {
                  toothCode: next.replace(/[^0-9,\s]/g, ''),
                  generalConfirmed: false,
                })
              }
              style={styles.flexOne}
            />
            <TextField
              testID="budget-row-amount"
              labelLayout={rowLabels1[1]}
              label="Importe (CLP)"
              value={currentRow.amount}
              keyboard="number-pad"
              placeholder="Ej.: 58000"
              {...(parseClpDigits(currentRow.amount)
                ? { hint: clp(parseClpDigits(currentRow.amount)!) }
                : {})}
              onChangeText={(next) =>
                updateRow(safeRowIndex, { amount: next.replace(/\D/g, '') })
              }
              style={styles.flexOne}
            />
          </View>

          {!currentHasCodeText ? (
            <View style={styles.generalBox}>
              <Text variant="footnote" tone="secondary">
                Sin piezas: confirma si corresponde a toda la dentición.
              </Text>
              <ListRow
                testID="budget-row-general-switch"
                title="Corresponde a toda la dentición"
                trailing="switch"
                switchValue={currentRow.generalConfirmed}
                onSwitchChange={(checked) =>
                  updateRow(safeRowIndex, { generalConfirmed: checked })
                }
                style={styles.generalSwitchRow}
              />
            </View>
          ) : (
            <Text variant="footnote" tone="muted">
              Deja las piezas vacías si corresponde a toda la dentición.
            </Text>
          )}

          <Section inset>
            <ListRow
              title="Total declarado en el documento"
              subtitle={
                declaredTotal !== null
                  ? clp(declaredTotal)
                  : `Opcional · suma actual ${clp(rowsSum)}`
              }
              trailing="value"
              value={showDeclaredTotal ? 'Ocultar' : 'Mostrar'}
              onPress={() => setShowDeclaredTotal((prev) => !prev)}
            />
          </Section>

          {showDeclaredTotal ? (
            <TextField
              label="Total del documento (CLP)"
              optional
              value={declaredTotalRaw}
              keyboard="number-pad"
              placeholder="Ej.: 180000"
              hint={`Suma actual de tus filas: ${clp(rowsSum)}`}
              onChangeText={(next) => {
                setDeclaredTotalRaw(next.replace(/\D/g, ''));
                setTouched(true);
              }}
            />
          ) : null}

          {validationError ? (
            <StateView
              kind="error"
              inline
              title="Revisa esta prestación"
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

          <View style={styles.summaryHeader}>
            {clinic.trim() ? (
              <Text variant="footnote" tone="secondary">
                {clinic.trim()}
              </Text>
            ) : null}
            <Text variant="title" tone="default" numeric style={styles.semiboldText}>
              {`Total ${clp(rowsSum)}`}
            </Text>
            {declaredTotal !== null && totalDifference !== 0 ? (
              <Text variant="footnote" tone="danger" numeric>
                {`Diferencia con el total declarado (${clp(declaredTotal)}): ${clp(Math.abs(totalDifference))}`}
              </Text>
            ) : null}
          </View>

          <Section inset>
            {rows.map((row, idx) => {
              const parsed = parseToothCodes(row.toothCode, docNumbering);
              const toothText =
                parsed.ids.length > 0
                  ? `Pieza ${codesFor(parsed.ids, appNumbering)}`
                  : 'Toda la dentición';
              const rowAmount = parseClpDigits(row.amount) ?? 0;
              return (
                <ListRow
                  key={row.key}
                  title={row.description.trim()}
                  subtitle={`${toothText} · ${clp(rowAmount)}`}
                  trailing="chevron"
                  divider={idx < rows.length - 1}
                  onPress={() => {
                    setActiveRowIndex(idx);
                    setStep('revisar');
                  }}
                />
              );
            })}
          </Section>

          <StateView
            kind="empty"
            inline
            icon="shield"
            title="Confirmación humana"
            body="Confirmar el presupuesto no cambia el estado clínico de tus piezas. La foto original queda solo en este dispositivo."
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
    gap: space[2],
  },
  labelWithTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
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
  generalBox: {
    gap: space[2],
    padding: space[3],
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.sunken,
  },
  generalSwitchRow: {
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  summaryHeader: {
    gap: space[1],
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  footerStack: {
    gap: space[2],
  },
  footerRow: {
    flexDirection: 'row',
    gap: space[2],
  },
});
