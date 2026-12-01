import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { passwordValidation } from '@/features/auth/authValidation';
import { invalidRecoveryMessage } from '@/infra/supabase/passwordRecovery';
import { Button, Icon, Screen, StateView, Text, TextField } from '@/ui/kit';
import { size, space } from '@/ui/tokens';

export default function ResetPasswordScreen() {
  const { recoveryState, passwordRecovery, exitRecovery, completeRecovery } =
    useAppSession();

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const isChecking = recoveryState === 'checking';
  const isInvalid = recoveryState === 'invalid' || !passwordRecovery;

  const submit = async () => {
    if (inFlight.current || !passwordRecovery || isInvalid) return;
    setPasswordError(null);
    setConfirmError(null);
    setFormError(null);

    const validation = passwordValidation(password, confirmation);
    if (validation) {
      if (password.length < 6) {
        setPasswordError(validation);
      } else {
        setConfirmError(validation);
      }
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      const failure = await passwordRecovery.updatePassword(password);
      if (failure) {
        setFormError(failure);
      } else {
        setSaved(true);
        setPassword('');
        setConfirmation('');
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleExit = async (requestNew: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setFormError(null);
    try {
      await exitRecovery(requestNew);
    } catch {
      setFormError(
        'No fue posible cerrar la sesión de recuperación. Intenta nuevamente.',
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  if (isChecking) {
    return (
      <Screen width="form" contentContainerStyle={styles.centered}>
        <StateView
          kind="loading"
          title="Comprobando tu enlace de recuperación…"
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      width="form"
      contentContainerStyle={styles.content}
      footer={
        saved ? (
          <Button
            variant="primary"
            label="Continuar"
            onPress={completeRecovery}
          />
        ) : isInvalid ? (
          <>
            <Button
              variant="primary"
              label={submitting ? 'Procesando…' : 'Solicitar otro enlace'}
              loading={submitting}
              onPress={() => {
                void handleExit(true);
              }}
            />
            <Button
              variant="secondary"
              label="Volver a iniciar sesión"
              disabled={submitting}
              onPress={() => {
                void handleExit(false);
              }}
            />
          </>
        ) : (
          <>
            <Button
              variant="primary"
              label={submitting ? 'Guardando…' : 'Guardar nueva contraseña'}
              loading={submitting}
              onPress={() => {
                void submit();
              }}
            />
            <Button
              variant="secondary"
              label="Volver a iniciar sesión"
              disabled={submitting}
              onPress={() => {
                void handleExit(false);
              }}
            />
          </>
        )
      }
    >
      <View style={styles.headerBlock}>
        <View style={styles.brandRow}>
          <Icon name="tooth" size={size.icon} tone="brand" />
          <Text variant="headline" tone="brand">
            DentalTrack
          </Text>
        </View>
        <Text variant="display">
          {saved
            ? 'Contraseña actualizada'
            : isInvalid
              ? 'Repite la recuperación'
              : 'Elige una nueva contraseña'}
        </Text>
        <Text variant="callout" tone="secondary">
          {saved
            ? 'Tu nueva contraseña ya está activa. Puedes continuar a tu ficha dental.'
            : isInvalid
              ? 'El enlace de recuperación dejó de ser válido o ya fue utilizado.'
              : 'Usa al menos 6 caracteres y una contraseña distinta a la de otras cuentas.'}
        </Text>
      </View>

      {formError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos completar la operación"
          body={formError}
        />
      ) : null}

      {saved ? (
        <StateView
          kind="empty"
          icon="check"
          inline
          title="Cambio guardado"
          body="Conservamos tu acceso activo con la nueva contraseña."
        />
      ) : isInvalid ? (
        <StateView
          kind="error"
          inline
          title="Enlace no disponible"
          body={invalidRecoveryMessage}
        />
      ) : (
        <View style={styles.formBlock}>
          <TextField
            label="Nueva contraseña"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (passwordError) setPasswordError(null);
              if (confirmError) setConfirmError(null);
              if (formError) setFormError(null);
            }}
            placeholder="Nueva contraseña"
            hint="Al menos 6 caracteres. El servicio puede exigir mayor seguridad."
            secure
            autoComplete="new-password"
            editable={!submitting}
            returnKeyType="next"
            {...(passwordError ? { error: passwordError } : {})}
          />

          <TextField
            label="Confirmar nueva contraseña"
            value={confirmation}
            onChangeText={(value) => {
              setConfirmation(value);
              if (confirmError) setConfirmError(null);
              if (formError) setFormError(null);
            }}
            placeholder="Repite tu contraseña"
            secure
            autoComplete="new-password"
            editable={!submitting}
            returnKeyType="done"
            onSubmitEditing={() => {
              void submit();
            }}
            {...(confirmError ? { error: confirmError } : {})}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
  },
  content: {
    justifyContent: 'center',
    paddingTop: space[8],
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
