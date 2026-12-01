import { permanentTeeth } from '../../domain/teeth/catalog';
import type { DesignReminder } from '../../design/mobile/model';
import { upcomingReminderTimes } from '../reminders/reminderPlan';
import type { IconName } from '../../ui/kit';

export interface HomeReminderTile {
  readonly id: string;
  readonly reminder: DesignReminder;
  readonly kind: 'timer' | 'medicine' | 'care' | 'invalid';
  readonly icon: IconName;
  readonly tagLabel: string;
  readonly title: string;
  readonly subtitle: string;
  readonly timeText: string;
  readonly targetIso: string | null;
  readonly isDanger: boolean;
}

export interface HomeReminderBento {
  readonly hero: HomeReminderTile | null;
  readonly tiles: readonly HomeReminderTile[];
}

function capitalize(value: string): string {
  return value.length > 0 ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function localDayStartMs(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatClock24(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function relativeDayBadge(atIso: string, nowMs: number): string {
  const date = new Date(atIso);
  if (!Number.isFinite(date.getTime())) return 'Próxima';
  const diffDays = Math.round(
    (localDayStartMs(date) - localDayStartMs(new Date(nowMs))) / 86_400_000,
  );
  if (diffDays <= 0) return 'Hoy';
  if (diffDays === 1) return 'Mañana';
  return `En ${diffDays} días`;
}

export function formatAppointmentWhen(atIso: string, nowMs: number): string {
  const date = new Date(atIso);
  if (!Number.isFinite(date.getTime())) return 'Fecha por revisar';
  const time = formatClock24(atIso);
  const diffDays = Math.round(
    (localDayStartMs(date) - localDayStartMs(new Date(nowMs))) / 86_400_000,
  );
  if (diffDays === 0) return `Hoy · ${time}`;
  if (diffDays === 1) return `Mañana · ${time}`;
  const raw = new Intl.DateTimeFormat('es-CL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(date)
    .replace(/,/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${capitalize(raw)} · ${time}`;
}

export function toothCodeList(
  ids: readonly string[],
  numbering: 'fdi' | 'universal' = 'fdi',
): readonly string[] {
  return ids
    .map((id) => permanentTeeth.find((tooth) => tooth.id === id)?.[numbering] ?? '')
    .filter(Boolean);
}

export function formatCountdownClock(targetIso: string, nowMs: number): string {
  const remainingMs = Math.max(0, Date.parse(targetIso) - nowMs);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function isReminderDanger(reminder: DesignReminder): boolean {
  return reminder.nativeStatus === 'denied' || reminder.nativeStatus === 'error';
}

export function splitReminderTitle(reminder: DesignReminder): {
  readonly title: string;
  readonly detail: string | null;
} {
  const raw = reminder.title.trim();
  const separatorIndex = raw.indexOf('·');
  if (separatorIndex > 0) {
    const main = raw.slice(0, separatorIndex).trim();
    const rest = raw.slice(separatorIndex + 1).trim();
    return {
      title: main || raw,
      detail: rest ? capitalize(rest) : null,
    };
  }
  return { title: raw, detail: null };
}

export function formatCompactReminderTime(atIso: string, nowMs: number): string {
  const date = new Date(atIso);
  if (!Number.isFinite(date.getTime())) return '—';
  const time = formatClock24(atIso);
  const diffDays = Math.round(
    (localDayStartMs(date) - localDayStartMs(new Date(nowMs))) / 86_400_000,
  );
  if (diffDays === 0) return `Hoy ${time}`;
  if (diffDays === 1) return `Mañ ${time}`;
  const weekday = new Intl.DateTimeFormat('es-CL', { weekday: 'short' })
    .format(date)
    .replace(/[.,]/g, '')
    .trim();
  return `${capitalize(weekday)} ${time}`;
}

function nextCareIso(reminder: DesignReminder, nowMs: number): string | null {
  if (!reminder.careSchedule?.times.length) return null;
  try {
    return upcomingReminderTimes(reminder, nowMs)[0] ?? null;
  } catch {
    return null;
  }
}

function dangerSubtitleFor(reminder: DesignReminder, fallback: string): string {
  if (reminder.nativeStatus === 'denied') return 'Sin permiso nativo';
  if (reminder.nativeStatus === 'error') return 'Error al agendar';
  return fallback;
}

export function buildHomeReminderBento(
  input: {
    readonly timed: readonly { readonly reminder: DesignReminder; readonly at: string }[];
    readonly care: readonly DesignReminder[];
    readonly invalid: readonly DesignReminder[];
  },
  nowMs: number,
): HomeReminderBento {
  const allTiles: HomeReminderTile[] = [];

  for (const { reminder, at } of input.timed) {
    const isTimer = reminder.kind === 'timer';
    const danger = isReminderDanger(reminder);
    const { title, detail } = splitReminderTitle(reminder);
    const dayLabel = relativeDayBadge(at, nowMs).toLowerCase();
    const clock = formatClock24(at);

    if (isTimer) {
      allTiles.push({
        id: reminder.id,
        reminder,
        kind: 'timer',
        icon: danger ? 'warning-triangle' : 'timer',
        tagLabel: danger
          ? dangerSubtitleFor(reminder, 'Revisar aviso')
          : 'En curso',
        title: reminder.title.trim(),
        subtitle: `Termina ${dayLabel} · ${clock}`,
        timeText: formatCountdownClock(at, nowMs),
        targetIso: at,
        isDanger: danger,
      });
    } else {
      allTiles.push({
        id: reminder.id,
        reminder,
        kind: 'medicine',
        icon: danger ? 'warning-triangle' : 'pill',
        tagLabel: danger
          ? dangerSubtitleFor(reminder, 'Revisar aviso')
          : 'Medicamento',
        title,
        subtitle: danger
          ? dangerSubtitleFor(reminder, 'Revisar aviso')
          : detail ?? 'Horario activo',
        timeText: danger ? 'Revisar' : formatCompactReminderTime(at, nowMs),
        targetIso: at,
        isDanger: danger,
      });
    }
  }

  for (const reminder of input.care) {
    const nextAt = nextCareIso(reminder, nowMs);
    const danger = isReminderDanger(reminder);
    const { title, detail } = splitReminderTitle(reminder);
    allTiles.push({
      id: reminder.id,
      reminder,
      kind: 'care',
      icon: danger ? 'warning-triangle' : 'clock',
      tagLabel: danger
        ? dangerSubtitleFor(reminder, 'Revisar aviso')
        : 'Cuidado diario',
      title,
      subtitle: danger
        ? dangerSubtitleFor(reminder, 'Revisar aviso')
        : detail ?? (nextAt ? 'Cuidado diario' : 'Cuidado activo'),
      timeText: danger
        ? 'Revisar'
        : nextAt
          ? formatCompactReminderTime(nextAt, nowMs)
          : 'Activo',
      targetIso: nextAt,
      isDanger: danger,
    });
  }

  for (const reminder of input.invalid) {
    const { title } = splitReminderTitle(reminder);
    allTiles.push({
      id: reminder.id,
      reminder,
      kind: 'invalid',
      icon: 'warning-triangle',
      tagLabel: 'Revisar aviso',
      title,
      subtitle: 'Revisa fecha o pauta',
      timeText: 'Revisar',
      targetIso: null,
      isDanger: true,
    });
  }

  if (allTiles.length === 0) {
    return { hero: null, tiles: [] };
  }

  const timerIndex = allTiles.findIndex((item) => item.kind === 'timer');
  const heroIndex = timerIndex >= 0 ? timerIndex : 0;
  const hero = allTiles[heroIndex] ?? null;
  const rest = allTiles.filter((_, index) => index !== heroIndex).slice(0, 4);

  return { hero, tiles: rest };
}
