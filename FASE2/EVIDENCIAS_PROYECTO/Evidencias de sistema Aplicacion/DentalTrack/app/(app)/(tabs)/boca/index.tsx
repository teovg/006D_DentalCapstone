import { useCallback, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import type { PatientTooth, ToothStatus } from '@/domain/teeth/types';
import { AnatomicalOdontogram } from '@/features/odontogram/AnatomicalOdontogram';
import {
  QUADRANT_META,
  QUADRANT_ORDER,
  quadrantForTooth,
  TOOTH_CROWN_VISUAL,
  type OdontogramNotation,
  type QuadrantNumber,
} from '@/features/odontogram/odontogramAdapter';
import { ToothDetailSheet } from '@/features/odontogram/ToothDetailSheet';
import { AppHeader } from '@/features/shell/AppHeader';
import {
  Icon,
  InfoTip,
  Screen,
  Section,
  Segmented,
  StatusBadge,
  Text,
  type SegmentedOption,
} from '@/ui/kit';
import { budget, color, layout, radius, size, space } from '@/ui/tokens';

type BocaViewMode = 'mapa' | 'lista';

const VIEW_OPTIONS: readonly SegmentedOption<BocaViewMode>[] = [
  { value: 'mapa', label: 'Mapa', accessibilityLabel: 'Vista de mapa anatómico' },
  { value: 'lista', label: 'Lista', accessibilityLabel: 'Vista de lista por cuadrante' },
];

const NOTATION_OPTIONS: readonly SegmentedOption<OdontogramNotation>[] = [
  { value: 'fdi', label: 'FDI', accessibilityLabel: 'Numeración FDI (ISO 3950)' },
  { value: 'universal', label: 'Universal', accessibilityLabel: 'Numeración Universal (ADA)' },
];

const LEGEND_STATUSES: readonly Exclude<ToothStatus, 'healthy'>[] = [
  'observation',
  'in_treatment',
  'urgent',
  'missing',
];

function parseViewParam(value: string | string[] | undefined): BocaViewMode {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'lista' ? 'lista' : 'mapa';
}

function parseStringParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.trim().length > 0 ? raw : null;
}

export default function OdontogramTabScreen() {
  const { activePatient, teeth, workspace } = useAppSession();
  const params = useLocalSearchParams<{
    vista?: string | string[];
    pieza?: string | string[];
  }>();

  const viewMode = parseViewParam(params.vista);
  const selectedId = parseStringParam(params.pieza);
  const [openSheetToothId, setOpenSheetToothId] = useState<string | null>(null);

  const accountNumbering: OdontogramNotation =
    workspace?.numbering === 'universal' ? 'universal' : 'fdi';
  const [notationOverride, setNotationOverride] = useState<{
    readonly base: OdontogramNotation;
    readonly value: OdontogramNotation;
  } | null>(null);

  const notation: OdontogramNotation =
    notationOverride && notationOverride.base === accountNumbering
      ? notationOverride.value
      : accountNumbering;

  const handleNotationChange = useCallback(
    (next: OdontogramNotation) => {
      setNotationOverride({ base: accountNumbering, value: next });
    },
    [accountNumbering],
  );

  const handleViewModeChange = useCallback((next: BocaViewMode) => {
    router.setParams({ vista: next });
  }, []);

  const handleSelectTooth = useCallback((toothId: string) => {
    router.setParams({ pieza: toothId });
    setOpenSheetToothId(toothId);
  }, []);

  const handleCloseToothSheet = useCallback(() => {
    setOpenSheetToothId(null);
  }, []);

  const markedTotal = useMemo(
    () => teeth.filter((tooth) => tooth.status !== 'healthy').length,
    [teeth],
  );
  const budgetedTotal = useMemo(
    () => teeth.filter((tooth) => (tooth.budgetedProcedureCount ?? 0) > 0).length,
    [teeth],
  );

  const teethByQuadrant = useMemo(() => {
    const groups: Record<QuadrantNumber, PatientTooth[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
    };
    for (const tooth of teeth) {
      groups[quadrantForTooth(tooth)].push(tooth);
    }
    return groups;
  }, [teeth]);

  return (
    <View style={styles.root}>
      <AppHeader />

      {/* Controles fijos fuera del scroll: Mapa|Lista, FDI|Universal y leyenda visible a simple vista */}
      <View style={styles.fixedBar}>
        <View style={styles.fixedBarInner}>
          <View style={styles.controlsRow}>
            <View style={styles.controlSlotView}>
              <Segmented
                options={VIEW_OPTIONS}
                value={viewMode}
                onChange={handleViewModeChange}
                role="tabs"
                accessibilityLabel="Modo de visualización de Mi boca"
              />
            </View>
            <View style={styles.controlSlotNotation}>
              <Segmented
                options={NOTATION_OPTIONS}
                value={notation}
                onChange={handleNotationChange}
                role="choice"
                accessibilityLabel="Notación dental en pantalla"
              />
            </View>
          </View>

          <View style={styles.legendCard} testID="boca-color-legend">
            <View style={styles.legendGrid}>
              {LEGEND_STATUSES.map((status) => {
                const visual = TOOTH_CROWN_VISUAL[status];
                return (
                  <View key={status} style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendSwatch,
                        {
                          backgroundColor: visual.fillColor,
                          borderColor: visual.outlineColor,
                        },
                      ]}
                    />
                    <Text variant="caption" tone="default" style={styles.legendLabel}>
                      {visual.label}
                    </Text>
                  </View>
                );
              })}
              {viewMode === 'lista' ? (
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendSwatch,
                      {
                        backgroundColor: budget.soft,
                        borderColor: budget.mark,
                      },
                    ]}
                  />
                  <Text variant="caption" tone="default" style={styles.legendLabel}>
                    {budget.label}
                  </Text>
                </View>
              ) : null}
            </View>

            <InfoTip
              title="Sobre el mapa dental"
              body="Cada estado clínico cambia el color de la pieza completa. «Sin hallazgos registrados» se muestra como corona blanca natural y no certifica salud dental. Las 32 piezas permanecen visibles y seleccionables incluso si marcas alguna como ausente. Las prestaciones presupuestadas se consultan en la lista o en el detalle de la pieza y nunca cambian el estado clínico."
              accessibilityLabel="Información sobre la leyenda del mapa dental"
              style={styles.legendInfoButton}
            />
          </View>
        </View>
      </View>

      <Screen scroll>
        {viewMode === 'mapa' ? (
          <View style={styles.mapBlock}>
            <AnatomicalOdontogram
              teeth={teeth}
              notation={notation}
              selectedId={selectedId}
              onSelectTooth={handleSelectTooth}
              testID="anatomical-odontogram"
            />

            {markedTotal === 0 && budgetedTotal === 0 ? (
              <Text variant="footnote" tone="secondary" style={styles.centerNote}>
                Sin hallazgos registrados. Toca cualquier pieza para ver su detalle o añadir una nota personal.
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={styles.listBlock}>
            {QUADRANT_ORDER.map((q) => {
              const items = teethByQuadrant[q];
              return (
                <Section key={q} title={QUADRANT_META[q].label} inset>
                  {items.map((tooth, index) => {
                    const code = tooth[notation];
                    const budgetCount = tooth.budgetedProcedureCount ?? 0;
                    const isSelected = selectedId === tooth.id;
                    const personalNote = activePatient?.toothNotes?.[tooth.id]?.trim();
                    const hasBadges = tooth.status !== 'healthy' || budgetCount > 0;
                    const noteText =
                      personalNote ||
                      (!hasBadges ? 'Sin hallazgos registrados' : undefined);

                    return (
                      <View key={tooth.id}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => handleSelectTooth(tooth.id)}
                          style={({ pressed }) => [
                            styles.toothListRow,
                            pressed && styles.toothListRowPressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.codeBadge,
                              isSelected && styles.codeBadgeSelected,
                            ]}
                          >
                            <Text
                              variant="label"
                              tone={isSelected ? 'brand' : 'default'}
                              numeric
                            >
                              {code}
                            </Text>
                          </View>

                          <View style={styles.toothListBody}>
                            <Text variant="label" tone="default">
                              {tooth.name}
                            </Text>
                            {hasBadges ? (
                              <View style={styles.rowBadges}>
                                {tooth.status !== 'healthy' ? (
                                  <StatusBadge kind={tooth.status} size="sm" />
                                ) : null}
                                {budgetCount > 0 ? (
                                  <StatusBadge
                                    kind="budget"
                                    size="sm"
                                    label={
                                      budgetCount === 1
                                        ? '1 presupuestada'
                                        : `${budgetCount} presupuestadas`
                                    }
                                  />
                                ) : null}
                              </View>
                            ) : null}
                            {noteText ? (
                              <Text
                                variant="footnote"
                                tone="secondary"
                                numberOfLines={2}
                              >
                                {noteText}
                              </Text>
                            ) : null}
                          </View>

                          <Icon
                            name="chevron"
                            size={size.iconSmall}
                            tone="muted"
                          />
                        </Pressable>
                        {index < items.length - 1 ? (
                          <View style={styles.toothListDivider} />
                        ) : null}
                      </View>
                    );
                  })}
                </Section>
              );
            })}
          </View>
        )}
      </Screen>

      <ToothDetailSheet
        toothId={openSheetToothId}
        open={Boolean(openSheetToothId)}
        onClose={handleCloseToothSheet}
        notationOverride={notation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  fixedBar: {
    width: '100%',
    backgroundColor: color.canvas,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  fixedBarInner: {
    width: '100%',
    maxWidth: layout.maxContent,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    paddingTop: space[3],
    paddingBottom: space[3],
    gap: space[2],
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  controlSlotView: {
    flexGrow: 0.9,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 132,
  },
  controlSlotNotation: {
    flexGrow: 1.25,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 170,
  },
  legendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: color.raised,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    paddingLeft: space[3],
    paddingRight: space[1],
    paddingVertical: space[2],
  },
  legendGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[3],
    rowGap: space[2],
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  legendSwatch: {
    width: space[3],
    height: space[3],
    borderRadius: space[1],
    borderCurve: 'continuous',
    borderWidth: 1.5,
    flexShrink: 0,
  },
  legendLabel: {
    flexShrink: 0,
  },
  legendInfoButton: {
    flexShrink: 0,
  },
  mapBlock: {
    gap: space[2],
    paddingBottom: space[6],
  },
  centerNote: {
    textAlign: 'center',
  },
  listBlock: {
    gap: layout.section,
  },
  codeBadge: {
    width: space[10],
    minHeight: space[10],
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeBadgeSelected: {
    backgroundColor: color.brandSoft,
  },
  toothListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.row,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[3],
    backgroundColor: color.raised,
  },
  toothListRowPressed: {
    backgroundColor: color.sunken,
  },
  toothListBody: {
    flex: 1,
    gap: space[1],
  },
  toothListDivider: {
    height: 1,
    marginLeft: space[4] + space[10] + space[3],
    backgroundColor: color.line,
  },
  rowBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    flexWrap: 'wrap',
  },
});
