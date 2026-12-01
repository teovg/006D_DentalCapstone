import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { codesFor, updatePatient, type DesignAppointment } from '@/design/mobile/model';
import { permanentTeeth } from '@/domain/teeth/catalog';
import {
  createRecordId,
  defaultAppointmentInput,
  formatDateTimeSpanish,
  localDateTimeInputToIso,
  parseCsvIds,
  readSingleParam,
  toLocalDateTimeInput,
} from '@/features/followup/followupHelpers';
import { ToothPicker } from '@/features/followup/ToothPicker';
import { safeBack } from '@/features/shell/navigation';
import { OptionSelect, type OptionSelectItem } from '@/features/shell/OptionSelect';
import {
  Button,
  Chip,
  ListRow,
  Section,
  SheetScaffold,
  StateView,
  TemporalField,
  Text,
  TextField,
} from '@/ui/kit';
import { color, space } from '@/ui/tokens';

export default function EditAppointmentScreen() {
  const params = useLocalSearchParams<{
    id?: string | string[];
    fecha?: string | string[];
    tratamientoId?: string | string[];
    piezas?: string | string[];
  }>();

  const editId = readSingleParam(params.id);
  const initialDateParam = readSingleParam(params.fecha);
  const initialTreatmentParam = readSingleParam(params.tratamientoId);
  const initialTeethParam = parseCsvIds(params.piezas);

  const { activePatient, workspace, commitWorkspace, setDirty } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const existing = useMemo(
    () => (editId ? activePatient?.appointments.find((item) => item.id === editId) ?? null : null),
    [activePatient, editId],
  );

  const linkedTreatmentInitial = useMemo(
    () =>
      initialTreatmentParam
        ? activePatient?.treatments.find((item) => item.id === initialTreatmentParam) ?? null
        : null,
    [activePatient, initialTreatmentParam],
  );

  const recordIdRef = useRef(existing?.id ?? createRecordId('appt'));
  const busyRef = useRef(false);

  const [step, setStep] = useState<1 | 2>(1);
  const [dateTimeValue, setDateTimeValue] = useState(() =>
    existing ? toLocalDateTimeInput(existing.at) : defaultAppointmentInput(initialDateParam),
  );
  const [title, setTitle] = useState(existing?.title ?? '');
  const [toothIds, setToothIds] = useState<string[]>(() => {
    if (existing) return [...existing.toothIds];
    if (initialTeethParam.length > 0) return initialTeethParam;
    if (linkedTreatmentInitial) return [...linkedTreatmentInitial.toothIds];
    return [];
  });
  const [place, setPlace] = useState(existing?.place ?? '');
  const [professional, setProfessional] = useState(existing?.professional ?? '');
  const [treatmentId, setTreatmentId] = useState(
    existing?.treatmentId ?? linkedTreatmentInitial?.id ?? '',
  );

  const [showToothPicker, setShowToothPicker] = useState(false);
  const [showOptional, setShowOptional] = useState(
    Boolean(existing?.place || existing?.professional),
  );

  const [fieldErrors, setFieldErrors] = useState<{
    readonly dateTime?: string;
    readonly title?: string;
  }>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const isDirty = touched && !saving;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const parsedIso = localDateTimeInputToIso(dateTimeValue);
  const selectedTreatment = useMemo(
    () =>
      treatmentId
        ? activePatient?.treatments.find((item) => item.id === treatmentId) ?? null
        : null,
    [activePatient, treatmentId],
  );

  const handleNextStep = () => {
    const errors: { dateTime?: string; title?: string } = {};
    if (!parsedIso) {
      errors.dateTime = 'Elige una fecha y hora válida para la cita.';
    }
    if (!title.trim()) {
      errors.title = 'Indica el motivo o descripción de la cita.';
    }
    setFieldErrors(errors);
    if (errors.dateTime || errors.title) return;
    setSaveError(null);
    setStep(2);
  };

  const handleSave = async () => {
    if (!activePatient || !parsedIso || busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setSaveError(null);

    const nextAppointment: DesignAppointment = {
      id: recordIdRef.current,
      title: title.trim(),
      at: parsedIso,
      place: place.trim(),
      professional: professional.trim(),
      toothIds: [...new Set(toothIds)],
      treatmentId,
      status: existing?.status === 'cancelled' ? 'scheduled' : existing?.status ?? 'scheduled',
    };

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const exists = patient.appointments.some((item) => item.id === nextAppointment.id);
          return {
            ...patient,
            appointments: exists
              ? patient.appointments.map((item) =>
                  item.id === nextAppointment.id ? nextAppointment : item,
                )
              : [nextAppointment, ...patient.appointments],
          };
        }),
      );
      setDirty(false);
      safeBack('/(app)/(tabs)/seguimiento');
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar la cita. Tu borrador sigue aquí para reintentar.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const selectedTeethItems = useMemo(
    () =>
      toothIds
        .map((id) => permanentTeeth.find((tooth) => tooth.id === id))
        .filter((tooth): tooth is NonNullable<typeof tooth> => Boolean(tooth)),
    [toothIds],
  );

  const treatments = useMemo(
    () => activePatient?.treatments ?? [],
    [activePatient?.treatments],
  );

  const treatmentOptions = useMemo<readonly OptionSelectItem[]>(
    () => [
      { value: '', label: 'Ninguno (sin tratamiento vinculado)' },
      ...treatments.map((item) => ({
        value: item.id,
        label: item.title,
      })),
    ],
    [treatments],
  );

  return (
    <SheetScaffold
      title={existing ? 'Editar cita' : 'Nueva cita'}
      subtitle={step === 1 ? 'Paso 1 de 2 · Datos' : 'Paso 2 de 2 · Confirmar'}
      dirty={isDirty}
      onCancel={() => safeBack('/(app)/(tabs)/seguimiento')}
      {...(step === 2
        ? {
            secondary: {
              label: 'Volver',
              disabled: saving,
              onPress: () => setStep(1),
            },
          }
        : {})}
      primary={
        step === 1
          ? {
              label: 'Revisar',
              onPress: handleNextStep,
            }
          : {
              label: 'Guardar cita',
              loading: saving,
              disabled: saving,
              onPress: () => {
                void handleSave();
              },
            }
      }
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar la cita"
          body={saveError}
        />
      ) : null}

      {step === 1 ? (
        <>
          <Section title="Datos principales">
            <TemporalField
              mode="datetime"
              label="Fecha y hora"
              value={dateTimeValue}
              {...(fieldErrors.dateTime ? { error: fieldErrors.dateTime } : {})}
              onChange={(next) => {
                setDateTimeValue(next);
                setTouched(true);
                if (fieldErrors.dateTime) {
                  setFieldErrors((prev) => ({
                    ...(prev.title ? { title: prev.title } : {}),
                  }));
                }
              }}
            />

            <TextField
              label="Motivo"
              value={title}
              placeholder="Ej.: Control de endodoncia o limpieza"
              {...(fieldErrors.title ? { error: fieldErrors.title } : {})}
              onChangeText={(next) => {
                setTitle(next);
                setTouched(true);
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({
                    ...(prev.dateTime ? { dateTime: prev.dateTime } : {}),
                  }));
                }
              }}
            />
          </Section>

          <Section title={treatments.length > 0 ? 'Piezas y tratamiento' : 'Piezas dentales'}>
            {selectedTeethItems.length > 0 ? (
              <View style={styles.chipWrap}>
                {selectedTeethItems.map((tooth) => (
                  <Chip
                    key={tooth.id}
                    label={tooth[numbering]}
                    selected
                    removeAccessibilityLabel={`Quitar pieza ${tooth[numbering]}`}
                    onRemove={() => {
                      setToothIds((prev) => prev.filter((id) => id !== tooth.id));
                      setTouched(true);
                    }}
                  />
                ))}
              </View>
            ) : (
              <Text variant="footnote" tone="secondary">
                Opcional. Si no eliges piezas, la cita quedará como consulta general.
              </Text>
            )}

            <Button
              variant="secondary"
              icon={showToothPicker ? 'minus' : 'plus'}
              label={showToothPicker ? 'Ocultar selector de piezas' : 'Elegir piezas'}
              onPress={() => setShowToothPicker((prev) => !prev)}
            />

            {showToothPicker ? (
              <ToothPicker
                selectedIds={toothIds}
                notation={numbering}
                onChange={(next) => {
                  setToothIds(next);
                  setTouched(true);
                }}
              />
            ) : null}

            {treatments.length > 0 ? (
              <View style={styles.treatmentFieldWrap}>
                <OptionSelect
                  testID="appointment-treatment-select"
                  optionsTestID="appointment-treatment-options"
                  optionTestIdPrefix="appointment-treatment-option"
                  label="Tratamiento vinculado"
                  optional
                  options={treatmentOptions}
                  value={treatmentId}
                  onChange={(next) => {
                    setTreatmentId(next);
                    setTouched(true);
                  }}
                />
              </View>
            ) : null}
          </Section>

          <Section inset>
            <ListRow
              testID="appointment-optional-toggle"
              title="Más datos (opcional)"
              subtitle="Lugar o clínica y profesional"
              trailing="value"
              value={showOptional ? 'Ocultar' : 'Mostrar'}
              onPress={() => setShowOptional((prev) => !prev)}
            />
          </Section>

          {showOptional ? (
            <Section title="Detalles adicionales">
              <TextField
                label="Lugar o clínica"
                optional
                value={place}
                placeholder="Nombre de la clínica o consulta"
                onChangeText={(next) => {
                  setPlace(next);
                  setTouched(true);
                }}
              />

              <TextField
                label="Profesional"
                optional
                value={professional}
                placeholder="Nombre del dentista o especialista"
                onChangeText={(next) => {
                  setProfessional(next);
                  setTouched(true);
                }}
              />
            </Section>
          ) : null}
        </>
      ) : (
        <Section title="Revisa tu cita" inset>
          <ListRow
            title="Fecha y hora"
            value={parsedIso ? formatDateTimeSpanish(parsedIso) : '—'}
            trailing="value"
            divider
          />
          <ListRow
            title="Motivo"
            subtitle={title.trim()}
            trailing="none"
            divider
          />
          <ListRow
            title="Piezas"
            value={codesFor(toothIds, numbering) || 'Consulta general'}
            trailing="value"
            divider
          />
          <ListRow
            title="Lugar o clínica"
            value={place.trim() || 'No informado'}
            trailing="value"
            divider
          />
          <ListRow
            title="Profesional"
            value={professional.trim() || 'No informado'}
            trailing="value"
            divider={Boolean(selectedTreatment)}
          />
          {selectedTreatment ? (
            <ListRow
              title="Tratamiento"
              value={selectedTreatment.title}
              trailing="value"
            />
          ) : null}
        </Section>
      )}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  treatmentFieldWrap: {
    paddingTop: space[3],
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
});
