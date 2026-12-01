import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppSession } from '@/app/AppSessionProvider';
import { Icon, Text } from '@/ui/kit';
import { color, layout, radius, size, space } from '@/ui/tokens';
import { firstNameOnly } from './patientDisplayName';

export { firstNameOnly };

const PRESSED_OPACITY = 0.6;
const BADGE_DOT_SIZE = space[2];

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const { activePatient, mode, workspace } = useAppSession();

  const patientName = firstNameOnly(activePatient?.name);
  const readIds = new Set(workspace?.readNotificationIds ?? []);
  const activeReminders = (activePatient?.reminders ?? []).filter(
    (reminder) => reminder.enabled !== false && !readIds.has(reminder.id),
  );
  const hasUnreadNotices = activeReminders.length > 0;

  return (
    <View
      style={[
        styles.wrapper,
        { paddingTop: Math.max(insets.top, space[2]) },
      ]}
    >
      <View style={styles.inner}>
        <View style={styles.leftGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Cambiar paciente, actual: ${patientName}`}
            onPress={() => router.push('/(app)/selector-paciente')}
            style={({ pressed }) => [
              styles.patientPill,
              pressed && styles.patientPillPressed,
            ]}
          >
            <Text variant="label" tone="default" numberOfLines={1} style={styles.patientName}>
              {patientName}
            </Text>
            <Icon
              name="chevron"
              size={size.iconSmall}
              tone="muted"
              style={styles.chevronDown}
            />
          </Pressable>

          {mode === 'local-demo' ? (
            <View
              accessible
              accessibilityLabel="Modo demo local"
              style={styles.demoBadge}
            >
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                Demo local
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.rightGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              hasUnreadNotices
                ? `Avisos (${activeReminders.length} pendientes)`
                : 'Avisos'
            }
            onPress={() => router.push('/(app)/notificaciones')}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.iconButtonPressed,
            ]}
          >
            <Icon name="bell" size={size.icon} tone="default" />
            {hasUnreadNotices ? <View style={styles.unreadDot} /> : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Perfil y preferencias"
            onPress={() => router.push('/(app)/perfil')}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.iconButtonPressed,
            ]}
          >
            <Icon name="user" size={size.icon} tone="default" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    backgroundColor: color.canvas,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContent,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingHorizontal: layout.gutter,
    paddingBottom: space[2],
    minHeight: size.row,
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
    minWidth: 0,
  },
  patientPill: {
    flexShrink: 0,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: size.touch,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    backgroundColor: color.raised,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  patientPillPressed: {
    backgroundColor: color.sunken,
  },
  patientName: {
    flexShrink: 1,
  },
  chevronDown: {
    transform: [{ rotate: '90deg' }],
  },
  demoBadge: {
    flexShrink: 0,
    backgroundColor: color.sunken,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    paddingHorizontal: space[2],
    paddingVertical: space[1],
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    flexShrink: 0,
  },
  iconButton: {
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    position: 'relative',
  },
  iconButtonPressed: {
    opacity: PRESSED_OPACITY,
    backgroundColor: color.sunken,
  },
  unreadDot: {
    position: 'absolute',
    top: space[3],
    right: space[3],
    width: BADGE_DOT_SIZE,
    height: BADGE_DOT_SIZE,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    borderWidth: 1,
    borderColor: color.canvas,
  },
});
