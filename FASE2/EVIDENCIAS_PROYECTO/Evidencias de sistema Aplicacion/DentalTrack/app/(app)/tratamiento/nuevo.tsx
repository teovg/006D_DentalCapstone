import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient, type DesignTreatment } from '@/design/mobile/model';
import {
  createRecordId,
  readSingleParam,
  TREATMENT_STATUS_OPTIONS,
  type TreatmentStatus,
} from '@/features/followup/followupHelpers';
import { ToothPicker } from '@/features/followup/ToothPicker';
import { safeBack } from '@/features/shell/navigation';
import {
  Chip,
  Section,
  SheetScaffold,
  StateView,
  Text,
  TextField,
} from '@/ui/kit';
import { space } from '@/ui/tokens';

export default function NewTreatmentSheetScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const editId = readSingleParam(params.id);

  const { activePatient, workspace, commitWorkspace, setDirty } = useAppSession();
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const existing = useMemo(
    () => (editId ? activePatient?.treatments.find((item) => item.id === editId) ?? null : null),
    [activePatient, editId],
  );

  const recordIdRef = useRef(existing?.id ?? createRecordId('treat'));
  const busyRef = useRef(false);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [toothIds, setToothIds] = useState<string[]>(() =>
    existing ? [...existing.toothIds] : [],
  );
  const [status, setStatus] = useState<TreatmentStatus>(existing?.status ?? 'planned');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const isDirty = touched && !saving;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const handleSave = async () => {
    if (!activePatient || busyRef.current) return;
    if (!title.trim()) {
      setTitleError('Escribe un nombre para identificar este tratamiento.');
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setSaveError(null);
    setTitleError(null);

    const record: DesignTreatment = {
      id: recordIdRef.current,
      title: title.trim(),
      toothIds: [...new Set(toothIds)],
      status,
      procedureId: existing?.procedureId ?? '',
    };

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const exists = patient.treatments.some((item) => item.id === record.id);
          return {
            ...patient,
            treatments: exists
              ? patient.treatments.map((item) => (item.id === record.id ? record : item))
              : [record, ...patient.treatments],
          };
        }),
      );
      setDirty(false);
      safeBack('/(app)/(tabs)/seguimiento?vista=tratamientos' as never);
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el tratamiento. Conservamos tu borrador.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SheetScaffold
      title={existing ? 'Editar tratamiento' : 'Tratamiento sin presupuesto'}
      dirty={isDirty}
      onCancel={() => safeBack('/(app)/(tabs)/seguimiento?vista=tratamientos' as never)}
      primary={{
        label: existing ? 'Guardar cambios' : 'Guardar tratamiento',
        loading: saving,
        disabled: saving,
        onPress: () => {
          void handleSave();
        },
      }}
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar el tratamiento"
          body={saveError}
        />
      ) : null}

      <Section title="Datos del tratamiento">
        <TextField
          label="Nombre del tratamiento"
          value={title}
          placeholder="Ejemplo: Ortodoncia, control periodontal o endodoncia"
          editable={!saving}
          {...(titleError ? { error: titleError } : {})}
          onChangeText={(next) => {
            setTitle(next);
            setTouched(true);
            if (titleError) setTitleError(null);
          }}
        />

        <View style={styles.statusBlock}>
          <Text variant="label" tone="default">
            Estado inicial
          </Text>
          <View style={styles.chipWrap}>
            {TREATMENT_STATUS_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={status === option.value}
                disabled={saving}
                onPress={() => {
                  setStatus(option.value);
                  setTouched(true);
                }}
              />
            ))}
          </View>
        </View>
      </Section>

      <Section title="Piezas vinculadas (opcional)">
        <ToothPicker
          selectedIds={toothIds}
          notation={numbering}
          disabled={saving}
          onChange={(next) => {
            setToothIds(next);
            setTouched(true);
          }}
        />
      </Section>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  statusBlock: {
    gap: space[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
});
