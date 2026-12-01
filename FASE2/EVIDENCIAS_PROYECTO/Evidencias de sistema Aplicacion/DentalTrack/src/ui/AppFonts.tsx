import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { color } from './tokens';

/** Carga local empaquetada de Inter (400, 500, 600) sin red en Android, iOS y web. */
export function AppFonts({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  if (!loaded && !error) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          accessibilityLabel="Preparando DentalTrack"
          color={color.brand}
        />
      </View>
    );
  }
  return children;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: color.canvas,
  },
});
