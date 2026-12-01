import { Stack } from 'expo-router/stack';

import { useAppSession } from '@/app/AppSessionProvider';
import { color, font } from '@/ui/tokens';

export default function AuthLayout() {
  const { status } = useAppSession();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.canvas },
        headerTintColor: color.ink,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: font.semibold, color: color.ink },
        contentStyle: { backgroundColor: color.canvas },
      }}
    >
      <Stack.Protected guard={status === 'unauthenticated'}>
        <Stack.Screen name="acceso" options={{ headerShown: false }} />
        <Stack.Screen
          name="registro"
          options={{ title: '', headerBackTitle: 'Acceso' }}
        />
        <Stack.Screen
          name="recuperar"
          options={{ title: '', headerBackTitle: 'Acceso' }}
        />
      </Stack.Protected>

      <Stack.Protected guard={status === 'recovery'}>
        <Stack.Screen name="nueva-contrasena" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
