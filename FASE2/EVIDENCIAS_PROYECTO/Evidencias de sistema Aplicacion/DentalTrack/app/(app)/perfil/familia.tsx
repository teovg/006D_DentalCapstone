import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  canAddDependent,
  formatBirthDateLabel,
} from '@/features/profile/profileHelpers';
import {
  Button,
  Dialog,
  Icon,
  Screen,
  Section,
  StateView,
  Text,
} from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

export default function FamilyScreen() {
  const { workspace, activePatient, setActivePatient, isDirty } = useAppSession();

  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const patients = workspace?.patients ?? [];
  const isPremium = canAddDependent(workspace?.plan);
  const pendingPatient = pendingSwitchId
    ? patients.find((patient) => patient.id === pendingSwitchId) ?? null
    : null;

  const commitSwitch = async (patientId: string) => {
    if (switchingId) return;
    setError(null);
    setNotice(null);
    setSwitchingId(patientId);
    try {
      const target = patients.find((patient) => patient.id === patientId);
      await setActivePatient(patientId);
      setPendingSwitchId(null);
      if (target) {
        setNotice(`Perfil activo cambiado a ${target.name}.`);
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos cambiar el paciente activo. Intenta nuevamente.',
      );
    } finally {
      setSwitchingId(null);
    }
  };

  const handleSelectPatient = (patientId: string) => {
    if (switchingId) return;
    if (patientId === activePatient?.id) {
      router.push({
        pathname: '/(app)/familia/editar',
        params: { id: patientId },
      });
      return;
    }
    if (isDirty) {
      setPendingSwitchId(patientId);
      return;
    }
    void commitSwitch(patientId);
  };

  return (
    <>
      <Screen
        scroll
        footer={
          isPremium ? (
            <Button
              variant="primary"
              icon="plus"
              label="Añadir perfil"
              disabled={Boolean(switchingId)}
              onPress={() => router.push('/(app)/familia/editar')}
            />
          ) : undefined
        }
      >
        {error ? (
          <StateView
            kind="error"
            inline
            title="No pudimos cambiar el perfil activo"
            body={error}
          />
        ) : null}

        {notice ? (
          <Text variant="footnote" tone="brand">
            {notice}
          </Text>
        ) : null}

        <Section title="Perfiles administrados" inset>
          {patients.map((patient, index) => {
            const isPrimary = index === 0;
            const isActive = patient.id === activePatient?.id;
            const roleLabel = isPrimary ? 'Perfil personal' : 'Dependiente';
            const birthLabel = patient.birthDate
              ? formatBirthDateLabel(patient.birthDate)
              : null;
            const subtitle = [roleLabel, birthLabel].filter(Boolean).join(' · ');

            return (
              <View key={patient.id}>
                <View style={styles.patientRow}>
                  <Pressable
                    disabled={Boolean(switchingId)}
                    accessibilityRole="button"
                    accessibilityHint={
                      isActive ? 'Abre la edición de este perfil' : 'Cambia a este perfil dental'
                    }
                    onPress={() => handleSelectPatient(patient.id)}
                    style={({ pressed }) => [
                      styles.patientMain,
                      pressed && !switchingId && styles.patientMainPressed,
                      Boolean(switchingId) && styles.disabledRow,
                    ]}
                  >
                    <View
                      style={[
                        styles.avatarCircle,
                        isActive ? styles.avatarCircleActive : styles.avatarCircleIdle,
                      ]}
                    >
                      <Icon
                        name={isPrimary ? 'user' : 'family'}
                        size={size.iconSmall}
                        tone={isActive ? 'brand' : 'muted'}
                      />
                    </View>

                    <View style={styles.patientInfo}>
                      <Text variant="label" tone="default">
                        {patient.name}
                      </Text>
                      <Text variant="footnote" tone="secondary">
                        {subtitle}
                      </Text>
                    </View>

                    {isActive ? (
                      <View style={styles.activeBadge}>
                        <Icon name="check" size={size.iconSmall} tone="brand" />
                        <Text variant="footnote" tone="brand">
                          Activo
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>

                  <Button
                    variant="ghost"
                    icon="edit"
                    iconOnly
                    disabled={Boolean(switchingId)}
                    accessibilityLabel={`Editar perfil de ${patient.name}`}
                    onPress={() =>
                      router.push({
                        pathname: '/(app)/familia/editar',
                        params: { id: patient.id },
                      })
                    }
                  />
                </View>
                {index < patients.length - 1 ? <View style={styles.rowDivider} /> : null}
              </View>
            );
          })}
        </Section>

        {!isPremium ? (
          <StateView
            kind="restricted"
            inline
            title="Modo Familiar disponible en Plan Premium"
            body="Tu Plan Free incluye el perfil personal. Para añadir perfiles dependientes necesitas Plan Premium asignado a tu cuenta."
            action={{
              label: 'Ver Plan y beneficios',
              onPress: () => router.push('/(app)/perfil/plan'),
            }}
          />
        ) : patients.length === 1 ? (
          <StateView
            kind="empty"
            inline
            icon="family"
            title="Todavía no añades dependientes"
            body="Cada perfil dependiente comienza con un odontograma y registros completamente independientes."
          />
        ) : null}

        <Text variant="footnote" tone="secondary">
          Cada perfil mantiene su propio odontograma, citas, tratamientos, presupuestos y documentos separados. Cambiar de plan nunca elimina perfiles existentes.
        </Text>
      </Screen>

      <Dialog
        variant="confirm"
        open={Boolean(pendingPatient)}
        onClose={() => {
          if (!switchingId) setPendingSwitchId(null);
        }}
        title="¿Cambiar de paciente sin guardar?"
        destructive
        secondaryAction={{
          label: 'Seguir en este perfil',
          onPress: () => setPendingSwitchId(null),
          disabled: Boolean(switchingId),
        }}
        primaryAction={{
          label: 'Cambiar perfil',
          loading: Boolean(switchingId),
          onPress: () => {
            if (pendingPatient) void commitSwitch(pendingPatient.id);
          },
        }}
      >
        <Text variant="body" tone="secondary">
          Tienes cambios sin guardar en el perfil actual. Si cambias a{' '}
          {pendingPatient?.name ?? 'otro perfil'}, los borradores abiertos se descartarán.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space[2],
  },
  patientMain: {
    flex: 1,
    minHeight: size.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingLeft: space[4],
    paddingRight: space[2],
    paddingVertical: space[3],
  },
  patientMainPressed: {
    backgroundColor: color.sunken,
  },
  disabledRow: {
    opacity: 0.45,
  },
  patientInfo: {
    flex: 1,
    gap: space[1],
  },
  rowDivider: {
    height: 1,
    marginLeft: space[4] + space[10] + space[3],
    backgroundColor: color.line,
  },
  avatarCircle: {
    width: space[10],
    height: space[10],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircleActive: {
    backgroundColor: color.brandSoft,
  },
  avatarCircleIdle: {
    backgroundColor: color.sunken,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    backgroundColor: color.brandSoft,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
});
