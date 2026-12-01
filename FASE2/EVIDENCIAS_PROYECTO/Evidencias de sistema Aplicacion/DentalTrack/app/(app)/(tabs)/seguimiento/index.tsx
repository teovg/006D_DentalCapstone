import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import {
  budgetTotal,
  clp,
  codesFor,
  paidTotal,
} from '@/design/mobile/model';
import { toothCodeList } from '@/features/dashboard/homeCardHelpers';
import { BudgetStepBar } from '@/features/documents/BudgetStepBar';
import {
  appointmentStatusLabel,
  buildDayMarkers,
  buildTimelineEvents,
  formatLongDayHeading,
  formatShortDayMonth,
  formatTime24,
  isPastUnconfirmedAppointment,
  matchesTimelineFilterType,
  monthKeyFromIso,
  monthTitleFromKey,
  parseDateKeyParam,
  readSingleParam,
  recordsForDate,
  shortMonthName,
  shortMonthYearLabel,
  treatmentStatusLabel,
  type TimelineEvent,
  type TimelineFilterType,
} from '@/features/followup/followupHelpers';
import { MonthCalendar } from '@/features/followup/MonthCalendar';
import { MonthYearPickerDialog } from '@/features/followup/MonthYearPickerDialog';
import { ReminderDialog } from '@/features/followup/ReminderDialog';
import { AppHeader } from '@/features/shell/AppHeader';
import { SearchField } from '@/features/shell/SearchField';
import {
  Button,
  Icon,
  InfoTip,
  ListRow,
  Screen,
  Section,
  Segmented,
  StateView,
  StatusBadge,
  Text,
  type FabAction,
  type SegmentedOption,
} from '@/ui/kit';
import { hitSlopVertical, webOnly } from '@/ui/kit/internal';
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

type FollowUpView = 'agenda' | 'tratamientos' | 'historial';

const VIEW_OPTIONS: readonly SegmentedOption<FollowUpView>[] = [
  { value: 'agenda', label: 'Agenda' },
  { value: 'tratamientos', label: 'Tratamientos' },
  { value: 'historial', label: 'Historial' },
];

const HISTORY_TYPE_FILTERS: readonly {
  readonly value: TimelineFilterType;
  readonly label: string;
}[] = [
  { value: 'all', label: 'Todos' },
  { value: 'appointments', label: 'Citas' },
  { value: 'sessions', label: 'Atenciones' },
];

const HISTORY_CHIP_HEIGHT = 32;
const HISTORY_CHIP_HIT_SLOP = hitSlopVertical(HISTORY_CHIP_HEIGHT);

function parseViewParam(raw: string | string[] | undefined): FollowUpView {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'tratamientos') return 'tratamientos';
  if (value === 'historial') return 'historial';
  return 'agenda';
}

function parseTimelineTypeParam(raw: string): TimelineFilterType {
  if (raw === 'appointments' || raw === 'sessions') return raw;
  return 'all';
}

function parsePeriodParam(raw: string): string {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return raw;
  return 'all';
}

export default function FollowUpTabScreen() {
  const { activePatient, workspace } = useAppSession();
  const params = useLocalSearchParams<{
    vista?: string | string[];
    fecha?: string | string[];
    tipo?: string | string[];
    periodo?: string | string[];
    q?: string | string[];
  }>();

  const view = parseViewParam(params.vista);
  const selectedDate = parseDateKeyParam(params.fecha);
  const historyType = parseTimelineTypeParam(readSingleParam(params.tipo));
  const selectedPeriod = parsePeriodParam(readSingleParam(params.periodo));
  const urlQuery = readSingleParam(params.q);
  const numbering = workspace?.numbering === 'universal' ? 'universal' : 'fdi';

  const [monthOverride, setMonthOverride] = useState<{
    readonly anchorDate: string;
    readonly value: string;
  } | null>(null);
  const [historyQuery, setHistoryQuery] = useState(urlQuery);
  const [periodPickerOpen, setPeriodPickerOpen] = useState(false);
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false);
  const [nowMs] = useState(() => Date.now());

  const activeMonth =
    monthOverride && monthOverride.anchorDate === selectedDate
      ? monthOverride.value
      : selectedDate.slice(0, 7);

  const handleViewChange = (next: FollowUpView) => {
    router.setParams({ vista: next });
  };

  const handleSelectDate = (dateKey: string) => {
    setMonthOverride({ anchorDate: dateKey, value: dateKey.slice(0, 7) });
    router.setParams({ fecha: dateKey });
  };

  const handleChangeMonth = (nextMonth: string) => {
    setMonthOverride({ anchorDate: selectedDate, value: nextMonth });
  };

  const handleHistoryQueryChange = (next: string) => {
    setHistoryQuery(next);
    router.setParams({ q: next.trim() || undefined });
  };

  const handleHistoryTypeChange = (next: TimelineFilterType) => {
    router.setParams({ tipo: next === 'all' ? undefined : next });
  };

  const handlePeriodChange = (next: string) => {
    router.setParams({ periodo: next === 'all' ? undefined : next });
  };

  const handleClearHistoryFilters = () => {
    setHistoryQuery('');
    router.setParams({ q: undefined, tipo: undefined, periodo: undefined });
  };

  // Agenda (V12)
  const dayMarkers = useMemo(
    () => (activePatient ? buildDayMarkers(activePatient, nowMs) : {}),
    [activePatient, nowMs],
  );

  const dayRecords = useMemo(
    () =>
      activePatient
        ? recordsForDate(activePatient, selectedDate)
        : { appointments: [], sessions: [] },
    [activePatient, selectedDate],
  );

  const activeRemindersCount = useMemo(
    () =>
      (activePatient?.reminders ?? []).filter((item) => item.enabled !== false).length,
    [activePatient],
  );

  const agendaFabActions: readonly FabAction[] = useMemo(
    () => [
      {
        id: 'new-appointment',
        label: 'Nueva cita',
        icon: 'calendar',
        onPress: () =>
          router.push({
            pathname: '/(app)/cita/editar',
            params: { fecha: selectedDate },
          }),
      },
      {
        id: 'new-session',
        label: 'Registrar atención',
        icon: 'check',
        onPress: () =>
          router.push({
            pathname: '/(app)/sesion/registrar',
            params: { fecha: selectedDate },
          }),
      },
      {
        id: 'new-reminder',
        label: 'Nuevo aviso',
        icon: 'timer',
        onPress: () => setReminderDialogOpen(true),
      },
    ],
    [selectedDate, setReminderDialogOpen],
  );

  // Tratamientos (V15)
  const budgets = activePatient?.budgets ?? [];
  const manualTreatments = useMemo(
    () => (activePatient?.treatments ?? []).filter((item) => !item.procedureId),
    [activePatient],
  );

  // Historial (V21)
  const allEvents = useMemo(
    () => (activePatient ? buildTimelineEvents(activePatient, nowMs) : []),
    [activePatient, nowMs],
  );

  const availablePeriods = useMemo(() => {
    const keys = [
      ...new Set(
        allEvents
          .map((event) => monthKeyFromIso(event.at))
          .filter((key) => key.length > 0),
      ),
    ];
    return keys.sort().reverse();
  }, [allEvents]);

  const normalizedQuery = historyQuery.trim().toLowerCase();

  const filteredEvents = useMemo(() => {
    return allEvents.filter((event) => {
      if (!matchesTimelineFilterType(event, historyType)) {
        return false;
      }
      if (selectedPeriod !== 'all' && monthKeyFromIso(event.at) !== selectedPeriod) {
        return false;
      }
      if (!normalizedQuery) return true;
      const toothText = codesFor(event.toothIds, numbering).toLowerCase();
      const haystack = [
        event.title,
        event.sourceLabel,
        event.detailSubtitle,
        event.compactMeta,
        toothText,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [allEvents, historyType, selectedPeriod, normalizedQuery, numbering]);

  const groupedEvents = useMemo(() => {
    const groups: {
      readonly key: string;
      readonly title: string;
      readonly items: TimelineEvent[];
    }[] = [];
    for (const event of filteredEvents) {
      const mKey = monthKeyFromIso(event.at) || 'sin-fecha';
      const existing = groups.find((group) => group.key === mKey);
      if (existing) {
        existing.items.push(event);
      } else {
        groups.push({
          key: mKey,
          title: mKey === 'sin-fecha' ? 'Sin fecha registrada' : monthTitleFromKey(mKey),
          items: [event],
        });
      }
    }
    return groups;
  }, [filteredEvents]);

  // Bento stats dinámicas para Historial
  const bentoStats = useMemo(() => {
    const periodEvents =
      selectedPeriod === 'all'
        ? allEvents
        : allEvents.filter((event) => monthKeyFromIso(event.at) === selectedPeriod);
    const upcomingCount = periodEvents.filter((event) => event.isUpcoming).length;
    const referenceMonthKey =
      selectedPeriod !== 'all' ? selectedPeriod : availablePeriods[0] ?? '';
    const monthRecordsCount =
      selectedPeriod !== 'all'
        ? periodEvents.filter((event) => !event.isUpcoming).length
        : referenceMonthKey
          ? allEvents.filter(
              (event) =>
                !event.isUpcoming && monthKeyFromIso(event.at) === referenceMonthKey,
            ).length
          : 0;
    const monthShort = referenceMonthKey ? shortMonthName(referenceMonthKey) : '';

    return {
      upcomingCount,
      upcomingLabel: upcomingCount === 1 ? 'Cita agendada' : 'Citas agendadas',
      recordsCount: monthRecordsCount,
      recordsLabel: monthShort ? `Registros en ${monthShort}` : 'Registros guardados',
    };
  }, [allEvents, availablePeriods, selectedPeriod]);

  const hasHistoryFilter =
    normalizedQuery.length > 0 ||
    historyType !== 'all' ||
    selectedPeriod !== 'all';
  const showFab = view === 'agenda' || view === 'tratamientos';
  const dayTotalItems = dayRecords.appointments.length + dayRecords.sessions.length;

  return (
    <View style={styles.root}>
      <AppHeader />

      {/* Controles fijos fuera del scroll */}
      <View style={styles.fixedBar}>
        <View style={styles.fixedBarInner}>
          <Segmented
            options={VIEW_OPTIONS}
            value={view}
            onChange={handleViewChange}
            role="tabs"
            accessibilityLabel="Secciones de Seguimiento"
          />

          {view === 'historial' ? (
            <View style={styles.historyFilters}>
              <SearchField
                testID="history-search-input"
                value={historyQuery}
                onChangeText={handleHistoryQueryChange}
                placeholder="Buscar en el historial…"
                accessibilityLabel="Buscar en el historial"
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterChipsRow}
              >
                {HISTORY_TYPE_FILTERS.map((item) => {
                  const selected = historyType === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      testID={`history-filter-type-${item.value}`}
                      hitSlop={HISTORY_CHIP_HIT_SLOP}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      accessibilityState={{ selected }}
                      {...webOnly({ 'aria-pressed': selected })}
                      onPress={() => handleHistoryTypeChange(item.value)}
                      style={({ pressed }) => [
                        styles.historyChip,
                        selected ? styles.historyChipSelected : styles.historyChipDefault,
                        pressed && styles.historyChipPressed,
                      ]}
                    >
                      <Text
                        variant="caption"
                        tone={selected ? 'brand' : 'default'}
                        numberOfLines={1}
                        style={selected ? styles.semiboldText : undefined}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}

                <Pressable
                  testID="history-filter-month-year"
                  hitSlop={HISTORY_CHIP_HIT_SLOP}
                  accessibilityRole="button"
                  accessibilityLabel={
                    selectedPeriod === 'all'
                      ? 'Filtrar por mes y año'
                      : `Filtro activo: ${monthTitleFromKey(selectedPeriod)}. Toca para cambiar mes y año`
                  }
                  accessibilityState={{ selected: selectedPeriod !== 'all' }}
                  {...webOnly({
                    'aria-haspopup': 'dialog',
                    'aria-pressed': selectedPeriod !== 'all',
                  })}
                  onPress={() => setPeriodPickerOpen(true)}
                  style={({ pressed }) => [
                    styles.historyChip,
                    selectedPeriod !== 'all'
                      ? styles.historyChipSelected
                      : styles.historyChipDefault,
                    pressed && styles.historyChipPressed,
                  ]}
                >
                  <Icon
                    name="calendar"
                    size={size.iconSmall}
                    tone={selectedPeriod !== 'all' ? 'brand' : 'muted'}
                    style={styles.historyChipIcon}
                  />
                  <Text
                    variant="caption"
                    tone={selectedPeriod !== 'all' ? 'brand' : 'default'}
                    numberOfLines={1}
                    style={selectedPeriod !== 'all' ? styles.semiboldText : undefined}
                  >
                    {selectedPeriod === 'all'
                      ? 'Mes y año'
                      : shortMonthYearLabel(selectedPeriod)}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </View>

      <Screen
        scroll
        contentContainerStyle={showFab ? styles.scrollWithFab : undefined}
      >
        {view === 'agenda' ? (
          <View style={styles.stack}>
            {/* Bloque del día seleccionado arriba del calendario */}
            {dayTotalItems === 0 ? (
              <View style={styles.compactEmptyDay} testID="agenda-selected-day-empty">
                <Text variant="label" tone="default" accessibilityRole="header">
                  {formatLongDayHeading(selectedDate)}
                </Text>
                <Text variant="footnote" tone="muted">
                  Sin registros
                </Text>
              </View>
            ) : (
              <Section
                title={formatLongDayHeading(selectedDate)}
                inset
              >
                <>
                  {dayRecords.appointments.map((appointment, index) => {
                    const toothCodes = codesFor(appointment.toothIds, numbering);
                    const isPast = isPastUnconfirmedAppointment(appointment, nowMs);
                    const statusText = appointmentStatusLabel(appointment, nowMs);
                    const subtitle = [
                      statusText,
                      toothCodes ? `Piezas ${toothCodes}` : null,
                      appointment.place || null,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const hasMoreBelow =
                      index < dayRecords.appointments.length - 1 ||
                      dayRecords.sessions.length > 0;

                    return (
                      <ListRow
                        key={appointment.id}
                        title={appointment.title}
                        subtitle={subtitle}
                        leading={
                          <Icon
                            name={isPast ? 'clock' : 'calendar'}
                            size={size.iconSmall}
                            tone={isPast ? 'muted' : 'brand'}
                          />
                        }
                        value={formatTime24(appointment.at)}
                        trailing="value"
                        onPress={() => router.push(`/cita/${appointment.id}` as never)}
                        divider={hasMoreBelow}
                      />
                    );
                  })}

                  {dayRecords.sessions.map((sessionItem, index) => {
                    const toothCodes = codesFor(sessionItem.toothIds, numbering);
                    const subtitle = [
                      'Atención realizada',
                      toothCodes ? `Piezas ${toothCodes}` : null,
                      sessionItem.professional || 'Profesional no informado',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <ListRow
                        key={sessionItem.id}
                        title={sessionItem.title}
                        subtitle={subtitle}
                        leading={<Icon name="check" size={size.iconSmall} tone="brand" />}
                        trailing="chevron"
                        onPress={() => router.push(`/sesion/${sessionItem.id}` as never)}
                        divider={index < dayRecords.sessions.length - 1}
                      />
                    );
                  })}
                </>
              </Section>
            )}

            {/* Calendario mensual editorial v3 con banda semanal y guiones (miércoles = M) */}
            <MonthCalendar
              month={activeMonth}
              selectedDate={selectedDate}
              markers={dayMarkers}
              onChangeMonth={handleChangeMonth}
              onSelectDate={handleSelectDate}
              testID="followup-month-calendar"
            />

            {/* Acceso directo a Recordatorios y cuidados */}
            <Section inset>
              <ListRow
                title="Recordatorios"
                subtitle={
                  activeRemindersCount === 0
                    ? 'Temporizadores, medicamentos y cuidados activos'
                    : activeRemindersCount === 1
                      ? '1 aviso o cuidado activo'
                      : `${activeRemindersCount} avisos y cuidados activos`
                }
                leading={<Icon name="timer" size={size.iconSmall} tone="brand" />}
                trailing="chevron"
                onPress={() => router.push('/(app)/recordatorios')}
              />
            </Section>
          </View>
        ) : null}

        {view === 'tratamientos' ? (
          <View style={styles.stack}>
            {/* Presupuestos armonizados con pasos de progreso y Pagado / Saldo pendiente */}
            {budgets.map((budget) => {
              const totalCount = budget.rows.length;
              const doneCount = budget.rows.filter((row) => row.done).length;
              const total = budgetTotal(budget);
              const paid = paidTotal(budget);
              const balance = Math.max(0, total - paid);
              const isAllDone = totalCount > 0 && doneCount >= totalCount;
              const hasBalance = balance > 0;
              const headerTitle = budget.clinic
                ? `${budget.clinic} · ${budget.title}`
                : budget.title;

              return (
                <Section
                  key={budget.id}
                  title={headerTitle}
                  action={{
                    label: 'Ver presupuesto',
                    onPress: () => router.push(`/presupuesto/${budget.id}` as never),
                  }}
                  inset
                >
                  <View style={styles.budgetSummaryHeader}>
                    <View style={styles.budgetProgressBlock}>
                      <BudgetStepBar
                        doneCount={doneCount}
                        totalCount={totalCount}
                        completed={isAllDone}
                      />
                      <View style={styles.budgetStepMeta}>
                        <Text variant="caption" tone="secondary" numeric>
                          {`${doneCount} de ${totalCount} realizadas`}
                        </Text>
                        <Text variant="caption" tone="secondary" numeric>
                          {`Total ${clp(total)}`}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.figuresRow}>
                      <View
                        style={[
                          styles.figureCell,
                          !hasBalance && total > 0 && styles.figureCellPaidAll,
                        ]}
                      >
                        <Text
                          variant="caption"
                          tone={!hasBalance && total > 0 ? 'brand' : 'muted'}
                        >
                          Pagado
                        </Text>
                        <Text
                          variant="label"
                          tone={!hasBalance && total > 0 ? 'brand' : 'default'}
                          numeric
                          style={styles.semiboldText}
                        >
                          {clp(paid)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.figureCell,
                          hasBalance && styles.figureCellBalance,
                        ]}
                      >
                        <Text
                          variant="caption"
                          tone="muted"
                          style={hasBalance ? styles.budgetVioletText : undefined}
                        >
                          {hasBalance ? 'Saldo pendiente' : 'Saldo'}
                        </Text>
                        <Text
                          variant="label"
                          tone="default"
                          numeric
                          style={[
                            styles.semiboldText,
                            hasBalance && styles.budgetVioletText,
                          ]}
                        >
                          {clp(balance)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {budget.rows.map((row, index) => {
                    const toothText = row.general
                      ? 'Alcance general'
                      : codesFor(row.toothIds, numbering)
                        ? `Piezas ${codesFor(row.toothIds, numbering)}`
                        : 'Sin piezas indicadas';

                    return (
                      <ListRow
                        key={row.id}
                        title={row.title}
                        subtitle={`${toothText} · ${clp(row.amount)}`}
                        trailing="badge"
                        badge={
                          <View style={styles.procedureTrailing}>
                            <StatusBadge
                              kind="budget"
                              size="sm"
                              label={row.done ? 'Realizada' : 'Pendiente'}
                            />
                            <Icon name="chevron" size={size.iconSmall} tone="muted" />
                          </View>
                        }
                        onPress={() => {
                          if (!row.done) {
                            router.push({
                              pathname: '/(app)/sesion/registrar',
                              params: { prestacionId: row.id },
                            });
                          } else if (row.sessionId) {
                            router.push(`/sesion/${row.sessionId}` as never);
                          } else {
                            router.push(`/presupuesto/${budget.id}` as never);
                          }
                        }}
                        divider={index < budget.rows.length - 1}
                      />
                    );
                  })}
                </Section>
              );
            })}

            {/* Tratamientos adicionales sin presupuesto */}
            <Section
              title="Tratamientos sin presupuesto"
              action={
                <InfoTip
                  title="¿Qué es un tratamiento sin presupuesto?"
                  body="Es un seguimiento que registras directamente cuando no tienes un presupuesto guardado para ese procedimiento. Puedes vincularle varias citas, atenciones y distintos profesionales sin crear un presupuesto."
                  accessibilityLabel="Explicación sobre tratamientos sin presupuesto"
                />
              }
              inset={manualTreatments.length > 0}
            >
              {manualTreatments.length > 0 ? (
                manualTreatments.map((treatment, index) => {
                  const toothText = codesFor(treatment.toothIds, numbering);
                  const sessionsCount = (activePatient?.sessions ?? []).filter(
                    (sessionItem) => sessionItem.treatmentId === treatment.id,
                  ).length;
                  const subtitle = [
                    treatmentStatusLabel(treatment.status),
                    toothText ? `Piezas ${toothText}` : 'General',
                    sessionsCount === 1
                      ? '1 atención'
                      : `${sessionsCount} atenciones`,
                  ].join(' · ');

                  return (
                    <ListRow
                      key={treatment.id}
                      title={treatment.title}
                      subtitle={subtitle}
                      leading={<Icon name="tooth" size={size.iconSmall} tone="brand" />}
                      trailing="chevron"
                      onPress={() => router.push(`/tratamiento/${treatment.id}` as never)}
                      divider={index < manualTreatments.length - 1}
                    />
                  );
                })
              ) : (
                <Text variant="callout" tone="secondary">
                  No tienes tratamientos registrados fuera de un presupuesto.
                </Text>
              )}
            </Section>

            {budgets.length === 0 && manualTreatments.length === 0 ? (
              <StateView
                kind="empty"
                icon="tooth"
                title="Aún no hay tratamientos"
                body="Los presupuestos confirmados aparecen aquí junto a cualquier tratamiento sin presupuesto que quieras seguir."
                action={{
                  label: 'Añadir tratamiento sin presupuesto',
                  onPress: () => router.push('/(app)/tratamiento/nuevo'),
                }}
              />
            ) : null}
          </View>
        ) : null}

        {view === 'historial' ? (
          <View style={styles.historyStack}>
            {/* Contadores resumidos de historial */}
            {allEvents.length > 0 ? (
              <View style={styles.historyBento} testID="history-bento-stats">
                <View style={[styles.historyStat, styles.historyStatBrand]}>
                  <Text
                    variant="title"
                    tone="brand"
                    numeric
                    style={styles.historyStatNum}
                  >
                    {String(bentoStats.upcomingCount)}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {bentoStats.upcomingLabel}
                  </Text>
                </View>

                <View style={styles.historyStat}>
                  <Text
                    variant="title"
                    tone="default"
                    numeric
                    style={styles.historyStatNum}
                  >
                    {String(bentoStats.recordsCount)}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {bentoStats.recordsLabel}
                  </Text>
                </View>
              </View>
            ) : null}

            {groupedEvents.length > 0 ? (
              groupedEvents.map((group) => (
                <View key={group.key} style={styles.historyGroup}>
                  <Text
                    variant="caption"
                    tone="muted"
                    accessibilityRole="header"
                    style={styles.historyMonthHeading}
                  >
                    {group.title.toUpperCase()}
                  </Text>

                  <View style={styles.historyCard}>
                    <View style={styles.historyCardClip}>
                      {group.items.map((event, index) => {
                        const toothCodes = toothCodeList(event.toothIds, numbering);
                        const datePart = event.at
                          ? formatShortDayMonth(event.at, nowMs)
                          : 'Sin fecha';
                        const subtitle = [datePart, event.compactMeta || event.sourceLabel]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <Pressable
                            key={event.id}
                            testID={`history-row-${event.id}`}
                            accessibilityRole="button"
                            onPress={() =>
                              router.push({
                                pathname: '/(app)/evento/[eventId]',
                                params: { eventId: encodeURIComponent(event.id) },
                              })
                            }
                            style={({ pressed }) => [
                              styles.historyRow,
                              index > 0 && styles.historyRowDivider,
                              event.isUpcoming && styles.historyRowUpcoming,
                              pressed && styles.historyRowPressed,
                            ]}
                          >
                            {event.isUpcoming ? <View style={styles.upcomingLeftBar} /> : null}

                            <View style={styles.historyRowMain}>
                              <Text
                                variant="label"
                                tone="default"
                                style={styles.semiboldText}
                              >
                                {event.title}
                              </Text>
                              <Text variant="footnote" tone="secondary">
                                {subtitle}
                              </Text>

                              {toothCodes.length > 0 ? (
                                <View style={styles.historyTeethRow}>
                                  <Text variant="caption" tone="muted">
                                    {toothCodes.length === 1 ? 'Pieza' : 'Piezas'}
                                  </Text>
                                  {toothCodes.map((code) => (
                                    <View key={code} style={styles.historyToothChip}>
                                      <Text
                                        variant="caption"
                                        tone="secondary"
                                        numeric
                                        style={styles.semiboldText}
                                      >
                                        {code}
                                      </Text>
                                    </View>
                                  ))}
                                </View>
                              ) : null}
                            </View>

                            {event.isUpcoming ? (
                              <View style={styles.upcomingTag}>
                                <Text
                                  variant="caption"
                                  tone="brand"
                                  style={styles.semiboldText}
                                >
                                  Agendada
                                </Text>
                              </View>
                            ) : (
                              <Icon name="chevron" size={size.iconSmall} tone="muted" />
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              ))
            ) : hasHistoryFilter ? (
              <StateView
                kind="filtered"
                title="Sin coincidencias en el historial"
                body={
                  normalizedQuery && selectedPeriod !== 'all'
                    ? `No encontramos registros para «${historyQuery.trim()}» en ${monthTitleFromKey(selectedPeriod)}.`
                    : normalizedQuery
                      ? `No encontramos registros que coincidan con «${historyQuery.trim()}».`
                      : selectedPeriod !== 'all'
                        ? `No hay registros en ${monthTitleFromKey(selectedPeriod)} para el filtro activo.`
                        : 'No hay registros que coincidan con el tipo seleccionado.'
                }
                action={{
                  label: 'Quitar filtro',
                  onPress: handleClearHistoryFilters,
                }}
              />
            ) : (
              <StateView
                kind="empty"
                icon="note"
                title="Sin eventos en tu historial"
                body="Las citas, atenciones realizadas, presupuestos, abonos y recetas confirmadas aparecerán aquí en orden cronológico."
                action={{
                  label: 'Registrar atención',
                  onPress: () => router.push('/(app)/sesion/registrar'),
                }}
              />
            )}
          </View>
        ) : null}
      </Screen>

      {/* Selector combinado de Mes y Año para Historial */}
      <MonthYearPickerDialog
        open={periodPickerOpen}
        selectedPeriod={selectedPeriod}
        periodsWithRecords={availablePeriods}
        onSelectPeriod={handlePeriodChange}
        onClose={() => setPeriodPickerOpen(false)}
      />

      {/* Diálogo de Recordatorios */}
      {reminderDialogOpen ? (
        <ReminderDialog
          open
          onClose={() => setReminderDialogOpen(false)}
        />
      ) : null}

      {/* FAB contextual por vista */}
      {view === 'agenda' ? (
        <View style={[styles.fabAnchor, { pointerEvents: 'box-none' }]}>
          <Button
            testID="agenda-quick-actions-fab"
            variant="fab"
            size="lg"
            icon="plus"
            iconOnly
            accessibilityLabel="Acciones rápidas de agenda"
            actions={agendaFabActions}
          />
        </View>
      ) : null}

      {view === 'tratamientos' ? (
        <View style={[styles.fabAnchor, { pointerEvents: 'box-none' }]}>
          <Button
            variant="fab"
            icon="plus"
            label="Tratamiento sin presupuesto"
            onPress={() => router.push('/(app)/tratamiento/nuevo')}
          />
        </View>
      ) : null}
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
    borderBottomWidth: 1,
    borderBottomColor: color.line,
    paddingHorizontal: layout.gutter,
    paddingVertical: space[3],
  },
  fixedBarInner: {
    width: '100%',
    maxWidth: layout.maxContent,
    alignSelf: 'center',
    gap: space[3],
  },
  historyFilters: {
    gap: space[2],
  },
  filterChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 2,
  },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: HISTORY_CHIP_HEIGHT,
    paddingHorizontal: space[2] + 3,
    paddingVertical: space[1],
    gap: space[1],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  historyChipDefault: {
    backgroundColor: color.raised,
    borderColor: color.line,
  },
  historyChipSelected: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  historyChipPressed: {
    opacity: 0.85,
  },
  historyChipIcon: {
    transform: [{ scale: 0.8 }],
    marginLeft: -2,
  },
  scrollWithFab: {
    paddingBottom: size.controlLarge + space[16],
  },
  stack: {
    gap: layout.section,
  },
  compactEmptyDay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  budgetSummaryHeader: {
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  budgetProgressBlock: {
    gap: space[1] + 2,
  },
  budgetStepMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  figuresRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  figureCell: {
    flex: 1,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.canvas,
    paddingHorizontal: space[3],
    paddingVertical: space[2] + 2,
    gap: 2,
  },
  figureCellBalance: {
    backgroundColor: budgetTokens.soft,
    borderColor: budgetTokens.mark,
  },
  figureCellPaidAll: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  budgetVioletText: {
    color: budgetTokens.ink,
  },
  procedureTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },

  /* Historial con contadores y etiquetas de pieza */
  historyStack: {
    gap: space[4],
  },
  historyBento: {
    flexDirection: 'row',
    gap: space[2],
  },
  historyStat: {
    flex: 1,
    backgroundColor: color.raised,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    paddingHorizontal: space[3] + 2,
    paddingVertical: space[3] - 1,
    gap: 2,
  },
  historyStatBrand: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  historyStatNum: {
    lineHeight: 26,
  },
  historyGroup: {
    gap: space[2],
  },
  historyMonthHeading: {
    fontFamily: font.semibold,
    letterSpacing: 0.5,
    paddingHorizontal: 2,
  },
  historyCard: {
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
  },
  historyCardClip: {
    borderRadius: radius.container,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2] + 2,
    paddingHorizontal: space[4],
    paddingVertical: space[3] + 1,
    backgroundColor: color.raised,
    position: 'relative',
  },
  historyRowUpcoming: {
    paddingLeft: space[4] + 3,
  },
  historyRowDivider: {
    borderTopWidth: 1,
    borderTopColor: color.sunken,
  },
  historyRowPressed: {
    backgroundColor: color.canvas,
  },
  upcomingLeftBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: color.brand,
  },
  historyRowMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  historyTeethRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[1] + 1,
    marginTop: space[1] + 2,
  },
  historyToothChip: {
    minHeight: 22,
    paddingHorizontal: space[1] + 2,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: color.canvas,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcomingTag: {
    minHeight: 22,
    paddingHorizontal: space[2],
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: color.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  fabAnchor: {
    position: 'absolute',
    right: layout.gutter,
    bottom: space[4],
    alignItems: 'flex-end',
  },
});
