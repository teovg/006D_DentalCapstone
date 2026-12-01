import { useEffect, useRef, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { Button, Icon, Screen, StateView, Text, TextField } from '@/ui/kit';
import { size, space } from '@/ui/tokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapSignInError(message: string): { field?: 'password'; text: string } {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) {
    return { field: 'password', text: 'Correo o contraseña incorrectos.' };
  }
  if (normalized.includes('email not confirmed')) {
    return { text: 'Confirma tu correo electrónico antes de iniciar sesión.' };
  }
  return {
    text: 'No fue posible iniciar sesión. Revisa tu conexión e inténtalo nuevamente.',
  };
}

export default function SignInScreen() {
  const {
    supabaseClient,
    authError,
    requestRecoveryInitial,
    clearRequestRecoveryInitial,
  } = useAppSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (requestRecoveryInitial) {
      clearRequestRecoveryInitial();
    }
  }, [clearRequestRecoveryInitial, requestRecoveryInitial]);

  if (requestRecoveryInitial) {
    return <Redirect href="/(auth)/recuperar" />;
  }

  const submit = async () => {
    if (inFlight.current) return;
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setEmailError('Ingresa un correo válido.');
      return;
    }
    if (!password) {
      setPasswordError('Ingresa tu contraseña.');
      return;
    }
    if (!supabaseClient) {
      setFormError('La configuración de acceso no está disponible.');
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await supabaseClient.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (result.error) {
        const mapped = mapSignInError(result.error.message);
        if (mapped.field === 'password') {
          setPasswordError(mapped.text);
        } else {
          setFormError(mapped.text);
        }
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
        <>
          <Button
            variant="primary"
            label={submitting ? 'Entrando…' : 'Entrar'}
            loading={submitting}
            onPress={() => {
              void submit();
            }}
          />
          <Button
            variant="secondary"
            label="Crear cuenta"
            disabled={submitting}
            onPress={() => router.push('/(auth)/registro')}
          />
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
        <Text variant="display">Tu historial dental, contigo</Text>
        <Text variant="callout" tone="secondary">
          Inicia sesión para consultar tu odontograma, citas y documentos.
        </Text>
      </View>

      {authError ? (
        <StateView
          kind="error"
          inline
          title="Sesión no disponible"
          body={authError}
        />
      ) : null}

      {formError ? (
        <StateView
          kind="error"
          inline
          title="No fue posible iniciar sesión"
          body={formError}
        />
      ) : null}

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
            if (formError) setFormError(null);
          }}
          placeholder="Tu contraseña"
          secure
          autoComplete="current-password"
          editable={!submitting}
          returnKeyType="done"
          onSubmitEditing={() => {
            void submit();
          }}
          {...(passwordError ? { error: passwordError } : {})}
        />

        <Button
          variant="ghost"
          label="¿Olvidaste tu contraseña?"
          disabled={submitting}
          onPress={() => router.push('/(auth)/recuperar')}
          style={styles.forgotButton}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  forgotButton: {
    alignSelf: 'flex-start',
  },
});
