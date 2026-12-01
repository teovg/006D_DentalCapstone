import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { permanentTeeth } from '@/domain/teeth/catalog';
import type { ToothIdentity } from '@/domain/teeth/types';
import {
  QUADRANT_META,
  QUADRANT_ORDER,
  quadrantForTooth,
  toothFullLocation,
  type OdontogramNotation,
  type QuadrantNumber,
} from '@/features/odontogram/odontogramAdapter';
import { Button, Text } from '@/ui/kit';
import { color, radius, size, space } from '@/ui/tokens';

export interface ToothPickerProps {
  readonly selectedIds: readonly string[];
  readonly notation: OdontogramNotation;
  readonly onChange: (nextIds: string[]) => void;
  readonly disabled?: boolean;
  readonly testID?: string;
}

export function ToothPicker({
  selectedIds,
  notation,
  onChange,
  disabled = false,
  testID,
}: ToothPickerProps) {
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const byQuadrant = useMemo(() => {
    const groups: Record<QuadrantNumber, ToothIdentity[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
    };
    for (const tooth of permanentTeeth) {
      groups[quadrantForTooth(tooth)].push(tooth);
    }
    return groups;
  }, []);

  const toggleTooth = (toothId: string) => {
    if (disabled) return;
    if (selectedSet.has(toothId)) {
      onChange(selectedIds.filter((id) => id !== toothId));
    } else {
      onChange([...selectedIds, toothId]);
    }
  };

  return (
    <View style={styles.root} testID={testID}>
      <View style={styles.summaryRow}>
        <Text variant="footnote" tone="secondary" numeric>
          {selectedIds.length === 0
            ? 'Ninguna pieza seleccionada'
            : selectedIds.length === 1
              ? '1 pieza seleccionada'
              : `${selectedIds.length} piezas seleccionadas`}
        </Text>
        {selectedIds.length > 0 ? (
          <Button
            variant="ghost"
            label="Limpiar"
            disabled={disabled}
            onPress={() => onChange([])}
          />
        ) : null}
      </View>

      {QUADRANT_ORDER.map((quadrant) => {
        const meta = QUADRANT_META[quadrant];
        const teeth = byQuadrant[quadrant];
        return (
          <View key={quadrant} style={styles.quadrantGroup}>
            <Text variant="footnote" tone="muted">
              {meta.label}
            </Text>
            <View style={styles.chipGrid}>
              {teeth.map((tooth) => {
                const selected = selectedSet.has(tooth.id);
                const code = tooth[notation];
                return (
                  <Pressable
                    key={tooth.id}
                    disabled={disabled}
                    onPress={() => toggleTooth(tooth.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Pieza ${code}, ${tooth.name} ${toothFullLocation(tooth)}`}
                    accessibilityState={{ selected, disabled }}
                    style={({ pressed }) => [
                      styles.toothPill,
                      selected ? styles.toothPillSelected : styles.toothPillDefault,
                      pressed && !disabled && styles.toothPillPressed,
                      disabled && styles.disabled,
                    ]}
                  >
                    <Text
                      variant="label"
                      tone={selected ? 'brand' : 'default'}
                      numeric
                    >
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space[4],
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  quadrantGroup: {
    gap: space[2],
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  toothPill: {
    minWidth: size.touch,
    minHeight: size.touch,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toothPillDefault: {
    backgroundColor: color.raised,
    borderColor: color.line,
  },
  toothPillSelected: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  toothPillPressed: {
    backgroundColor: color.sunken,
  },
  disabled: {
    opacity: 0.45,
  },
});
