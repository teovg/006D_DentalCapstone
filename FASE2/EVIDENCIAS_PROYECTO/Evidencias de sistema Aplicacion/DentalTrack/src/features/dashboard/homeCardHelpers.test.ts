import { describe, expect, it } from 'vitest';

import type { DesignReminder } from '../../design/mobile/model';
import { firstNameOnly } from '../shell/patientDisplayName';
import {
  buildHomeReminderBento,
  formatAppointmentWhen,
  relativeDayBadge,
  splitReminderTitle,
  toothCodeList,
} from './homeCardHelpers';

describe('homeCardHelpers & AppHeader firstNameOnly', () => {
  it('shows only the profile first name and preserves Mi perfil fallback', () => {
    expect(firstNameOnly('Ana Pérez')).toBe('Ana');
    expect(firstNameOnly('  María José González  ')).toBe('María');
    expect(firstNameOnly('Leo')).toBe('Leo');
    expect(firstNameOnly('Mi perfil')).toBe('Mi perfil');
    expect(firstNameOnly('')).toBe('Mi perfil');
    expect(firstNameOnly(null)).toBe('Mi perfil');
  });

  it('computes relative day badges and appointment headings dynamically', () => {
    const now = new Date(2026, 10, 24, 15, 0, 0).getTime();
    const todayIso = new Date(2026, 10, 24, 18, 30, 0).toISOString();
    const tomorrowIso = new Date(2026, 10, 25, 9, 15, 0).toISOString();
    const inThreeDaysIso = new Date(2026, 10, 27, 12, 24, 0).toISOString();

    expect(relativeDayBadge(todayIso, now)).toBe('Hoy');
    expect(relativeDayBadge(tomorrowIso, now)).toBe('Mañana');
    expect(relativeDayBadge(inThreeDaysIso, now)).toBe('En 3 días');

    expect(formatAppointmentWhen(todayIso, now)).toBe('Hoy · 18:30');
    expect(formatAppointmentWhen(tomorrowIso, now)).toBe('Mañana · 09:15');
    expect(formatAppointmentWhen(inThreeDaysIso, now)).toContain('27');
    expect(formatAppointmentWhen(inThreeDaysIso, now)).toContain('12:24');
  });

  it('translates canonical tooth IDs to FDI or Universal code pills', () => {
    const ids = ['permanent:maxillary:right:6', 'permanent:mandibular:right:6'];
    expect(toothCodeList(ids, 'fdi')).toEqual(['16', '46']);
    expect(toothCodeList(ids, 'universal')).toEqual(['3', '30']);
  });

  it('builds the Bento reminder hierarchy with timer hero, 2-col tiles, and danger states', () => {
    const now = new Date(2026, 10, 26, 18, 21, 0).getTime();
    const timerAt = new Date(2026, 10, 26, 18, 39, 0).toISOString();
    const medAt = new Date(2026, 10, 29, 18, 14, 0).toISOString();

    const timerReminder: DesignReminder = {
      id: 'rem-timer',
      kind: 'timer',
      title: 'Compresa fría post control',
      at: timerAt,
      destination: 'draft',
      sourceId: '',
      nativeStatus: 'scheduled',
    };
    const medReminder: DesignReminder = {
      id: 'rem-med',
      kind: 'medicine',
      title: 'Ibuprofeno · horarios revisados',
      at: medAt,
      destination: 'draft',
      sourceId: 'rx-1',
      nativeStatus: 'error',
    };
    const careReminder: DesignReminder = {
      id: 'rem-care',
      kind: 'care',
      title: 'Enjuague suave · sin alcohol',
      at: medAt,
      destination: 'draft',
      sourceId: '',
      careSchedule: { times: ['20:00'] },
    };

    const bento = buildHomeReminderBento(
      {
        timed: [
          { reminder: medReminder, at: medAt },
          { reminder: timerReminder, at: timerAt },
        ],
        care: [careReminder],
        invalid: [],
      },
      now,
    );

    expect(bento.hero?.id).toBe('rem-timer');
    expect(bento.hero?.tagLabel).toBe('En curso');
    expect(bento.hero?.timeText).toBe('18:00');
    expect(bento.hero?.isDanger).toBe(false);

    expect(bento.tiles).toHaveLength(2);
    expect(bento.tiles[0]?.title).toBe('Ibuprofeno');
    expect(bento.tiles[0]?.isDanger).toBe(true);
    expect(bento.tiles[0]?.timeText).toBe('Revisar');
    expect(bento.tiles[0]?.subtitle).toBe('Error al agendar');

    expect(bento.tiles[1]?.title).toBe('Enjuague suave');
    expect(bento.tiles[1]?.subtitle).toBe('Sin alcohol');
    expect(bento.tiles[1]?.isDanger).toBe(false);
    expect(splitReminderTitle(medReminder)).toEqual({
      title: 'Ibuprofeno',
      detail: 'Horarios revisados',
    });

    const empty = buildHomeReminderBento({ timed: [], care: [], invalid: [] }, now);
    expect(empty.hero).toBeNull();
    expect(empty.tiles).toEqual([]);
  });
});
