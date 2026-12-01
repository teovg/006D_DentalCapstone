import { useCallback } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ToothDetailSheet } from '@/features/odontogram/ToothDetailSheet';

function decodeToothParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function ToothDetailRouteScreen() {
  const { toothId: rawToothId } = useLocalSearchParams<{
    toothId?: string | string[];
  }>();
  const decodedToothId = decodeToothParam(rawToothId);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace({
      pathname: '/(app)/(tabs)/boca',
      params: decodedToothId ? { pieza: decodedToothId } : {},
    });
  }, [decodedToothId]);

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <ToothDetailSheet
        toothId={decodedToothId || null}
        open
        onClose={handleClose}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
