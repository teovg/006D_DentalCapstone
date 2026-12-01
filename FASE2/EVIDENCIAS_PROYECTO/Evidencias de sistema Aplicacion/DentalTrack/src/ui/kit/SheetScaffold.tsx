import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, size as tokenSize, space } from '../tokens';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Text } from './Text';

export interface SheetPrimaryAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
}

export interface SheetSecondaryAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

export interface SheetScaffoldProps {
  title: string;
  subtitle?: string;
  onCancel: () => void;
  cancelLabel?: string;
  headerRight?: ReactNode;
  primary?: SheetPrimaryAction;
  secondary?: SheetSecondaryAction;
  dirty?: boolean;
  scroll?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

const CANCEL_PRESSED_OPACITY = 0.6;

export function SheetScaffold({
  title,
  subtitle,
  onCancel,
  cancelLabel = 'Cancelar',
  headerRight,
  primary,
  secondary,
  dirty = false,
  scroll = true,
  children,
  style,
  contentContainerStyle,
  testID,
}: SheetScaffoldProps) {
  const insets = useSafeAreaInsets();
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const handleRequestCancel = useCallback(() => {
    if (dirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onCancel();
  }, [dirty, onCancel]);

  const handleConfirmDiscard = useCallback(() => {
    setConfirmDiscardOpen(false);
    onCancel();
  }, [onCancel]);

  useEffect(() => {
    if (!dirty || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setConfirmDiscardOpen(true);
      return true;
    });
    return () => subscription.remove();
  }, [dirty]);

  useEffect(() => {
    if (!dirty || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const hasDock = Boolean(primary || secondary);
  const bodyPaddingBottom = hasDock ? space[6] : Math.max(insets.bottom, space[6]);

  const constrainedWidth: ViewStyle = {
    width: '100%',
    maxWidth: layout.maxForm,
    alignSelf: 'center',
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, style]}
      testID={testID}
    >
      <View style={[styles.header, { paddingTop: Math.max(insets.top, space[3]) }]}>
        <View style={[styles.headerInner, constrainedWidth]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cancelLabel}
            onPress={handleRequestCancel}
            style={({ pressed }) => [styles.cancelButton, pressed && styles.cancelPressed]}
          >
            <Text variant="label" tone="brand" numberOfLines={1}>
              {cancelLabel}
            </Text>
          </Pressable>

          <View style={styles.titleBlock}>
            <Text variant="headline" tone="default" numberOfLines={2} style={styles.titleText}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="footnote" tone="muted" numberOfLines={2} style={styles.subtitleText}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          {headerRight !== undefined && headerRight !== null ? (
            <View style={styles.headerRight}>{headerRight}</View>
          ) : null}
        </View>
      </View>

      {scroll ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={styles.fill}
          contentContainerStyle={[
            styles.scrollContent,
            constrainedWidth,
            { paddingBottom: bodyPaddingBottom },
            contentContainerStyle,
          ]}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.staticContent,
            constrainedWidth,
            { paddingBottom: bodyPaddingBottom },
            contentContainerStyle,
          ]}
        >
          {children}
        </View>
      )}

      {hasDock ? (
        <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
          <View style={[styles.dockInner, constrainedWidth]}>
            {secondary ? (
              <Button
                variant="secondary"
                label={secondary.label}
                onPress={secondary.onPress}
                {...(secondary.disabled !== undefined ? { disabled: secondary.disabled } : {})}
                style={styles.dockButton}
              />
            ) : null}

            {primary ? (
              <Button
                variant={primary.destructive ? 'destructive' : 'primary'}
                label={primary.label}
                onPress={primary.onPress}
                {...(primary.loading !== undefined ? { loading: primary.loading } : {})}
                {...(primary.disabled !== undefined ? { disabled: primary.disabled } : {})}
                style={styles.dockButton}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      <Dialog
        variant="confirm"
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        title="¿Descartar cambios sin guardar?"
        destructive
        secondaryAction={{
          label: 'Seguir editando',
          onPress: () => setConfirmDiscardOpen(false),
        }}
        primaryAction={{
          label: 'Descartar',
          onPress: handleConfirmDiscard,
        }}
      >
        <Text variant="body" tone="secondary">
          Se perderán los cambios que todavía no guardaste en este formulario.
        </Text>
      </Dialog>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  header: {
    flexShrink: 0,
    backgroundColor: color.raised,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: tokenSize.row,
    paddingHorizontal: layout.gutter,
    paddingBottom: space[2],
  },
  cancelButton: {
    minHeight: tokenSize.touch,
    minWidth: tokenSize.touch,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingRight: space[2],
    flexShrink: 0,
  },
  cancelPressed: {
    opacity: CANCEL_PRESSED_OPACITY,
  },
  titleBlock: {
    flex: 1,
    gap: space[1],
  },
  titleText: {
    textAlign: 'left',
  },
  subtitleText: {
    textAlign: 'left',
  },
  headerRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  fill: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingTop: space[5],
    gap: space[4],
  },
  staticContent: {
    flex: 1,
    paddingHorizontal: layout.gutter,
    paddingTop: space[5],
    gap: space[4],
  },
  dock: {
    flexShrink: 0,
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
    paddingTop: space[3],
  },
  dockInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: layout.gutter,
    gap: space[2],
  },
  dockButton: {
    flexGrow: 1,
    flexShrink: 1,
  },
});
