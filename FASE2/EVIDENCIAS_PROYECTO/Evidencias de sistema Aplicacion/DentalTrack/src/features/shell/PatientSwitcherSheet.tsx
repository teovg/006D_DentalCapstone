import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { formatBirthDateLabel } from '@/features/profile/profileHelpers';
import { Dialog, Icon, ListRow, Section, SheetScaffold, StateView, Text } from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

export interface PatientSwitcherSheetProps {
  onClose: () => void;
  onOpenFamily: () => void;
}

export function PatientSwitcherSheet({
  onClose,
  onOpenFamily,
}: PatientSwitcherSheetProps) {
  const { workspace, activePatient, setActivePatient, isDirty } = useAppSession();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [pendingPatientId, setPendingPatientId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const patients = workspace?.patients ?? [];
  const pendingPatient = pendingPatientId
    ? patients.find((patient) => patient.id === pendingPatientId) ?? null
    : null;

  const commitSelection = async (patientId: string) => {
    if (switchingId) return;
    setError(null);
    setSwitchingId(patientId);
    try {
      await setActivePatient(patientId);
      setPendingPatientId(null);
      onClose();
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos cambiar de paciente. Intenta nuevamente.';
      setError(message);
    } finally {
      setSwitchingId(null);
    }
  };

  const handleSelectPatient = (patientId: string) => {
    if (switchingId) return;
    if (patientId === activePatient?.id) {
      onClose();
      return;
    }
    if (isDirty) {
      setPendingPatientId(patientId);
      return;
    }
    void commitSelection(patientId);
  };

  return (
    <>
      <SheetScaffold
        title="Cambiar paciente"
        subtitle="Cada perfil mantiene su propia ficha dental"
        cancelLabel="Cerrar"
        onCancel={onClose}
      >
        {error ? (
          <StateView
            kind="error"
            inline
            title="No pudimos cambiar el perfil"
            body={error}
          />
        ) : null}

        {patients.length === 0 ? (
          <StateView
            kind="empty"
            title="Sin perfiles disponibles"
            body="No encontramos perfiles asociados a esta cuenta."
          />
        ) : (
          <Section title="Perfiles administrados" inset>
            {patients.map((patient, index) => {
              const isActive = patient.id === activePatient?.id;
              const isPrimary = index === 0;
              const roleLabel = isPrimary ? 'Perfil personal' : 'Dependiente';
              const subtitle = patient.birthDate
                ? `${roleLabel} · ${formatBirthDateLabel(patient.birthDate)}`
                : roleLabel;

              return (
                <ListRow
                  key={patient.id}
                  title={patient.name}
                  subtitle={subtitle}
                  divider={index < patients.length - 1}
                  disabled={Boolean(switchingId)}
                  onPress={() => handleSelectPatient(patient.id)}
                  leading={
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
                  }
                  trailing={isActive ? 'badge' : 'chevron'}
                  {...(isActive
                    ? {
                        badge: (
                          <View style={styles.activeBadge}>
                            <Icon name="check" size={size.iconSmall} tone="brand" />
                            <Text variant="footnote" tone="brand">
                              Activo
                            </Text>
                          </View>
                        ),
                      }
                    : {})}
                />
              );
            })}
          </Section>
        )}

        <Section title="Familia" inset>
          <ListRow
            title="Administrar perfiles familiares"
            subtitle={
              workspace?.plan === 'premium'
                ? 'Plan Premium · perfiles dependientes disponibles'
                : 'Plan Free · revisa opciones para añadir dependientes'
            }
            leading={
              <View style={[styles.avatarCircle, styles.avatarCircleIdle]}>
                <Icon name="family" size={size.iconSmall} tone="default" />
              </View>
            }
            trailing="chevron"
            disabled={Boolean(switchingId)}
            onPress={onOpenFamily}
          />
        </Section>
      </SheetScaffold>

      <Dialog
        variant="confirm"
        open={Boolean(pendingPatient)}
        onClose={() => setPendingPatientId(null)}
        title="¿Cambiar de paciente sin guardar?"
        destructive
        secondaryAction={{
          label: 'Seguir en este perfil',
          onPress: () => setPendingPatientId(null),
          disabled: Boolean(switchingId),
        }}
        primaryAction={{
          label: 'Cambiar perfil',
          loading: Boolean(switchingId),
          onPress: () => {
            if (pendingPatient) void commitSelection(pendingPatient.id);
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
