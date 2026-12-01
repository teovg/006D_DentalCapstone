import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { color, elevation, motion, radius, size as tokenSize, space } from '../tokens';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { useReducedMotion, webOnly, type Tone } from './internal';
import { Text } from './Text';

export type StateViewKind =
  | 'loading'
  | 'empty'
  | 'filtered'
  | 'error'
  | 'offline'
  | 'missing-original'
  | 'restricted'
  | 'session-expired';

export interface StateViewAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly loading?: boolean;
  readonly disabled?: boolean;
}

export interface StateViewProps {
  kind: StateViewKind;
  title?: string;
  body?: string;
  action?: StateViewAction;
  secondaryAction?: StateViewAction;
  inline?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface StatePreset {
  readonly icon: IconName;
  readonly iconTone: Tone;
  readonly title: string;
  readonly body?: string;
}

const PRESETS: Record<Exclude<StateViewKind, 'loading'>, StatePreset> = {
  empty: {
    icon: 'note',
    iconTone: 'muted',
    title: 'Sin registros todavía',
  },
  filtered: {
    icon: 'filter',
    iconTone: 'muted',
    title: 'Sin coincidencias',
    body: 'Prueba ajustando o quitando el filtro activo.',
  },
  error: {
    icon: 'warning-triangle',
    iconTone: 'danger',
    title: 'No pudimos completar esta operación',
    body: 'Tus datos guardados siguen a salvo. Puedes reintentar en unos instantes.',
  },
  offline: {
    icon: 'offline',
    iconTone: 'secondary',
    title: 'Sin conexión',
    body: 'Puedes consultar tus datos guardados. Los cambios se habilitarán cuando vuelva la conexión.',
  },
  'missing-original': {
    icon: 'device',
    iconTone: 'secondary',
    title: 'Original no disponible en este dispositivo',
    body: 'El original quedó en el dispositivo donde se capturó. Los datos confirmados siguen disponibles.',
  },
  restricted: {
    icon: 'shield',
    iconTone: 'secondary',
    title: 'Límite de tu plan alcanzado',
    body: 'Puedes seguir consultando tus registros guardados.',
  },
  'session-expired': {
    icon: 'user',
    iconTone: 'secondary',
    title: 'Tu sesión venció',
    body: 'Vuelve a iniciar sesión para continuar. Tus datos confirmados siguen a salvo.',
  },
};

const PULSE_MIN_OPACITY = 0.55;
const PULSE_DURATION_MS = motion.slow * 3;
const EASE_IN_OUT = Easing.inOut(Easing.ease);

function SkeletonView({
  title,
  inline,
  style,
  testID,
}: {
  title?: string;
  inline: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      pulse.set(1);
      return;
    }
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(PULSE_MIN_OPACITY, { duration: PULSE_DURATION_MS, easing: EASE_IN_OUT }),
          withTiming(1, { duration: PULSE_DURATION_MS, easing: EASE_IN_OUT }),
        ),
        -1,
        false,
      ),
    );
  }, [pulse, reducedMotion]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={title ?? 'Cargando'}
      accessibilityState={{ busy: true }}
      {...webOnly({ role: 'status', 'aria-busy': true, 'aria-live': 'polite' })}
      style={[inline ? styles.inlineSkeleton : styles.blockSkeleton, style]}
    >
      {title ? (
        <Text variant="footnote" tone="muted">
          {title}
        </Text>
      ) : null}

      <Animated.View style={[styles.skeletonGroup, pulseStyle]}>
        <View style={[styles.skeletonBar, styles.skeletonBarTitle]} />
        <View style={[styles.skeletonBar, styles.skeletonBarBodyFull]} />
        {!inline ? <View style={[styles.skeletonBar, styles.skeletonBarBodyShort]} /> : null}
      </Animated.View>
    </View>
  );
}

export function StateView({
  kind,
  title,
  body,
  action,
  secondaryAction,
  inline = false,
  icon,
  style,
  testID,
}: StateViewProps) {
  if (kind === 'loading') {
    return (
      <SkeletonView
        {...(title !== undefined ? { title } : {})}
        inline={inline}
        {...(style !== undefined ? { style } : {})}
        {...(testID !== undefined ? { testID } : {})}
      />
    );
  }

  const preset = PRESETS[kind];
  const resolvedIcon = icon ?? preset.icon;
  const resolvedTitle = title ?? preset.title;
  const resolvedBody = body ?? preset.body;
  const isError = kind === 'error';
  const titleTone: Tone = isError ? 'danger' : 'default';
  const bodyTone: Tone = isError ? 'danger' : 'secondary';
  const hasActions = Boolean(action || secondaryAction);

  const liveA11yProps = isError
    ? {
        accessibilityLiveRegion: 'polite' as const,
        ...webOnly({ role: 'alert' }),
      }
    : kind === 'offline'
      ? {
          accessibilityLiveRegion: 'polite' as const,
          ...webOnly({ role: 'status' }),
        }
      : {};

  if (inline) {
    return (
      <View
        testID={testID}
        {...liveA11yProps}
        style={[
          styles.inlineContainer,
          isError ? styles.inlineError : styles.inlineNeutral,
          style,
        ]}
      >
        <View style={styles.inlineRow}>
          <View style={styles.inlineIconSlot}>
            <Icon name={resolvedIcon} size={tokenSize.iconSmall} tone={preset.iconTone} />
          </View>
          <View style={styles.inlineTextColumn}>
            <Text variant="label" tone={titleTone}>
              {resolvedTitle}
            </Text>
            {resolvedBody ? (
              <Text variant="footnote" tone={bodyTone}>
                {resolvedBody}
              </Text>
            ) : null}
          </View>
        </View>

        {hasActions ? (
          <View style={styles.inlineActions}>
            {action ? (
              <Button
                variant="secondary"
                label={action.label}
                onPress={action.onPress}
                {...(action.loading !== undefined ? { loading: action.loading } : {})}
                {...(action.disabled !== undefined ? { disabled: action.disabled } : {})}
              />
            ) : null}
            {secondaryAction ? (
              <Button
                variant="ghost"
                label={secondaryAction.label}
                onPress={secondaryAction.onPress}
                {...(secondaryAction.loading !== undefined ? { loading: secondaryAction.loading } : {})}
                {...(secondaryAction.disabled !== undefined ? { disabled: secondaryAction.disabled } : {})}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View
      testID={testID}
      {...liveA11yProps}
      style={[styles.blockContainer, isError && styles.blockErrorBorder, style]}
    >
      <View style={[styles.blockIconBadge, isError ? styles.iconBadgeDanger : styles.iconBadgeNeutral]}>
        <Icon name={resolvedIcon} size={tokenSize.icon} tone={preset.iconTone} />
      </View>

      <View style={styles.blockTextGroup}>
        <Text variant="headline" tone={titleTone} style={styles.blockTextCenter}>
          {resolvedTitle}
        </Text>
        {resolvedBody ? (
          <Text variant="callout" tone={bodyTone} style={styles.blockTextCenter}>
            {resolvedBody}
          </Text>
        ) : null}
      </View>

      {hasActions ? (
        <View style={styles.blockActions}>
          {action ? (
            <Button
              variant="primary"
              label={action.label}
              onPress={action.onPress}
              {...(action.loading !== undefined ? { loading: action.loading } : {})}
              {...(action.disabled !== undefined ? { disabled: action.disabled } : {})}
              style={styles.blockActionButton}
            />
          ) : null}
          {secondaryAction ? (
            <Button
              variant="secondary"
              label={secondaryAction.label}
              onPress={secondaryAction.onPress}
              {...(secondaryAction.loading !== undefined ? { loading: secondaryAction.loading } : {})}
              {...(secondaryAction.disabled !== undefined ? { disabled: secondaryAction.disabled } : {})}
              style={styles.blockActionButton}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blockContainer: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    paddingHorizontal: space[5],
    paddingVertical: space[6],
    alignItems: 'center',
    gap: space[4],
  },
  blockErrorBorder: {
    borderWidth: 1,
    borderColor: color.danger,
  },
  blockIconBadge: {
    width: tokenSize.control,
    height: tokenSize.control,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgeNeutral: {
    backgroundColor: color.sunken,
  },
  iconBadgeDanger: {
    backgroundColor: color.dangerSoft,
  },
  blockTextGroup: {
    width: '100%',
    alignItems: 'center',
    gap: space[2],
  },
  blockTextCenter: {
    textAlign: 'center',
  },
  blockActions: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space[2],
  },
  blockActionButton: {
    flexGrow: 1,
    flexShrink: 1,
  },
  inlineContainer: {
    width: '100%',
    borderRadius: radius.container,
    borderCurve: 'continuous',
    padding: space[4],
    gap: space[3],
  },
  inlineNeutral: {
    backgroundColor: color.sunken,
  },
  inlineError: {
    backgroundColor: color.dangerSoft,
    borderWidth: 1,
    borderColor: color.danger,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  inlineIconSlot: {
    paddingTop: space[1],
    flexShrink: 0,
  },
  inlineTextColumn: {
    flex: 1,
    gap: space[1],
  },
  inlineActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  blockSkeleton: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    padding: space[5],
    gap: space[3],
  },
  inlineSkeleton: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    padding: space[4],
    gap: space[2],
  },
  skeletonGroup: {
    width: '100%',
    gap: space[2],
  },
  skeletonBar: {
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  skeletonBarTitle: {
    height: space[5],
    width: '52%',
  },
  skeletonBarBodyFull: {
    height: space[4],
    width: '100%',
  },
  skeletonBarBodyShort: {
    height: space[4],
    width: '74%',
  },
});
