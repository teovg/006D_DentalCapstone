const DB_NAME = "dentaltrack-local-originals-v1";
const STORE_NAME = "originals";

const memoryFallback = new Map<string, string>();

function storageKey(ownerKey: string, recordId: string): string {
  return `${ownerKey}::${recordId}`;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof globalThis.indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = globalThis.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function blobUriToDataUri(uri: string): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error("No se pudo conservar el archivo local. Selecciónalo otra vez.");
  }
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo local."));
    reader.readAsDataURL(blob);
  });
}

export async function saveLocalOriginal(
  ownerKey: string,
  recordId: string,
  sourceUri: string,
): Promise<string> {
  if (!ownerKey || !recordId || !sourceUri) {
    throw new Error("Faltan datos para guardar el original en este dispositivo.");
  }
  const persistedUri = sourceUri.startsWith("blob:")
    ? await blobUriToDataUri(sourceUri)
    : sourceUri;
  const key = storageKey(ownerKey, recordId);
  const db = await openDatabase();
  if (!db) {
    memoryFallback.set(key, persistedUri);
    return persistedUri;
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(persistedUri, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error("No se pudo guardar el original en este navegador."));
  });
  return persistedUri;
}

export async function resolveLocalOriginal(
  ownerKey: string,
  recordId: string,
): Promise<string | null> {
  if (!ownerKey || !recordId) return null;
  const key = storageKey(ownerKey, recordId);
  const db = await openDatabase();
  if (!db) return memoryFallback.get(key) ?? null;
  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function hasLocalOriginal(
  ownerKey: string,
  recordId: string,
): Promise<boolean> {
  return (await resolveLocalOriginal(ownerKey, recordId)) !== null;
}

export async function deleteLocalOriginal(
  ownerKey: string,
  recordId: string,
): Promise<void> {
  if (!ownerKey || !recordId) return;
  const key = storageKey(ownerKey, recordId);
  const db = await openDatabase();
  if (!db) {
    memoryFallback.delete(key);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
