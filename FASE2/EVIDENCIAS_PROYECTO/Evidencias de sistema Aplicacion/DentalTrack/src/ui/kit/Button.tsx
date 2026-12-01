import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, motion, radius, size as tokenSize, space } from '../tokens';
import { Icon, type IconName } from './Icon';
import { toneColor, useReducedMotion, webOnly, type Tone } from './internal';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'fab';
export type ButtonSize = 'md' | 'lg';

export interface FabAction {
  readonly id?: string;
  readonly label: string;
  readonly icon?: IconName;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

interface ButtonBaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  onPress?: (event?: GestureResponderEvent) => void;
  /** Solo aplica cuando `variant="fab"`: abre menú flotante sobre scrim transparente. */
  actions?: readonly FabAction[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityHint?: string;
}

type ButtonContentProps =
  | { iconOnly: true; accessibilityLabel: string; label?: never; children?: never }
  | { iconOnly?: false; accessibilityLabel?: string; label?: string; children?: ReactNode };

export type ButtonProps = ButtonBaseProps & ButtonContentProps;

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PRESS_SCALE = 0.97;
const REDUCED_PRESS_OPACITY = 0.72;
const DISABLED_OPACITY = 0.45;
const MENU_MIN_WIDTH = 220;
const MENU_MAX_WIDTH = 300;

const EASE_OUT = Easing.bezier(motion.easing[0], motion.easing[1], motion.easing[2], motion.easing[3]);

function textToneFor(variant: ButtonVariant): Tone {
  switch (variant) {
    case 'primary':
    case 'destructive':
    case 'fab':
      return 'inverse';
    case 'secondary':
      return 'default';
    case 'ghost':
      return 'brand';
  }
}

function backgroundFor(variant: ButtonVariant, pressed: boolean): string {
  switch (variant) {
    case 'primary':
    case 'fab':
      return pressed ? color.brandPressed : color.brand;
    case 'destructive':
      return pressed ? color.dangerPressed : color.danger;
    case 'secondary':
      return pressed ? color.sunken : color.raised;
    case 'ghost':
      return pressed ? color.sunken : 'transparent';
  }
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconOnly = false,
  loading = false,
  disabled = false,
  onPress,
  actions,
  label,
  children,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const windowDims = useWindowDimensions();

  const [menuOpen, setMenuOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<View | null>(null);

  const scale = useSharedValue(1);
  const pressOpacity = useSharedValue(1);

  const hasFabMenu = variant === 'fab' && Boolean(actions && actions.length > 0);
  const isDisabled = disabled || loading;
  const height = size === 'lg' ? tokenSize.controlLarge : tokenSize.control;
  const contentTone = textToneFor(variant);
  const contentColor = toneColor(contentTone);
  const resolvedIcon = hasFabMenu && menuOpen ? 'close' : icon;
  const textContent = label ?? children;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: pressOpacity.get(),
  }));

  const handlePressIn = useCallback(() => {
    if (isDisabled) return;
    const timing = { duration: motion.fast, easing: EASE_OUT };
    if (reducedMotion) {
      pressOpacity.set(withTiming(REDUCED_PRESS_OPACITY, timing));
    } else {
      scale.set(withTiming(PRESS_SCALE, timing));
    }
  }, [isDisabled, pressOpacity, reducedMotion, scale]);

  const handlePressOut = useCallback(() => {
    const timing = { duration: motion.fast, easing: EASE_OUT };
    scale.set(withTiming(1, timing));
    pressOpacity.set(withTiming(1, timing));
  }, [pressOpacity, scale]);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
  }, []);

  const openFabMenu = useCallback(() => {
    if (triggerRef.current && typeof triggerRef.current.measureInWindow === 'function') {
      triggerRef.current.measureInWindow((x, y, width, measuredHeight) => {
        setAnchor(width > 0 && measuredHeight > 0 ? { x, y, width, height: measuredHeight } : null);
        setMenuOpen(true);
      });
    } else {
      setAnchor(null);
      setMenuOpen(true);
    }
  }, []);

  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      if (isDisabled) return;
      if (hasFabMenu) {
        if (menuOpen) {
          closeMenu();
        } else {
          openFabMenu();
        }
        return;
      }
      onPress?.(event);
    },
    [closeMenu, hasFabMenu, isDisabled, menuOpen, onPress, openFabMenu],
  );

  useEffect(() => {
    if (!menuOpen || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const menuPositionStyle: ViewStyle = anchor
    ? {
        position: 'absolute',
        bottom: Math.max(insets.bottom + space[4], windowDims.height - anchor.y + space[2]),
        right: Math.max(layout.gutter, windowDims.width - (anchor.x + anchor.width)),
      }
    : {
        position: 'absolute',
        bottom: insets.bottom + tokenSize.controlLarge + space[6],
        right: layout.gutter,
      };

  const renderLabel = () => {
    if (iconOnly || textContent === undefined || textContent === null) return null;
    if (typeof textContent === 'string' || typeof textContent === 'number') {
      return (
        <Text variant="label" tone={contentTone} style={styles.buttonLabel}>
          {textContent}
        </Text>
      );
    }
    return textContent;
  };

  return (
    <>
      <Animated.View ref={triggerRef} style={[styles.wrapper, animatedStyle, style]}>
        <Pressable
          accessibilityRole="button"
          {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
          {...(accessibilityHint !== undefined ? { accessibilityHint } : {})}
          accessibilityState={{
            disabled: isDisabled,
            busy: loading,
            ...(hasFabMenu ? { expanded: menuOpen } : {}),
          }}
          aria-disabled={isDisabled}
          aria-busy={loading}
          {...(hasFabMenu ? { 'aria-expanded': menuOpen } : {})}
          {...(hasFabMenu ? webOnly({ 'aria-haspopup': 'menu' }) : {})}
          disabled={isDisabled}
          onPress={handlePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          testID={testID}
          style={({ pressed }) => [
            styles.base,
            variant === 'fab' ? styles.fabShape : styles.controlShape,
            variant === 'secondary' && styles.secondaryBorder,
            variant === 'fab' && styles.fabElevation,
            iconOnly
              ? { minWidth: height, minHeight: height, paddingHorizontal: 0 }
              : {
                  minHeight: height,
                  paddingHorizontal: size === 'lg' || variant === 'fab' ? space[5] : space[4],
                },
            { backgroundColor: backgroundFor(variant, pressed && !isDisabled) },
            isDisabled && styles.disabled,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={contentColor} />
          ) : resolvedIcon ? (
            <Icon
              name={resolvedIcon}
              size={variant === 'fab' && iconOnly ? tokenSize.icon : tokenSize.iconSmall}
              color={contentColor}
            />
          ) : null}
          {renderLabel()}
        </Pressable>
      </Animated.View>

      {hasFabMenu && actions ? (
        <Modal transparent visible={menuOpen} animationType="none" onRequestClose={closeMenu}>
          <View style={styles.modalRoot}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeMenu}
              accessibilityRole="button"
              accessibilityLabel="Cerrar menú"
            />
            <View
              style={[styles.menuCard, menuPositionStyle]}
              {...webOnly({ role: 'menu' })}
            >
              {actions.map((action, index) => {
                const actionDisabled = Boolean(action.disabled);
                return (
                  <Pressable
                    key={action.id ?? `${action.label}-${index}`}
                    disabled={actionDisabled}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: actionDisabled }}
                    {...webOnly({ role: 'menuitem' })}
                    onPress={() => {
                      closeMenu();
                      action.onPress();
                    }}
                    style={({ pressed }) => [
                      styles.menuItem,
                      index > 0 && styles.menuDivider,
                      pressed && !actionDisabled && styles.menuItemPressed,
                      actionDisabled && styles.disabled,
                    ]}
                  >
                    {action.icon ? <Icon name={action.icon} size={tokenSize.iconSmall} tone="default" /> : null}
                    <Text variant="label" tone="default" style={styles.menuItemLabel}>
                      {action.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexShrink: 0,
  },
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingVertical: space[3],
    borderCurve: 'continuous',
  },
  controlShape: {
    borderRadius: radius.control,
  },
  fabShape: {
    borderRadius: radius.pill,
  },
  secondaryBorder: {
    borderWidth: 1,
    borderColor: color.line,
  },
  fabElevation: {
    boxShadow: elevation.overlay,
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
  modalRoot: {
    flex: 1,
  },
  menuCard: {
    minWidth: MENU_MIN_WIDTH,
    maxWidth: MENU_MAX_WIDTH,
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.overlay,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: tokenSize.touch,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: color.raised,
  },
  menuItemPressed: {
    backgroundColor: color.sunken,
  },
  menuDivider: {
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  menuItemLabel: {
    flex: 1,
  },
  buttonLabel: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
