import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { passwordValidation } from '@/features/auth/authValidation';
import { safeBack } from '@/features/shell/navigation';
import { Button, Screen, StateView, Text, TextField } from '@/ui/kit';
import { space } from '@/ui/tokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const { supabaseClient } = useAppSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const submit = async () => {
    if (inFlight.current || pendingConfirmation) return;
    setEmailError(null);
    setPasswordError(null);
    setConfirmError(null);
    setFormError(null);

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setEmailError('Ingresa un correo válido.');
      return;
    }

    const validation = passwordValidation(password, confirmation);
    if (validation) {
      if (password.length < 6) {
        setPasswordError(validation);
      } else {
        setConfirmError(validation);
      }
      return;
    }

    if (!supabaseClient) {
      setFormError('La configuración de acceso no está disponible.');
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await supabaseClient.auth.signUp({
        email: cleanEmail,
        password,
      });
      if (result.error) {
        setFormError(
          'No fue posible crear la cuenta. Revisa los datos e inténtalo nuevamente.',
        );
      } else if (!result.data.session) {
        setPendingConfirmation(true);
      }
    } catch {
      setFormError('No fue posible conectar. Revisa tu conexión e inténtalo nuevamente.');
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Screen
      scroll
      width="form"
      contentContainerStyle={styles.content}
      footer={
        pendingConfirmation ? (
          <Button
            variant="primary"
            label="Ir a iniciar sesión"
            onPress={() => router.replace('/(auth)/acceso')}
          />
        ) : (
          <>
            <Button
              variant="primary"
              label={submitting ? 'Creando cuenta…' : 'Crear cuenta'}
              loading={submitting}
              onPress={() => {
                void submit();
              }}
            />
            <Button
              variant="ghost"
              label="Ya tengo una cuenta"
              disabled={submitting}
              onPress={() => safeBack('/(auth)/acceso')}
            />
          </>
        )
      }
    >
      <View style={styles.headerBlock}>
        <Text variant="display">Crea tu cuenta</Text>
        <Text variant="callout" tone="secondary">
          Después configurarás el perfil del paciente que utilizará la ficha dental.
        </Text>
      </View>

      {formError ? (
        <StateView
          kind="error"
          inline
          title="No fue posible crear la cuenta"
          body={formError}
        />
      ) : null}

      {pendingConfirmation ? (
        <StateView
          kind="empty"
          icon="check"
          inline
          title="Revisa tu correo para confirmar"
          body="Creamos tu cuenta. Abre el enlace de confirmación que enviamos a tu correo electrónico para poder iniciar sesión."
        />
      ) : (
        <View style={styles.formBlock}>
          <TextField
            label="Correo"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (emailError) setEmailError(null);
              if (formError) setFormError(null);
            }}
            placeholder="usuario@ejemplo.cl"
            keyboard="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!submitting}
            returnKeyType="next"
            {...(emailError ? { error: emailError } : {})}
          />

          <TextField
            label="Contraseña"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (passwordError) setPasswordError(null);
              if (confirmError) setConfirmError(null);
              if (formError) setFormError(null);
            }}
            placeholder="Crea una contraseña"
            hint="Al menos 6 caracteres. El servicio puede exigir mayor seguridad."
            secure
            autoComplete="new-password"
            editable={!submitting}
            returnKeyType="next"
            {...(passwordError ? { error: passwordError } : {})}
          />

          <TextField
            label="Confirmar contraseña"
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
  content: {
    paddingTop: space[4],
  },
  headerBlock: {
    gap: space[2],
  },
  formBlock: {
    gap: space[4],
  },
});
