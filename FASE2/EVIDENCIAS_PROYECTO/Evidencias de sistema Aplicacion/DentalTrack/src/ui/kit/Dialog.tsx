import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { color, elevation, layout, radius, size as tokenSize, space } from '../tokens';
import { Button } from './Button';
import { Icon } from './Icon';
import { useReducedMotion, webOnly } from './internal';
import { Text } from './Text';

export type DialogVariant = 'confirm' | 'form' | 'info';

export interface DialogAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly loading?: boolean;
  readonly disabled?: boolean;
}

export interface DialogProps {
  variant?: DialogVariant;
  title: string;
  open: boolean;
  onClose: () => void;
  primaryAction?: DialogAction;
  secondaryAction?: DialogAction;
  destructive?: boolean;
  dismissible?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export interface InfoTipProps {
  title: string;
  body?: string;
  children?: ReactNode;
  accessibilityLabel?: string;
  closeLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="button"]:not([aria-disabled="true"])',
].join(', ');

const INFO_TIP_PRESSED_OPACITY = 0.6;

interface WebElementLike {
  focus?: () => void;
  querySelectorAll?: (selector: string) => Iterable<WebElementLike>;
  contains?: (node: unknown) => boolean;
}

function getFocusableElements(container: WebElementLike | null): WebElementLike[] {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

export function Dialog({
  variant = 'confirm',
  title,
  open,
  onClose,
  primaryAction,
  secondaryAction,
  destructive = false,
  dismissible = true,
  children,
  style,
  testID,
}: DialogProps) {
  const titleId = useId();
  const reducedMotion = useReducedMotion();
  const cardRef = useRef<View | null>(null);
  const previousFocusRef = useRef<WebElementLike | null>(null);

  const handleDismiss = useCallback(() => {
    if (!dismissible) return;
    onClose();
  }, [dismissible, onClose]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!open) return;

    previousFocusRef.current = document.activeElement as unknown as WebElementLike | null;

    const rafId = requestAnimationFrame(() => {
      const cardNode = cardRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(cardNode);
      const firstFocusable = focusables[0];
      if (firstFocusable && typeof firstFocusable.focus === 'function') {
        firstFocusable.focus();
      } else {
        cardNode?.focus?.();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (dismissible) {
          event.preventDefault();
          onClose();
        }
        return;
      }

      if (event.key !== 'Tab') return;
      const cardNode = cardRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(cardNode);
      if (focusables.length === 0) {
        event.preventDefault();
        cardNode?.focus?.();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as unknown as WebElementLike | null;
      const insideCard = Boolean(cardNode?.contains?.(active));

      if (event.shiftKey) {
        if (!insideCard || active === first) {
          event.preventDefault();
          last?.focus?.();
        }
      } else if (!insideCard || active === last) {
        event.preventDefault();
        first?.focus?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    };
  }, [dismissible, onClose, open]);

  const resolvedPrimary: DialogAction | undefined =
    primaryAction ??
    (variant === 'info' && !secondaryAction
      ? { label: 'Entendido', onPress: onClose }
      : undefined);

  const hasActions = Boolean(resolvedPrimary || secondaryAction);

  return (
    <Modal
      visible={open}
      transparent
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={handleDismiss}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={handleDismiss}
          disabled={!dismissible}
          accessible={false}
          importantForAccessibility="no"
          {...webOnly({ 'aria-hidden': true, tabIndex: -1 })}
        />

        <View
          ref={cardRef}
          testID={testID}
          accessibilityViewIsModal
          {...webOnly({
            role: 'dialog',
            'aria-modal': true,
            'aria-labelledby': titleId,
            tabIndex: -1,
          })}
          style={[styles.card, style]}
        >
          <View style={styles.header}>
            <Text nativeID={titleId} variant="title" tone="default" style={styles.title}>
              {title}
            </Text>
          </View>

          {children !== undefined && children !== null ? (
            <ScrollView
              style={styles.bodyScroll}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              bounces={false}
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : null}

          {hasActions ? (
            <View style={styles.actions}>
              {secondaryAction ? (
                <Button
                  variant="secondary"
                  label={secondaryAction.label}
                  onPress={secondaryAction.onPress}
                  {...(secondaryAction.loading !== undefined ? { loading: secondaryAction.loading } : {})}
                  {...(secondaryAction.disabled !== undefined ? { disabled: secondaryAction.disabled } : {})}
                  style={styles.actionButton}
                />
              ) : null}

              {resolvedPrimary ? (
                <Button
                  variant={destructive ? 'destructive' : 'primary'}
                  label={resolvedPrimary.label}
                  onPress={resolvedPrimary.onPress}
                  {...(resolvedPrimary.loading !== undefined ? { loading: resolvedPrimary.loading } : {})}
                  {...(resolvedPrimary.disabled !== undefined ? { disabled: resolvedPrimary.disabled } : {})}
                  style={styles.actionButton}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export function InfoTip({
  title,
  body,
  children,
  accessibilityLabel,
  closeLabel = 'Entendido',
  style,
  testID,
}: InfoTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? `Más información sobre ${title}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.infoTipButton,
          pressed && styles.infoTipButtonPressed,
          style,
        ]}
      >
        <Icon name="info" size={tokenSize.iconSmall} tone="muted" />
      </Pressable>

      <Dialog
        variant="info"
        title={title}
        open={open}
        onClose={() => setOpen(false)}
        primaryAction={{ label: closeLabel, onPress: () => setOpen(false) }}
      >
        {body ? (
          <Text variant="body" tone="secondary">
            {body}
          </Text>
        ) : null}
        {children}
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space[4],
  },
  scrim: {
    backgroundColor: color.scrim,
  },
  card: {
    width: '100%',
    maxWidth: layout.maxForm,
    maxHeight: '88%',
    backgroundColor: color.raised,
    borderRadius: radius.sheet,
    borderCurve: 'continuous',
    boxShadow: elevation.overlay,
    padding: space[5],
    gap: space[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  title: {
    flex: 1,
  },
  bodyScroll: {
    flexShrink: 1,
  },
  bodyContent: {
    gap: space[3],
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space[2],
  },
  actionButton: {
    flexGrow: 1,
    flexShrink: 1,
  },
  infoTipButton: {
    minWidth: tokenSize.touch,
    minHeight: tokenSize.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  infoTipButtonPressed: {
    opacity: INFO_TIP_PRESSED_OPACITY,
  },
});
