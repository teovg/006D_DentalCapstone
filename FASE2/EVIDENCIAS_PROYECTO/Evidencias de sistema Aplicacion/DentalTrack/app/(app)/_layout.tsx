import { Platform } from 'react-native';
import { Stack } from 'expo-router/stack';
import type { Href } from 'expo-router';

import { HeaderBackButton } from '@/features/shell/HeaderBackButton';
import { color, font } from '@/ui/tokens';

const formSheetOptions = {
  headerShown: false,
  presentation: (Platform.OS === 'web' ? 'modal' : 'formSheet') as 'modal' | 'formSheet',
  ...(Platform.OS !== 'web'
    ? {
        sheetGrabberVisible: true,
        sheetAllowedDetents: [0.65, 0.92] as number[],
      }
    : {}),
};

const modalSheetOptions = {
  headerShown: false,
  presentation: 'modal' as const,
};

const transparentOverlayOptions = {
  headerShown: false,
  presentation: 'transparentModal' as const,
  animation: 'fade' as const,
  contentStyle: { backgroundColor: 'transparent' },
};

const fullScreenModalOptions = {
  headerShown: false,
  presentation: 'fullScreenModal' as const,
};

function detailScreenOptions(title: string, fallbackHref: Href) {
  return {
    title,
    headerLeft: () => <HeaderBackButton fallbackHref={fallbackHref} />,
  };
}

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.canvas },
        headerTintColor: color.ink,
        headerBackTitle: 'Volver',
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: font.semibold, color: color.ink },
        contentStyle: { backgroundColor: color.canvas },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="selector-paciente"
        options={{
          headerShown: false,
          presentation: Platform.OS === 'web' ? 'modal' : 'formSheet',
          ...(Platform.OS !== 'web'
            ? {
                sheetGrabberVisible: true,
                sheetAllowedDetents: [0.5, 0.85],
              }
            : {}),
        }}
      />
      <Stack.Screen
        name="notificaciones"
        options={detailScreenOptions('Avisos', '/(app)/(tabs)/inicio')}
      />
      <Stack.Screen name="pieza/[toothId]" options={transparentOverlayOptions} />

      {/* Slice 4: Seguimiento, citas, tratamientos, sesiones, notas, cuidados y recordatorios */}
      <Stack.Screen
        name="cita/[appointmentId]"
        options={detailScreenOptions('Detalle de cita', '/(app)/(tabs)/seguimiento')}
      />
      <Stack.Screen name="cita/editar" options={modalSheetOptions} />
      <Stack.Screen
        name="tratamiento/[treatmentId]"
        options={detailScreenOptions(
          'Tratamiento',
          '/(app)/(tabs)/seguimiento?vista=tratamientos' as Href,
        )}
      />
      <Stack.Screen name="tratamiento/nuevo" options={formSheetOptions} />
      <Stack.Screen name="sesion/registrar" options={modalSheetOptions} />
      <Stack.Screen
        name="sesion/[sessionId]"
        options={detailScreenOptions('Atención realizada', '/(app)/(tabs)/seguimiento')}
      />
      <Stack.Screen name="nota/[sessionId]" options={modalSheetOptions} />
      <Stack.Screen name="cuidado/editar" options={modalSheetOptions} />
      <Stack.Screen name="aviso/nuevo" options={transparentOverlayOptions} />
      <Stack.Screen
        name="recordatorios"
        options={detailScreenOptions('Recordatorios y cuidados', '/(app)/(tabs)/seguimiento')}
      />
      <Stack.Screen
        name="evento/[eventId]"
        options={detailScreenOptions(
          'Detalle del evento',
          '/(app)/(tabs)/seguimiento?vista=historial' as Href,
        )}
      />

      {/* Slice 5: Documentos locales ADR-001, captura OCR/manual, presupuesto, receta, visor y ayuda C02 */}
      <Stack.Screen name="captura" options={fullScreenModalOptions} />
      <Stack.Screen
        name="presupuesto/[budgetId]/index"
        options={detailScreenOptions('Presupuesto', '/(app)/(tabs)/documentos')}
      />
      <Stack.Screen name="presupuesto/[budgetId]/abono" options={formSheetOptions} />
      <Stack.Screen
        name="receta/[prescriptionId]"
        options={detailScreenOptions('Receta', '/(app)/(tabs)/documentos')}
      />
      <Stack.Screen name="horario/[prescriptionId]" options={formSheetOptions} />
      <Stack.Screen name="original/[documentId]" options={fullScreenModalOptions} />
      <Stack.Screen name="que-significa" options={formSheetOptions} />

      {/* Slice 6: Perfil, cuenta, privacidad ADR-001, plan y familia */}
      <Stack.Screen
        name="perfil/index"
        options={detailScreenOptions('Perfil', '/(app)/(tabs)/inicio')}
      />
      <Stack.Screen
        name="perfil/cuenta"
        options={detailScreenOptions('Cuenta', '/(app)/perfil')}
      />
      <Stack.Screen
        name="perfil/privacidad"
        options={detailScreenOptions('Privacidad y archivos locales', '/(app)/perfil')}
      />
      <Stack.Screen
        name="perfil/plan"
        options={detailScreenOptions('Plan y beneficios', '/(app)/perfil')}
      />
      <Stack.Screen
        name="perfil/familia"
        options={detailScreenOptions('Familia', '/(app)/perfil')}
      />
      <Stack.Screen name="familia/editar" options={modalSheetOptions} />
    </Stack>
  );
}
