import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppSession } from '@/app/AppSessionProvider';
import { clp, updatePatient } from '@/design/mobile/model';
import { permanentTeeth } from '@/domain/teeth/catalog';
import type { ToothStatus } from '@/domain/teeth/types';
import {
  monthKeyFromIso,
  monthTitleFromKey,
  shortMonthYearLabel,
} from '@/features/followup/followupHelpers';
import { MonthYearPickerDialog } from '@/features/followup/MonthYearPickerDialog';
import { TOOTH_CROWN_VISUAL } from '@/features/odontogram/odontogramAdapter';
import { OptionSelect, type OptionSelectItem } from '@/features/shell/OptionSelect';
import {
  Button,
  Dialog,
  Icon,
  InfoTip,
  ListRow,
  Section,
  Segmented,
  StateView,
  StatusBadge,
  Text,
  TextField,
  type SegmentedOption,
} from '@/ui/kit';
import { hitSlopVertical, useReducedMotion, webOnly } from '@/ui/kit/internal';
import { clinical, color, elevation, font, layout, radius, size, space } from '@/ui/tokens';

const FILTER_CHIP_HEIGHT = 32;
const FILTER_CHIP_HIT_SLOP = hitSlopVertical(FILTER_CHIP_HEIGHT);

type DetailTab = 'activity' | 'budget' | 'notes';

const DETAIL_TABS: readonly SegmentedOption<DetailTab>[] = [
  { value: 'activity', label: 'Actividad' },
  { value: 'budget', label: 'Presupuesto' },
  { value: 'notes', label: 'Notas' },
];

const STATUS_OPTIONS: readonly OptionSelectItem<ToothStatus>[] = [
  {
    value: 'healthy',
    label: 'Sin hallazgos registrados',
    swatch: {
      fillColor: TOOTH_CROWN_VISUAL.healthy.fillColor,
      outlineColor: TOOTH_CROWN_VISUAL.healthy.outlineColor,
    },
  },
  {
    value: 'observation',
    label: clinical.observation.label,
    swatch: {
      fillColor: TOOTH_CROWN_VISUAL.observation.fillColor,
      outlineColor: TOOTH_CROWN_VISUAL.observation.outlineColor,
    },
  },
  {
    value: 'in_treatment',
    label: clinical.in_treatment.label,
    swatch: {
      fillColor: TOOTH_CROWN_VISUAL.in_treatment.fillColor,
      outlineColor: TOOTH_CROWN_VISUAL.in_treatment.outlineColor,
    },
  },
  {
    value: 'urgent',
    label: clinical.urgent.label,
    swatch: {
      fillColor: TOOTH_CROWN_VISUAL.urgent.fillColor,
      outlineColor: TOOTH_CROWN_VISUAL.urgent.outlineColor,
    },
  },
  {
    value: 'missing',
    label: clinical.missing.label,
    swatch: {
      fillColor: TOOTH_CROWN_VISUAL.missing.fillColor,
      outlineColor: TOOTH_CROWN_VISUAL.missing.outlineColor,
    },
  },
];

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]:not([aria-disabled="true"])',
].join(', ');

interface WebElementLike {
  focus?: () => void;
  querySelectorAll?: (selector: string) => Iterable<WebElementLike>;
  contains?: (node: unknown) => boolean;
}

function getFocusableElements(container: WebElementLike | null): WebElementLike[] {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

function isValidDate(value: string): boolean {
  return Number.isFinite(new Date(value).getTime());
}

function formatDate(iso: string): string {
  if (!isValidDate(iso)) return 'Fecha por revisar';
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatTime(iso: string): string {
  if (!isValidDate(iso)) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

export interface ToothDetailSheetProps {
  readonly toothId: string | null;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly notationOverride?: 'fdi' | 'universal';
}

export function ToothDetailSheet({
  toothId,
  open,
  onClose,
  notationOverride,
}: ToothDetailSheetProps) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const sheetRef = useRef<View | null>(null);
  const previousFocusRef = useRef<WebElementLike | null>(null);

  const { activePatient, workspace, commitWorkspace, setDirty } = useAppSession();

  const tooth = useMemo(
    () => (toothId ? permanentTeeth.find((item) => item.id === toothId) ?? null : null),
    [toothId],
  );

  const numbering =
    notationOverride ?? (workspace?.numbering === 'universal' ? 'universal' : 'fdi');
  const existingState = tooth ? activePatient?.toothStates[tooth.id] : undefined;
  const savedStatus: ToothStatus = existingState?.status ?? 'healthy';
  const savedNote = tooth
    ? (activePatient?.toothNotes?.[tooth.id] ?? existingState?.note ?? '')
    : '';

  const scopeKey = `${activePatient?.id ?? ''}:${tooth?.id ?? ''}`;
  const [draftState, setDraftState] = useState<{
    readonly scopeKey: string;
    readonly status: ToothStatus;
    readonly note: string;
    readonly error: string | null;
    readonly notice: string | null;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('activity');
  const [monthFilterState, setMonthFilterState] = useState<{
    readonly scopeKey: string;
    readonly period: string;
  } | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const busyRef = useRef(false);
  const [nowMs] = useState(() => Date.now());

  const selectedMonth =
    monthFilterState && monthFilterState.scopeKey === scopeKey
      ? monthFilterState.period
      : 'all';

  const activeDraft =
    draftState && draftState.scopeKey === scopeKey ? draftState : null;
  const statusDraft = activeDraft ? activeDraft.status : savedStatus;
  const noteDraft = activeDraft ? activeDraft.note : savedNote;
  const saveError = activeDraft ? activeDraft.error : null;
  const savedNotice = activeDraft ? activeDraft.notice : null;

  const statusChanged = statusDraft !== savedStatus;
  const noteChanged = noteDraft !== savedNote;
  const hasChanges = open && (statusChanged || noteChanged);

  useEffect(() => {
    setDirty(hasChanges);
    return () => setDirty(false);
  }, [hasChanges, setDirty]);

  const handleRequestClose = useCallback(() => {
    if (busyRef.current) return;
    if (hasChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    setDraftState(null);
    setMonthFilterState(null);
    setMonthPickerOpen(false);
    setActiveTab('activity');
    onClose();
  }, [hasChanges, onClose]);

  const handleConfirmDiscard = useCallback(() => {
    setConfirmDiscardOpen(false);
    setDraftState(null);
    setMonthFilterState(null);
    setMonthPickerOpen(false);
    setActiveTab('activity');
    setDirty(false);
    onClose();
  }, [onClose, setDirty]);

  // Foco atrapado, Escape y retorno de foco en web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!open || confirmDiscardOpen || monthPickerOpen) return;

    previousFocusRef.current = document.activeElement as unknown as WebElementLike | null;

    const rafId = requestAnimationFrame(() => {
      const sheetNode = sheetRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(sheetNode);
      const first = focusables[0];
      if (first && typeof first.focus === 'function') {
        first.focus();
      } else {
        sheetNode?.focus?.();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleRequestClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const sheetNode = sheetRef.current as unknown as WebElementLike | null;
      const focusables = getFocusableElements(sheetNode);
      if (focusables.length === 0) {
        event.preventDefault();
        sheetNode?.focus?.();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as unknown as WebElementLike | null;
      const inside = Boolean(sheetNode?.contains?.(active));
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last?.focus?.();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first?.focus?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    };
  }, [confirmDiscardOpen, handleRequestClose, monthPickerOpen, open]);

  const handleCancelDraft = useCallback(() => {
    if (busyRef.current) return;
    setDraftState(null);
    setDirty(false);
  }, [setDirty]);

  const handleSave = useCallback(async () => {
    if (!tooth || !activePatient || busyRef.current || !hasChanges) return;
    busyRef.current = true;
    setSaving(true);
    setDraftState({
      scopeKey,
      status: statusDraft,
      note: noteDraft,
      error: null,
      notice: null,
    });

    const nextStatus = statusDraft;
    const nextNote = noteDraft.trim();
    const shouldWriteClinicalState = statusChanged || Boolean(existingState);

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const nextToothNotes: Record<string, string> = {
            ...(patient.toothNotes ?? {}),
          };
          if (nextNote.length > 0) {
            nextToothNotes[tooth.id] = nextNote;
          } else {
            delete nextToothNotes[tooth.id];
          }

          if (!shouldWriteClinicalState) {
            return {
              ...patient,
              toothNotes: nextToothNotes,
            };
          }

          return {
            ...patient,
            toothNotes: nextToothNotes,
            toothStates: {
              ...patient.toothStates,
              [tooth.id]: {
                status: nextStatus,
                note: nextNote,
              },
            },
          };
        }),
      );
      setDraftState({
        scopeKey,
        status: nextStatus,
        note: nextNote,
        error: null,
        notice: 'Cambios guardados',
      });
      setDirty(false);
    } catch (err) {
      setDraftState({
        scopeKey,
        status: statusDraft,
        note: noteDraft,
        error:
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : 'No pudimos guardar los cambios de esta pieza. Tu borrador sigue aquí.',
        notice: null,
      });
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }, [
    activePatient,
    commitWorkspace,
    existingState,
    hasChanges,
    noteDraft,
    scopeKey,
    setDirty,
    statusChanged,
    statusDraft,
    tooth,
  ]);

  const navigateFromSheet = useCallback(
    (href: Parameters<typeof router.push>[0]) => {
      onClose();
      router.push(href);
    },
    [onClose],
  );

  const linkedAppointments = useMemo(() => {
    if (!tooth || !activePatient) return { upcoming: [], past: [] };
    const scheduled = activePatient.appointments.filter(
      (item) => item.toothIds.includes(tooth.id) && item.status === 'scheduled',
    );
    const upcoming = scheduled
      .filter((item) => isValidDate(item.at) && new Date(item.at).getTime() >= nowMs)
      .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    const past = scheduled
      .filter((item) => !isValidDate(item.at) || new Date(item.at).getTime() < nowMs)
      .sort((a, b) => (new Date(b.at).getTime() || 0) - (new Date(a.at).getTime() || 0));
    return { upcoming, past };
  }, [activePatient, nowMs, tooth]);

  const linkedSessions = useMemo(() => {
    if (!tooth || !activePatient) return [];
    return activePatient.sessions
      .filter((item) => item.toothIds.includes(tooth.id))
      .sort((a, b) => (new Date(b.at).getTime() || 0) - (new Date(a.at).getTime() || 0));
  }, [activePatient, tooth]);

  const sessionMonths = useMemo(
    () =>
      [...new Set(linkedSessions.map((item) => monthKeyFromIso(item.at)).filter(Boolean))]
        .sort()
        .reverse(),
    [linkedSessions],
  );

  const showMonthFilter = sessionMonths.length > 1 || selectedMonth !== 'all';
  const filteredSessions = useMemo(
    () =>
      linkedSessions.filter(
        (item) => selectedMonth === 'all' || monthKeyFromIso(item.at) === selectedMonth,
      ),
    [linkedSessions, selectedMonth],
  );

  const manualTreatments = useMemo(() => {
    if (!tooth || !activePatient) return [];
    return activePatient.treatments.filter(
      (item) => item.toothIds.includes(tooth.id) && !item.procedureId,
    );
  }, [activePatient, tooth]);

  const linkedBudgetProcedures = useMemo(() => {
    if (!tooth || !activePatient) return [];
    return activePatient.budgets.flatMap((budgetItem) => {
      const hasGeneralPayments = budgetItem.payments.some(
        (payment) => !payment.voidedAt && !payment.procedureId,
      );
      return budgetItem.rows
        .filter((row) => row.general || row.toothIds.includes(tooth.id))
        .map((row) => {
          const assignedPaid = budgetItem.payments
            .filter((payment) => !payment.voidedAt && payment.procedureId === row.id)
            .reduce((sum, payment) => sum + payment.amount, 0);
          return {
            budget: budgetItem,
            row,
            assignedPaid,
            balance: Math.max(0, row.amount - assignedPaid),
            hasGeneralPayments,
          };
        });
    });
  }, [activePatient, tooth]);

  const sessionNotesHistory = useMemo(
    () =>
      linkedSessions.filter(
        (item) => item.notes.trim().length > 0 || Boolean(item.care?.trim()),
      ),
    [linkedSessions],
  );

  if (!open) return null;

  const primaryCode = tooth ? tooth[numbering] : '';

  return (
    <>
      <Modal
        visible={open}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={handleRequestClose}
        statusBarTranslucent
      >
        <View style={styles.overlay}>
          <Pressable
            testID="tooth-sheet-scrim"
            style={[StyleSheet.absoluteFill, styles.scrim]}
            onPress={handleRequestClose}
            accessible={false}
            importantForAccessibility="no"
            {...webOnly({ 'aria-hidden': true, tabIndex: -1 })}
          />

          <View
            ref={sheetRef}
            testID="tooth-detail-sheet"
            accessibilityViewIsModal
            {...webOnly({
              role: 'dialog',
              'aria-modal': true,
              'aria-labelledby': titleId,
              tabIndex: -1,
            })}
            style={styles.sheet}
          >
            <View style={styles.grabberRow} accessible={false}>
              <View style={styles.grabber} />
            </View>

            {!tooth || !activePatient ? (
              <View style={styles.missingWrap}>
                <View style={styles.sheetHeader}>
                  <Text nativeID={titleId} variant="title" style={styles.flexOne}>
                    Pieza dental
                  </Text>
                  <Pressable
                    testID="tooth-sheet-close"
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar detalle de pieza"
                    onPress={handleRequestClose}
                    style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
                  >
                    <Icon name="close" size={size.iconSmall} tone="secondary" />
                  </Pressable>
                </View>
                <StateView
                  kind="empty"
                  icon="tooth"
                  title="Pieza no disponible"
                  body="Vuelve al mapa de Mi boca para elegir una pieza permanente."
                  action={{
                    label: 'Volver a Mi boca',
                    onPress: handleRequestClose,
                  }}
                />
              </View>
            ) : (
              <>
                {/* Cabecera como B: Pieza XX + nombre + FDI/Universal + cierre */}
                <View style={styles.sheetHeader} testID="tooth-sheet-header">
                  <View style={styles.headerIdentity}>
                    <Text
                      nativeID={titleId}
                      variant="title"
                      tone="default"
                      numeric
                      style={styles.headerNumber}
                    >
                      {`Pieza ${primaryCode}`}
                    </Text>
                    <View style={styles.headerMeta}>
                      <Text variant="footnote" tone="secondary" numberOfLines={1}>
                        {tooth.name}
                      </Text>
                      <Text variant="caption" tone="muted" numeric numberOfLines={1}>
                        {`FDI ${tooth.fdi} · Universal ${tooth.universal}`}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    testID="tooth-sheet-close"
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar detalle de pieza"
                    onPress={handleRequestClose}
                    style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
                  >
                    <Icon name="close" size={size.iconSmall} tone="secondary" />
                  </Pressable>
                </View>

                {/* Estado inmediatamente debajo de la cabecera */}
                <View style={styles.statusBand} testID="tooth-sheet-status-band">
                  <View style={styles.statusRow}>
                    <View style={styles.statusLabelGroup}>
                      <Text variant="label" tone="default">
                        Estado
                      </Text>
                      <InfoTip
                        title="Estado clínico de la pieza"
                        body="Tú confirmas el estado de cada pieza. Las citas agendadas, los presupuestos y los abonos nunca cambian este estado automáticamente. «Sin hallazgos registrados» indica ausencia de marcas y no certifica salud."
                        accessibilityLabel="Información sobre el estado clínico de la pieza"
                        style={styles.compactInfoTip}
                      />
                    </View>

                    <View style={styles.statusSelectSlot}>
                      <OptionSelect
                        testID="tooth-status-select"
                        optionsTestID="tooth-status-options"
                        optionTestIdPrefix="tooth-status-option"
                        options={STATUS_OPTIONS}
                        value={statusDraft}
                        disabled={saving}
                        accessibilityLabel={`Estado clínico: ${TOOTH_CROWN_VISUAL[statusDraft].label}`}
                        onChange={(nextStatus) => {
                          if (saving) return;
                          setDraftState({
                            scopeKey,
                            status: nextStatus,
                            note: noteDraft,
                            error: null,
                            notice: null,
                          });
                        }}
                      />
                    </View>
                  </View>

                  {saveError ? (
                    <StateView
                      kind="error"
                      inline
                      title="No pudimos guardar los cambios"
                      body={saveError}
                    />
                  ) : null}

                  {savedNotice && !hasChanges ? (
                    <Text variant="footnote" tone="brand">
                      {savedNotice}
                    </Text>
                  ) : null}
                </View>

                {/* Pestañas de detalle de la pieza */}
                <View style={styles.tabsBand}>
                  <Segmented
                    testID="tooth-detail-tabs"
                    options={DETAIL_TABS}
                    value={activeTab}
                    onChange={setActiveTab}
                    role="tabs"
                    accessibilityLabel="Secciones del detalle de pieza"
                  />
                </View>

                {/* Contenido desplazable */}
                <ScrollView
                  style={styles.bodyScroll}
                  contentContainerStyle={[
                    styles.bodyContent,
                    {
                      paddingBottom: hasChanges
                        ? space[5]
                        : Math.max(insets.bottom, space[5]),
                    },
                  ]}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator
                >
                  {activeTab === 'activity' ? (
                    <View style={styles.tabContent} testID="tooth-tab-activity">
                      <Section
                        title="Próximas citas"
                        inset={linkedAppointments.upcoming.length > 0}
                      >
                        {linkedAppointments.upcoming.length > 0 ? (
                          linkedAppointments.upcoming.map((appointment, index) => (
                            <ListRow
                              key={appointment.id}
                              title={appointment.title}
                              subtitle={`${formatDate(appointment.at)} · ${appointment.place || 'Lugar por confirmar'}`}
                              value={formatTime(appointment.at)}
                              leading={
                                <Icon name="calendar" size={size.iconSmall} tone="brand" />
                              }
                              trailing="value"
                              onPress={() =>
                                navigateFromSheet(`/cita/${appointment.id}` as never)
                              }
                              divider={index < linkedAppointments.upcoming.length - 1}
                            />
                          ))
                        ) : (
                          <Text variant="callout" tone="secondary">
                            No hay citas próximas vinculadas a esta pieza.
                          </Text>
                        )}
                      </Section>

                      <Section
                        title="Atenciones realizadas"
                        inset={filteredSessions.length > 0 || showMonthFilter}
                      >
                        {showMonthFilter ? (
                          <View style={styles.monthFilterBar}>
                            <Pressable
                              testID="tooth-sessions-filter-all"
                              hitSlop={FILTER_CHIP_HIT_SLOP}
                              accessibilityRole="button"
                              accessibilityLabel="Todos los meses"
                              accessibilityState={{ selected: selectedMonth === 'all' }}
                              {...webOnly({ 'aria-pressed': selectedMonth === 'all' })}
                              onPress={() =>
                                setMonthFilterState({ scopeKey, period: 'all' })
                              }
                              style={({ pressed }) => [
                                styles.filterChip,
                                selectedMonth === 'all'
                                  ? styles.filterChipSelected
                                  : styles.filterChipDefault,
                                pressed && styles.filterChipPressed,
                              ]}
                            >
                              <Text
                                variant="caption"
                                tone={selectedMonth === 'all' ? 'brand' : 'default'}
                                numberOfLines={1}
                                style={
                                  selectedMonth === 'all'
                                    ? styles.semiboldText
                                    : undefined
                                }
                              >
                                Todos
                              </Text>
                            </Pressable>

                            <Pressable
                              testID="tooth-sessions-filter-month-year"
                              hitSlop={FILTER_CHIP_HIT_SLOP}
                              accessibilityRole="button"
                              accessibilityLabel={
                                selectedMonth === 'all'
                                  ? 'Filtrar atenciones por mes y año'
                                  : `Filtro activo: ${monthTitleFromKey(selectedMonth)}. Toca para cambiar mes y año`
                              }
                              accessibilityState={{ selected: selectedMonth !== 'all' }}
                              {...webOnly({
                                'aria-haspopup': 'dialog',
                                'aria-pressed': selectedMonth !== 'all',
                              })}
                              onPress={() => setMonthPickerOpen(true)}
                              style={({ pressed }) => [
                                styles.filterChip,
                                selectedMonth !== 'all'
                                  ? styles.filterChipSelected
                                  : styles.filterChipDefault,
                                pressed && styles.filterChipPressed,
                              ]}
                            >
                              <Icon
                                name="calendar"
                                size={size.iconSmall}
                                tone={selectedMonth !== 'all' ? 'brand' : 'muted'}
                                style={styles.filterChipIcon}
                              />
                              <Text
                                variant="caption"
                                tone={selectedMonth !== 'all' ? 'brand' : 'default'}
                                numberOfLines={1}
                                style={
                                  selectedMonth !== 'all'
                                    ? styles.semiboldText
                                    : undefined
                                }
                              >
                                {selectedMonth === 'all'
                                  ? 'Mes y año'
                                  : shortMonthYearLabel(selectedMonth)}
                              </Text>
                            </Pressable>
                          </View>
                        ) : null}

                        {filteredSessions.length > 0 ? (
                          filteredSessions.map((sessionItem, index) => (
                            <ListRow
                              key={sessionItem.id}
                              title={sessionItem.title}
                              subtitle={`${formatDate(sessionItem.at)} · ${sessionItem.professional || 'Profesional no informado'}`}
                              leading={
                                <Icon name="check" size={size.iconSmall} tone="brand" />
                              }
                              trailing="chevron"
                              onPress={() =>
                                navigateFromSheet(`/sesion/${sessionItem.id}` as never)
                              }
                              divider={index < filteredSessions.length - 1}
                            />
                          ))
                        ) : showMonthFilter ? (
                          <View style={styles.emptyFilteredBlock}>
                            <Text variant="callout" tone="secondary">
                              No hay atenciones registradas en el mes seleccionado.
                            </Text>
                          </View>
                        ) : (
                          <Text variant="callout" tone="secondary">
                            No hay atenciones realizadas registradas para esta pieza.
                          </Text>
                        )}
                      </Section>

                      {linkedAppointments.past.length > 0 ? (
                        <Section title="Citas pasadas sin atención registrada" inset>
                          <View style={styles.pastNotice}>
                            <Text variant="footnote" tone="muted">
                              Una cita pasada no equivale a una atención realizada hasta que la registres.
                            </Text>
                          </View>
                          {linkedAppointments.past.map((appointment, index) => (
                            <ListRow
                              key={appointment.id}
                              title={appointment.title}
                              subtitle={`${formatDate(appointment.at)} · ${formatTime(appointment.at)}`}
                              leading={
                                <Icon name="clock" size={size.iconSmall} tone="muted" />
                              }
                              trailing="chevron"
                              onPress={() =>
                                navigateFromSheet(`/cita/${appointment.id}` as never)
                              }
                              divider={index < linkedAppointments.past.length - 1}
                            />
                          ))}
                        </Section>
                      ) : null}

                      {manualTreatments.length > 0 ? (
                        <Section title="Tratamientos sin presupuesto" inset>
                          {manualTreatments.map((treatment, index) => (
                            <ListRow
                              key={treatment.id}
                              title={treatment.title}
                              leading={
                                <Icon name="tooth" size={size.iconSmall} tone="muted" />
                              }
                              trailing="chevron"
                              onPress={() =>
                                navigateFromSheet(`/tratamiento/${treatment.id}` as never)
                              }
                              divider={index < manualTreatments.length - 1}
                            />
                          ))}
                        </Section>
                      ) : null}
                    </View>
                  ) : activeTab === 'budget' ? (
                    <View style={styles.tabContent} testID="tooth-tab-budget">
                      {linkedBudgetProcedures.length > 0 ? (
                        <Section title="Prestaciones vinculadas" inset>
                          {linkedBudgetProcedures.map(
                            (
                              {
                                budget: budgetItem,
                                row,
                                assignedPaid,
                                balance,
                                hasGeneralPayments,
                              },
                              index,
                            ) => (
                              <View key={`${budgetItem.id}-${row.id}`}>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Ver presupuesto: ${row.title}, importe ${clp(row.amount)}, pagado asignado ${clp(assignedPaid)}, saldo ${clp(balance)}`}
                                  onPress={() =>
                                    navigateFromSheet(`/presupuesto/${budgetItem.id}` as never)
                                  }
                                  style={({ pressed }) => [
                                    styles.procedureBlock,
                                    pressed && styles.rowPressed,
                                  ]}
                                >
                                  <View style={styles.procedureTop}>
                                    <View style={styles.flexOne}>
                                      <Text variant="label" tone="default">
                                        {row.title}
                                      </Text>
                                      <Text variant="footnote" tone="secondary">
                                        {budgetItem.clinic
                                          ? `${budgetItem.clinic} · ${budgetItem.title}`
                                          : budgetItem.title}
                                        {row.general ? ' · Alcance general' : ''}
                                      </Text>
                                    </View>
                                    <View style={styles.procedureTrailing}>
                                      <StatusBadge
                                        kind="budget"
                                        size="sm"
                                        label={row.done ? 'Realizada' : 'Pendiente'}
                                      />
                                      <Icon
                                        name="chevron"
                                        size={size.iconSmall}
                                        tone="muted"
                                      />
                                    </View>
                                  </View>

                                  <View style={styles.procedureAmounts}>
                                    <View style={styles.amountCol}>
                                      <Text variant="footnote" tone="muted">
                                        Importe
                                      </Text>
                                      <Text variant="label" tone="default" numeric>
                                        {clp(row.amount)}
                                      </Text>
                                    </View>
                                    <View style={styles.amountCol}>
                                      <Text variant="footnote" tone="muted">
                                        Pagado asignado
                                      </Text>
                                      <Text variant="label" tone="default" numeric>
                                        {clp(assignedPaid)}
                                      </Text>
                                    </View>
                                    <View style={styles.amountCol}>
                                      <Text variant="footnote" tone="muted">
                                        Saldo
                                      </Text>
                                      <Text variant="label" tone="default" numeric>
                                        {clp(balance)}
                                      </Text>
                                    </View>
                                  </View>

                                  {hasGeneralPayments && assignedPaid === 0 ? (
                                    <Text variant="footnote" tone="muted">
                                      Los abonos generales del presupuesto no se atribuyen automáticamente a esta pieza.
                                    </Text>
                                  ) : null}
                                </Pressable>
                                {index < linkedBudgetProcedures.length - 1 ? (
                                  <View style={styles.divider} />
                                ) : null}
                              </View>
                            ),
                          )}
                        </Section>
                      ) : (
                        <StateView
                          kind="empty"
                          icon="budget"
                          title="Sin prestaciones presupuestadas"
                          body="No hay prestaciones de presupuesto vinculadas a esta pieza."
                        />
                      )}
                    </View>
                  ) : (
                    <View style={styles.tabContent} testID="tooth-tab-notes">
                      <Section>
                        <TextField
                          testID="tooth-note-input"
                          label="Nota personal"
                          optional
                          multiline
                          value={noteDraft}
                          editable={!saving}
                          placeholder="Algo que quieras recordar de esta pieza"
                          hint="Puedes guardar una nota personal aunque la pieza siga sin hallazgos registrados."
                          onChangeText={(value) => {
                            if (saving) return;
                            setDraftState({
                              scopeKey,
                              status: statusDraft,
                              note: value,
                              error: null,
                              notice: null,
                            });
                          }}
                        />
                      </Section>

                      <Section
                        title="Notas de atenciones vinculadas"
                        inset={sessionNotesHistory.length > 0}
                      >
                        {sessionNotesHistory.length > 0 ? (
                          sessionNotesHistory.map((sessionItem, index) => (
                            <View key={sessionItem.id}>
                              <View style={styles.sessionNoteItem}>
                                <Text variant="label" tone="default">
                                  {sessionItem.title}
                                </Text>
                                <Text variant="footnote" tone="muted" numeric>
                                  {`${formatDate(sessionItem.at)} · ${sessionItem.professional || 'Profesional no informado'}`}
                                </Text>
                                {sessionItem.notes.trim().length > 0 ? (
                                  <Text variant="callout" tone="default">
                                    {sessionItem.notes.trim()}
                                  </Text>
                                ) : null}
                                {sessionItem.care?.trim() ? (
                                  <Text variant="footnote" tone="secondary">
                                    {`Indicaciones: ${sessionItem.care.trim()}`}
                                  </Text>
                                ) : null}
                              </View>
                              {index < sessionNotesHistory.length - 1 ? (
                                <View style={styles.divider} />
                              ) : null}
                            </View>
                          ))
                        ) : (
                          <Text variant="callout" tone="secondary">
                            No hay notas registradas en atenciones vinculadas a esta pieza.
                          </Text>
                        )}
                      </Section>
                    </View>
                  )}
                </ScrollView>

                {/* Dock de guardado al editar estado o nota */}
                {hasChanges ? (
                  <View
                    style={[
                      styles.dock,
                      { paddingBottom: Math.max(insets.bottom, space[4]) },
                    ]}
                    testID="tooth-sheet-dock"
                  >
                    <Button
                      variant="secondary"
                      label="Cancelar"
                      disabled={saving}
                      onPress={handleCancelDraft}
                      style={styles.dockButton}
                    />
                    <Button
                      variant="primary"
                      label="Guardar cambios"
                      loading={saving}
                      disabled={saving}
                      onPress={() => {
                        void handleSave();
                      }}
                      style={styles.dockButton}
                    />
                  </View>
                ) : null}
              </>
            )}
          </View>
        </View>
      </Modal>

      <MonthYearPickerDialog
        open={monthPickerOpen}
        selectedPeriod={selectedMonth}
        periodsWithRecords={sessionMonths}
        onSelectPeriod={(nextPeriod) =>
          setMonthFilterState({ scopeKey, period: nextPeriod })
        }
        onClose={() => setMonthPickerOpen(false)}
      />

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
          Se perderán los cambios en el estado o la nota personal de esta pieza.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  scrim: {
    backgroundColor: color.scrim,
  },
  sheet: {
    width: '100%',
    maxWidth: layout.maxContent,
    height: '88%',
    maxHeight: 780,
    backgroundColor: color.canvas,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: 'continuous',
    boxShadow: elevation.overlay,
    overflow: 'hidden',
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: space[2] + 2,
    paddingBottom: space[1],
    backgroundColor: color.canvas,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
    opacity: 0.45,
  },
  missingWrap: {
    padding: layout.gutter,
    gap: space[4],
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingLeft: layout.gutter,
    paddingRight: space[3],
    paddingTop: space[1],
    paddingBottom: space[2],
  },
  headerIdentity: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  headerNumber: {
    flexShrink: 0,
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  closeBtn: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    flexShrink: 0,
  },
  closeBtnPressed: {
    backgroundColor: color.sunken,
  },
  statusBand: {
    paddingHorizontal: layout.gutter,
    paddingTop: space[1],
    paddingBottom: space[3],
    gap: space[2],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
  },
  statusLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.control,
    flexShrink: 0,
  },
  compactInfoTip: {
    marginLeft: -space[1],
    marginRight: -space[2],
  },
  statusSelectSlot: {
    flex: 1,
    minWidth: 0,
  },
  tabsBand: {
    paddingHorizontal: layout.gutter,
    paddingBottom: space[3],
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  bodyScroll: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: layout.gutter,
    paddingTop: space[4],
    gap: space[4],
  },
  tabContent: {
    gap: space[4],
  },
  monthFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[1] + 2,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: FILTER_CHIP_HEIGHT,
    paddingHorizontal: space[2] + 3,
    paddingVertical: space[1],
    gap: space[1],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  filterChipDefault: {
    backgroundColor: color.raised,
    borderColor: color.line,
  },
  filterChipSelected: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  filterChipPressed: {
    opacity: 0.85,
  },
  filterChipIcon: {
    transform: [{ scale: 0.8 }],
    marginLeft: -2,
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  emptyFilteredBlock: {
    padding: space[4],
  },
  pastNotice: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[1],
  },
  procedureBlock: {
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    gap: space[3],
  },
  rowPressed: {
    backgroundColor: color.sunken,
  },
  procedureTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  procedureTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
    gap: space[1],
  },
  procedureAmounts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
  },
  amountCol: {
    minWidth: 88,
    gap: space[1],
  },
  sessionNoteItem: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[1],
  },
  divider: {
    height: 1,
    backgroundColor: color.line,
    marginLeft: space[4],
  },
  dock: {
    flexShrink: 0,
    flexDirection: 'row',
    gap: space[2],
    paddingHorizontal: layout.gutter,
    paddingTop: space[3],
    backgroundColor: color.raised,
    boxShadow: elevation.dock,
  },
  dockButton: {
    flex: 1,
  },
});
