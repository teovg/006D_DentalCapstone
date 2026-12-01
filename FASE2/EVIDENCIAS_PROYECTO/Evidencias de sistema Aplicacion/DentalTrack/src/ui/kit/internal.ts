import { Platform, type Insets } from 'react-native';
import { color, size } from '../tokens';

export { useReducedMotion } from 'react-native-reanimated';

export type Tone = 'default' | 'secondary' | 'muted' | 'brand' | 'danger' | 'inverse';

const TONE_COLORS: Record<Tone, string> = {
  default: color.ink,
  secondary: color.inkSecondary,
  muted: color.inkMuted,
  brand: color.brandInk,
  danger: color.dangerInk,
  inverse: color.inkInverse,
};

/** Traduce un tono semántico del kit al token de color con contraste WCAG verificado. */
export function toneColor(tone: Tone = 'default'): string {
  return TONE_COLORS[tone];
}

/**
 * Propaga atributos exclusivos de DOM/ARIA web sin filtrarlos a Android/iOS
 * ni relajar el tipado estricto de React Native.
 */
export function webOnly<T extends Record<string, unknown>>(props: T): Record<string, never> {
  return (Platform.OS === 'web' ? props : {}) as Record<string, never>;
}

/**
 * Calcula `hitSlop` simétrico para garantizar un área táctil mínima de 48 dp (`size.touch`).
 * Con un solo argumento asume un objetivo cuadrado; con dos, `(altoVisual, anchoVisual)`.
 */
export function hitSlopFor(visualHeight: number, visualWidth: number = visualHeight): Insets | undefined {
  const vertical = Math.max(0, Math.ceil((size.touch - visualHeight) / 2));
  const horizontal = Math.max(0, Math.ceil((size.touch - visualWidth) / 2));
  if (vertical === 0 && horizontal === 0) return undefined;
  return { top: vertical, bottom: vertical, left: horizontal, right: horizontal };
}

/** Atajo de `hitSlopFor` para controles de ancho fluido que solo requieren expansión vertical. */
export function hitSlopVertical(visualHeight: number): Insets | undefined {
  return hitSlopFor(visualHeight, size.touch);
}
