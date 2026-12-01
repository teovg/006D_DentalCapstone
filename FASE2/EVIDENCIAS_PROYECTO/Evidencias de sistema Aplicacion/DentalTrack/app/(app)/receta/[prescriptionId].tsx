import { useEffect, useMemo, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  findMedicineScheduleReminder,
  originalRecordId,
  originalStatusLabel,
  prescriptionDateLabel,
  resolveDocumentOriginal,
  type OriginalAvailability,
} from '@/features/documents/documentHelpers';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { HeaderBackButton } from '@/features/shell/HeaderBackButton';
import { Button, Icon, Screen, StateView, Text } from '@/ui/kit';
import { webOnly } from '@/ui/kit/internal';
import { color, elevation, font, radius, size, space } from '@/ui/tokens';

export default function PrescriptionDetailScreen() {
  const params = useLocalSearchParams<{ prescriptionId?: string | string[] }>();
  const prescriptionId = readSingleParam(params.prescriptionId);

  const { activePatient, storageScope } = useAppSession();
  const prescription = useMemo(
    () => activePatient?.prescriptions.find((item) => item.id === prescriptionId) ?? null,
    [activePatient, prescriptionId],
  );

  const [expandedMedIds, setExpandedMedIds] = useState<Record<string, boolean>>({});

  const [originalCheck, setOriginalCheck] = useState<{
    readonly key: string;
    readonly availability: OriginalAvailability;
  } | null>(null);

  const originalCheckKey = prescription
    ? `${storageScope}:${prescription.id}:${prescription.image}`
    : '';
  const originalAvailability: OriginalAvailability = !prescription
    ? 'confirmed-only'
    : originalCheck && originalCheck.key === originalCheckKey
      ? originalCheck.availability
      : 'checking';

  useEffect(() => {
    let mounted = true;
    if (!prescription) return;

    void resolveDocumentOriginal(
      storageScope,
      originalRecordId('prescription', prescription.id),
      prescription.image,
    ).then((resolved) => {
      if (!mounted) return;
      setOriginalCheck({
        key: originalCheckKey,
        availability:
          resolved.status === 'device'
            ? 'device'
            : resolved.status === 'sample'
              ? 'sample'
              : 'confirmed-only',
      });
    });

    return () => {
      mounted = false;
    };
  }, [originalCheckKey, prescription, storageScope]);

  const isMedicineExpanded = (medId: string, index: number): boolean => {
    if (medId in expandedMedIds) {
      return Boolean(expandedMedIds[medId]);
    }
    return index === 0;
  };

  const toggleMedicine = (medId: string, index: number) => {
    const currentlyOpen = isMedicineExpanded(medId, index);
    setExpandedMedIds((prev) => ({
      ...prev,
      [medId]: !currentlyOpen,
    }));
  };

  if (!activePatient || !prescription) {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Receta',
            headerLeft: () => (
              <HeaderBackButton fallbackHref="/(app)/(tabs)/documentos" />
            ),
          }}
        />
        <Screen scroll>
          <StateView
            kind="empty"
            icon="pill"
            title="Receta no disponible"
            body="No encontramos esta receta en el perfil activo."
            action={{
              label: 'Volver a Documentos',
              onPress: () =>
                router.canGoBack()
                  ? router.back()
                  : router.replace('/(app)/(tabs)/documentos'),
            }}
          />
        </Screen>
      </>
    );
  }

  const originLabel =
    prescription.origin === 'manual'
      ? 'Entrada manual'
      : prescription.origin === 'scan'
        ? 'Imagen local revisada'
        : 'Registro confirmado';

  const hasOriginalOnDevice =
    originalAvailability === 'device' || originalAvailability === 'sample';

  return (
    <>
      <Stack.Screen
        options={{
          title: prescription.title || 'Receta',
          headerLeft: () => (
            <HeaderBackButton fallbackHref="/(app)/(tabs)/documentos" />
          ),
        }}
      />

      <Screen scroll>
        {/* Cabecera compacta de la receta (pick-live-ec730277 v3) */}
        <View style={styles.card} testID="prescription-summary-card">
          <Text variant="headline" tone="default">
            Datos de la receta
          </Text>
          <Text variant="footnote" tone="secondary" numeric>
            {`${prescriptionDateLabel(prescription)} · ${originLabel}`}
          </Text>
        </View>

        <View style={styles.medicinesSection}>
          <Text variant="label" tone="default" accessibilityRole="header" style={styles.sectionHeading}>
            {`Medicamentos confirmados (${prescription.medicines.length})`}
          </Text>

          {prescription.medicines.map((medicine, index) => {
            const reminder = findMedicineScheduleReminder(
              activePatient,
              prescription.id,
              medicine.id,
            );
            const hasSchedule = Boolean(reminder && reminder.enabled !== false);
            const expanded = isMedicineExpanded(medicine.id, index);

            const metadataItems = [
              medicine.strength
                ? { label: 'Concentración', value: medicine.strength }
                : null,
              medicine.quantity
                ? { label: 'Por toma', value: medicine.quantity }
                : null,
              medicine.intervalHours
                ? { label: 'Intervalo', value: `Cada ${medicine.intervalHours} h` }
                : null,
              medicine.days
                ? { label: 'Duración', value: `${medicine.days} días` }
                : null,
            ].filter((item): item is { label: string; value: string } => Boolean(item));

            const scheduleStateLabel = hasSchedule
              ? 'Horario configurado'
              : 'Sin horario configurado';

            const openSchedule = () =>
              router.push({
                pathname: '/(app)/horario/[prescriptionId]',
                params: {
                  prescriptionId: prescription.id,
                  medicamento: medicine.id,
                },
              });

            return (
              <View
                key={medicine.id}
                style={styles.accordionCard}
                testID={`prescription-med-accordion-${medicine.id}`}
              >
                <Pressable
                  testID={`prescription-med-toggle-${medicine.id}`}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  {...webOnly({ 'aria-expanded': expanded })}
                  onPress={() => toggleMedicine(medicine.id, index)}
                  style={({ pressed }) => [
                    styles.accordionSummary,
                    expanded && styles.accordionSummaryOpen,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.flexOne}>
                    <Text variant="headline" tone="default">
                      {medicine.name}
                    </Text>
                    <Text
                      variant="footnote"
                      tone={hasSchedule ? 'brand' : 'secondary'}
                      style={hasSchedule ? styles.semiboldText : undefined}
                    >
                      {scheduleStateLabel}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.chevronWrap,
                      expanded && styles.chevronWrapOpen,
                    ]}
                  >
                    <Icon name="chevron" size={size.iconSmall} tone="muted" />
                  </View>
                </Pressable>

                {expanded ? (
                  <View
                    style={styles.accordionBody}
                    testID={`prescription-med-body-${medicine.id}`}
                  >
                    {metadataItems.length > 0 ? (
                      <View style={styles.metaGrid}>
                        {metadataItems.map((meta) => (
                          <View key={meta.label} style={styles.metaCell}>
                            <Text variant="caption" tone="muted">
                              {meta.label}
                            </Text>
                            <Text
                              variant="label"
                              tone="default"
                              numeric
                              style={styles.semiboldText}
                            >
                              {meta.value}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {medicine.instruction ? (
                      <View style={styles.literalBox}>
                        <Text variant="caption" tone="muted">
                          Indicación literal registrada
                        </Text>
                        <Text variant="callout" tone="default">
                          {medicine.instruction}
                        </Text>
                      </View>
                    ) : null}

                    {/* CTA horario SOLO dentro de cada medicamento (pick-6d9cc512) */}
                    <View style={styles.medCtaRow}>
                      {hasSchedule ? (
                        <Button
                          testID={`prescription-med-cta-${medicine.id}`}
                          variant="ghost"
                          icon="clock"
                          label="Ver horario"
                          onPress={openSchedule}
                          style={styles.medCtaInline}
                        />
                      ) : (
                        <Button
                          testID={`prescription-med-cta-${medicine.id}`}
                          variant="primary"
                          icon="clock"
                          label="Configurar horario"
                          onPress={openSchedule}
                          style={styles.medCtaPrimary}
                        />
                      )}
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Tarjeta inferior de Original local */}
        {hasOriginalOnDevice ? (
          <Pressable
            testID="prescription-view-original"
            accessibilityRole="button"
            accessibilityLabel={`Ver original. ${originalStatusLabel(originalAvailability)}`}
            onPress={() =>
              router.push({
                pathname: '/(app)/original/[documentId]',
                params: { documentId: prescription.id, tipo: 'prescription' },
              })
            }
            style={({ pressed }) => [styles.originalCard, pressed && styles.rowPressed]}
          >
            <Text variant="label" tone="brand" style={styles.semiboldText}>
              Ver original
            </Text>
            <View style={styles.originalRight}>
              <Text variant="footnote" tone="secondary">
                {originalStatusLabel(originalAvailability)}
              </Text>
              <Icon name="chevron" size={size.iconSmall} tone="muted" />
            </View>
          </Pressable>
        ) : originalAvailability === 'checking' ? (
          <StateView kind="loading" inline title="Comprobando original local…" />
        ) : (
          <StateView kind="missing-original" inline />
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    padding: space[3] + 2,
    gap: space[1],
  },
  medicinesSection: {
    width: '100%',
    gap: space[2] + 2,
  },
  sectionHeading: {
    fontFamily: font.semibold,
  },
  accordionCard: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    overflow: 'hidden',
  },
  accordionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    minHeight: size.row,
    padding: space[3] + 2,
  },
  accordionSummaryOpen: {
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowPressed: {
    backgroundColor: color.canvas,
  },
  chevronWrap: {
    transform: [{ rotate: '90deg' }],
    flexShrink: 0,
  },
  chevronWrapOpen: {
    transform: [{ rotate: '-90deg' }],
  },
  accordionBody: {
    padding: space[3] + 2,
    gap: space[3],
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  metaCell: {
    minWidth: 132,
    flex: 1,
    gap: 2,
  },
  literalBox: {
    paddingLeft: space[3],
    borderLeftWidth: 3,
    borderLeftColor: color.brand,
    gap: 2,
  },
  medCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  medCtaInline: {
    alignSelf: 'flex-start',
  },
  medCtaPrimary: {
    alignSelf: 'flex-start',
  },
  originalCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    minHeight: size.row,
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  originalRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    flexShrink: 0,
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
