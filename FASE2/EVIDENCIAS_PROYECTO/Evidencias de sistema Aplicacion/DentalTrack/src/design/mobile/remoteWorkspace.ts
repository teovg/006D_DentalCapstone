import type { SupabaseClient } from "@supabase/supabase-js";
import type { DesignState } from "./model";
import { clinicalChanges } from "./runtimeModel";
import {
  deleteLocalOriginal,
  resolveLocalOriginal,
  saveLocalOriginal,
} from "../../infra/local/localOriginalStore";

const LOCAL_REF_PREFIX = "local:";

function mediaRecordIds(state: DesignState): Set<string> {
  const ids = new Set<string>();
  for (const p of state.patients) {
    for (const b of p.budgets) ids.add(`budget:${b.id}`);
    for (const rx of p.prescriptions) ids.add(`prescription:${rx.id}`);
    for (const a of p.attachments) ids.add(`attachment:${a.id}`);
    for (const s of p.sessions) ids.add(`session-audio:${s.id}`);
  }
  return ids;
}

export function validateRemoteState(value: unknown): DesignState {
  const state = value as DesignState;
  if (
    !state ||
    !Array.isArray(state.patients) ||
    !state.patients.length ||
    !state.patients.some((p) => p.id === state.activePatientId) ||
    state.patients.some(
      (p) =>
        ![
          p.budgets,
          p.prescriptions,
          p.treatments,
          p.reminders,
          p.attachments,
          p.sessions,
          p.appointments,
        ].every(Array.isArray),
    )
  ) {
    throw new Error(
      "El registro de la cuenta no tiene un formato válido. Conservamos la copia local.",
    );
  }
  return state;
}

// Merge missing identities only. Conflicting versions retain the cloud record and the local backup.
export function mergeLocalRecords(
  cloud: DesignState,
  local: DesignState | null,
): DesignState {
  const result = structuredClone(cloud);
  const removed = new Set(cloud.deletedRecordIds ?? []);
  for (const patient of local?.patients ?? []) {
    if (removed.has(patient.id)) continue;
    const target = result.patients.find((p) => p.id === patient.id);
    if (!target) {
      result.patients.push(structuredClone(patient));
      continue;
    }
    for (const key of [
      "budgets",
      "prescriptions",
      "treatments",
      "reminders",
      "attachments",
    ] as const) {
      const ids = new Set(target[key].map((item) => item.id));
      // Arrays remain of their original entity type; only entries of that same key are merged.
      (target[key] as { id: string }[]).push(
        ...patient[key].filter(
          (item) => !ids.has(item.id) && !removed.has(item.id),
        ),
      );
    }
  }
  return result;
}

export class RemoteWorkspace {
  private revision = 0;
  private deleted = new Set<string>();
  constructor(
    private client: SupabaseClient,
    private ownerId: string,
  ) {}

  async load(): Promise<DesignState | null> {
    const { data, error } = await this.client
      .from("account_workspaces")
      .select("state,revision")
      .eq("owner_user_id", this.ownerId)
      .maybeSingle();
    if (error) {
      throw new Error(
        "No se pudo cargar el registro sincronizado. Verifica conexión y migración de la base de datos; no se abrirá una copia distinta en silencio.",
      );
    }
    this.revision = data?.revision ?? 0;
    if (!data) return null;
    const state = validateRemoteState(data.state);
    this.deleted = new Set(state.deletedRecordIds ?? []);
    return this.rehydrateOriginals(state);
  }

  private async sanitizeForRemote(state: DesignState): Promise<DesignState> {
    const result = structuredClone(state);
    // ADR-001: originals stay 100% local on-device; never upload to Supabase Storage or send raw URIs in p_state.
    const toRemoteRef = async (
      uri: string,
      recordId: string,
    ): Promise<string> => {
      if (!uri || uri.startsWith("sample:")) return uri;
      if (uri.startsWith(LOCAL_REF_PREFIX)) return uri;
      if (uri.startsWith("storage:") || /^https?:\/\//i.test(uri)) return "";
      await saveLocalOriginal(this.ownerId, recordId, uri);
      return `${LOCAL_REF_PREFIX}${recordId}`;
    };

    for (const p of result.patients) {
      for (const reminder of p.reminders) delete reminder.nativeStatus;
      for (const b of p.budgets) {
        b.image = await toRemoteRef(b.image, `budget:${b.id}`);
      }
      for (const rx of p.prescriptions) {
        rx.image = await toRemoteRef(rx.image, `prescription:${rx.id}`);
      }
      for (const a of p.attachments) {
        a.image = await toRemoteRef(a.image, `attachment:${a.id}`);
      }
      for (const s of p.sessions) {
        if (s.audioUri) {
          s.audioUri = await toRemoteRef(s.audioUri, `session-audio:${s.id}`);
        }
      }
    }
    return result;
  }

  private async rehydrateOriginals(state: DesignState): Promise<DesignState> {
    const result = structuredClone(state);
    const fromRemoteRef = async (
      uri: string,
      fallbackRecordId: string,
    ): Promise<string> => {
      if (!uri || uri.startsWith("sample:")) return uri;
      if (uri.startsWith(LOCAL_REF_PREFIX)) {
        const recordId = uri.slice(LOCAL_REF_PREFIX.length) || fallbackRecordId;
        return (await resolveLocalOriginal(this.ownerId, recordId)) ?? "";
      }
      if (uri.startsWith("storage:") || /^https?:\/\//i.test(uri)) {
        return (await resolveLocalOriginal(this.ownerId, fallbackRecordId)) ?? "";
      }
      return uri;
    };

    for (const p of result.patients) {
      for (const b of p.budgets) {
        b.image = await fromRemoteRef(b.image, `budget:${b.id}`);
      }
      for (const rx of p.prescriptions) {
        rx.image = await fromRemoteRef(rx.image, `prescription:${rx.id}`);
      }
      for (const a of p.attachments) {
        a.image = await fromRemoteRef(a.image, `attachment:${a.id}`);
      }
      for (const s of p.sessions) {
        if (s.audioUri) {
          s.audioUri = await fromRemoteRef(
            s.audioUri,
            `session-audio:${s.id}`,
          );
        }
      }
    }
    return result;
  }

  async save(state: DesignState, previous?: DesignState): Promise<void> {
    const stored = await this.sanitizeForRemote(state);
    const ids = (s: DesignState) =>
      s.patients.flatMap((p) => [
        p.id,
        ...[
          p.budgets,
          p.prescriptions,
          p.treatments,
          p.reminders,
          p.attachments,
        ].flatMap((items) => items.map((item) => item.id)),
      ]);
    const current = new Set(ids(state));
    const removed = previous
      ? ids(previous).filter((id) => !current.has(id))
      : [];
    stored.deletedRecordIds = [
      ...new Set([
        ...this.deleted,
        ...(state.deletedRecordIds ?? []),
        ...removed,
      ]),
    ];
    const { data, error } = await this.client.rpc(
      previous ? "commit_account_workspace" : "save_account_workspace",
      {
        p_state: stored,
        p_revision: this.revision,
        ...(previous ? { p_changes: clinicalChanges(state, previous) } : {}),
      },
    );
    if (error?.code === "40001") {
      throw new Error(
        "Otra ventana cambió tu registro. Tu borrador sigue abierto; recarga después de conservar los cambios para evitar sobrescribirlo.",
      );
    }
    if (error) {
      throw new Error(
        "No se pudo sincronizar tu registro. El borrador sigue abierto; revisa la conexión e inténtalo de nuevo.",
      );
    }
    this.revision = Number(data);
    this.deleted = new Set(stored.deletedRecordIds);

    if (previous) {
      const activeMedia = mediaRecordIds(state);
      const removedMedia = [...mediaRecordIds(previous)].filter(
        (id) => !activeMedia.has(id),
      );
      await Promise.allSettled(
        removedMedia.map((recordId) =>
          deleteLocalOriginal(this.ownerId, recordId),
        ),
      );
    }
  }
}
