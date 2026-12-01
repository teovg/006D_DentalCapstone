export interface DeviceReminder {
  id: string;
  title: string;
  at: string;
  kind?: "timer" | "medicine" | "care";
  enabled?: boolean;
  // Local wall-clock times follow the device's timezone, unlike elapsed medication intervals.
  careSchedule?: { times: string[] };
  medicationSchedule?: {
    medicineId: string;
    start: string;
    intervalHours: number;
    days: number;
  };
}
export interface SchedulingResult {
  status: "scheduled" | "denied" | "unsupported" | "error";
  notificationIds: string[];
  message: string;
}

export interface TimerPlan {
  readonly minutes: number;
  readonly targetAt: string;
}

export interface MedicationPlanInput {
  readonly start: string;
  readonly intervalHours: number;
  readonly days: number;
  readonly now?: number;
}

export interface MedicationPlan {
  readonly start: string;
  readonly intervalHours: number;
  readonly days: number;
  readonly occurrences: readonly string[];
  readonly first: string | null;
  readonly next: string | null;
  readonly last: string | null;
  readonly total: number;
}

export function buildTimerPlan(minutes: number, now = Date.now()): TimerPlan {
  if (
    !Number.isFinite(minutes) ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 10080 ||
    !Number.isFinite(now)
  ) {
    throw new Error("Indica una duración entera entre 1 minuto y 7 días.");
  }
  return {
    minutes,
    targetAt: new Date(now + minutes * 60_000).toISOString(),
  };
}

export function buildMedicationPlan({
  start,
  intervalHours,
  days,
  now = Date.now(),
}: MedicationPlanInput): MedicationPlan {
  const firstMs = new Date(start).getTime();
  if (
    !Number.isFinite(firstMs) ||
    !Number.isFinite(intervalHours) ||
    intervalHours < 1 ||
    intervalHours > 48 ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 30
  ) {
    throw new Error(
      "Revisa el inicio, el intervalo (1–48 horas) y la duración (1–30 días).",
    );
  }
  const endMs = firstMs + days * 86_400_000;
  const stepMs = intervalHours * 3_600_000;
  const occurrences: string[] = [];
  for (let at = firstMs; at < endMs; at += stepMs) {
    occurrences.push(new Date(at).toISOString());
  }
  const first = occurrences[0] ?? null;
  const last = occurrences[occurrences.length - 1] ?? null;
  const next =
    occurrences.find((iso) => Date.parse(iso) > now) ?? first;
  return {
    start: new Date(firstMs).toISOString(),
    intervalHours,
    days,
    occurrences,
    first,
    next,
    last,
    total: occurrences.length,
  };
}

export function upcomingReminderTimes(
  reminder: DeviceReminder,
  now = Date.now(),
  timeZone?: string,
): string[] {
  if (reminder.enabled === false) return [];
  if (reminder.kind === "care") {
    return reminder.careSchedule
      ? carePreview(reminder.careSchedule.times, now, timeZone)
      : [];
  }
  const schedule = reminder.medicationSchedule;
  if (!schedule) {
    const at = new Date(reminder.at).getTime();
    if (!Number.isFinite(at)) {
      throw new Error("Indica una fecha válida para el aviso.");
    }
    return at > now ? [new Date(at).toISOString()] : [];
  }
  const start = new Date(schedule.start).getTime();
  const step = schedule.intervalHours * 3600000;
  const duration = schedule.days * 86400000;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(step) ||
    !Number.isFinite(duration) ||
    step < 60000 ||
    step > 168 * 3600000 ||
    duration <= 0 ||
    duration > 365 * 86400000
  ) {
    throw new Error("Revisa inicio, intervalo y duración de la pauta.");
  }
  const result: string[] = [];
  for (let at = start; at < start + duration; at += step) {
    if (at > now) result.push(new Date(at).toISOString());
  }
  return result;
}

export function careClockTimes(times: readonly string[]): string[] {
  if (
    !times.length ||
    times.length > 6 ||
    times.some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))
  ) {
    throw new Error("Elige entre una y seis horas válidas para este cuidado.");
  }
  if (new Set(times).size !== times.length) {
    throw new Error("Cada hora debe ser diferente.");
  }
  return [...times].sort();
}

function zonedParts(ms: number, formatter: Intl.DateTimeFormat) {
  const map: Record<string, number> = {};
  for (const part of formatter.formatToParts(new Date(ms))) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  return {
    year: map.year!,
    month: map.month!,
    day: map.day!,
    hour: map.hour === 24 ? 0 : map.hour!,
    minute: map.minute!,
    second: map.second!,
  };
}

function zonedWallClockToEpoch(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  formatter: Intl.DateTimeFormat,
): number {
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = targetUtc;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(guess, formatter);
    const actualAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess = targetUtc - (actualAsUtc - guess);
  }
  return guess;
}

/** Preview only: native scheduling uses repeating DAILY triggers, not this finite list. */
export function carePreview(
  times: readonly string[],
  now = Date.now(),
  timeZone?: string,
): string[] {
  const clocks = careClockTimes(times);
  if (!Number.isFinite(now)) {
    throw new Error("No se pudo leer la hora del dispositivo.");
  }
  const result: string[] = [];
  if (timeZone) {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const start = zonedParts(now, formatter);
    for (let day = 0; day < 3; day++) {
      for (const clock of clocks) {
        const [hour, minute] = clock.split(":").map(Number);
        const epoch = zonedWallClockToEpoch(
          start.year,
          start.month,
          start.day + day,
          hour!,
          minute!,
          formatter,
        );
        if (epoch > now) result.push(new Date(epoch).toISOString());
      }
    }
    return result;
  }
  for (let day = 0; day < 3; day++) {
    for (const clock of clocks) {
      const date = new Date(now);
      date.setDate(date.getDate() + day);
      const [hour, minute] = clock.split(":").map(Number);
      date.setHours(hour!, minute!, 0, 0);
      if (date.getTime() > now) result.push(date.toISOString());
    }
  }
  return result;
}
