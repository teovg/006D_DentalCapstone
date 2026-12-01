import type { StyleProp, ViewStyle } from 'react-native';

export type TemporalMode = 'date' | 'time' | 'datetime';

export interface TemporalFieldProps {
  mode: TemporalMode;
  label: string;
  value: string;
  onChange: (next: string) => void;
  min?: string;
  max?: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  disabled?: boolean;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export interface DateParts {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

export interface TimeParts {
  readonly hour: number; // 0..23
  readonly minute: number; // 0..59
}

export interface CalendarCell {
  readonly key: string;
  readonly day: number;
  readonly inMonth: boolean;
  readonly disabled: boolean;
  readonly accessibleLabel: string;
}

const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
const WEEKDAYS_FULL = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;
const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;
const MONTHS_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const CALENDAR_WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;
export const CALENDAR_WEEKDAY_NAMES = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;
const DATETIME_RE = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateISO(parts: DateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function formatTimeISO(parts: TimeParts): string {
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function parseDateParts(raw: string): DateParts | null {
  const match = DATE_RE.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(year, month - 1, day);
  if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function parseTimeParts(raw: string): TimeParts | null {
  const match = TIME_RE.exec(raw.trim().slice(0, 5));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

export function splitDateTime(raw: string): { date: DateParts | null; time: TimeParts | null } {
  const trimmed = raw.trim();
  const match = DATETIME_RE.exec(trimmed);
  if (match && match[1] && match[2]) {
    return {
      date: parseDateParts(match[1]),
      time: parseTimeParts(match[2]),
    };
  }
  return {
    date: parseDateParts(trimmed.slice(0, 10)),
    time: null,
  };
}

export function todayDateParts(): DateParts {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

export function defaultPlaceholderFor(mode: TemporalMode): string {
  switch (mode) {
    case 'date':
      return 'Elegir fecha';
    case 'time':
      return 'Elegir hora';
    case 'datetime':
      return 'Elegir fecha y hora';
  }
}

export function formatSpanishDate(parts: DateParts): string {
  const date = new Date(parts.year, parts.month - 1, parts.day);
  const weekday = WEEKDAYS_SHORT[date.getDay()] ?? '';
  const month = MONTHS_SHORT[parts.month - 1] ?? '';
  return `${weekday} ${parts.day} ${month} ${parts.year}`;
}

export function formatSpanishDateAccessible(parts: DateParts): string {
  const date = new Date(parts.year, parts.month - 1, parts.day);
  const weekday = WEEKDAYS_FULL[date.getDay()] ?? '';
  const month = (MONTHS_FULL[parts.month - 1] ?? '').toLowerCase();
  return `${weekday} ${parts.day} de ${month} de ${parts.year}`;
}

export function formatMonthTitle(year: number, month: number): string {
  const monthName = MONTHS_FULL[month - 1] ?? '';
  return `${monthName} ${year}`;
}

/** Formatea un valor temporal al texto legible en español; devuelve `null` si está vacío o no es válido. */
export function formatTemporalDisplay(mode: TemporalMode, value: string): string | null {
  if (!value.trim()) return null;
  if (mode === 'date') {
    const parts = parseDateParts(value);
    return parts ? formatSpanishDate(parts) : null;
  }
  if (mode === 'time') {
    const parts = parseTimeParts(value);
    return parts ? formatTimeISO(parts) : null;
  }
  const { date, time } = splitDateTime(value);
  if (!date) return null;
  if (!time) return formatSpanishDate(date);
  return `${formatSpanishDate(date)} · ${formatTimeISO(time)}`;
}

/** Normaliza el valor al formato aceptado por `<input type="date|time|datetime-local">` en web. */
export function normalizeHtmlTemporalValue(mode: TemporalMode, value: string): string {
  if (!value.trim()) return '';
  if (mode === 'date') {
    const parts = parseDateParts(value);
    return parts ? formatDateISO(parts) : '';
  }
  if (mode === 'time') {
    const parts = parseTimeParts(value);
    return parts ? formatTimeISO(parts) : '';
  }
  const { date, time } = splitDateTime(value);
  if (!date || !time) return '';
  return `${formatDateISO(date)}T${formatTimeISO(time)}`;
}

export function extractDateBound(bound?: string): string | undefined {
  if (!bound) return undefined;
  const trimmed = bound.trim();
  const dateOnly = trimmed.slice(0, 10);
  return parseDateParts(dateOnly) ? dateOnly : undefined;
}

export function isDateOutOfRange(dateISO: string, minDate?: string, maxDate?: string): boolean {
  if (minDate && dateISO < minDate) return true;
  if (maxDate && dateISO > maxDate) return true;
  return false;
}

export function shiftMonthParts(year: number, month: number, deltaMonths: number): { year: number; month: number } {
  const shifted = new Date(year, month - 1 + deltaMonths, 1);
  return {
    year: shifted.getFullYear(),
    month: shifted.getMonth() + 1,
  };
}

/** Genera exactamente 42 celdas (6 semanas de lunes a domingo) para estabilidad visual. */
export function buildCalendarMonth(
  year: number,
  month: number,
  minDate?: string,
  maxDate?: string,
): readonly CalendarCell[] {
  const firstOfMonth = new Date(year, month - 1, 1);
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(year, month - 1, 1 - mondayOffset + index);
    const parts: DateParts = {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
    };
    const key = formatDateISO(parts);
    cells.push({
      key,
      day: parts.day,
      inMonth: parts.year === year && parts.month === month,
      disabled: isDateOutOfRange(key, minDate, maxDate),
      accessibleLabel: formatSpanishDateAccessible(parts),
    });
  }

  return cells;
}

export function htmlInputTypeFor(mode: TemporalMode): 'date' | 'time' | 'datetime-local' {
  return mode === 'datetime' ? 'datetime-local' : mode;
}
