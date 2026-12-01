import { router } from 'expo-router';

import { safeBack } from '@/features/shell/navigation';
import { PatientSwitcherSheet } from '@/features/shell/PatientSwitcherSheet';

export default function PatientSelectorRoute() {
  return (
    <PatientSwitcherSheet
      onClose={() => safeBack('/(app)/(tabs)/inicio')}
      onOpenFamily={() => router.replace('/(app)/perfil/familia')}
    />
  );
}
