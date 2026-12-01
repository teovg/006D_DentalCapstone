import { Redirect } from 'expo-router';

import { useAppSession } from '@/app/AppSessionProvider';

export default function IndexScreen() {
  const { status, requestRecoveryInitial } = useAppSession();

  if (status === 'recovery') {
    return <Redirect href="/(auth)/nueva-contrasena" />;
  }

  if (status === 'unauthenticated') {
    return (
      <Redirect
        href={requestRecoveryInitial ? '/(auth)/recuperar' : '/(auth)/acceso'}
      />
    );
  }

  if (status === 'onboarding') {
    return <Redirect href="/(onboarding)/primer-perfil" />;
  }

  if (status === 'ready') {
    return <Redirect href="/(app)/(tabs)/inicio" />;
  }

  return null;
}
