import { describe, expect, it } from 'vitest';

import { newPatient } from '../../design/mobile/model';
import {
  appointmentStatusLabel,
  buildDayMarkers,
  buildTimelineEvents,
  formatShortDayMonth,
  groupOccurrencesByDay,
  isPastUnconfirmedAppointment,
  listUnscheduledMedicines,
  matchesTimelineFilterType,
  shortMonthYearLabel,
  splitMonthTitle,
} from './followupHelpers';

describe('followupHelpers clinical invariants', () => {
  it('never treats a past scheduled appointment as a realized session', () => {
    const now = Date.parse('2026-11-23T12:00:00Z');
    const patient = newPatient('p1', 'Ana');
    patient.appointments = [
      {
        id: 'a-past',
        title: 'Control pasado',
        at: '2026-11-20T15:00:00Z',
        place: 'Clínica Norte',
        professional: '',
        toothIds: ['permanent:maxillary:right:6'],
        treatmentId: '',
        status: 'scheduled',
      },
      {
        id: 'a-future',
        title: 'Control futuro',
        at: '2026-11-27T15:00:00Z',
        place: 'Clínica Norte',
        professional: '',
        toothIds: ['permanent:maxillary:right:6'],
        treatmentId: '',
        status: 'scheduled',
      },
    ];
    patient.sessions = [
      {
        id: 's-done',
        title: 'Restauración',
        at: '2026-11-18T14:00:00Z',
        professional: 'Dra. Pérez',
        toothIds: ['permanent:maxillary:right:6'],
        treatmentId: '',
        appointmentId: '',
        notes: '',
        audioName: '',
      },
    ];

    expect(isPastUnconfirmedAppointment(patient.appointments[0]!, now)).toBe(true);
    expect(appointmentStatusLabel(patient.appointments[0]!, now)).toContain('sin atención registrada');
    expect(isPastUnconfirmedAppointment(patient.appointments[1]!, now)).toBe(false);

    const markers = buildDayMarkers(patient, now);
    const pastMarker = markers['2026-11-20'];
    const futureMarker = markers['2026-11-27'];
    const realizedMarker = markers['2026-11-18'];

    expect(pastMarker).toEqual({ hasUpcoming: false, hasRealized: false, hasPast: true });
    expect(futureMarker).toEqual({ hasUpcoming: true, hasRealized: false, hasPast: false });
    expect(realizedMarker).toEqual({ hasUpcoming: false, hasRealized: true, hasPast: false });
  });

  it('never labels budgets or payments as realized procedures in the timeline', () => {
    const patient = newPatient('p1', 'Ana');
    patient.budgets = [
      {
        id: 'b1',
        title: 'Plan de tratamiento',
        clinic: 'Clínica Sur',
        image: '',
        rows: [
          {
            id: 'r1',
            title: 'Endodoncia',
            toothIds: ['permanent:maxillary:right:6'],
            amount: 120000,
            general: false,
            done: false,
          },
        ],
        payments: [
          {
            id: 'pay1',
            amount: 60000,
            date: '2026-11-21T15:00:00Z',
            note: 'Abono inicial',
            procedureId: '',
          },
        ],
      },
    ];

    const events = buildTimelineEvents(patient);
    const budgetEvent = events.find((e) => e.kind === 'budget');
    const paymentEvent = events.find((e) => e.kind === 'payment');

    expect(budgetEvent?.sourceLabel).toBe('Presupuesto registrado');
    expect(paymentEvent?.sourceLabel).toBe('Pago registrado');
    expect(budgetEvent?.sourceLabel.toLowerCase()).not.toContain('realizada');
    expect(paymentEvent?.sourceLabel.toLowerCase()).not.toContain('realizada');
  });

  it('suggests only prescription medicines without an active medication schedule', () => {
    const patient = newPatient('p1', 'Ana');
    patient.prescriptions = [
      {
        id: 'rx1',
        title: 'Receta control',
        date: '2026-11-22T12:00:00Z',
        image: '',
        medicines: [
          { id: 'm1', name: 'Amoxicilina 500 mg', instruction: 'Cada 8 horas por 7 días' },
          { id: 'm2', name: 'Ibuprofeno 400 mg', instruction: 'Cada 8 horas por 3 días' },
        ],
      },
    ];
    patient.reminders = [
      {
        id: 'rem1',
        kind: 'medicine',
        enabled: true,
        title: 'Amoxicilina · horarios revisados',
        at: '2026-11-22T14:00:00Z',
        destination: 'draft',
        sourceId: 'rx1',
        medicationSchedule: {
          medicineId: 'm1',
          start: '2026-11-22T14:00:00Z',
          intervalHours: 8,
          days: 7,
        },
      },
    ];

    const unscheduled = listUnscheduledMedicines(patient);
    expect(unscheduled).toHaveLength(1);
    expect(unscheduled[0]?.medicine.id).toBe('m2');
  });

  it('groups occurrences by local calendar day in chronological order', () => {
    const groups = groupOccurrencesByDay([
      '2026-11-24T12:00:00Z',
      '2026-11-24T18:00:00Z',
      '2026-11-25T12:00:00Z',
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.times).toHaveLength(2);
    expect(groups[1]?.times).toHaveLength(1);
  });

  it('supports editorial month titles, short month-year labels, and timeline type filters', () => {
    expect(splitMonthTitle('2026-11')).toEqual({ monthName: 'Noviembre', year: '2026' });
    expect(shortMonthYearLabel('2026-11')).toBe('Nov 2026');
    expect(formatShortDayMonth('2026-11-21T15:00:00Z', Date.parse('2026-11-26T12:00:00Z'))).toContain('21');

    expect(matchesTimelineFilterType({ kind: 'appointment' }, 'all')).toBe(true);
    expect(matchesTimelineFilterType({ kind: 'appointment' }, 'appointments')).toBe(true);
    expect(matchesTimelineFilterType({ kind: 'appointment' }, 'sessions')).toBe(false);
    expect(matchesTimelineFilterType({ kind: 'session' }, 'sessions')).toBe(true);
    expect(matchesTimelineFilterType({ kind: 'session' }, 'appointments')).toBe(false);
  });
});
