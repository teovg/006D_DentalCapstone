import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createDesignState } from "./model";
import {
  mergeLocalRecords,
  RemoteWorkspace,
  validateRemoteState,
} from "./remoteWorkspace";

const localStoreMock = vi.hoisted(() => ({
  files: new Map<string, string>(),
  failNextSave: false,
}));

vi.mock("../../infra/local/localOriginalStore", () => ({
  saveLocalOriginal: vi.fn(
    async (ownerKey: string, recordId: string, sourceUri: string) => {
      if (localStoreMock.failNextSave) {
        localStoreMock.failNextSave = false;
        throw new Error(
          "No se pudo guardar el original en este dispositivo. Tu borrador se conserva.",
        );
      }
      const storedUri = `file:///device-private/${ownerKey}/${recordId}.bin`;
      localStoreMock.files.set(`${ownerKey}::${recordId}`, storedUri);
      void sourceUri;
      return storedUri;
    },
  ),
  resolveLocalOriginal: vi.fn(async (ownerKey: string, recordId: string) => {
    return localStoreMock.files.get(`${ownerKey}::${recordId}`) ?? null;
  }),
  hasLocalOriginal: vi.fn(async (ownerKey: string, recordId: string) => {
    return localStoreMock.files.has(`${ownerKey}::${recordId}`);
  }),
  deleteLocalOriginal: vi.fn(async (ownerKey: string, recordId: string) => {
    localStoreMock.files.delete(`${ownerKey}::${recordId}`);
  }),
}));

beforeEach(() => {
  localStoreMock.files.clear();
  localStoreMock.failNextSave = false;
});

describe("account workspace", () => {
  it("merges absent identities without replacing cloud edits or duplicating records", () => {
    const cloud = createDesignState(false),
      local = structuredClone(cloud);
    cloud.patients[0]!.reminders = [
      {
        id: "same",
        title: "Cloud",
        at: "2026-11-17T12:00:00Z",
        sourceId: "",
        destination: "draft",
      },
    ];
    local.patients[0]!.reminders = [
      { ...cloud.patients[0]!.reminders[0]!, title: "Local" },
      { ...cloud.patients[0]!.reminders[0]!, id: "extra" },
    ];
    const merged = mergeLocalRecords(cloud, local);
    expect(merged.patients[0]!.reminders.map((r) => r.title)).toEqual([
      "Cloud",
      "Cloud",
    ]);
    expect(mergeLocalRecords(merged, local).patients[0]!.reminders).toHaveLength(
      2,
    );
    expect(local.patients[0]!.reminders[0]!.title).toBe("Local");
  });

  it("rejects malformed persisted records instead of resetting them", () => {
    expect(() => validateRemoteState({ patients: [] })).toThrow();
    expect(() => validateRemoteState({})).toThrow();
  });

  it("does not resurrect a deleted record when another browser still has an old local cache", () => {
    const cloud = createDesignState(false),
      local = structuredClone(cloud);
    cloud.deletedRecordIds = ["deleted"];
    local.patients[0]!.reminders = [
      {
        id: "deleted",
        title: "Cuidado",
        at: "",
        sourceId: "",
        destination: "draft",
      },
    ];
    expect(mergeLocalRecords(cloud, local).patients[0]!.reminders).toEqual([]);
  });

  it("propagates revision conflicts and does not report local success", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "40001" } });
    const repo = new RemoteWorkspace(
      { rpc } as unknown as SupabaseClient,
      "owner",
    );
    await expect(repo.save(createDesignState(false))).rejects.toThrow(
      "Otra ventana",
    );
    expect(rpc).toHaveBeenCalledWith(
      "save_account_workspace",
      expect.objectContaining({ p_revision: 0 }),
    );
  });

  it("commits clinical changes and the workspace in one remote operation without syncing device delivery", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 1, error: null });
    const previous = createDesignState(false),
      next = structuredClone(previous);
    next.patients[0]!.toothStates["permanent:maxillary:right:6"] = {
      status: "observation",
      note: "Nota sintética",
    };
    next.patients[0]!.reminders = [
      {
        id: "reminder",
        title: "Cuidado",
        at: "",
        sourceId: "",
        destination: "draft",
        kind: "care",
        nativeStatus: "scheduled",
      },
    ];
    await new RemoteWorkspace(
      { rpc } as unknown as SupabaseClient,
      "owner",
    ).save(next, previous);
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith(
      "commit_account_workspace",
      expect.objectContaining({
        p_changes: expect.objectContaining({
          teeth: [
            {
              id: "permanent:maxillary:right:6",
              status: "observation",
              note: "Nota sintética",
            },
          ],
        }),
      }),
    );
    expect(
      rpc.mock.calls[0]![1].p_state.patients[0].reminders[0],
    ).not.toHaveProperty("nativeStatus");
    expect(next.patients[0]!.reminders[0]!.nativeStatus).toBe("scheduled");
  });

  it("never calls Supabase Storage and strips local/data/blob/content/ph/storage URIs from p_state", async () => {
    const storageFrom = vi.fn();
    let savedState: unknown = null;
    const rpc = vi.fn(async (_name: string, payload: { p_state: unknown }) => {
      savedState = payload.p_state;
      return { data: 1, error: null };
    });
    const client = {
      rpc,
      storage: { from: storageFrom },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { state: savedState, revision: 1 },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const state = createDesignState(false);
    const patient = state.patients[0]!;
    patient.budgets = [
      {
        id: "b-local",
        title: "Presupuesto",
        clinic: "Clínica",
        image: "file:///var/mobile/budget.jpg",
        rows: [],
        payments: [],
      },
      {
        id: "b-sample",
        title: "Demo",
        clinic: "Demo",
        image: "sample:budget",
        rows: [],
        payments: [],
      },
    ];
    patient.prescriptions = [
      {
        id: "rx-content",
        title: "Receta",
        date: "2026-11-16",
        image: "content://media/external/images/42",
        medicines: [],
      },
    ];
    patient.attachments = [
      {
        id: "a-data",
        title: "Radiografía",
        type: "xray",
        image: "data:image/png;base64,AQI=",
        date: "2026-11-16",
      },
      {
        id: "a-legacy",
        title: "Legado",
        type: "other",
        image: "storage:owner/legacy-id",
        date: "2026-11-16",
      },
    ];
    patient.sessions = [
      {
        id: "s-audio",
        title: "Sesión",
        at: "2026-11-16T10:00:00Z",
        professional: "",
        toothIds: [],
        treatmentId: "",
        appointmentId: "",
        notes: "",
        audioName: "nota.m4a",
        audioUri: "blob:https://app.local/1234",
      },
    ];

    const repo = new RemoteWorkspace(client, "owner");
    await repo.save(state);

    expect(storageFrom).not.toHaveBeenCalled();
    const serialized = JSON.stringify(savedState);
    expect(serialized).not.toMatch(/file:\/\/|blob:|data:|content:\/\/|ph:\/\/|storage:/);
    expect(serialized).toContain("sample:budget");
    expect(serialized).toContain("local:budget:b-local");
    expect(serialized).toContain("local:prescription:rx-content");
    expect(serialized).toContain("local:attachment:a-data");
    expect(serialized).toContain("local:session-audio:s-audio");

    // Rehydrates on the same device from localOriginalStore without calling Supabase Storage
    const sameDevice = await repo.load();
    expect(storageFrom).not.toHaveBeenCalled();
    expect(sameDevice!.patients[0]!.budgets[0]!.image).toBe(
      "file:///device-private/owner/budget:b-local.bin",
    );
    expect(sameDevice!.patients[0]!.budgets[1]!.image).toBe("sample:budget");
    expect(sameDevice!.patients[0]!.prescriptions[0]!.image).toBe(
      "file:///device-private/owner/prescription:rx-content.bin",
    );
    expect(sameDevice!.patients[0]!.attachments[0]!.image).toBe(
      "file:///device-private/owner/attachment:a-data.bin",
    );
    expect(sameDevice!.patients[0]!.attachments[1]!.image).toBe("");
    expect(sameDevice!.patients[0]!.sessions[0]!.audioUri).toBe(
      "file:///device-private/owner/session-audio:s-audio.bin",
    );

    // Degrades honestly to empty string on another device where local originals are absent
    localStoreMock.files.clear();
    const otherDevice = await repo.load();
    expect(storageFrom).not.toHaveBeenCalled();
    expect(otherDevice!.patients[0]!.budgets[0]!.image).toBe("");
    expect(otherDevice!.patients[0]!.budgets[1]!.image).toBe("sample:budget");
    expect(otherDevice!.patients[0]!.prescriptions[0]!.image).toBe("");
    expect(otherDevice!.patients[0]!.attachments[0]!.image).toBe("");
    expect(otherDevice!.patients[0]!.sessions[0]!.audioUri).toBe("");
  });

  it("preserves the original draft and avoids committing when persisting the local original fails", async () => {
    localStoreMock.failNextSave = true;
    const rpc = vi.fn();
    const storageFrom = vi.fn();
    const client = {
      rpc,
      storage: { from: storageFrom },
    } as unknown as SupabaseClient;
    const state = createDesignState(false);
    state.patients[0]!.attachments = [
      {
        id: "a",
        title: "Original",
        type: "other",
        image: "data:image/png;base64,AQI=",
        date: "2026-11-16",
      },
    ];
    await expect(new RemoteWorkspace(client, "owner").save(state)).rejects.toThrow(
      "borrador",
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(storageFrom).not.toHaveBeenCalled();
    expect(state.patients[0]!.attachments[0]!.image).toContain("data:");
  });
});
