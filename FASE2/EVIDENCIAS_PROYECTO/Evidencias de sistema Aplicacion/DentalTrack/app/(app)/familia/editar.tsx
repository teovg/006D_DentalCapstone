import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient } from '@/design/mobile/model';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  canAddDependent,
  createDependentPatient,
  dentitionLabel,
  isValidBirthDate,
  makeProfileId,
  normalizeName,
  suggestDentition,
  todayISODate,
  validateProfileName,
  type DentitionStage,
} from '@/features/profile/profileHelpers';
import {
  Section,
  Segmented,
  SheetScaffold,
  StateView,
  TemporalField,
  Text,
  TextField,
  type SegmentedOption,
} from '@/ui/kit';

const DENTITION_OPTIONS: readonly SegmentedOption<DentitionStage>[] = [
  { value: 'permanent', label: 'Permanente' },
  { value: 'mixed', label: 'Mixta' },
  { value: 'primary', label: 'Temporal' },
];

export default function FamilyEditScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const editId = readSingleParam(params.id);

  const { workspace, commitWorkspace, setDirty } = useAppSession();
  const maxDate = useMemo(() => todayISODate(), []);

  const editingPatient = useMemo(
    () =>
      editId
        ? workspace?.patients.find((patient) => patient.id === editId) ?? null
        : null,
    [editId, workspace],
  );
  const isEditing = Boolean(editId);
  const canCreate = canAddDependent(workspace?.plan);

  const initialName = editingPatient?.name ?? '';
  const initialBirthDate = editingPatient?.birthDate ?? '';
  const initialDentition = useMemo(
    () => suggestDentition(initialBirthDate, maxDate),
    [initialBirthDate, maxDate],
  );

  const [name, setName] = useState(initialName);
  const [birthDate, setBirthDate] = useState(initialBirthDate);
  const [dentition, setDentition] = useState<DentitionStage>(initialDentition);
  const [dentitionOverridden, setDentitionOverridden] = useState(false);

  const [nameError, setNameError] = useState<string | null>(null);
  const [birthDateError, setBirthDateError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const suggested = useMemo(
    () => suggestDentition(birthDate, maxDate),
    [birthDate, maxDate],
  );

  const isDirty =
    !saving &&
    (normalizeName(name) !== normalizeName(initialName) ||
      birthDate !== initialBirthDate ||
      dentitionOverridden);

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const handleBirthDateChange = (nextDate: string) => {
    setBirthDate(nextDate);
    if (birthDateError) setBirthDateError(null);
    if (formError) setFormError(null);
    if (!dentitionOverridden) {
      setDentition(suggestDentition(nextDate, maxDate));
    }
  };

  const handleDentitionChange = (next: DentitionStage) => {
    setDentition(next);
    setDentitionOverridden(true);
  };

  const handleSave = async () => {
    if (inFlight.current || !workspace) return;
    setNameError(null);
    setBirthDateError(null);
    setFormError(null);

    if (!isEditing && !canAddDependent(workspace.plan)) {
      setFormError('Añadir perfiles dependientes requiere Plan Premium.');
      return;
    }

    const cleanName = normalizeName(name);
    const nextNameError = validateProfileName(cleanName, 'El nombre del paciente');
    if (nextNameError) {
      setNameError(nextNameError);
      return;
    }

    const birthRequired = !isEditing || birthDate.trim().length > 0;
    if (birthRequired && !isValidBirthDate(birthDate, maxDate)) {
      setBirthDateError('Selecciona una fecha de nacimiento válida.');
      return;
    }

    inFlight.current = true;
    setSaving(true);
    try {
      if (isEditing && editingPatient) {
        await commitWorkspace((current) =>
          updatePatient(current, editingPatient.id, (patient) => ({
            ...patient,
            name: cleanName,
            birthDate,
          })),
        );
      } else {
        const newId = makeProfileId();
        const dependent = createDependentPatient(newId, cleanName, birthDate);
        await commitWorkspace((current) => {
          if (!canAddDependent(current.plan)) {
            throw new Error('Añadir perfiles dependientes requiere Plan Premium.');
          }
          return {
            ...current,
            patients: [...current.patients, dependent],
          };
        });
      }
      setDirty(false);
      safeBack('/(app)/perfil/familia');
    } catch (err) {
      setFormError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el perfil. Conservamos tu borrador para que reintentes.',
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  if (isEditing && !editingPatient) {
    return (
      <SheetScaffold
        title="Editar perfil"
        cancelLabel="Cerrar"
        onCancel={() => safeBack('/(app)/perfil/familia')}
      >
        <StateView
          kind="empty"
          icon="family"
          title="Perfil no disponible"
          body="No encontramos este perfil en tu cuenta."
        />
      </SheetScaffold>
    );
  }

  if (!isEditing && !canCreate) {
    return (
      <SheetScaffold
        title="Añadir perfil familiar"
        cancelLabel="Cerrar"
        onCancel={() => safeBack('/(app)/perfil/familia')}
      >
        <StateView
          kind="restricted"
          title="Modo Familiar disponible en Plan Premium"
          body="El Plan Free incluye tu perfil personal. Para añadir un dependiente con su propia ficha dental, revisa las condiciones de Plan Premium."
          action={{
            label: 'Ver Plan y beneficios',
            onPress: () => router.replace('/(app)/perfil/plan'),
          }}
        />
      </SheetScaffold>
    );
  }

  return (
    <SheetScaffold
      title={isEditing ? 'Editar perfil' : 'Nuevo perfil familiar'}
      subtitle={
        isEditing
          ? 'Actualiza los datos básicos del perfil'
          : 'Se creará una ficha dental vacía e independiente'
      }
      dirty={isDirty}
      onCancel={() => safeBack('/(app)/perfil/familia')}
      primary={{
        label: saving
          ? 'Guardando…'
          : isEditing
            ? 'Guardar cambios'
            : 'Guardar perfil',
        loading: saving,
        disabled: saving,
        onPress: () => {
          void handleSave();
        },
      }}
    >
      {formError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar el perfil"
          body={formError}
        />
      ) : null}

      <TextField
        label="Nombre del paciente"
        value={name}
        onChangeText={(value) => {
          setName(value);
          if (nameError) setNameError(null);
          if (formError) setFormError(null);
        }}
        placeholder="Ej. Sofía"
        autoCapitalize="words"
        autoComplete="name"
        maxLength={80}
        editable={!saving}
        {...(nameError ? { error: nameError } : {})}
      />

      <TemporalField
        mode="date"
        label="Fecha de nacimiento"
        value={birthDate}
        onChange={handleBirthDateChange}
        max={maxDate}
        disabled={saving}
        hint="Identifica el perfil y sugiere la etapa; no determina qué piezas están presentes ni su estado."
        {...(birthDateError ? { error: birthDateError } : {})}
      />

      <Section title="Etapa de dentición">
        <Text variant="footnote" tone="secondary">
          {birthDate
            ? `Etapa sugerida: ${dentitionLabel(suggested)}. Confirma o corrige según corresponda.`
            : 'Confirma o corrige la etapa de dentición del paciente.'}
        </Text>

        <Segmented
          options={DENTITION_OPTIONS}
          value={dentition}
          onChange={handleDentitionChange}
          role="choice"
          accessibilityLabel="Etapa de dentición"
          disabled={saving}
        />

        <Text variant="footnote" tone="muted">
          En esta versión el odontograma muestra el mapa de 32 piezas permanentes. El nuevo perfil comienza sin citas, tratamientos ni hallazgos de otros pacientes.
        </Text>
      </Section>
    </SheetScaffold>
  );
}
