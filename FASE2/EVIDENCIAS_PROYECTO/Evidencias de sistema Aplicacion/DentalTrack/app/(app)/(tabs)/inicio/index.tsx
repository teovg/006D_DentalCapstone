import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { guideSummary } from '@/design/mobile/homeGuideModel';
import {
  budgetTotal,
  clp,
  paidTotal,
  type DesignBudget,
} from '@/design/mobile/model';
import {
  buildHomeReminderBento,
  formatAppointmentWhen,
  relativeDayBadge,
  toothCodeList,
  type HomeReminderTile,
} from '@/features/dashboard/homeCardHelpers';
import { BudgetStepBar } from '@/features/documents/BudgetStepBar';
import { formatShortDayMonth } from '@/features/followup/followupHelpers';
import { AppHeader, firstNameOnly } from '@/features/shell/AppHeader';
import {
  Button,
  Dialog,
  Icon,
  Screen,
  Segmented,
  StateView,
  Text,
  type SegmentedOption,
} from '@/ui/kit';
import { hitSlopVertical } from '@/ui/kit/internal';
import {
  budget as budgetTokens,
  color,
  elevation,
  font,
  radius,
  size,
  space,
} from '@/ui/tokens';

const NUMBERING_OPTIONS: readonly SegmentedOption<'fdi' | 'universal'>[] = [
  { value: 'fdi', label: 'FDI (11–48)' },
  { value: 'universal', label: 'Universal (1–32)' },
];

const HEADER_LINK_HIT_SLOP = hitSlopVertical(size.icon);

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Buenos días';
  if (hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

function formattedLongDate(date: Date): string {
  const formatted = new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function chunkPairs<T>(items: readonly T[]): readonly (readonly T[])[] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2) as T[]);
  }
  return rows;
}

function ReminderBentoTile({
  tile,
  onPress,
}: {
  readonly tile: HomeReminderTile;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      testID={`home-reminder-tile-${tile.id}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.reminderTile,
        tile.isDanger && styles.reminderTileDanger,
        pressed && (tile.isDanger ? styles.reminderTileDangerPressed : styles.tilePressed),
      ]}
    >
      <View style={styles.reminderTileTop}>
        <Icon
          name={tile.icon}
          size={size.iconSmall}
          tone={tile.isDanger ? 'danger' : 'secondary'}
        />
        <Text
          variant="caption"
          tone={tile.isDanger ? 'danger' : 'brand'}
          numeric
          numberOfLines={1}
          style={styles.semiboldText}
        >
          {tile.timeText}
        </Text>
      </View>

      <View style={styles.reminderTileContent}>
        <Text variant="label" tone="default" style={styles.tileTitleText}>
          {tile.title}
        </Text>
        <Text
          variant="caption"
          tone={tile.isDanger ? 'danger' : 'muted'}
        >
          {tile.subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

function BudgetBentoBlock({
  budget,
  showInlinePill,
  onPress,
}: {
  readonly budget: DesignBudget;
  readonly showInlinePill: boolean;
  readonly onPress: () => void;
}) {
  const totalCount = budget.rows.length;
  const doneCount = budget.rows.filter((row) => row.done).length;
  const totalAmount = budgetTotal(budget);
  const paidAmount = paidTotal(budget);
  const balanceAmount = Math.max(0, totalAmount - paidAmount);
  const isAllDone = totalCount > 0 && doneCount >= totalCount;
  const isPaidAll = totalAmount > 0 && balanceAmount === 0;
  const hasBalance = balanceAmount > 0;

  return (
    <Pressable
      testID={`home-budget-card-${budget.id}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.budgetBody, pressed && styles.budgetBodyPressed]}
    >
      <View style={styles.budgetTopBox}>
        <View style={styles.budgetTopRow}>
          <View style={styles.flexOne}>
            {budget.clinic ? (
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {budget.clinic}
              </Text>
            ) : null}
            <Text variant="label" tone="default" numberOfLines={2} style={styles.semiboldText}>
              {budget.title}
            </Text>
          </View>
          {showInlinePill ? (
            <View
              style={[
                styles.budgetPill,
                isAllDone && isPaidAll && styles.budgetPillDone,
              ]}
            >
              {isAllDone && isPaidAll ? (
                <Icon name="check" size={size.iconSmall} tone="brand" style={styles.tinyCheck} />
              ) : null}
              <Text
                variant="caption"
                numeric
                style={[
                  styles.budgetPillText,
                  isAllDone && isPaidAll && styles.budgetPillTextDone,
                ]}
              >
                {`${doneCount} de ${totalCount}`}
              </Text>
            </View>
          ) : null}
          <Icon name="chevron" size={size.iconSmall} tone="muted" />
        </View>

        <View style={styles.budgetProgressWrap}>
          <BudgetStepBar
            doneCount={doneCount}
            totalCount={totalCount}
            completed={isAllDone}
          />
          <View style={styles.budgetStepMeta}>
            <Text variant="caption" tone="secondary" numeric style={styles.flexOne}>
              {isAllDone
                ? 'Todas las prestaciones realizadas'
                : `${doneCount} de ${totalCount} prestaciones realizadas`}
            </Text>
            <Text variant="caption" tone="secondary" numeric>
              {`Total ${clp(totalAmount)}`}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.budgetGrid}>
        <View style={[styles.budgetCell, isPaidAll && styles.budgetCellPaidAll]}>
          <Text
            variant="caption"
            tone={isPaidAll ? 'brand' : 'muted'}
            numberOfLines={1}
          >
            Pagado
          </Text>
          <Text
            variant="headline"
            tone={isPaidAll ? 'brand' : 'default'}
            numeric
            numberOfLines={1}
            style={styles.budgetAmountText}
          >
            {clp(paidAmount)}
          </Text>
        </View>

        <View style={[styles.budgetCell, hasBalance && styles.budgetCellBalance]}>
          <Text
            variant="caption"
            tone="muted"
            numberOfLines={1}
            style={hasBalance ? styles.budgetVioletText : undefined}
          >
            {hasBalance ? 'Saldo pendiente' : 'Saldo'}
          </Text>
          <Text
            variant="headline"
            tone="default"
            numeric
            numberOfLines={1}
            style={[
              styles.budgetAmountText,
              hasBalance && styles.budgetVioletText,
            ]}
          >
            {clp(balanceAmount)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function HomeTabScreen() {
  const { activePatient, workspace, confirmNumbering } = useAppSession();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [draftNumbering, setDraftNumbering] = useState<'fdi' | 'universal'>(
    () => workspace?.numbering ?? 'fdi',
  );
  const [savingNumbering, setSavingNumbering] = useState(false);
  const [numberingError, setNumberingError] = useState<string | null>(null);

  const numbering = workspace?.numbering ?? 'fdi';
  const showNumberingDialog = Boolean(workspace && !workspace.numberingConfirmed);

  const summary = useMemo(() => {
    if (!activePatient) return null;
    return guideSummary(activePatient, nowMs);
  }, [activePatient, nowMs]);

  const hasActiveTimer = useMemo(
    () =>
      Boolean(
        summary?.timed.some(
          ({ reminder, at }) =>
            reminder.kind === 'timer' && Date.parse(at) > nowMs,
        ),
      ),
    [nowMs, summary],
  );

  // Recalcula reloj cada segundo si hay temporizador activo; cada 30 s en caso contrario
  useEffect(() => {
    const intervalMs = hasActiveTimer ? 1000 : 30_000;
    const timer = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [hasActiveTimer]);

  // Re-sincroniza contra la hora real del dispositivo al volver a primer plano
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setNowMs(Date.now());
      }
    });

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      subscription.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, []);

  const currentDate = new Date(nowMs);
  const firstName = firstNameOnly(activePatient?.name);
  const hasPersonalName = firstName !== 'Mi perfil';
  const greeting = hasPersonalName
    ? `${greetingForHour(currentDate.getHours())}, ${firstName}`
    : greetingForHour(currentDate.getHours());

  const nextAppointment = summary?.next;
  const topBudgets = (summary?.budgets ?? []).slice(0, 2);
  const latestSession = summary?.latest;

  const reminderBento = useMemo(
    () =>
      buildHomeReminderBento(
        {
          timed: summary?.timed ?? [],
          care: summary?.care ?? [],
          invalid: summary?.invalid ?? [],
        },
        nowMs,
      ),
    [nowMs, summary],
  );

  const reminderTileRows = useMemo(
    () => chunkPairs(reminderBento.tiles),
    [reminderBento.tiles],
  );

  const nextToothCodes = useMemo(
    () => (nextAppointment ? toothCodeList(nextAppointment.toothIds, numbering) : []),
    [nextAppointment, numbering],
  );

  const handleConfirmNumbering = async () => {
    if (savingNumbering) return;
    setNumberingError(null);
    setSavingNumbering(true);
    try {
      await confirmNumbering(draftNumbering);
    } catch (err) {
      setNumberingError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar tu elección de numeración. Intenta nuevamente.',
      );
    } finally {
      setSavingNumbering(false);
    }
  };

  const openNextAppointment = nextAppointment
    ? () =>
        router.push({
          pathname: '/(app)/cita/[appointmentId]',
          params: { appointmentId: nextAppointment.id },
        })
    : undefined;

  const openReminders = () => {
    router.push('/(app)/recordatorios');
  };

  const primaryBudget = topBudgets[0];
  const primaryBudgetDone = primaryBudget
    ? primaryBudget.rows.filter((row) => row.done).length
    : 0;
  const primaryBudgetTotal = primaryBudget ? primaryBudget.rows.length : 0;
  const primaryBudgetCompleted = Boolean(
    primaryBudget &&
      primaryBudgetTotal > 0 &&
      primaryBudgetDone >= primaryBudgetTotal &&
      Math.max(0, budgetTotal(primaryBudget) - paidTotal(primaryBudget)) === 0,
  );

  return (
    <View style={styles.root}>
      <AppHeader />
      <Screen scroll>
        <View style={styles.greetingBlock}>
          <Text variant="display">{greeting}</Text>
          <Text variant="footnote" tone="muted">
            {formattedLongDate(currentDate)}
          </Text>
        </View>

        {/* 1. Próxima cita — Variante Live V2: jerarquía fecha + badge temporal + pie de piezas */}
        {nextAppointment && openNextAppointment ? (
          <Pressable
            testID="home-next-appointment-card"
            accessibilityRole="button"
            accessibilityLabel={`Próxima cita: ${formatAppointmentWhen(nextAppointment.at, nowMs)}. ${nextAppointment.title}. ${nextAppointment.place || 'Lugar por confirmar'}. ${nextToothCodes.length > 0 ? `Piezas ${nextToothCodes.join(', ')}. ` : ''}Ver detalle.`}
            onPress={openNextAppointment}
            style={({ pressed }) => [
              styles.card,
              styles.nextCardPad,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.nextTopRow}>
              <Text variant="footnote" tone="muted" style={styles.semiboldText}>
                Próxima cita
              </Text>
              <View style={styles.nextSoonPill}>
                <Text variant="caption" tone="brand" numeric style={styles.semiboldText}>
                  {relativeDayBadge(nextAppointment.at, nowMs)}
                </Text>
              </View>
            </View>

            <Text variant="title" tone="default" numeric style={styles.nextWhenText}>
              {formatAppointmentWhen(nextAppointment.at, nowMs)}
            </Text>

            <Text variant="callout" tone="secondary" style={styles.nextSubText}>
              {[nextAppointment.title, nextAppointment.place || 'Lugar por confirmar']
                .filter(Boolean)
                .join(' · ')}
            </Text>

            <View style={styles.nextFootRow}>
              <View style={styles.nextMetaRow}>
                {nextToothCodes.length > 0 ? (
                  <>
                    <Text variant="caption" tone="muted">
                      {nextToothCodes.length === 1 ? 'Pieza' : 'Piezas'}
                    </Text>
                    {nextToothCodes.map((code) => (
                      <View key={code} style={styles.toothPill}>
                        <Text
                          variant="caption"
                          tone="default"
                          numeric
                          style={styles.semiboldText}
                        >
                          {code}
                        </Text>
                      </View>
                    ))}
                  </>
                ) : (
                  <Text variant="caption" tone="muted">
                    Consulta general
                  </Text>
                )}
              </View>

              <View style={styles.nextCtaRow}>
                <Text variant="footnote" tone="brand" style={styles.semiboldText}>
                  Ver detalle
                </Text>
                <Icon name="chevron" size={size.iconSmall} tone="brand" />
              </View>
            </View>
          </Pressable>
        ) : (
          <StateView
            kind="empty"
            icon="calendar"
            title="Sin citas próximas"
            body="Cuando agendes una cita dental aparecerá aquí con su fecha, lugar y piezas."
            action={{
              label: 'Ir a Seguimiento',
              onPress: () => router.push('/(app)/(tabs)/seguimiento'),
            }}
          />
        )}

        {/* 2. Recordatorios y cuidados — Variante Live V2: Bento pino + grilla 2 columnas */}
        <View style={styles.card} testID="home-reminders-card">
          <View style={styles.cardClip}>
            <View style={styles.cardHeader}>
              <Text variant="headline" style={styles.flexOne}>
                Recordatorios y cuidados
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver todos los recordatorios y cuidados"
                hitSlop={HEADER_LINK_HIT_SLOP}
                onPress={openReminders}
                style={({ pressed }) => [styles.headerLink, pressed && styles.pressedOpacity]}
              >
                <Text variant="footnote" tone="brand" style={styles.headerLinkText}>
                  Ver todos
                </Text>
              </Pressable>
            </View>

            {reminderBento.hero ? (
              <View style={styles.bentoWrap}>
                <Pressable
                  testID={`home-reminder-hero-${reminderBento.hero.id}`}
                  accessibilityRole="button"
                  onPress={openReminders}
                  style={({ pressed }) => [
                    styles.reminderHero,
                    reminderBento.hero?.isDanger && styles.reminderHeroDanger,
                    pressed &&
                      (reminderBento.hero?.isDanger
                        ? styles.reminderHeroDangerPressed
                        : styles.reminderHeroPressed),
                  ]}
                >
                  <View style={styles.reminderHeroLeft}>
                    <View style={styles.reminderHeroTag}>
                      <Icon
                        name={reminderBento.hero.icon}
                        size={size.iconSmall}
                        color={
                          reminderBento.hero.isDanger
                            ? color.dangerSoft
                            : color.brandSoft
                        }
                      />
                      <Text
                        variant="caption"
                        style={[
                          styles.reminderHeroTagText,
                          reminderBento.hero.isDanger && styles.reminderHeroTagTextDanger,
                        ]}
                      >
                        {reminderBento.hero.tagLabel.toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      variant="label"
                      tone="inverse"
                      style={styles.reminderHeroTitle}
                    >
                      {reminderBento.hero.title}
                    </Text>
                    <Text
                      variant="caption"
                      style={[
                        styles.reminderHeroSub,
                        reminderBento.hero.isDanger && styles.reminderHeroSubDanger,
                      ]}
                    >
                      {reminderBento.hero.subtitle}
                    </Text>
                  </View>

                  <Text
                    variant="title"
                    tone="inverse"
                    numeric
                    style={styles.reminderHeroNum}
                  >
                    {reminderBento.hero.timeText}
                  </Text>
                </Pressable>

                {reminderTileRows.map((row, rowIndex) => (
                  <View key={rowIndex} style={styles.reminderGridRow}>
                    {row.map((tile) => (
                      <ReminderBentoTile
                        key={tile.id}
                        tile={tile}
                        onPress={openReminders}
                      />
                    ))}
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.cardEmptyBody}>
                <Text variant="label" tone="default" style={styles.fullWidthText}>
                  Sin avisos en curso
                </Text>
                <Text variant="footnote" tone="secondary" style={styles.fullWidthText}>
                  Agrega un temporizador o activa los horarios de tu receta desde Seguimiento.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* 3. Presupuestos — Variante Live V1: Bento financiero armonizado */}
        <View style={styles.card} testID="home-budgets-card">
          <View style={styles.cardClip}>
            <View style={styles.cardHeader}>
              <Text variant="headline" style={styles.flexOne}>
                Presupuestos
              </Text>
              {primaryBudget && topBudgets.length === 1 ? (
                <View
                  style={[
                    styles.budgetPill,
                    primaryBudgetCompleted && styles.budgetPillDone,
                  ]}
                >
                  {primaryBudgetCompleted ? (
                    <Icon
                      name="check"
                      size={size.iconSmall}
                      tone="brand"
                      style={styles.tinyCheck}
                    />
                  ) : null}
                  <Text
                    variant="caption"
                    numeric
                    style={[
                      styles.budgetPillText,
                      primaryBudgetCompleted && styles.budgetPillTextDone,
                    ]}
                  >
                    {`${primaryBudgetDone} de ${primaryBudgetTotal}`}
                  </Text>
                </View>
              ) : (summary?.budgets.length ?? 0) > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver todos los presupuestos"
                  hitSlop={HEADER_LINK_HIT_SLOP}
                  onPress={() => router.push('/(app)/(tabs)/documentos?tipo=budget' as never)}
                  style={({ pressed }) => [styles.headerLink, pressed && styles.pressedOpacity]}
                >
                  <Text variant="footnote" tone="brand" style={styles.headerLinkText}>
                    Ver todos
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {topBudgets.length > 0 ? (
              <View style={styles.budgetsStack}>
                {topBudgets.map((budget) => (
                  <BudgetBentoBlock
                    key={budget.id}
                    budget={budget}
                    showInlinePill={topBudgets.length > 1}
                    onPress={() => router.push(`/presupuesto/${budget.id}` as never)}
                  />
                ))}
              </View>
            ) : (
              <View style={styles.cardEmptyBody}>
                <Text variant="label" tone="default" style={styles.fullWidthText}>
                  Sin presupuestos activos
                </Text>
                <Text variant="footnote" tone="secondary" style={styles.fullWidthText}>
                  Escanea o registra un presupuesto en Documentos para seguir prestaciones realizadas, abonos y saldo.
                </Text>
                <View style={styles.emptyActionWrap}>
                  <Button
                    variant="secondary"
                    icon="budget"
                    label="Añade tu primer presupuesto"
                    onPress={() => router.push('/(app)/(tabs)/documentos')}
                    style={styles.fullWidthButton}
                  />
                </View>
              </View>
            )}
          </View>
        </View>

        {/* 4. Última atención — Variante Live V2: Nota clínica con barra lateral pino */}
        {latestSession ? (
          <View style={styles.card} testID="home-latest-session-card">
            <View style={styles.cardClip}>
              <View style={styles.cardHeader}>
                <Text variant="headline" style={styles.flexOne}>
                  Última atención
                </Text>
                <View style={styles.datePill}>
                  <Text
                    variant="caption"
                    tone="secondary"
                    numeric
                    style={styles.semiboldText}
                  >
                    {formatShortDayMonth(latestSession.at, nowMs)}
                  </Text>
                </View>
              </View>

              <Pressable
                testID={`home-session-row-${latestSession.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Última atención: ${latestSession.title}, ${formatShortDayMonth(latestSession.at, nowMs)}. ${latestSession.professional || 'Profesional no informado'}.`}
                onPress={() => router.push(`/sesion/${latestSession.id}` as never)}
                style={({ pressed }) => [
                  styles.attendanceBody,
                  pressed && styles.cardPressed,
                ]}
              >
                <View style={styles.attendanceTopRow}>
                  <View style={styles.flexOne}>
                    <Text variant="label" tone="default" style={styles.semiboldText}>
                      {latestSession.title}
                    </Text>
                    <Text variant="footnote" tone="muted" style={styles.attendanceSub}>
                      {[
                        latestSession.professional || 'Profesional no informado',
                        latestSession.place || null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <Icon name="chevron" size={size.iconSmall} tone="muted" />
                </View>

                {latestSession.care?.trim() ? (
                  <View style={styles.careCallout}>
                    <Text variant="caption" tone="brand" style={styles.semiboldText}>
                      Indicaciones registradas
                    </Text>
                    <Text variant="callout" tone="default" style={styles.careCalloutText}>
                      {latestSession.care.trim()}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            </View>
          </View>
        ) : null}
      </Screen>

      {/* Dialog de primera elección de numeración (V31) */}
      <Dialog
        variant="form"
        open={showNumberingDialog}
        dismissible={false}
        onClose={() => {}}
        title="Elige cómo ver tus piezas"
        primaryAction={{
          label: 'Confirmar numeración',
          loading: savingNumbering,
          disabled: savingNumbering,
          onPress: () => {
            void handleConfirmNumbering();
          },
        }}
      >
        <Text variant="body" tone="secondary">
          Elige la numeración que usan tus presupuestos o tu clínica. Nunca adivinamos códigos ambiguos: códigos como 11–18 o 21–28 existen en ambos sistemas.
        </Text>

        <Segmented
          options={NUMBERING_OPTIONS}
          value={draftNumbering}
          onChange={(next) => {
            setDraftNumbering(next);
            setNumberingError(null);
          }}
          role="choice"
          accessibilityLabel="Sistema de numeración dental"
          disabled={savingNumbering}
        />

        <Text variant="footnote" tone="secondary" numeric>
          {draftNumbering === 'fdi'
            ? 'Ejemplo FDI (ISO 3950): primer molar superior derecho = 16. Puedes cambiarla cuando quieras en Perfil o Mi boca sin alterar tus registros.'
            : 'Ejemplo Universal (ADA): primer molar superior derecho = 3. Puedes cambiarla cuando quieras en Perfil o Mi boca sin alterar tus registros.'}
        </Text>

        {numberingError ? (
          <StateView
            kind="error"
            inline
            title="No pudimos guardar la numeración"
            body={numberingError}
          />
        ) : null}
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.canvas,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  semiboldText: {
    fontFamily: font.semibold,
  },
  pressedOpacity: {
    opacity: 0.6,
  },
  greetingBlock: {
    gap: space[1],
  },
  card: {
    width: '100%',
    backgroundColor: color.raised,
    borderRadius: radius.container,
    borderCurve: 'continuous',
    boxShadow: elevation.raised,
  },
  cardClip: {
    width: '100%',
    borderRadius: radius.container,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  cardPressed: {
    backgroundColor: color.canvas,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingTop: space[3] + 2,
    paddingBottom: space[2] + 2,
  },
  headerLink: {
    flexShrink: 0,
    paddingVertical: space[1],
    paddingHorizontal: space[1],
    justifyContent: 'center',
  },
  headerLinkText: {
    fontFamily: font.medium,
  },
  cardEmptyBody: {
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: color.sunken,
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    alignItems: 'stretch',
    gap: space[1],
  },
  fullWidthText: {
    width: '100%',
  },
  emptyActionWrap: {
    width: '100%',
    marginTop: space[2],
    alignItems: 'stretch',
  },
  fullWidthButton: {
    width: '100%',
  },

  /* 1. Próxima cita V2 */
  nextCardPad: {
    padding: space[4],
  },
  nextTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    marginBottom: space[2],
  },
  nextSoonPill: {
    backgroundColor: color.brandSoft,
    paddingHorizontal: space[2] + 2,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  nextWhenText: {
    marginBottom: space[1],
  },
  nextSubText: {
    fontFamily: font.medium,
    marginBottom: space[3],
  },
  nextFootRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingTop: space[3],
    borderTopWidth: 1,
    borderTopColor: color.sunken,
  },
  nextMetaRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[1] + 2,
    minWidth: 0,
  },
  toothPill: {
    backgroundColor: color.canvas,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    paddingHorizontal: space[2],
    paddingVertical: 2,
  },
  nextCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },

  /* 2. Recordatorios Bento pino V2 */
  bentoWrap: {
    paddingHorizontal: space[3],
    paddingBottom: space[3],
    gap: space[2],
  },
  reminderHero: {
    width: '100%',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.brand,
    padding: space[3] + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  reminderHeroPressed: {
    backgroundColor: color.brandPressed,
  },
  reminderHeroDanger: {
    backgroundColor: color.danger,
  },
  reminderHeroDangerPressed: {
    backgroundColor: color.dangerPressed,
  },
  reminderHeroLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reminderHeroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 1,
  },
  reminderHeroTagText: {
    fontFamily: font.semibold,
    letterSpacing: 0.4,
    color: color.brandSoft,
  },
  reminderHeroTagTextDanger: {
    color: color.dangerSoft,
  },
  reminderHeroTitle: {
    fontFamily: font.semibold,
    marginTop: 2,
  },
  reminderHeroSub: {
    color: color.brandSoft,
  },
  reminderHeroSubDanger: {
    color: color.dangerSoft,
  },
  reminderHeroNum: {
    flexShrink: 0,
    letterSpacing: -0.6,
  },
  reminderGridRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  reminderTile: {
    flex: 1,
    minHeight: 92,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.canvas,
    padding: space[3],
    justifyContent: 'space-between',
    gap: space[2],
  },
  tilePressed: {
    backgroundColor: color.sunken,
  },
  reminderTileDanger: {
    borderColor: color.danger,
    backgroundColor: color.dangerSoft,
  },
  reminderTileDangerPressed: {
    opacity: 0.88,
  },
  reminderTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[1],
  },
  reminderTileContent: {
    gap: 2,
  },
  tileTitleText: {
    fontFamily: font.medium,
  },

  /* 3. Presupuesto Bento financiero V1 */
  budgetsStack: {
    gap: space[2],
  },
  budgetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: 24,
    paddingHorizontal: space[2] + 1,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: budgetTokens.soft,
    flexShrink: 0,
  },
  budgetPillDone: {
    backgroundColor: color.brandSoft,
  },
  budgetPillText: {
    fontFamily: font.semibold,
    color: budgetTokens.ink,
  },
  budgetPillTextDone: {
    color: color.brandInk,
  },
  tinyCheck: {
    marginLeft: -2,
  },
  budgetBody: {
    paddingHorizontal: space[3],
    paddingBottom: space[3],
    gap: space[2],
  },
  budgetBodyPressed: {
    opacity: 0.92,
  },
  budgetTopBox: {
    backgroundColor: color.canvas,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
    gap: space[2] + 2,
  },
  budgetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  budgetProgressWrap: {
    gap: space[1] + 2,
  },
  budgetStepMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  budgetGrid: {
    flexDirection: 'row',
    gap: space[2],
  },
  budgetCell: {
    flex: 1,
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: color.raised,
    paddingHorizontal: space[3],
    paddingVertical: space[3] - 1,
    gap: 2,
  },
  budgetCellBalance: {
    backgroundColor: budgetTokens.soft,
    borderColor: budgetTokens.mark,
  },
  budgetCellPaidAll: {
    backgroundColor: color.brandSoft,
    borderColor: color.brand,
  },
  budgetAmountText: {
    letterSpacing: -0.3,
  },
  budgetVioletText: {
    color: budgetTokens.ink,
  },

  /* 4. Última atención V2 */
  datePill: {
    minHeight: 24,
    paddingHorizontal: space[2] + 1,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: color.sunken,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  attendanceBody: {
    borderTopWidth: 1,
    borderTopColor: color.sunken,
    paddingHorizontal: space[4],
    paddingVertical: space[3] + 2,
    gap: space[3],
  },
  attendanceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2] + 2,
  },
  attendanceSub: {
    marginTop: 2,
  },
  careCallout: {
    borderLeftWidth: 3,
    borderLeftColor: color.brand,
    backgroundColor: color.canvas,
    borderTopRightRadius: space[2] + 2,
    borderBottomRightRadius: space[2] + 2,
    paddingHorizontal: space[3],
    paddingVertical: space[2] + 2,
    gap: 3,
  },
  careCalloutText: {
    color: color.ink,
  },
});
