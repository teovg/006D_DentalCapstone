import { Platform } from 'react-native';
import { Stack } from 'expo-router/stack';

import { color } from '@/ui/tokens';

export default function CaptureStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: color.canvas },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerShown: false,
          presentation: 'transparentModal',
          animation: 'fade',
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen name="presupuesto" />
      <Stack.Screen name="receta" />
      <Stack.Screen
        name="que-significa"
        options={{
          headerShown: false,
          presentation: Platform.OS === 'web' ? 'modal' : 'formSheet',
          ...(Platform.OS !== 'web'
            ? {
                sheetGrabberVisible: true,
                sheetAllowedDetents: [0.65, 0.92],
              }
            : {}),
        }}
      />
    </Stack>
  );
}
