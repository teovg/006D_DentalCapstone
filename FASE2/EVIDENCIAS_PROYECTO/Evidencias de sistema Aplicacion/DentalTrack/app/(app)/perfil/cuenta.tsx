import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient } from '@/design/mobile/model';
import {
  formatBirthDateLabel,
  normalizeName,
  validateProfileName,
} from '@/features/profile/profileHelpers';
import {
  Button,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  Text,
  TextField,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

export default function AccountScreen() {
  const {
    workspace,
    activePatient,
    accountEmail,
    displayName,
    mode,
    persistence,
    supabaseClient,
    commitWorkspace,
    setDirty,
  } = useAppSession();

  const initialAccountName = displayName ?? workspace?.accountName ?? '';
  const initialPatientName = activePatient?.name ?? '';

  const [accountNameDraft, setAccountNameDraft] = useState(initialAccountName);
  const [patientNameDraft, setPatientNameDraft] = useState(initialPatientName);
  const [accountNameError, setAccountNameError] = useState<string | null>(null);
  const [patientNameError, setPatientNameError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const accountChanged = normalizeName(accountNameDraft) !== normalizeName(initialAccountName);
  const patientChanged = normalizeName(patientNameDraft) !== normalizeName(initialPatientName);
  const hasChanges = accountChanged || patientChanged;

  useEffect(() => {
    setDirty(hasChanges && !saving);
    return () => setDirty(false);
  }, [hasChanges, saving, setDirty]);

  const handleReset = () => {
    setAccountNameDraft(initialAccountName);
    setPatientNameDraft(initialPatientName);
    setAccountNameError(null);
    setPatientNameError(null);
    setSaveError(null);
    setSavedNotice(null);
  };

  const handleSave = async () => {
    if (inFlight.current || !workspace || !activePatient || !hasChanges) return;
    setAccountNameError(null);
    setPatientNameError(null);
    setSaveError(null);
    setSavedNotice(null);

    const cleanAccount = normalizeName(accountNameDraft);
    const cleanPatient = normalizeName(patientNameDraft);

    const accErr = validateProfileName(cleanAccount, 'El nombre de cuenta');
    const patErr = validateProfileName(cleanPatient, 'El nombre del perfil dental');
    if (accErr) setAccountNameError(accErr);
    if (patErr) setPatientNameError(patErr);
    if (accErr || patErr) return;

    inFlight.current = true;
    setSaving(true);
    try {
      if (accountChanged && mode === 'supabase' && supabaseClient) {
        const { error: authUpdateError } = await supabaseClient.auth.updateUser({
          data: { display_name: cleanAccount },
        });
        if (authUpdateError) {
          throw new Error(
            'No pudimos actualizar el nombre de tu cuenta. Conservamos tu borrador; revisa tu conexión e inténtalo nuevamente.',
          );
        }
      }

      await commitWorkspace((current) => {
        let next = current;
        if (accountChanged) {
          next = { ...next, accountName: cleanAccount };
        }
        if (patientChanged) {
          next = updatePatient(next, activePatient.id, (patient) => ({
            ...patient,
            name: cleanPatient,
          }));
        }
        return next;
      });

      setAccountNameDraft(cleanAccount);
      setPatientNameDraft(cleanPatient);
      setDirty(false);
      setSavedNotice('Cambios guardados.');
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar los cambios. Conservamos tu borrador para que reintentes.',
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  if (!workspace || !activePatient) {
    return (
      <Screen width="form">
        <StateView
          kind="empty"
          icon="user"
          title="Cuenta no disponible"
          body="No encontramos un perfil activo en este momento."
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      width="form"
      footer={
        <View style={styles.footerRow}>
          {hasChanges ? (
            <Button
              variant="secondary"
              label="Restablecer"
              disabled={saving}
              onPress={handleReset}
              style={styles.footerButton}
            />
          ) : null}
          <Button
            variant="primary"
            label={saving ? 'Guardando cambios…' : 'Guardar cambios'}
            loading={saving}
            disabled={!hasChanges || saving}
            onPress={() => {
              void handleSave();
            }}
            style={styles.footerButton}
          />
        </View>
      }
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar los cambios"
          body={saveError}
        />
      ) : null}

      {savedNotice ? (
        <Text variant="footnote" tone="brand">
          {savedNotice}
        </Text>
      ) : null}

      <Section title="Cuenta de acceso">
        <Text variant="footnote" tone="secondary">
          Tu cuenta administra el acceso y el plan. Es independiente del perfil dental del paciente activo.
        </Text>

        <TextField
          label="Nombre de cuenta"
          value={accountNameDraft}
          onChangeText={(value) => {
            setAccountNameDraft(value);
            if (accountNameError) setAccountNameError(null);
            if (saveError) setSaveError(null);
            if (savedNotice) setSavedNotice(null);
          }}
          placeholder="Ej. Ana Pérez"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
          editable={!saving}
          {...(accountNameError ? { error: accountNameError } : {})}
        />

        <View style={styles.metaList}>
          <ListRow
            title="Correo de acceso"
            subtitle={accountEmail ?? 'Sin sesión remota (modo demostración local)'}
            leading={<Icon name="user" size={size.iconSmall} tone="muted" />}
            trailing="none"
            divider
          />
          <ListRow
            title="Sincronización"
            subtitle={
              persistence === 'remote'
                ? 'Datos estructurados sincronizados con tu cuenta'
                : 'Guardado únicamente en este dispositivo'
            }
            leading={
              <Icon
                name={persistence === 'remote' ? 'shield' : 'device'}
                size={size.iconSmall}
                tone="muted"
              />
            }
            trailing="none"
          />
        </View>
      </Section>

      <Section title="Perfil dental activo">
        <TextField
          label="Nombre del perfil dental"
          value={patientNameDraft}
          onChangeText={(value) => {
            setPatientNameDraft(value);
            if (patientNameError) setPatientNameError(null);
            if (saveError) setSaveError(null);
            if (savedNotice) setSavedNotice(null);
          }}
          placeholder="Ej. Ana"
          autoCapitalize="words"
          maxLength={80}
          editable={!saving}
          hint="Identifica al paciente cuyo odontograma, agenda y documentos estás viendo ahora."
          {...(patientNameError ? { error: patientNameError } : {})}
        />

        <View style={styles.metaList}>
          <ListRow
            title="Etapa de dentición"
            subtitle="El odontograma actual muestra el mapa de 32 piezas permanentes. La identidad dental no cambia al editar tu cuenta."
            value="Permanente"
            leading={<Icon name="tooth" size={size.iconSmall} tone="brand" />}
            trailing="value"
            divider
          />
          <ListRow
            title="Fecha de nacimiento"
            subtitle={formatBirthDateLabel(activePatient.birthDate)}
            leading={<Icon name="calendar" size={size.iconSmall} tone="muted" />}
            trailing="chevron"
            accessibilityHint="Abre la edición de fecha de nacimiento del perfil activo"
            onPress={() =>
              router.push({
                pathname: '/(app)/familia/editar',
                params: { id: activePatient.id },
              })
            }
          />
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  metaList: {
    marginHorizontal: -space[4],
    marginBottom: -space[4],
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  footerButton: {
    flexGrow: 1,
    flexShrink: 1,
  },
});
