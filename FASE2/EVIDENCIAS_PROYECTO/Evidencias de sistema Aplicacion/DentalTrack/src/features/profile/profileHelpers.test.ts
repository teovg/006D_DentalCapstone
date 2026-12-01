import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createDesignState } from '../../design/mobile/model';
import {
  canAddDependent,
  clearOriginalReferenceFromWorkspace,
  collectWorkspaceOriginalEntries,
  countDemoMonthlyScans,
  createDependentPatient,
  isValidBirthDate,
  PLAN_QUOTAS,
  removeDeviceLocalOriginal,
  resolveWorkspaceOriginals,
  suggestDentition,
  summarizePlan,
  validateProfileName,
} from './profileHelpers';

const mockStore = new Map<string, string>();

vi.mock('../../infra/local/localOriginalStore', () => ({
  resolveLocalOriginal: vi.fn(async (ownerKey: string, recordId: string) => {
    return mockStore.get(`${ownerKey}::${recordId}`) ?? null;
  }),
  deleteLocalOriginal: vi.fn(async (ownerKey: string, recordId: string) => {
    mockStore.delete(`${ownerKey}::${recordId}`);
  }),
}));

describe('profileHelpers — plan V34', () => {
  it('aplica exactamente 6 lecturas para Free y 20 para Premium', () => {
    expect(PLAN_QUOTAS.free).toBe(6);
    expect(PLAN_QUOTAS.premium).toBe(20);
  });

  it('en Supabase no inventa consumo usado/restante cuando no hay contador de servidor', () => {
    const view = summarizePlan('free', 'supabase', 3, new Date(2026, 10, 23));
    expect(view.monthlyLimit).toBe(6);
    expect(view.used).toBeNull();
    expect(view.remaining).toBeNull();
    expect(view.familyEnabled).toBe(false);
    expect(view.adFree).toBe(false);
    expect(view.isDemoCounter).toBe(false);
  });

  it('en local-demo calcula usadas/restantes acotadas al cupo del plan', () => {
    const premiumView = summarizePlan('premium', 'local-demo', 4, new Date(2026, 10, 23));
    expect(premiumView.monthlyLimit).toBe(20);
    expect(premiumView.used).toBe(4);
    expect(premiumView.remaining).toBe(16);
    expect(premiumView.familyEnabled).toBe(true);
    expect(premiumView.adFree).toBe(true);
    expect(premiumView.isDemoCounter).toBe(true);
  });

  it('cuenta escaneos de demostración sin contar ejemplos sample:', () => {
    const state = createDesignState(false);
    state.patients[0]!.budgets.push({
      id: 'b-sample',
      title: 'Plan ejemplo',
      clinic: 'Clínica',
      image: 'sample:budget',
      rows: [],
      payments: [],
    });
    state.patients[0]!.budgets.push({
      id: 'b-real',
      title: 'Plan real',
      clinic: 'Clínica Norte',
      image: 'local:budget:b-real',
      rows: [],
      payments: [],
    });
    state.patients[0]!.prescriptions.push({
      id: 'rx-scan',
      title: 'Receta',
      date: '2026-11-15T10:00:00.000Z',
      image: 'local:prescription:rx-scan',
      origin: 'scan',
      medicines: [],
    });
    expect(countDemoMonthlyScans(state, new Date(2026, 10, 23))).toBe(2);
  });
});

describe('profileHelpers — familia y perfil V35', () => {
  it('bloquea alta de dependientes en Free y la habilita en Premium', () => {
    expect(canAddDependent('free')).toBe(false);
    expect(canAddDependent('premium')).toBe(true);
    expect(canAddDependent(undefined)).toBe(false);
  });

  it('crea un perfil dependiente con inventario dental independiente y vacío', () => {
    const child = createDependentPatient('dep-1', '  Sofía   Pérez ', '2018-04-12');
    expect(child.id).toBe('dep-1');
    expect(child.name).toBe('Sofía Pérez');
    expect(child.birthDate).toBe('2018-04-12');
    expect(child.toothStates).toEqual({});
    expect(child.budgets).toEqual([]);
    expect(child.prescriptions).toEqual([]);
    expect(child.appointments).toEqual([]);
    expect(child.sessions).toEqual([]);
    expect(child.treatments).toEqual([]);
    expect(child.reminders).toEqual([]);
    expect(child.attachments).toEqual([]);
  });

  it('valida nombres, fechas y sugiere etapa de dentición', () => {
    expect(validateProfileName('A')).not.toBeNull();
    expect(validateProfileName('Ana Pérez')).toBeNull();
    expect(isValidBirthDate('2026-11-23', '2026-11-23')).toBe(true);
    expect(isValidBirthDate('2027-01-01', '2026-11-23')).toBe(false);
    expect(suggestDentition('2022-05-10', '2026-11-23', new Date(2026, 10, 23))).toBe('primary');
    expect(suggestDentition('2017-05-10', '2026-11-23', new Date(2026, 10, 23))).toBe('mixed');
    expect(suggestDentition('1995-05-10', '2026-11-23', new Date(2026, 10, 23))).toBe('permanent');
  });
});

describe('profileHelpers — privacidad y archivos locales ADR-001 (V33)', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('resuelve archivos presentes y ausentes en este dispositivo y elimina solo la copia local', async () => {
    const state = createDesignState(false);
    const patient = state.patients[0]!;
    patient.budgets.push({
      id: 'b-1',
      title: 'Plan ortodoncia',
      clinic: 'Clínica Sur',
      image: 'local:budget:b-1',
      rows: [
        {
          id: 'r-1',
          title: 'Control',
          toothIds: ['permanent:maxillary:right:6'],
          amount: 45000,
          general: false,
          done: false,
        },
      ],
      payments: [],
    });
    patient.prescriptions.push({
      id: 'rx-1',
      title: 'Receta analgésico',
      date: '2026-11-20',
      image: 'local:prescription:rx-1',
      medicines: [{ id: 'm-1', name: 'Ibuprofeno', instruction: 'Cada 8 horas' }],
    });

    mockStore.set('user-1::budget:b-1', 'file:///local/budget-b-1.jpg');

    const collected = collectWorkspaceOriginalEntries(state);
    expect(collected).toHaveLength(2);

    const resolved = await resolveWorkspaceOriginals('user-1', state);
    const budgetEntry = resolved.find((item) => item.recordId === 'budget:b-1')!;
    const rxEntry = resolved.find((item) => item.recordId === 'prescription:rx-1')!;

    expect(budgetEntry.status).toBe('device');
    expect(rxEntry.status).toBe('missing');

    await removeDeviceLocalOriginal('user-1', budgetEntry);
    const nextState = clearOriginalReferenceFromWorkspace(state, budgetEntry);

    // La copia local desaparece, pero los datos confirmados del presupuesto siguen intactos.
    const resolvedAfter = await resolveWorkspaceOriginals('user-1', nextState);
    expect(resolvedAfter.find((item) => item.recordId === 'budget:b-1')?.status).toBe('missing');
    expect(nextState.patients[0]?.budgets[0]?.rows).toHaveLength(1);
    expect(nextState.patients[0]?.budgets[0]?.rows[0]?.amount).toBe(45000);
  });
});
