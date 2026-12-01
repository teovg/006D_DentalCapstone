import { useCallback } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CaptureSourceSheet } from '@/features/documents/CaptureSourceSheet';

export default function CaptureOriginRouteScreen() {
  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(app)/(tabs)/documentos');
  }, []);

  return (
    <View style={styles.root}>
      <CaptureSourceSheet open onClose={handleClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
