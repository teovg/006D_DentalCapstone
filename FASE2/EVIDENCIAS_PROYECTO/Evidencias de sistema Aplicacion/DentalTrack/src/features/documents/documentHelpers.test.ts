import { beforeEach, describe, expect, it, vi } from 'vitest';

import { newPatient, type DesignBudget } from '../../design/mobile/model';
import {
  listUnifiedDocuments,
  originalStatusLabel,
  parseClpDigits,
  persistDocumentOriginal,
  resolveDocumentOriginal,
  summarizeBudget,
  summarizeProcedurePayments,
  voidBudgetPayment,
} from './documentHelpers';

const storeFiles = vi.hoisted(() => new Map<string, string>());

vi.mock('../../infra/local/localOriginalStore', () => ({
  saveLocalOriginal: vi.fn(async (ownerKey: string, recordId: string, sourceUri: string) => {
    const saved = `file:///local/${ownerKey}/${recordId}.jpg`;
    storeFiles.set(`${ownerKey}::${recordId}`, saved);
    void sourceUri;
    return saved;
  }),
  resolveLocalOriginal: vi.fn(async (ownerKey: string, recordId: string) => {
    return storeFiles.get(`${ownerKey}::${recordId}`) ?? null;
  }),
}));

const sampleBudget: DesignBudget = {
  id: 'bud-1',
  title: 'Plan de tratamiento',
  clinic: 'Clínica Norte',
  image: '',
  rows: [
    {
      id: 'row-1',
      title: 'Restauración de resina',
      toothIds: ['permanent:maxillary:right:6'],
      amount: 60000,
      general: false,
      done: true,
      sessionId: 'sess-1',
    },
    {
      id: 'row-2',
      title: 'Aplicación de flúor barniz',
      toothIds: [],
      amount: 40000,
      general: true,
      done: false,
    },
  ],
  payments: [
    {
      id: 'pay-1',
      amount: 30000,
      date: '2026-11-10T12:00:00.000Z',
      note: 'Abono inicial',
      procedureId: '',
    },
    {
      id: 'pay-2',
      amount: 20000,
      date: '2026-11-12T12:00:00.000Z',
      note: '',
      procedureId: 'row-1',
    },
    {
      id: 'pay-void',
      amount: 15000,
      date: '2026-11-11T12:00:00.000Z',
      note: 'Duplicado',
      procedureId: '',
      voidedAt: '2026-11-11T13:00:00.000Z',
    },
  ],
};

describe('documentHelpers', () => {
  beforeEach(() => {
    storeFiles.clear();
  });

  it('separates general and assigned payments, ignores voided amounts, and counts realization independently', () => {
    const summary = summarizeBudget(sampleBudget);
    expect(summary.total).toBe(100000);
    expect(summary.generalPaid).toBe(30000);
    expect(summary.assignedPaid).toBe(20000);
    expect(summary.paid).toBe(50000);
    expect(summary.balance).toBe(50000);
    expect(summary.activePaymentsCount).toBe(2);
    expect(summary.voidedPaymentsCount).toBe(1);
    expect(summary.doneCount).toBe(1);
    expect(summary.totalProcedures).toBe(2);
  });

  it('never attributes general payments to individual procedures', () => {
    const row1 = summarizeProcedurePayments(sampleBudget, sampleBudget.rows[0]!);
    const row2 = summarizeProcedurePayments(sampleBudget, sampleBudget.rows[1]!);

    expect(row1.assignedPaid).toBe(20000);
    expect(row1.assignedBalance).toBe(40000);
    expect(row2.assignedPaid).toBe(0);
    expect(row2.assignedBalance).toBe(40000);
  });

  it('voids a payment while preserving traceability and recalculating balance', () => {
    const updated = voidBudgetPayment(sampleBudget, 'pay-2', '2026-11-20T10:00:00.000Z');
    expect(updated.payments).toHaveLength(3);
    expect(updated.payments.find((p) => p.id === 'pay-2')?.voidedAt).toBe(
      '2026-11-20T10:00:00.000Z',
    );
    const nextSummary = summarizeBudget(updated);
    expect(nextSummary.paid).toBe(30000);
    expect(nextSummary.balance).toBe(70000);
    expect(nextSummary.doneCount).toBe(1);
  });

  it('lists budgets, prescriptions and attachments in a unified list', () => {
    const patient = newPatient('p-1', 'Ana');
    patient.budgets = [sampleBudget];
    patient.prescriptions = [
      {
        id: 'rx-1',
        title: 'Receta post atención',
        date: '2026-11-18T12:00:00.000Z',
        image: '',
        medicines: [{ id: 'm-1', name: 'Amoxicilina', instruction: 'Cada 8 horas' }],
      },
    ];
    patient.attachments = [
      {
        id: 'att-1',
        title: 'Panorámica',
        type: 'xray',
        image: 'local:attachment:att-1',
        date: '2026-11-20T12:00:00.000Z',
      },
    ];

    const list = listUnifiedDocuments(patient);
    expect(list.map((item) => item.kind)).toEqual(['xray', 'prescription', 'budget']);
    const budgetDoc = list.find((item) => item.kind === 'budget');
    const rxDoc = list.find((item) => item.kind === 'prescription');
    expect(budgetDoc?.budgetSummary?.balance).toBe(50000);
    expect(budgetDoc?.budgetSummary?.doneCount).toBe(1);
    expect(rxDoc?.medicineNames).toEqual(['Amoxicilina']);
    expect(rxDoc?.unscheduledMedicinesCount).toBe(1);
  });

  it('persists and resolves local originals strictly on-device without cloud URLs (ADR-001)', async () => {
    const ref = await persistDocumentOriginal('user-1', 'budget', 'bud-9', 'file:///tmp/photo.jpg');
    expect(ref).toBe('local:budget:bud-9');

    const onSameDevice = await resolveDocumentOriginal('user-1', 'budget:bud-9', ref);
    expect(onSameDevice.status).toBe('device');
    expect(onSameDevice.uri).toContain('budget:bud-9');

    const onOtherDevice = await resolveDocumentOriginal('user-2', 'budget:bud-9', ref);
    expect(onOtherDevice.status).toBe('missing');
    expect(onOtherDevice.uri).toBeNull();

    const cloudUrlRejected = await resolveDocumentOriginal(
      'user-1',
      'budget:cloud',
      'https://example.com/fake.jpg',
    );
    expect(cloudUrlRejected.status).toBe('missing');
  });

  it('formats honest local original status labels and parses CLP digits safely', () => {
    expect(originalStatusLabel('device')).toBe('En este dispositivo');
    expect(originalStatusLabel('confirmed-only')).toBe('Solo datos confirmados');
    expect(parseClpDigits('$ 58.000')).toBe(58000);
    expect(parseClpDigits('')).toBeNull();
  });
});
