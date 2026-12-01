import {
  newPatient,
  type DesignPatient,
  type DesignState,
} from '../../design/mobile/model';
import {
  deleteLocalOriginal,
  resolveLocalOriginal,
} from '../../infra/local/localOriginalStore';

export type PlanId = 'free' | 'premium';
export type DentitionStage = 'permanent' | 'mixed' | 'primary';
export type OriginalEntityKind = 'budget' | 'prescription' | 'attachment' | 'audio';

export const PLAN_QUOTAS: Readonly<Record<PlanId, number>> = {
  free: 6,
  premium: 20,
};

export interface PlanQuotaView {
  readonly plan: PlanId;
  readonly label: string;
  readonly monthlyLimit: number;
  readonly used: number | null;
  readonly remaining: number | null;
  readonly renewalLabel: string;
  readonly familyEnabled: boolean;
  readonly adFree: boolean;
  readonly isDemoCounter: boolean;
}

export interface WorkspaceOriginalEntry {
  readonly patientId: string;
  readonly patientName: string;
  readonly recordId: string;
  readonly entityKind: OriginalEntityKind;
  readonly entityId: string;
  readonly title: string;
  readonly dateIso: string;
  readonly rawUri: string;
}

export interface ResolvedWorkspaceOriginal extends WorkspaceOriginalEntry {
  readonly status: 'device' | 'sample' | 'missing';
  readonly resolvedUri: string | null;
}

const LOCAL_REF_PREFIX = 'local:';
const SAMPLE_PREFIX = 'sample:';

export function todayISODate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidBirthDate(value: string, maxDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const probe = new Date(year, month - 1, day);
  return (
    !Number.isNaN(probe.getTime()) &&
    probe.getFullYear() === year &&
    probe.getMonth() + 1 === month &&
    probe.getDate() === day &&
    value <= maxDate
  );
}

export function formatBirthDateLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'No informada';
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return 'No informada';
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function suggestDentition(
  birthDate: string,
  maxDate: string,
  now = new Date(),
): DentitionStage {
  if (!isValidBirthDate(birthDate, maxDate)) return 'permanent';
  const year = Number(birthDate.slice(0, 4));
  const month = Number(birthDate.slice(5, 7));
  const day = Number(birthDate.slice(8, 10));
  let age = now.getFullYear() - year;
  const beforeBirthday =
    now.getMonth() + 1 < month ||
    (now.getMonth() + 1 === month && now.getDate() < day);
  if (beforeBirthday) age -= 1;
  if (age < 6) return 'primary';
  if (age < 13) return 'mixed';
  return 'permanent';
}

export function dentitionLabel(stage: DentitionStage): string {
  switch (stage) {
    case 'permanent':
      return 'Permanente';
    case 'mixed':
      return 'Mixta';
    case 'primary':
      return 'Temporal';
  }
}

export function validateProfileName(raw: string, fieldLabel = 'El nombre'): string | null {
  const clean = raw.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) {
    return `${fieldLabel} debe tener al menos 2 caracteres.`;
  }
  if (clean.length > 80) {
    return `${fieldLabel} debe tener como máximo 80 caracteres.`;
  }
  return null;
}

export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function canAddDependent(plan: PlanId | undefined): boolean {
  return plan === 'premium';
}

export function makeProfileId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `patient-${globalThis.crypto.randomUUID()}`;
  }
  return `patient-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDependentPatient(
  id: string,
  name: string,
  birthDate: string,
): DesignPatient {
  const cleanName = normalizeName(name);
  const patient = newPatient(id, cleanName);
  return {
    ...patient,
    birthDate,
  };
}

export function nextMonthlyRenewalLabel(now = new Date()): string {
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(nextMonth);
}

export function countDemoMonthlyScans(
  workspace: DesignState | null,
  now = new Date(),
): number {
  if (!workspace) return 0;
  const targetYear = now.getFullYear();
  const targetMonth = now.getMonth();
  let count = 0;

  for (const patient of workspace.patients) {
    for (const budget of patient.budgets) {
      if (budget.image && !budget.image.startsWith(SAMPLE_PREFIX)) {
        count += 1;
      }
    }
    for (const rx of patient.prescriptions) {
      const parsed = Date.parse(rx.date);
      const isThisMonth =
        Number.isFinite(parsed) &&
        new Date(parsed).getFullYear() === targetYear &&
        new Date(parsed).getMonth() === targetMonth;
      if (rx.origin === 'scan' && (isThisMonth || !rx.date)) {
        count += 1;
      }
    }
  }
  return count;
}

export function summarizePlan(
  plan: PlanId,
  mode: 'supabase' | 'local-demo',
  demoUsedCount: number,
  now = new Date(),
): PlanQuotaView {
  const monthlyLimit = PLAN_QUOTAS[plan];
  const isDemoCounter = mode === 'local-demo';
  const used = isDemoCounter ? Math.max(0, Math.min(demoUsedCount, monthlyLimit)) : null;
  const remaining = used !== null ? Math.max(0, monthlyLimit - used) : null;

  return {
    plan,
    label: plan === 'premium' ? 'Plan Premium' : 'Plan Free',
    monthlyLimit,
    used,
    remaining,
    renewalLabel: nextMonthlyRenewalLabel(now),
    familyEnabled: plan === 'premium',
    adFree: plan === 'premium',
    isDemoCounter,
  };
}

export function originalEntityLabel(kind: OriginalEntityKind): string {
  switch (kind) {
    case 'budget':
      return 'Presupuesto';
    case 'prescription':
      return 'Receta';
    case 'attachment':
      return 'Radiografía o documento';
    case 'audio':
      return 'Audio de atención';
  }
}

export function collectWorkspaceOriginalEntries(
  workspace: DesignState | null,
): readonly WorkspaceOriginalEntry[] {
  if (!workspace) return [];
  const entries: WorkspaceOriginalEntry[] = [];

  for (const patient of workspace.patients) {
    for (const budget of patient.budgets) {
      const title = budget.clinic ? `${budget.clinic} · ${budget.title}` : budget.title;
      entries.push({
        patientId: patient.id,
        patientName: patient.name,
        recordId: `budget:${budget.id}`,
        entityKind: 'budget',
        entityId: budget.id,
        title: title || 'Presupuesto',
        dateIso: budget.payments[0]?.date ?? '',
        rawUri: budget.image,
      });
    }

    for (const prescription of patient.prescriptions) {
      entries.push({
        patientId: patient.id,
        patientName: patient.name,
        recordId: `prescription:${prescription.id}`,
        entityKind: 'prescription',
        entityId: prescription.id,
        title: prescription.title || 'Receta confirmada',
        dateIso: prescription.date,
        rawUri: prescription.image,
      });
    }

    for (const attachment of patient.attachments) {
      entries.push({
        patientId: patient.id,
        patientName: patient.name,
        recordId: `attachment:${attachment.id}`,
        entityKind: 'attachment',
        entityId: attachment.id,
        title:
          attachment.title ||
          (attachment.type === 'xray' ? 'Radiografía' : 'Otro documento'),
        dateIso: attachment.date,
        rawUri: attachment.image,
      });
    }

    for (const session of patient.sessions) {
      if (session.audioUri || session.audioName) {
        entries.push({
          patientId: patient.id,
          patientName: patient.name,
          recordId: `session-audio:${session.id}`,
          entityKind: 'audio',
          entityId: session.id,
          title: session.audioName
            ? `${session.title || 'Atención'} · ${session.audioName}`
            : session.title || 'Audio de atención',
          dateIso: session.at,
          rawUri: session.audioUri ?? '',
        });
      }
    }
  }

  return entries;
}

export async function resolveWorkspaceOriginals(
  ownerKey: string,
  workspace: DesignState | null,
): Promise<readonly ResolvedWorkspaceOriginal[]> {
  const entries = collectWorkspaceOriginalEntries(workspace);
  return Promise.all(
    entries.map(async (entry): Promise<ResolvedWorkspaceOriginal> => {
      const trimmed = entry.rawUri.trim();
      if (trimmed.startsWith(SAMPLE_PREFIX)) {
        return { ...entry, status: 'sample', resolvedUri: trimmed };
      }

      if (trimmed.startsWith(LOCAL_REF_PREFIX)) {
        const key = trimmed.slice(LOCAL_REF_PREFIX.length) || entry.recordId;
        const found = await resolveLocalOriginal(ownerKey, key);
        return found
          ? { ...entry, status: 'device', resolvedUri: found }
          : { ...entry, status: 'missing', resolvedUri: null };
      }

      if (trimmed && !trimmed.startsWith('storage:') && !/^https?:\/\//i.test(trimmed)) {
        return { ...entry, status: 'device', resolvedUri: trimmed };
      }

      const found = await resolveLocalOriginal(ownerKey, entry.recordId);
      return found
        ? { ...entry, status: 'device', resolvedUri: found }
        : { ...entry, status: 'missing', resolvedUri: null };
    }),
  );
}

/**
 * Elimina únicamente la copia local del archivo original en este dispositivo,
 * conservando intactos los datos estructurados confirmados del registro (ADR-001).
 */
export function clearOriginalReferenceFromWorkspace(
  workspace: DesignState,
  entry: WorkspaceOriginalEntry,
): DesignState {
  return {
    ...workspace,
    patients: workspace.patients.map((patient) => {
      if (patient.id !== entry.patientId) return patient;
      switch (entry.entityKind) {
        case 'budget':
          return {
            ...patient,
            budgets: patient.budgets.map((budget) =>
              budget.id === entry.entityId ? { ...budget, image: '' } : budget,
            ),
          };
        case 'prescription':
          return {
            ...patient,
            prescriptions: patient.prescriptions.map((rx) =>
              rx.id === entry.entityId ? { ...rx, image: '' } : rx,
            ),
          };
        case 'attachment':
          return {
            ...patient,
            attachments: patient.attachments.map((att) =>
              att.id === entry.entityId ? { ...att, image: '' } : att,
            ),
          };
        case 'audio':
          return {
            ...patient,
            sessions: patient.sessions.map((session) => {
              if (session.id !== entry.entityId) return session;
              const { audioUri: _removed, ...rest } = session;
              return rest;
            }),
          };
      }
    }),
  };
}

export async function removeDeviceLocalOriginal(
  ownerKey: string,
  entry: WorkspaceOriginalEntry,
): Promise<void> {
  const trimmed = entry.rawUri.trim();
  const key = trimmed.startsWith(LOCAL_REF_PREFIX)
    ? trimmed.slice(LOCAL_REF_PREFIX.length) || entry.recordId
    : entry.recordId;
  await deleteLocalOriginal(ownerKey, key);
  if (key !== entry.recordId) {
    await deleteLocalOriginal(ownerKey, entry.recordId);
  }
}
