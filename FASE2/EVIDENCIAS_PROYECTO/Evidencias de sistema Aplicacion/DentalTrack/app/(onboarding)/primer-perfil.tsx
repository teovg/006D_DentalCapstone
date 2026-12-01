import { useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  Button,
  Icon,
  Screen,
  Section,
  Segmented,
  StateView,
  TemporalField,
  Text,
  TextField,
  type SegmentedOption,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

type DentitionStage = 'permanent' | 'mixed' | 'primary';

const DENTITION_OPTIONS: readonly SegmentedOption<DentitionStage>[] = [
  { value: 'permanent', label: 'Permanente' },
  { value: 'mixed', label: 'Mixta' },
  { value: 'primary', label: 'Temporal' },
];

function todayISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidBirthDate(value: string, maxDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const probe = new Date(year, month - 1, day);
  return (
    !Number.isNaN(probe.getTime()) &&
    probe.getFullYear() === year &&
    probe.getMonth() + 1 === month &&
    probe.getDate() === day &&
    value <= maxDate
  );
}

function suggestDentition(birthDate: string, maxDate: string): DentitionStage {
  if (!isValidBirthDate(birthDate, maxDate)) return 'permanent';
  const year = Number(birthDate.slice(0, 4));
  const month = Number(birthDate.slice(5, 7));
  const day = Number(birthDate.slice(8, 10));
  const today = new Date();
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  if (age < 6) return 'primary';
  if (age < 13) return 'mixed';
  return 'permanent';
}

export default function FirstProfileScreen() {
  const { createInitialPatient, signOut, mode } = useAppSession();
  const maxDate = useMemo(() => todayISODate(), []);

  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [dentition, setDentition] = useState<DentitionStage>('permanent');
  const [dentitionOverridden, setDentitionOverridden] = useState(false);

  const [nameError, setNameError] = useState<string | null>(null);
  const [birthDateError, setBirthDateError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const suggested = useMemo(
    () => suggestDentition(birthDate, maxDate),
    [birthDate, maxDate],
  );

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

  const submit = async () => {
    if (inFlight.current) return;
    setNameError(null);
    setBirthDateError(null);
    setFormError(null);

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setNameError('Ingresa el nombre del paciente.');
      return;
    }
    if (cleanName.length > 80) {
      setNameError('El nombre del paciente debe tener como máximo 80 caracteres.');
      return;
    }
    if (!isValidBirthDate(birthDate, maxDate)) {
      setBirthDateError('Selecciona una fecha de nacimiento válida.');
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      await createInitialPatient({ name: cleanName, birthDate });
      router.replace('/(app)/(tabs)/inicio');
    } catch {
      setFormError(
        'No fue posible crear el perfil. Conservamos tus datos; revisa tu conexión e inténtalo nuevamente.',
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleUseAnotherAccount = async () => {
    if (inFlight.current) return;
    setFormError(null);
    try {
      await signOut();
    } catch {
      setFormError('No fue posible cerrar la sesión actual. Intenta nuevamente.');
    }
  };

  return (
    <Screen
      scroll
      width="form"
      contentContainerStyle={styles.content}
      footer={
        <>
          <Button
            variant="primary"
            label={submitting ? 'Guardando perfil…' : 'Guardar y continuar'}
            loading={submitting}
            onPress={() => {
              void submit();
            }}
          />
          {mode === 'supabase' ? (
            <Button
              variant="ghost"
              label="Usar otra cuenta"
              disabled={submitting}
              onPress={() => {
                void handleUseAnotherAccount();
              }}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.headerBlock}>
        <View style={styles.brandRow}>
          <Icon name="tooth" size={size.icon} tone="brand" />
          <Text variant="headline" tone="brand">
            DentalTrack
          </Text>
        </View>
        <Text variant="display">Crea tu primer perfil</Text>
        <Text variant="callout" tone="secondary">
          Estos datos identifican al paciente de la ficha dental, separados de tu cuenta de acceso.
        </Text>
      </View>

      {formError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar el perfil"
          body={formError}
        />
      ) : null}

      <View style={styles.formBlock}>
        <TextField
          label="Nombre del paciente"
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (nameError) setNameError(null);
            if (formError) setFormError(null);
          }}
          placeholder="Ej. Camila"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
          editable={!submitting}
          {...(nameError ? { error: nameError } : {})}
        />

        <TemporalField
          mode="date"
          label="Fecha de nacimiento"
          value={birthDate}
          onChange={handleBirthDateChange}
          max={maxDate}
          disabled={submitting}
          hint="La fecha identifica el perfil y sugiere la etapa; no determina qué piezas están presentes ni su estado."
          {...(birthDateError ? { error: birthDateError } : {})}
        />

        <Section title="Etapa de dentición">
          <Text variant="footnote" tone="secondary">
            {birthDate
              ? `Etapa sugerida: ${
                  suggested === 'permanent'
                    ? 'Permanente'
                    : suggested === 'mixed'
                      ? 'Mixta'
                      : 'Temporal'
                }. Confirma o corrige según corresponda.`
              : 'Confirma o corrige la etapa de dentición del paciente.'}
          </Text>

          <Segmented
            options={DENTITION_OPTIONS}
            value={dentition}
            onChange={handleDentitionChange}
            role="choice"
            accessibilityLabel="Etapa de dentición"
            disabled={submitting}
          />

          <Text variant="footnote" tone="muted">
            En esta versión el odontograma muestra el mapa de 32 piezas permanentes. Podrás actualizar esta configuración más adelante.
          </Text>
        </Section>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: space[6],
  },
  headerBlock: {
    gap: space[2],
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    marginBottom: space[2],
  },
  formBlock: {
    gap: space[4],
  },
});
