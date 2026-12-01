import type {
  DesignBudget,
  DesignPatient,
  DesignPrescription,
  Procedure,
} from '../../design/mobile/model';
import {
  resolveLocalOriginal,
  saveLocalOriginal,
} from '../../infra/local/localOriginalStore';

export type DocumentKind = 'budget' | 'prescription' | 'xray' | 'other';
export type DocumentFilterKind = 'all' | DocumentKind;

export type OriginalAvailability = 'checking' | 'device' | 'sample' | 'confirmed-only';

export interface ResolvedOriginal {
  readonly status: 'device' | 'sample' | 'missing';
  readonly uri: string | null;
}

export interface BudgetFinancialSummary {
  readonly total: number;
  readonly paid: number;
  readonly assignedPaid: number;
  readonly generalPaid: number;
  readonly balance: number;
  readonly activePaymentsCount: number;
  readonly voidedPaymentsCount: number;
  readonly doneCount: number;
  readonly totalProcedures: number;
}

export interface ProcedurePaymentSummary {
  readonly assignedPaid: number;
  readonly assignedBalance: number;
}

export interface UnifiedDocumentEntry {
  readonly id: string;
  readonly recordKey: string;
  readonly kind: DocumentKind;
  readonly title: string;
  readonly subtitle: string;
  readonly dateIso: string;
  readonly rawImage: string;
  readonly searchText: string;
  readonly route: string;
  readonly budgetSummary?: BudgetFinancialSummary;
  readonly medicineNames?: readonly string[];
  readonly unscheduledMedicinesCount?: number;
  readonly totalMedicinesCount?: number;
}

export interface CaptureHandoffPayload {
  readonly uri: string;
  readonly fileName: string;
}

const LOCAL_REF_PREFIX = 'local:';
const SAMPLE_PREFIX = 'sample:';

const captureHandoffMap = new Map<string, CaptureHandoffPayload>();

export function setCaptureHandoff(token: string, payload: CaptureHandoffPayload): void {
  captureHandoffMap.set(token, payload);
}

export function getCaptureHandoff(token: string): CaptureHandoffPayload | null {
  if (!token) return null;
  return captureHandoffMap.get(token) ?? null;
}

export function clearCaptureHandoff(token: string): void {
  if (!token) return;
  captureHandoffMap.delete(token);
}

export function originalRecordId(
  kind: 'budget' | 'prescription' | 'attachment',
  id: string,
): string {
  return `${kind}:${id}`;
}

export function localOriginalRef(
  kind: 'budget' | 'prescription' | 'attachment',
  id: string,
): string {
  return `${LOCAL_REF_PREFIX}${originalRecordId(kind, id)}`;
}

export async function persistDocumentOriginal(
  ownerKey: string,
  kind: 'budget' | 'prescription' | 'attachment',
  id: string,
  sourceUri: string,
): Promise<string> {
  const trimmed = sourceUri.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith(SAMPLE_PREFIX)) return trimmed;
  if (trimmed.startsWith(LOCAL_REF_PREFIX)) return trimmed;
  const key = originalRecordId(kind, id);
  await saveLocalOriginal(ownerKey, key, trimmed);
  return localOriginalRef(kind, id);
}

export async function resolveDocumentOriginal(
  ownerKey: string,
  recordKey: string,
  rawImage: string,
): Promise<ResolvedOriginal> {
  const trimmed = rawImage.trim();
  if (trimmed.startsWith(SAMPLE_PREFIX)) {
    return { status: 'sample', uri: trimmed };
  }
  if (trimmed.startsWith(LOCAL_REF_PREFIX)) {
    const key = trimmed.slice(LOCAL_REF_PREFIX.length) || recordKey;
    const found = await resolveLocalOriginal(ownerKey, key);
    return found ? { status: 'device', uri: found } : { status: 'missing', uri: null };
  }
  if (trimmed && !trimmed.startsWith('storage:') && !/^https?:\/\//i.test(trimmed)) {
    return { status: 'device', uri: trimmed };
  }
  const found = await resolveLocalOriginal(ownerKey, recordKey);
  return found ? { status: 'device', uri: found } : { status: 'missing', uri: null };
}

export function originalStatusLabel(availability: OriginalAvailability): string {
  switch (availability) {
    case 'device':
      return 'En este dispositivo';
    case 'sample':
      return 'Ejemplo local';
    case 'confirmed-only':
      return 'Solo datos confirmados';
    case 'checking':
      return 'Comprobando archivo local…';
  }
}

export function documentKindLabel(kind: DocumentKind): string {
  switch (kind) {
    case 'budget':
      return 'Presupuesto';
    case 'prescription':
      return 'Receta';
    case 'xray':
      return 'Radiografía';
    case 'other':
      return 'Otro documento';
  }
}

export function summarizeBudget(budget: DesignBudget): BudgetFinancialSummary {
  const total = budget.rows.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
  const activePayments = budget.payments.filter((payment) => !payment.voidedAt);
  const voidedPaymentsCount = budget.payments.length - activePayments.length;
  const assignedPaid = activePayments
    .filter((payment) => Boolean(payment.procedureId))
    .reduce((sum, payment) => sum + Math.max(0, payment.amount), 0);
  const generalPaid = activePayments
    .filter((payment) => !payment.procedureId)
    .reduce((sum, payment) => sum + Math.max(0, payment.amount), 0);
  const paid = assignedPaid + generalPaid;
  const balance = Math.max(0, total - paid);
  const doneCount = budget.rows.filter((row) => row.done).length;

  return {
    total,
    paid,
    assignedPaid,
    generalPaid,
    balance,
    activePaymentsCount: activePayments.length,
    voidedPaymentsCount,
    doneCount,
    totalProcedures: budget.rows.length,
  };
}

export function summarizeProcedurePayments(
  budget: DesignBudget,
  procedure: Procedure,
): ProcedurePaymentSummary {
  const assignedPaid = budget.payments
    .filter((payment) => !payment.voidedAt && payment.procedureId === procedure.id)
    .reduce((sum, payment) => sum + Math.max(0, payment.amount), 0);
  return {
    assignedPaid,
    assignedBalance: Math.max(0, procedure.amount - assignedPaid),
  };
}

export function voidBudgetPayment(
  budget: DesignBudget,
  paymentId: string,
  voidedAtIso = new Date().toISOString(),
): DesignBudget {
  return {
    ...budget,
    payments: budget.payments.map((payment) =>
      payment.id === paymentId && !payment.voidedAt
        ? { ...payment, voidedAt: voidedAtIso }
        : payment,
    ),
  };
}

export function findMedicineScheduleReminder(
  patient: DesignPatient,
  prescriptionId: string,
  medicineId: string,
) {
  return (
    patient.reminders.find(
      (reminder) =>
        reminder.sourceId === prescriptionId &&
        reminder.medicationSchedule?.medicineId === medicineId,
    ) ?? null
  );
}

export function prescriptionDateLabel(prescription: DesignPrescription): string {
  const parsed = Date.parse(prescription.date);
  if (!Number.isFinite(parsed)) return 'Fecha no informada';
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(parsed));
}

export function formatDocumentDate(iso: string): string {
  if (!iso || !Number.isFinite(Date.parse(iso))) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function formatDocumentShortDate(iso: string, referenceNowMs = Date.now()): string {
  if (!iso || !Number.isFinite(Date.parse(iso))) return 'Sin fecha';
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

export function listUnifiedDocuments(patient: DesignPatient): readonly UnifiedDocumentEntry[] {
  const entries: UnifiedDocumentEntry[] = [];

  for (const budget of patient.budgets) {
    const latestPaymentDate = budget.payments
      .map((payment) => payment.date)
      .filter((date) => Number.isFinite(Date.parse(date)))
      .sort()
      .reverse()[0];
    const summary = summarizeBudget(budget);
    const title = budget.clinic ? `${budget.clinic} · ${budget.title}` : budget.title;
    const proceduresText = budget.rows.map((row) => row.title).join(' ');
    entries.push({
      id: budget.id,
      recordKey: originalRecordId('budget', budget.id),
      kind: 'budget',
      title,
      subtitle: `${summary.doneCount} de ${summary.totalProcedures} realizadas`,
      dateIso: latestPaymentDate ?? '',
      rawImage: budget.image,
      searchText: `${title} presupuesto ${proceduresText}`.toLowerCase(),
      route: `/presupuesto/${budget.id}`,
      budgetSummary: summary,
    });
  }

  for (const prescription of patient.prescriptions) {
    const medicineNames = prescription.medicines
      .map((medicine) => medicine.name.trim())
      .filter(Boolean);
    const medNames = medicineNames.join(', ');
    const unscheduledMedicinesCount = prescription.medicines.filter((medicine) => {
      const reminder = findMedicineScheduleReminder(patient, prescription.id, medicine.id);
      return !reminder || reminder.enabled === false;
    }).length;
    entries.push({
      id: prescription.id,
      recordKey: originalRecordId('prescription', prescription.id),
      kind: 'prescription',
      title: prescription.title || 'Receta confirmada',
      subtitle:
        prescription.medicines.length === 1
          ? prescription.medicines[0]?.name || '1 medicamento'
          : `${prescription.medicines.length} medicamentos`,
      dateIso: prescription.date,
      rawImage: prescription.image,
      searchText: `${prescription.title} receta ${medNames}`.toLowerCase(),
      route: `/receta/${prescription.id}`,
      medicineNames,
      unscheduledMedicinesCount,
      totalMedicinesCount: prescription.medicines.length,
    });
  }

  for (const attachment of patient.attachments) {
    const kind: DocumentKind = attachment.type === 'xray' ? 'xray' : 'other';
    entries.push({
      id: attachment.id,
      recordKey: originalRecordId('attachment', attachment.id),
      kind,
      title: attachment.title || documentKindLabel(kind),
      subtitle: documentKindLabel(kind),
      dateIso: attachment.date,
      rawImage: attachment.image,
      searchText: `${attachment.title} ${documentKindLabel(kind)}`.toLowerCase(),
      route: `/original/${attachment.id}?tipo=attachment`,
    });
  }

  return entries.sort((a, b) => {
    const aMs = a.dateIso && Number.isFinite(Date.parse(a.dateIso)) ? Date.parse(a.dateIso) : 0;
    const bMs = b.dateIso && Number.isFinite(Date.parse(b.dateIso)) ? Date.parse(b.dateIso) : 0;
    return bMs - aMs;
  });
}

export function resolvePatientDocumentById(
  patient: DesignPatient,
  documentId: string,
  hintType?: string,
): {
  readonly kind: DocumentKind;
  readonly recordKey: string;
  readonly title: string;
  readonly dateIso: string;
  readonly rawImage: string;
} | null {
  if (!documentId) return null;

  if (!hintType || hintType === 'budget') {
    const budget = patient.budgets.find((item) => item.id === documentId);
    if (budget) {
      return {
        kind: 'budget',
        recordKey: originalRecordId('budget', budget.id),
        title: budget.clinic ? `${budget.clinic} · ${budget.title}` : budget.title,
        dateIso: budget.payments[0]?.date ?? '',
        rawImage: budget.image,
      };
    }
  }

  if (!hintType || hintType === 'prescription') {
    const prescription = patient.prescriptions.find((item) => item.id === documentId);
    if (prescription) {
      return {
        kind: 'prescription',
        recordKey: originalRecordId('prescription', prescription.id),
        title: prescription.title || 'Receta confirmada',
        dateIso: prescription.date,
        rawImage: prescription.image,
      };
    }
  }

  if (!hintType || hintType === 'attachment') {
    const attachment = patient.attachments.find((item) => item.id === documentId);
    if (attachment) {
      return {
        kind: attachment.type === 'xray' ? 'xray' : 'other',
        recordKey: originalRecordId('attachment', attachment.id),
        title: attachment.title || documentKindLabel(attachment.type === 'xray' ? 'xray' : 'other'),
        dateIso: attachment.date,
        rawImage: attachment.image,
      };
    }
  }

  return null;
}

export function parseClpDigits(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits || digits.length > 9) return null;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
