import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { clp } from '@/design/mobile/model';
import { CaptureSourceSheet } from '@/features/documents/CaptureSourceSheet';
import {
  documentKindLabel,
  formatDocumentShortDate,
  listUnifiedDocuments,
  originalStatusLabel,
  resolveDocumentOriginal,
  type DocumentFilterKind,
  type OriginalAvailability,
  type UnifiedDocumentEntry,
} from '@/features/documents/documentHelpers';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { AppHeader } from '@/features/shell/AppHeader';
import { SearchField } from '@/features/shell/SearchField';
import { Button, Dialog, Icon, ListRow, Screen, StateView, Text } from '@/ui/kit';
import { webOnly } from '@/ui/kit/internal';
import {
  budget as budgetTokens,
  color,
  elevation,
  font,
  layout,
  radius,
  size,
  space,
} from '@/ui/tokens';

const TYPE_FILTERS: readonly {
  readonly value: DocumentFilterKind;
  readonly label: string;
}[] = [
  { value: 'all', label: 'Todos' },
  { value: 'budget', label: 'Presupuesto' },
  { value: 'prescription', label: 'Receta' },
  { value: 'xray', label: 'Radiografía' },
  { value: 'other', label: 'Otro' },
];

function parseTypeParam(raw: string): DocumentFilterKind {
  if (raw === 'budget' || raw === 'prescription' || raw === 'xray' || raw === 'other') {
    return raw;
  }
  return 'all';
}

function DocumentFooterCard({
  entry,
  availability,
  hasReminderWarning,
  nowMs,
  onPress,
}: {
  readonly entry: UnifiedDocumentEntry;
  readonly availability: OriginalAvailability;
  readonly hasReminderWarning: boolean;
  readonly nowMs: number;
  readonly onPress: () => void;
}) {
  const shortDate = formatDocumentShortDate(entry.dateIso, nowMs);
  const originalLabel = originalStatusLabel(availability);
  const kindLabel = documentKindLabel(entry.kind);

  if (entry.kind === 'budget' && entry.budgetSummary) {
    const summary = entry.budgetSummary;
    const hasBalance = summary.balance > 0;
    const infoText = `${summary.doneCount} de ${summary.totalProcedures} realizadas · Total ${clp(summary.total)}`;
    const statusText = hasBalance
      ? `Saldo ${clp(summary.balance)}`
      : `Pagado ${clp(summary.paid)}`;

    return (
      <Pressable
        testID={`document-card-${entry.recordKey}`}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.docCard, pressed && styles.docCardPressed]}
      >
        <View style={styles.cardLine}>
          <Text variant="caption" style={[styles.typeLabel, styles.budgetTypeLabel]}>
            {kindLabel}
          </Text>
          <Text variant="footnote" tone="secondary" numeric style={styles.dateLabel}>
            {shortDate}
          </Text>
        </View>

        <Text variant="body" tone="default" numberOfLines={2} style={styles.docTitle}>
          {entry.title}
        </Text>

        <Text variant="footnote" tone="secondary" numberOfLines={1} numeric>
          {infoText}
        </Text>

        <View style={styles.cardFoot}>
          <View
            style={[
              styles.flagPill,
              hasBalance ? styles.flagPillBudget : styles.flagPillBrand,
            ]}
          >
            <Text
              variant="caption"
              numeric
              style={[
                styles.flagPillText,
                hasBalance ? styles.flagPillBudgetText : styles.flagPillBrandText,
              ]}
            >
              {statusText}
            </Text>
          </View>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {originalLabel}
          </Text>
        </View>
      </Pressable>
    );
  }

  if (entry.kind === 'prescription') {
    const medsText =
      entry.medicineNames && entry.medicineNames.length > 0
        ? entry.medicineNames.join(' + ')
        : entry.subtitle;
    const totalMeds = entry.totalMedicinesCount ?? 0;
    const pendingMeds = entry.unscheduledMedicinesCount ?? 0;
    const pillLabel =
      totalMeds === 0
        ? 'Sin medicamentos'
        : pendingMeds > 0
          ? pendingMeds === 1
            ? '1 pendiente'
            : `${pendingMeds} pendientes`
          : 'Todos listos';

    return (
      <Pressable
        testID={`document-card-${entry.recordKey}`}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.docCard, pressed && styles.docCardPressed]}
      >
        <View style={styles.cardLine}>
          <Text variant="caption" style={styles.typeLabel}>
            {kindLabel}
          </Text>
          <Text variant="footnote" tone="secondary" numeric style={styles.dateLabel}>
            {shortDate}
          </Text>
        </View>

        <Text variant="body" tone="default" numberOfLines={2} style={styles.docTitle}>
          {entry.title}
        </Text>

        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          {medsText}
        </Text>

        <View style={styles.cardFoot}>
          <View style={styles.footLeftGroup}>
            <View style={[styles.flagPill, styles.flagPillBrand]}>
              <Text variant="caption" numeric style={[styles.flagPillText, styles.flagPillBrandText]}>
                {pillLabel}
              </Text>
            </View>
            {hasReminderWarning ? (
              <Text variant="caption" tone="danger" style={styles.semiboldText}>
                Revisar aviso
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }

  const isXray = entry.kind === 'xray';
  const infoText = isXray ? 'Estudio de imagen' : 'Documento adjunto';

  return (
    <Pressable
      testID={`document-card-${entry.recordKey}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.docCard, pressed && styles.docCardPressed]}
    >
      <View style={styles.cardLine}>
        <Text variant="caption" style={styles.typeLabel}>
          {kindLabel}
        </Text>
        <Text variant="footnote" tone="secondary" numeric style={styles.dateLabel}>
          {shortDate}
        </Text>
      </View>

      <Text variant="body" tone="default" numberOfLines={2} style={styles.docTitle}>
        {entry.title}
      </Text>

      <Text variant="footnote" tone="secondary" numberOfLines={1}>
        {infoText}
      </Text>

      <View style={styles.cardFoot}>
        <Text variant="caption" style={styles.flagPlainText}>
          {originalLabel}
        </Text>
      </View>
    </Pressable>
  );
}

export default function DocumentsTabScreen() {
  const { activePatient, persistence, storageScope } = useAppSession();
  const params = useLocalSearchParams<{
    q?: string | string[];
    tipo?: string | string[];
  }>();

  const urlQuery = readSingleParam(params.q);
  const activeFilter = parseTypeParam(readSingleParam(params.tipo));
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [nowMs] = useState(() => Date.now());
  const [availabilityMap, setAvailabilityMap] = useState<
    Record<string, OriginalAvailability>
  >({});
  const [filesPolicyOpen, setFilesPolicyOpen] = useState(false);
  const [scanSheetOpen, setScanSheetOpen] = useState(false);

  const documents = useMemo(
    () => (activePatient ? listUnifiedDocuments(activePatient) : []),
    [activePatient],
  );

  // Detecta si alguna receta tiene un aviso con error o permiso pendiente
  const rxWarningIds = useMemo(() => {
    const set = new Set<string>();
    for (const reminder of activePatient?.reminders ?? []) {
      if (
        reminder.sourceId &&
        reminder.enabled !== false &&
        (reminder.nativeStatus === 'error' || reminder.nativeStatus === 'denied')
      ) {
        set.add(reminder.sourceId);
      }
    }
    return set;
  }, [activePatient]);

  useEffect(() => {
    let mounted = true;
    if (documents.length === 0) {
      return;
    }

    const run = async () => {
      const results = await Promise.all(
        documents.map(async (entry) => {
          const resolved = await resolveDocumentOriginal(
            storageScope,
            entry.recordKey,
            entry.rawImage,
          );
          const availability: OriginalAvailability =
            resolved.status === 'device'
              ? 'device'
              : resolved.status === 'sample'
                ? 'sample'
                : 'confirmed-only';
          return [entry.recordKey, availability] as const;
        }),
      );
      if (!mounted) return;
      setAvailabilityMap(Object.fromEntries(results));
    };

    void run();
    return () => {
      mounted = false;
    };
  }, [documents, storageScope]);

  const handleQueryChange = (next: string) => {
    setSearchQuery(next);
    router.setParams({ q: next.trim() || undefined });
  };

  const handleFilterChange = (next: DocumentFilterKind) => {
    router.setParams({ tipo: next === 'all' ? undefined : next });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasFilter = activeFilter !== 'all' || normalizedQuery.length > 0;

  const filteredDocuments = useMemo(() => {
    return documents.filter((entry) => {
      if (activeFilter !== 'all' && entry.kind !== activeFilter) return false;
      if (normalizedQuery && !entry.searchText.includes(normalizedQuery)) return false;
      return true;
    });
  }, [activeFilter, documents, normalizedQuery]);

  const handleClearFilters = () => {
    setSearchQuery('');
    router.setParams({ q: undefined, tipo: undefined });
  };

  return (
    <View style={styles.root}>
      <AppHeader />

      {/* Búsqueda + pestañas subrayadas desplazables fuera del scroll */}
      <View style={styles.fixedBar}>
        <View style={styles.fixedBarInner}>
          <SearchField
            testID="documents-search-input"
            value={searchQuery}
            onChangeText={handleQueryChange}
            placeholder="Buscar documentos…"
            accessibilityLabel="Buscar documentos"
          />

          <View
            style={styles.tabRailOuter}
            accessibilityRole="tablist"
            accessibilityLabel="Tipo de documento"
            {...webOnly({ role: 'tablist', 'aria-label': 'Tipo de documento' })}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabRail}
            >
              {TYPE_FILTERS.map((item) => {
                const isSelected = activeFilter === item.value;
                const tabLabel =
                  item.value === 'all' && documents.length > 0
                    ? `Todos (${documents.length})`
                    : item.label;
                return (
                  <Pressable
                    key={item.value}
                    testID={`documents-filter-${item.value}`}
                    accessibilityRole="tab"
                    accessibilityLabel={tabLabel}
                    accessibilityState={{ selected: isSelected }}
                    {...webOnly({
                      role: 'tab',
                      'aria-selected': isSelected,
                    })}
                    onPress={() => handleFilterChange(item.value)}
                    style={({ pressed }) => [
                      styles.underlineTab,
                      isSelected && styles.underlineTabActive,
                      pressed && !isSelected && styles.underlineTabPressed,
                    ]}
                  >
                    <Text
                      variant="label"
                      tone={isSelected ? 'brand' : 'secondary'}
                      numberOfLines={1}
                      style={[
                        styles.underlineTabText,
                        isSelected && styles.underlineTabTextActive,
                      ]}
                    >
                      {tabLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </View>

      <Screen
        scroll
        {...(documents.length > 0 || hasFilter
          ? { contentContainerStyle: styles.scrollWithFab }
          : {})}
      >
        {filteredDocuments.length > 0 ? (
          <View style={styles.cardsStack} testID="documents-cards-stack">
            {filteredDocuments.map((entry) => (
              <DocumentFooterCard
                key={entry.recordKey}
                entry={entry}
                availability={availabilityMap[entry.recordKey] ?? 'checking'}
                hasReminderWarning={
                  entry.kind === 'prescription' && rxWarningIds.has(entry.id)
                }
                nowMs={nowMs}
                onPress={() => router.push(entry.route as never)}
              />
            ))}
          </View>
        ) : hasFilter ? (
          <StateView
            kind="filtered"
            title="Sin documentos para este filtro"
            body={
              normalizedQuery && activeFilter !== 'all'
                ? `No encontramos registros de tipo ${documentKindLabel(activeFilter).toLowerCase()} que coincidan con «${searchQuery.trim()}».`
                : normalizedQuery
                  ? `No encontramos documentos que coincidan con «${searchQuery.trim()}».`
                  : activeFilter !== 'all'
                    ? `Todavía no hay documentos de tipo ${documentKindLabel(activeFilter).toLowerCase()}.`
                    : 'No encontramos documentos para el filtro activo.'
            }
            action={{
              label: 'Quitar filtro',
              onPress: handleClearFilters,
            }}
          />
        ) : (
          <StateView
            kind="empty"
            icon="documents"
            title="Tu carpeta está vacía"
            body="Escanea presupuestos, recetas o radiografías para tenerlos siempre a mano. Las fotos originales se conservan solo en este dispositivo."
            action={{
              label: 'Escanear documento',
              onPress: () => setScanSheetOpen(true),
            }}
          />
        )}

        {/* Ayuda ¿Dónde quedan mis archivos? */}
        <View style={styles.whereFilesWrap}>
          <Button
            testID="documents-where-files-button"
            variant="ghost"
            icon="shield"
            label="¿Dónde quedan mis archivos?"
            onPress={() => setFilesPolicyOpen(true)}
            style={styles.whereFilesBtn}
          />
        </View>
      </Screen>

      {documents.length > 0 || hasFilter ? (
        <View style={[styles.fabAnchor, { pointerEvents: 'box-none' }]}>
          <Button
            testID="documents-scan-fab"
            variant="fab"
            icon="camera"
            label="Escanear"
            accessibilityLabel="Escanear documento"
            onPress={() => setScanSheetOpen(true)}
          />
        </View>
      ) : null}

      {/* Modal ¿Dónde quedan mis archivos? con política ADR-001 vigente */}
      <Dialog
        testID="documents-where-files-dialog"
        variant="info"
        open={filesPolicyOpen}
        onClose={() => setFilesPolicyOpen(false)}
        title="¿Dónde quedan mis archivos?"
        secondaryAction={{
          label: 'Ir a privacidad',
          onPress: () => {
            setFilesPolicyOpen(false);
            router.push('/(app)/perfil/privacidad');
          },
        }}
        primaryAction={{
          label: 'Entendido',
          onPress: () => setFilesPolicyOpen(false),
        }}
      >
        <Text variant="callout" tone="secondary">
          Los datos confirmados y sus archivos originales se tratan por separado.
        </Text>

        <View style={styles.policyList}>
          <ListRow
            title="Datos estructurados confirmados"
            subtitle={
              persistence === 'remote'
                ? 'Piezas, citas, tratamientos, prestaciones, abonos y recetas que confirmes se sincronizan de forma privada en tu cuenta.'
                : 'En modo demostración local, tus datos confirmados se guardan solo en este equipo.'
            }
            leading={<Icon name="shield" size={size.iconSmall} tone="brand" />}
            trailing="none"
            divider
          />
          <ListRow
            title="Originales y audios: solo en este dispositivo"
            subtitle="Las fotos de presupuestos, recetas, radiografías y grabaciones permanecen únicamente en este equipo. Nunca se suben a la nube."
            leading={<Icon name="device" size={size.iconSmall} tone="default" />}
            trailing="none"
            divider
          />
          <ListRow
            title="Lectura asistida (OCR) con confirmación"
            subtitle="Toda lectura genera una propuesta revisable que nunca se guarda sin tu confirmación explícita."
            leading={<Icon name="documents" size={size.iconSmall} tone="muted" />}
            trailing="none"
          />
        </View>

        <Text variant="footnote" tone="muted">
          Si borras los datos del navegador o cambias de dispositivo, los archivos originales locales no se recuperan automáticamente, pero tus datos confirmados siguen disponibles.
        </Text>
      </Dialog>

      {/* BottomSheet de origen de escaneo */}
      <CaptureSourceSheet
        open={scanSheetOpen}
        onClose={() => setScanSheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  fixedBar: {
    backgroundColor: color.canvas,
    paddingHorizontal: layout.gutter,
    paddingTop: space[3],
  },
  fixedBarInner: {
    width: '100%',
    maxWidth: layout.maxContent,
    alignSelf: 'center',
    gap: space[2],
  },
  tabRailOuter: {
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  tabRail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  underlineTab: {
    minHeight: 44,
    paddingHorizontal: space[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  underlineTabActive: {
    borderBottomColor: color.brand,
  },
  underlineTabPressed: {
    opacity: 0.72,
  },
  underlineTabText: {
    fontFamily: font.medium,
  },
  underlineTabTextActive: {
    fontFamily: font.semibold,
  },
  scrollWithFab: {
    paddingBottom: size.controlLarge + space[10],
  },
  cardsStack: {
    gap: space[2],
  },
  docCard: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
    padding: space[3],
    gap: space[1],
  },
  docCardPressed: {
    backgroundColor: color.canvas,
  },
  cardLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  typeLabel: {
    fontFamily: font.semibold,
    color: color.inkSecondary,
  },
  budgetTypeLabel: {
    color: budgetTokens.ink,
  },
  dateLabel: {
    flexShrink: 0,
  },
  docTitle: {
    fontFamily: font.semibold,
    color: color.ink,
  },
  cardFoot: {
    borderTopWidth: 1,
    borderTopColor: color.line,
    marginTop: space[1],
    paddingTop: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    flexWrap: 'wrap',
  },
  footLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    flexWrap: 'wrap',
  },
  flagPill: {
    borderRadius: radius.control,
    borderCurve: 'continuous',
    paddingHorizontal: space[2],
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  flagPillBrand: {
    backgroundColor: color.brandSoft,
  },
  flagPillBudget: {
    backgroundColor: budgetTokens.soft,
  },
  flagPillText: {
    fontFamily: font.semibold,
  },
  flagPillBrandText: {
    color: color.brandInk,
  },
  flagPillBudgetText: {
    color: budgetTokens.ink,
  },
  flagPlainText: {
    fontFamily: font.semibold,
    color: color.inkSecondary,
  },
  whereFilesWrap: {
    width: '100%',
    alignItems: 'center',
  },
  whereFilesBtn: {
    width: '100%',
  },
  policyList: {
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fabAnchor: {
    position: 'absolute',
    right: layout.gutter,
    bottom: space[4],
    alignItems: 'flex-end',
  },
});
