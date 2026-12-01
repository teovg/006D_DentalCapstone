import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { PLAN_QUOTAS } from '@/features/profile/profileHelpers';
import {
  Button,
  Dialog,
  Icon,
  InfoTip,
  ListRow,
  Screen,
  Section,
  Segmented,
  StateView,
  Text,
  type SegmentedOption,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

const NUMBERING_OPTIONS: readonly SegmentedOption<'fdi' | 'universal'>[] = [
  { value: 'fdi', label: 'FDI (11–48)' },
  { value: 'universal', label: 'Universal (1–32)' },
];

export default function ProfileScreen() {
  const {
    activePatient,
    workspace,
    accountEmail,
    displayName,
    mode,
    persistence,
    session,
    confirmNumbering,
    commitWorkspace,
    signOut,
  } = useAppSession();

  const [savingNumbering, setSavingNumbering] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numbering = workspace?.numbering ?? 'fdi';
  const notificationsEnabled = workspace?.notificationsEnabled ?? true;
  const plan = workspace?.plan === 'premium' ? 'premium' : 'free';
  const planLabel = plan === 'premium' ? 'Plan Premium' : 'Plan Free';
  const planQuota = PLAN_QUOTAS[plan];
  const patientsCount = workspace?.patients.length ?? 0;

  const accountTitle =
    displayName ?? workspace?.accountName ?? activePatient?.name ?? 'Mi cuenta';
  const accountSubtitle = [
    accountEmail ?? 'Modo demo local sin sesión remota',
    planLabel,
  ].join(' · ');

  const handleNumberingChange = async (next: 'fdi' | 'universal') => {
    if (savingNumbering || next === numbering) return;
    setError(null);
    setSavingNumbering(true);
    try {
      await confirmNumbering(next);
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar tu preferencia de numeración.',
      );
    } finally {
      setSavingNumbering(false);
    }
  };

  const handleNotificationsToggle = async (nextEnabled: boolean) => {
    if (savingNotifications || !workspace) return;
    setError(null);
    setSavingNotifications(true);
    try {
      await commitWorkspace((current) => ({
        ...current,
        notificationsEnabled: nextEnabled,
      }));
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos actualizar la preferencia de avisos.',
      );
    } finally {
      setSavingNotifications(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
      setConfirmSignOutOpen(false);
      router.replace('/(auth)/acceso');
    } catch (err) {
      setConfirmSignOutOpen(false);
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No fue posible cerrar la sesión. Intenta nuevamente.',
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      <Screen scroll>
        {error ? (
          <StateView
            kind="error"
            inline
            title="No pudimos guardar el cambio"
            body={error}
          />
        ) : null}

        <Section title="Cuenta" inset>
          <ListRow
            title={accountTitle}
            subtitle={accountSubtitle}
            leading={<Icon name="user" size={size.iconSmall} tone="brand" />}
            trailing="chevron"
            accessibilityHint="Abre los datos de tu cuenta"
            onPress={() => router.push('/(app)/perfil/cuenta')}
          />
        </Section>

        <Section
          title="Numeración dental"
          action={
            <InfoTip
              title="Ambigüedad entre sistemas"
              body="FDI (ISO 3950, ej. 16) y Universal (ADA, ej. 3) muestran la misma pieza de formas distintas. Códigos como 11–18 y 21–28 existen en ambos sistemas y corresponden a dientes distintos; por eso cada presupuesto confirma su propia numeración. Cambiar esta preferencia nunca altera la identidad dental guardada."
            />
          }
        >
          <Segmented
            options={NUMBERING_OPTIONS}
            value={numbering}
            onChange={(next) => {
              void handleNumberingChange(next);
            }}
            role="choice"
            accessibilityLabel="Preferencia de numeración dental"
            disabled={savingNumbering}
          />
          <Text variant="footnote" tone="secondary">
            Solo cambia cómo se muestran los números en la app; tus registros conservan una identidad dental canónica.
          </Text>
        </Section>

        <Section title="Avisos" inset>
          <ListRow
            title="Avisos en la app"
            subtitle="Los permisos del sistema se gestionan en Ajustes."
            leading={<Icon name="bell" size={size.iconSmall} tone="muted" />}
            trailing="switch"
            switchValue={notificationsEnabled}
            disabled={savingNotifications}
            onSwitchChange={(next) => {
              void handleNotificationsToggle(next);
            }}
          />
        </Section>

        <Section title="Organización y privacidad" inset>
          <ListRow
            title="Familia"
            subtitle={`${patientsCount} ${patientsCount === 1 ? 'perfil administrado' : 'perfiles administrados'}`}
            leading={<Icon name="family" size={size.iconSmall} tone="muted" />}
            trailing="chevron"
            divider
            onPress={() => router.push('/(app)/perfil/familia')}
          />
          <ListRow
            title="Privacidad y archivos locales"
            subtitle={
              persistence === 'remote'
                ? 'Datos confirmados en tu cuenta · originales solo en este dispositivo'
                : 'Todo se conserva localmente en este dispositivo'
            }
            leading={<Icon name="shield" size={size.iconSmall} tone="muted" />}
            trailing="chevron"
            divider
            onPress={() => router.push('/(app)/perfil/privacidad')}
          />
          <ListRow
            title="Plan y beneficios"
            subtitle={`${planLabel} · ${planQuota} lecturas OCR al mes`}
            leading={<Icon name="documents" size={size.iconSmall} tone="muted" />}
            trailing="chevron"
            onPress={() => router.push('/(app)/perfil/plan')}
          />
        </Section>

        {mode === 'supabase' && session ? (
          <View style={styles.signOutBlock}>
            <Button
              variant="destructive"
              label="Cerrar sesión"
              loading={signingOut}
              onPress={() => setConfirmSignOutOpen(true)}
            />
          </View>
        ) : (
          <Text variant="footnote" tone="muted">
            Estás usando el modo de demostración local sin sesión remota activa.
          </Text>
        )}
      </Screen>

      <Dialog
        variant="confirm"
        open={confirmSignOutOpen}
        onClose={() => {
          if (!signingOut) setConfirmSignOutOpen(false);
        }}
        title="¿Cerrar sesión?"
        destructive
        secondaryAction={{
          label: 'Cancelar',
          onPress: () => setConfirmSignOutOpen(false),
          disabled: signingOut,
        }}
        primaryAction={{
          label: 'Cerrar sesión',
          loading: signingOut,
          onPress: () => {
            void handleSignOut();
          },
        }}
      >
        <Text variant="body" tone="secondary">
          Se cerrará la sesión en este dispositivo. Tus datos estructurados sincronizados seguirán seguros en tu cuenta.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  signOutBlock: {
    paddingTop: space[2],
  },
});
