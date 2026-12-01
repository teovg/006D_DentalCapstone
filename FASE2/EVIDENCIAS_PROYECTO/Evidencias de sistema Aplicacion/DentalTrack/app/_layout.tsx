import '../global.css';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppSessionProvider, useAppSession } from '@/app/AppSessionProvider';
import { AppFonts } from '@/ui/AppFonts';
import { Screen, StateView } from '@/ui/kit';
import { color } from '@/ui/tokens';

function RootNavigator() {
  const {
    status,
    configError,
    workspaceError,
    retryLoad,
    mode,
    session,
    signOut,
  } = useAppSession();

  if (status === 'invalid-config') {
    return (
      <Screen width="form" contentContainerStyle={styles.centered}>
        <StateView
          kind="error"
          title="Configuración incompleta"
          body={
            configError ??
            'La aplicación no pudo iniciar porque su configuración está incompleta.'
          }
        />
      </Screen>
    );
  }

  if (status === 'restoring' || status === 'loading-workspace') {
    return (
      <Screen width="form" contentContainerStyle={styles.centered}>
        <StateView
          kind="loading"
          title={
            status === 'restoring'
              ? 'Verificando tu sesión…'
              : 'Preparando tu ficha dental…'
          }
        />
      </Screen>
    );
  }

  if (status === 'workspace-error') {
    return (
      <Screen width="form" contentContainerStyle={styles.centered}>
        <StateView
          kind="error"
          title="No pudimos abrir tu ficha dental"
          body={
            workspaceError ??
            'Tus datos guardados siguen a salvo. Revisa tu conexión e inténtalo de nuevo.'
          }
          action={{ label: 'Reintentar', onPress: retryLoad }}
          {...(mode === 'supabase' && session
            ? {
                secondaryAction: {
                  label: 'Cerrar sesión',
                  onPress: () => {
                    void signOut().catch(() => {});
                  },
                },
              }
            : {})}
        />
      </Screen>
    );
  }

  const canAccessAuth = status === 'unauthenticated' || status === 'recovery';
  const canAccessOnboarding = status === 'onboarding';
  const canAccessApp = status === 'ready';

  return (
    <View style={styles.root}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.canvas },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Protected guard={canAccessAuth}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={canAccessOnboarding}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={canAccessApp}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Screen name="+not-found" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppFonts>
        <StatusBar style="dark" />
        <AppSessionProvider>
          <RootNavigator />
        </AppSessionProvider>
      </AppFonts>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
  },
});
