import type {
  DesignAppointment,
  DesignBudget,
  DesignPatient,
  DesignPrescription,
  DesignSession,
  DesignTreatment,
} from '../../design/mobile/model';
import { localDateKey } from '../history/calendar';

export type TreatmentStatus = DesignTreatment['status'];
export type AppointmentStatus = DesignAppointment['status'];

export interface TreatmentStatusMeta {
  readonly value: TreatmentStatus;
  readonly label: string;
}

export const TREATMENT_STATUS_OPTIONS: readonly TreatmentStatusMeta[] = [
  { value: 'planned', label: 'Planificado' },
  { value: 'active', label: 'Activo' },
  { value: 'paused', label: 'Pausado' },
  { value: 'completed', label: 'Completado' },
  { value: 'cancelled', label: 'Cancelado' },
];

export function treatmentStatusLabel(status: TreatmentStatus): string {
  return TREATMENT_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? 'Planificado';
}

export function appointmentStatusLabel(
  appointment: Pick<DesignAppointment, 'status' | 'at'>,
  nowMs = Date.now(),
): string {
  if (appointment.status === 'completed') return 'Atención registrada';
  if (appointment.status === 'cancelled') return 'Cancelada';
  const atMs = Date.parse(appointment.at);
  if (Number.isFinite(atMs) && atMs < nowMs) {
    return 'Cita pasada · sin atención registrada';
  }
  return 'Agendada';
}

export function isPastUnconfirmedAppointment(
  appointment: Pick<DesignAppointment, 'status' | 'at'>,
  nowMs = Date.now(),
): boolean {
  if (appointment.status !== 'scheduled') return false;
  const atMs = Date.parse(appointment.at);
  return Number.isFinite(atMs) && atMs < nowMs;
}

export function createRecordId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

export function isValidIso(value: string): boolean {
  return Boolean(value.trim()) && Number.isFinite(Date.parse(value));
}

export function safeLocalDateKey(iso: string): string | null {
  if (!isValidIso(iso)) return null;
  try {
    return localDateKey(iso);
  } catch {
    return null;
  }
}

export function parseDateKeyParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const probe = new Date(`${value}T12:00:00`);
    if (Number.isFinite(probe.getTime()) && localDateKey(probe) === value) {
      return value;
    }
  }
  return localDateKey(new Date());
}

export function formatLongDayHeading(dateKey: string): string {
  const probe = new Date(`${dateKey}T12:00:00`);
  if (!Number.isFinite(probe.getTime())) return dateKey;
  const text = new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(probe);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatShortDate(iso: string): string {
  if (!isValidIso(iso)) return 'Fecha por revisar';
  const text = new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
  return text;
}

export function formatDayMonth(iso: string): string {
  if (!isValidIso(iso)) return 'Fecha por revisar';
  return new Intl.DateTimeFormat('es-CL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

export function formatTime24(iso: string): string {
  if (!isValidIso(iso)) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

export function formatDateTimeSpanish(iso: string): string {
  if (!isValidIso(iso)) return 'Fecha por revisar';
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat('es-CL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
  const capitalized = day.charAt(0).toUpperCase() + day.slice(1);
  return `${capitalized} · ${formatTime24(iso)}`;
}

export function toLocalDateTimeInput(iso: string): string {
  if (!isValidIso(iso)) return '';
  const date = new Date(iso);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function localDateTimeInputToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const probe = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    !Number.isFinite(probe.getTime()) ||
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return probe.toISOString();
}

export function defaultAppointmentInput(dateKey?: string): string {
  if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return `${dateKey}T10:00`;
  }
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(10, 0, 0, 0);
  return toLocalDateTimeInput(next.toISOString());
}

export function nowLocalDateTimeInput(): string {
  return toLocalDateTimeInput(new Date().toISOString());
}

export function monthKeyFromIso(iso: string): string {
  if (!isValidIso(iso)) return '';
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function monthTitleFromKey(key: string): string {
  const probe = new Date(`${key}-01T12:00:00`);
  if (!Number.isFinite(probe.getTime())) return key;
  const label = new Intl.DateTimeFormat('es-CL', {
    month: 'long',
    year: 'numeric',
  }).format(probe);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function shortMonthYearLabel(key: string): string {
  const probe = new Date(`${key}-01T12:00:00`);
  if (!Number.isFinite(probe.getTime())) return key;
  const monthPart = new Intl.DateTimeFormat('es-CL', { month: 'short' })
    .format(probe)
    .replace(/\./g, '')
    .trim();
  const capitalized = monthPart.charAt(0).toUpperCase() + monthPart.slice(1);
  return `${capitalized} ${probe.getFullYear()}`;
}

export function shortMonthName(key: string): string {
  const probe = new Date(`${key}-01T12:00:00`);
  if (!Number.isFinite(probe.getTime())) return key;
  return new Intl.DateTimeFormat('es-CL', { month: 'short' })
    .format(probe)
    .replace(/\./g, '')
    .trim()
    .toLowerCase();
}

export function splitMonthTitle(key: string): {
  readonly monthName: string;
  readonly year: string;
} {
  const probe = new Date(`${key}-01T12:00:00`);
  if (!Number.isFinite(probe.getTime())) return { monthName: key, year: '' };
  const rawMonth = new Intl.DateTimeFormat('es-CL', { month: 'long' }).format(probe);
  return {
    monthName: rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1),
    year: String(probe.getFullYear()),
  };
}

export function formatShortDayMonth(iso: string, referenceNowMs = Date.now()): string {
  if (!isValidIso(iso)) return 'Sin fecha';
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date(referenceNowMs).getFullYear();
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
    .format(date)
    .replace(/\./g, '')
    .trim();
}

export interface DayMarkerSummary {
  readonly hasUpcoming: boolean;
  readonly hasRealized: boolean;
  readonly hasPast: boolean;
}

export function buildDayMarkers(
  patient: DesignPatient,
  nowMs = Date.now(),
): Readonly<Record<string, DayMarkerSummary>> {
  const map: Record<string, { hasUpcoming: boolean; hasRealized: boolean; hasPast: boolean }> = {};
  const ensure = (key: string) => {
    let entry = map[key];
    if (!entry) {
      entry = { hasUpcoming: false, hasRealized: false, hasPast: false };
      map[key] = entry;
    }
    return entry;
  };

  for (const appointment of patient.appointments) {
    if (appointment.status !== 'scheduled') continue;
    const key = safeLocalDateKey(appointment.at);
    if (!key) continue;
    const entry = ensure(key);
    if (Date.parse(appointment.at) >= nowMs) {
      entry.hasUpcoming = true;
    } else {
      entry.hasPast = true;
    }
  }

  for (const session of patient.sessions) {
    const key = safeLocalDateKey(session.at);
    if (!key) continue;
    ensure(key).hasRealized = true;
  }

  return map;
}

export interface DayRecords {
  readonly appointments: readonly DesignAppointment[];
  readonly sessions: readonly DesignSession[];
}

export function recordsForDate(patient: DesignPatient, dateKey: string): DayRecords {
  const appointments = patient.appointments
    .filter((item) => item.status !== 'cancelled' && safeLocalDateKey(item.at) === dateKey)
    .sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));

  const sessions = patient.sessions
    .filter((item) => safeLocalDateKey(item.at) === dateKey)
    .sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));

  return { appointments, sessions };
}

export type TimelineEventKind =
  | 'session'
  | 'appointment'
  | 'budget'
  | 'payment'
  | 'prescription';

export type TimelineFilterType = 'all' | 'appointments' | 'sessions';

export function matchesTimelineFilterType(
  event: Pick<TimelineEvent, 'kind'>,
  filterType: TimelineFilterType,
): boolean {
  if (filterType === 'appointments') return event.kind === 'appointment';
  if (filterType === 'sessions') return event.kind === 'session';
  return true;
}

export interface TimelineEvent {
  readonly id: string;
  readonly kind: TimelineEventKind;
  readonly title: string;
  readonly at: string;
  readonly toothIds: readonly string[];
  readonly sourceLabel: string;
  readonly detailSubtitle: string;
  readonly compactMeta: string;
  readonly isUpcoming: boolean;
  readonly originRoute: string;
  readonly originId: string;
  readonly budgetId?: string;
}

export function buildTimelineEvents(
  patient: DesignPatient,
  nowMs = Date.now(),
): readonly TimelineEvent[] {
  const items: TimelineEvent[] = [];

  for (const session of patient.sessions) {
    const treatment = session.treatmentId
      ? patient.treatments.find((t) => t.id === session.treatmentId)
      : undefined;
    items.push({
      id: `session:${session.id}`,
      kind: 'session',
      title: session.title,
      at: session.at,
      toothIds: session.toothIds,
      sourceLabel: 'Atención realizada',
      detailSubtitle: [
        session.professional || 'Profesional no informado',
        treatment ? treatment.title : null,
      ]
        .filter(Boolean)
        .join(' · '),
      compactMeta: [
        session.professional || null,
        session.place || null,
        !session.professional && !session.place ? 'Atención realizada' : null,
      ]
        .filter(Boolean)
        .join(' · '),
      isUpcoming: false,
      originRoute: `/sesion/${session.id}`,
      originId: session.id,
    });
  }

  for (const appointment of patient.appointments) {
    if (appointment.status === 'completed') continue;
    const statusText = appointmentStatusLabel(appointment, nowMs);
    const isUpcoming =
      appointment.status === 'scheduled' &&
      isValidIso(appointment.at) &&
      Date.parse(appointment.at) >= nowMs;
    items.push({
      id: `appointment:${appointment.id}`,
      kind: 'appointment',
      title: appointment.title,
      at: appointment.at,
      toothIds: appointment.toothIds,
      sourceLabel: appointment.status === 'cancelled' ? 'Cita cancelada' : 'Cita en agenda',
      detailSubtitle: [statusText, appointment.place || null].filter(Boolean).join(' · '),
      compactMeta: [
        appointment.professional || null,
        appointment.place || null,
        !isUpcoming ? statusText : null,
      ]
        .filter(Boolean)
        .join(' · '),
      isUpcoming,
      originRoute: `/cita/${appointment.id}`,
      originId: appointment.id,
    });
  }

  for (const budget of patient.budgets) {
    const firstPaymentDate = budget.payments[0]?.date;
    const budgetTeeth = [
      ...new Set(budget.rows.flatMap((row) => row.toothIds)),
    ];
    items.push({
      id: `budget:${budget.id}`,
      kind: 'budget',
      title: budget.title,
      at: firstPaymentDate ?? '',
      toothIds: budgetTeeth,
      sourceLabel: 'Presupuesto registrado',
      detailSubtitle: budget.clinic
        ? `${budget.clinic} · ${budget.rows.length} prestaciones`
        : `${budget.rows.length} prestaciones`,
      compactMeta: budget.clinic
        ? `${budget.clinic} · ${budget.rows.length} prestaciones`
        : `${budget.rows.length} prestaciones`,
      isUpcoming: false,
      originRoute: `/presupuesto/${budget.id}`,
      originId: budget.id,
      budgetId: budget.id,
    });

    for (const payment of budget.payments) {
      const proc = payment.procedureId
        ? budget.rows.find((row) => row.id === payment.procedureId)
        : undefined;
      items.push({
        id: `payment:${budget.id}:${payment.id}`,
        kind: 'payment',
        title: payment.voidedAt ? `Abono anulado · ${budget.title}` : `Abono registrado · ${budget.title}`,
        at: payment.date,
        toothIds: proc ? proc.toothIds : [],
        sourceLabel: payment.voidedAt ? 'Pago anulado' : 'Pago registrado',
        detailSubtitle: proc ? `Asignado a ${proc.title}` : 'Abono general del presupuesto',
        compactMeta: proc ? `Asignado a ${proc.title}` : 'Abono general del presupuesto',
        isUpcoming: false,
        originRoute: `/presupuesto/${budget.id}`,
        originId: payment.id,
        budgetId: budget.id,
      });
    }
  }

  for (const prescription of patient.prescriptions) {
    items.push({
      id: `prescription:${prescription.id}`,
      kind: 'prescription',
      title: prescription.title,
      at: prescription.date,
      toothIds: [],
      sourceLabel: 'Receta registrada',
      detailSubtitle:
        prescription.medicines.length === 1
          ? `1 medicamento: ${prescription.medicines[0]?.name ?? ''}`
          : `${prescription.medicines.length} medicamentos`,
      compactMeta:
        prescription.medicines.length === 1
          ? `1 medicamento: ${prescription.medicines[0]?.name ?? ''}`
          : `${prescription.medicines.length} medicamentos`,
      isUpcoming: false,
      originRoute: `/receta/${prescription.id}`,
      originId: prescription.id,
    });
  }

  return items.sort((a, b) => {
    const aMs = isValidIso(a.at) ? Date.parse(a.at) : 0;
    const bMs = isValidIso(b.at) ? Date.parse(b.at) : 0;
    return bMs - aMs;
  });
}

export interface DayScheduleGroup {
  readonly dayKey: string;
  readonly dayLabel: string;
  readonly times: readonly string[];
}

export function groupOccurrencesByDay(isoList: readonly string[]): readonly DayScheduleGroup[] {
  const groups: { dayKey: string; dayLabel: string; times: string[] }[] = [];
  for (const iso of isoList) {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) continue;
    const dayKey = localDateKey(date);
    const rawDay = new Intl.DateTimeFormat('es-CL', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
    const dayLabel = rawDay.charAt(0).toUpperCase() + rawDay.slice(1);
    const timeLabel = formatTime24(iso);
    let existing = groups.find((group) => group.dayKey === dayKey);
    if (!existing) {
      existing = { dayKey, dayLabel, times: [] };
      groups.push(existing);
    }
    existing.times.push(timeLabel);
  }
  return groups;
}

export interface UnscheduledMedicineOption {
  readonly prescription: DesignPrescription;
  readonly medicine: DesignPrescription['medicines'][number];
}

export function listUnscheduledMedicines(
  patient: DesignPatient,
): readonly UnscheduledMedicineOption[] {
  return patient.prescriptions.flatMap((prescription) =>
    prescription.medicines
      .filter(
        (medicine) =>
          !patient.reminders.some(
            (reminder) =>
              reminder.enabled !== false &&
              reminder.sourceId === prescription.id &&
              reminder.medicationSchedule?.medicineId === medicine.id,
          ),
      )
      .map((medicine) => ({ prescription, medicine })),
  );
}

export function findBudgetProcedure(
  patient: DesignPatient,
  procedureId: string,
): { readonly budget: DesignBudget; readonly row: DesignBudget['rows'][number] } | null {
  for (const budget of patient.budgets) {
    const row = budget.rows.find((item) => item.id === procedureId);
    if (row) return { budget, row };
  }
  return null;
}

export function parseCsvIds(raw: string | string[] | undefined): string[] {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return [];
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];
}

export function readSingleParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value ? value.trim() : '';
}
