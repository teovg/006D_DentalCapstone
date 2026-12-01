import { type Href } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/ui/kit';
import { radius, size } from '@/ui/tokens';
import { safeBack } from './navigation';

export interface HeaderBackButtonProps {
  readonly fallbackHref: Href;
  readonly accessibilityLabel?: string;
}

const PRESSED_OPACITY = 0.6;

export function HeaderBackButton({
  fallbackHref,
  accessibilityLabel = 'Volver',
}: HeaderBackButtonProps) {
  const handlePress = () => {
    safeBack(fallbackHref);
  };

  return (
    <Pressable
      testID="stack-header-back"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={handlePress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name="back" size={size.icon} tone="default" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    marginLeft: -8,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
});
