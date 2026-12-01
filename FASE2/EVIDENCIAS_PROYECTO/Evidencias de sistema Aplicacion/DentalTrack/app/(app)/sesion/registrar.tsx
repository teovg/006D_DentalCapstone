import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  codesFor,
  recordSession,
  updatePatient,
  type DesignSession,
} from '@/design/mobile/model';
import { permanentTeeth } from '@/domain/teeth/catalog';
import {
  createRecordId,
  findBudgetProcedure,
  localDateTimeInputToIso,
  nowLocalDateTimeInput,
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

function resolveInitialSessionDate(
  appointmentAt?: string,
  dateParam?: string,
): string {
  const now = Date.now();
  if (appointmentAt) {
    const parsed = Date.parse(appointmentAt);
    if (Number.isFinite(parsed) && parsed <= now) {
      return toLocalDateTimeInput(appointmentAt);
    }
  }
  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const candidate = `${dateParam}T10:00`;
    const candidateIso = localDateTimeInputToIso(candidate);
    if (candidateIso && Date.parse(candidateIso) <= now) {
      return candidate;
    }
  }
  return nowLocalDateTimeInput();
}

export default function RegisterSessionScreen() {
  const params = useLocalSearchParams<{
    citaId?: string | string[];
    prestacionId?: string | string[];
    tratamientoId?: string | string[];
    fecha?: string | string[];
    piezas?: string | string[];
  }>();

  const appointmentId = readSingleParam(params.citaId);
  const procedureId = readSingleParam(params.prestacionId);
  const treatmentParam = readSingleParam(params.tratamientoId);
  const dateParam = readSingleParam(params.fecha);
  const teethParam = parseCsvIds(params.piezas);

  const { activePatient, workspace, commitWorkspace, setDirty } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const sourceAppointment = useMemo(
    () =>
      appointmentId
        ? activePatient?.appointments.find((item) => item.id === appointmentId) ?? null
        : null,
    [activePatient, appointmentId],
  );

  const sourceProcedure = useMemo(
    () =>
      activePatient && procedureId
        ? findBudgetProcedure(activePatient, procedureId)
        : null,
    [activePatient, procedureId],
  );

  const sourceTreatment = useMemo(
    () =>
      treatmentParam
        ? activePatient?.treatments.find((item) => item.id === treatmentParam) ?? null
        : sourceAppointment?.treatmentId
          ? activePatient?.treatments.find(
              (item) => item.id === sourceAppointment.treatmentId,
            ) ?? null
          : null,
    [activePatient, sourceAppointment, treatmentParam],
  );

  const recordIdRef = useRef(createRecordId('sess'));
  const busyRef = useRef(false);

  const [dateTimeValue, setDateTimeValue] = useState(() =>
    resolveInitialSessionDate(sourceAppointment?.at, dateParam),
  );
  const [title, setTitle] = useState(
    sourceAppointment?.title ?? sourceProcedure?.row.title ?? sourceTreatment?.title ?? '',
  );
  const [toothIds, setToothIds] = useState<string[]>(() => {
    if (sourceAppointment?.toothIds.length) return [...sourceAppointment.toothIds];
    if (sourceProcedure?.row.toothIds.length) return [...sourceProcedure.row.toothIds];
    if (teethParam.length > 0) return teethParam;
    if (sourceTreatment?.toothIds.length) return [...sourceTreatment.toothIds];
    return [];
  });
  const [treatmentId, setTreatmentId] = useState(sourceTreatment?.id ?? '');
  const [professional, setProfessional] = useState(sourceAppointment?.professional ?? '');
  const [place, setPlace] = useState(
    sourceAppointment?.place ?? sourceProcedure?.budget.clinic ?? '',
  );
  const [showToothPicker, setShowToothPicker] = useState(false);
  const [showOptional, setShowOptional] = useState(
    Boolean(sourceAppointment?.professional || sourceAppointment?.place || sourceProcedure?.budget.clinic),
  );

  const [fieldErrors, setFieldErrors] = useState<{
    readonly dateTime?: string;
    readonly title?: string;
  }>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);
  const [touched, setTouched] = useState(
    Boolean(sourceAppointment || sourceProcedure || sourceTreatment),
  );

  const isDirty = touched && !saving && !savedSessionId;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const handleSave = async () => {
    if (!activePatient || busyRef.current || savedSessionId) return;

    const errors: { dateTime?: string; title?: string } = {};
    const parsedIso = localDateTimeInputToIso(dateTimeValue);
    if (!parsedIso) {
      errors.dateTime = 'Indica una fecha y hora válida para la atención.';
    } else if (Date.parse(parsedIso) > Date.now()) {
      errors.dateTime = 'Una atención realizada no puede tener fecha futura.';
    }
    if (!title.trim()) {
      errors.title = 'Indica qué atención se realizó.';
    }

    setFieldErrors(errors);
    if (errors.dateTime || errors.title || !parsedIso) return;

    busyRef.current = true;
    setSaving(true);
    setSaveError(null);

    const sessionRecord: DesignSession = {
      id: recordIdRef.current,
      title: title.trim(),
      at: parsedIso,
      professional: professional.trim(),
      ...(place.trim() ? { place: place.trim() } : {}),
      toothIds: [...new Set(toothIds)],
      treatmentId,
      appointmentId:
        sourceAppointment && sourceAppointment.status === 'scheduled'
          ? sourceAppointment.id
          : '',
      notes: '',
      audioName: '',
    };

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const withSession = recordSession(patient, sessionRecord);
          if (!sourceProcedure) return withSession;
          return {
            ...withSession,
            budgets: withSession.budgets.map((budget) =>
              budget.id === sourceProcedure.budget.id
                ? {
                    ...budget,
                    rows: budget.rows.map((row) =>
                      row.id === sourceProcedure.row.id
                        ? { ...row, done: true, sessionId: sessionRecord.id }
                        : row,
                    ),
                  }
                : budget,
            ),
          };
        }),
      );
      setDirty(false);
      setSavedSessionId(sessionRecord.id);
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos registrar la atención. Tu borrador sigue abierto.',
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

  if (savedSessionId) {
    return (
      <SheetScaffold
        title="Atención registrada"
        cancelLabel="Cerrar"
        onCancel={() => safeBack('/(app)/(tabs)/seguimiento')}
        primary={{
          label: 'Ver detalle de la atención',
          onPress: () => router.replace(`/sesion/${savedSessionId}` as never),
        }}
      >
        <StateView
          kind="empty"
          icon="check"
          title="Atención guardada en tu historial"
          body="Ahora puedes añadir tus notas personales o registrar las indicaciones y cuidados recibidos."
        />

        <Section title="Siguientes pasos (opcional)" inset>
          <ListRow
            title="Añadir notas personales"
            subtitle="Escribe qué te comentaron o graba un audio local"
            trailing="chevron"
            onPress={() => router.replace(`/nota/${savedSessionId}` as never)}
            divider
          />
          <ListRow
            title="Registrar indicaciones y cuidados"
            subtitle="Guarda indicaciones y configura horarios si aplica"
            trailing="chevron"
            onPress={() =>
              router.replace({
                pathname: '/(app)/cuidado/editar',
                params: { sesionId: savedSessionId },
              })
            }
          />
        </Section>
      </SheetScaffold>
    );
  }

  return (
    <SheetScaffold
      title="Registrar atención"
      subtitle="Atención efectivamente realizada"
      dirty={isDirty}
      onCancel={() => safeBack('/(app)/(tabs)/seguimiento')}
      primary={{
        label: 'Guardar atención',
        loading: saving,
        disabled: saving,
        onPress: () => {
          void handleSave();
        },
      }}
    >
      {sourceAppointment ? (
        <StateView
          kind="empty"
          inline
          icon="calendar"
          title={`Confirmando cita: ${sourceAppointment.title}`}
          body="Al guardar, esta cita quedará marcada como atención realizada. Revisa la fecha y el profesional antes de confirmar."
        />
      ) : null}

      {sourceProcedure ? (
        <StateView
          kind="empty"
          inline
          icon="budget"
          title={`Prestación: ${sourceProcedure.row.title}`}
          body="Al guardar, esta prestación quedará marcada como realizada sin modificar pagos ni abonos."
        />
      ) : null}

      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar la atención"
          body={saveError}
        />
      ) : null}

      <Section title="Datos de la atención">
        <TemporalField
          mode="datetime"
          label="Fecha y hora de atención"
          value={dateTimeValue}
          disabled={saving}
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
          label="Atención realizada"
          value={title}
          editable={!saving}
          placeholder="Ejemplo: Restauración, control o limpieza"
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

      <Section title={treatments.length > 0 ? 'Piezas y tratamiento' : 'Piezas atendidas'}>
        {selectedTeethItems.length > 0 ? (
          <View style={styles.chipWrap}>
            {selectedTeethItems.map((tooth) => (
              <Chip
                key={tooth.id}
                label={tooth[numbering]}
                selected
                disabled={saving}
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
            {codesFor(toothIds, numbering) || 'Opcional. Puedes elegir una o más piezas.'}
          </Text>
        )}

        <Button
          variant="secondary"
          icon={showToothPicker ? 'minus' : 'plus'}
          label={showToothPicker ? 'Ocultar selector de piezas' : 'Elegir piezas'}
          disabled={saving}
          onPress={() => setShowToothPicker((prev) => !prev)}
        />

        {showToothPicker ? (
          <ToothPicker
            selectedIds={toothIds}
            notation={numbering}
            disabled={saving}
            onChange={(next) => {
              setToothIds(next);
              setTouched(true);
            }}
          />
        ) : null}

        {treatments.length > 0 ? (
          <View style={styles.treatmentFieldWrap}>
            <OptionSelect
              testID="session-treatment-select"
              optionsTestID="session-treatment-options"
              optionTestIdPrefix="session-treatment-option"
              label="Tratamiento vinculado"
              optional
              options={treatmentOptions}
              value={treatmentId}
              disabled={saving}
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
          testID="session-optional-toggle"
          title="Más datos (opcional)"
          subtitle="Profesional y clínica o lugar"
          trailing="value"
          value={showOptional ? 'Ocultar' : 'Mostrar'}
          onPress={() => setShowOptional((prev) => !prev)}
        />
      </Section>

      {showOptional ? (
        <Section title="Detalles adicionales">
          <TextField
            label="Profesional"
            optional
            value={professional}
            editable={!saving}
            placeholder="Nombre del dentista o especialista"
            hint="Cada sesión conserva su propio profesional sin sobrescribir otras sesiones."
            onChangeText={(next) => {
              setProfessional(next);
              setTouched(true);
            }}
          />

          <TextField
            label="Clínica o lugar"
            optional
            value={place}
            editable={!saving}
            placeholder="Nombre de la clínica o consulta"
            onChangeText={(next) => {
              setPlace(next);
              setTouched(true);
            }}
          />
        </Section>
      ) : null}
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
