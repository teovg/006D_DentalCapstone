import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { recoveryRedirectUrl } from '@/infra/supabase/passwordRecovery';
import { Button, Screen, StateView, Text, TextField } from '@/ui/kit';
import { space } from '@/ui/tokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RecoverAccessScreen() {
  const { supabaseClient, requestRecoveryInitial, clearRequestRecoveryInitial } =
    useAppSession();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (requestRecoveryInitial) {
      clearRequestRecoveryInitial();
    }
  }, [clearRequestRecoveryInitial, requestRecoveryInitial]);

  const submit = async () => {
    if (inFlight.current) return;
    setEmailError(null);
    setFormError(null);

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setEmailError('Ingresa un correo válido.');
      return;
    }

    if (!supabaseClient) {
      setFormError('La configuración de acceso no está disponible.');
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      const redirectTo = recoveryRedirectUrl(
        Platform.OS === 'web' && typeof window !== 'undefined'
          ? window.location.href
          : undefined,
      );
      const result = await supabaseClient.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });
      if (result.error) {
        setFormError(
          'No fue posible solicitar el enlace. Espera un momento y vuelve a intentar.',
        );
      } else {
        setSent(true);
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
            label={
              submitting
                ? 'Enviando…'
                : sent
                  ? 'Volver a enviar enlace'
                  : 'Enviar enlace'
            }
            loading={submitting}
            onPress={() => {
              void submit();
            }}
          />
          <Button
            variant="secondary"
            label="Volver a iniciar sesión"
            disabled={submitting}
            onPress={() => router.replace('/(auth)/acceso')}
          />
        </>
      }
    >
      <View style={styles.headerBlock}>
        <Text variant="display">Recuperar acceso</Text>
        <Text variant="callout" tone="secondary">
          Ingresa tu correo electrónico y te enviaremos un enlace para elegir una nueva contraseña.
        </Text>
      </View>

      {formError ? (
        <StateView
          kind="error"
          inline
          title="No fue posible enviar la solicitud"
          body={formError}
        />
      ) : null}

      {sent ? (
        <StateView
          kind="empty"
          icon="check"
          inline
          title="Solicitud enviada"
          body="Si existe una cuenta con ese correo, recibirás un enlace para cambiar tu contraseña. Revisa también el correo no deseado."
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
          returnKeyType="done"
          onSubmitEditing={() => {
            void submit();
          }}
          {...(emailError ? { error: emailError } : {})}
        />
      </View>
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
