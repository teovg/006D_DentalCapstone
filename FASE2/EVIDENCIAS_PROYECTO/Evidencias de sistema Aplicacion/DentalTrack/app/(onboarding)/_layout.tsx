import { Stack } from 'expo-router/stack';

import { color } from '@/ui/tokens';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: color.canvas },
      }}
    />
  );
}
