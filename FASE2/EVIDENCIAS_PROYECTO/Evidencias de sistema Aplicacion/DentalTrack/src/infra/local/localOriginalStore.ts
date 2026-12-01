import { Directory, File, Paths } from "expo-file-system";

const ORIGINALS_ROOT = "dentaltrack-originals";

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/heic": ".heic",
  "application/pdf": ".pdf",
  "audio/mp4": ".m4a",
  "audio/m4a": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/mpeg": ".mp3",
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/wav": ".wav",
};

function safeSegment(value: string): string {
  return encodeURIComponent(value).replace(/%/g, "_");
}

function extensionFor(uri: string): string {
  if (uri.startsWith("data:")) {
    const match = /^data:([^;,]+)[;,]/i.exec(uri);
    const mime = match?.[1]?.toLowerCase() ?? "";
    return MIME_EXTENSIONS[mime] ?? ".bin";
  }
  const clean = uri.split(/[?#]/)[0] ?? "";
  const extMatch = /(\.[a-zA-Z0-9]{1,8})$/.exec(clean);
  return extMatch?.[1]?.toLowerCase() ?? ".bin";
}

function decodeDataUri(uri: string): Uint8Array {
  const comma = uri.indexOf(",");
  if (comma < 0) throw new Error("El archivo local tiene un formato inválido.");
  const header = uri.slice(0, comma);
  const payload = uri.slice(comma + 1);
  if (/;base64$/i.test(header)) {
    const binary = globalThis.atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  return new TextEncoder().encode(decodeURIComponent(payload));
}

function ownerDirectory(ownerKey: string): Directory {
  return new Directory(Paths.document, ORIGINALS_ROOT, safeSegment(ownerKey));
}

function listMatchingFiles(dir: Directory, recordId: string): File[] {
  if (!dir.exists) return [];
  const prefix = `${safeSegment(recordId)}.`;
  return dir
    .list()
    .filter((entry): entry is File => entry instanceof File && entry.name.startsWith(prefix));
}

export async function saveLocalOriginal(
  ownerKey: string,
  recordId: string,
  sourceUri: string,
): Promise<string> {
  if (!ownerKey || !recordId || !sourceUri) {
    throw new Error("Faltan datos para guardar el original en este dispositivo.");
  }
  const dir = ownerDirectory(ownerKey);
  dir.create({ intermediates: true, idempotent: true });

  const ext = extensionFor(sourceUri);
  const dest = new File(dir, `${safeSegment(recordId)}${ext}`);
  if (sourceUri === dest.uri && dest.exists) return dest.uri;

  for (const existing of listMatchingFiles(dir, recordId)) {
    if (existing.uri !== dest.uri && existing.exists) existing.delete();
  }

  if (sourceUri.startsWith("data:")) {
    dest.write(decodeDataUri(sourceUri));
    return dest.uri;
  }

  const source = new File(sourceUri);
  await source.copy(dest, { overwrite: true });
  return dest.uri;
}

export async function resolveLocalOriginal(
  ownerKey: string,
  recordId: string,
): Promise<string | null> {
  if (!ownerKey || !recordId) return null;
  const dir = ownerDirectory(ownerKey);
  const match = listMatchingFiles(dir, recordId).find((file) => file.exists);
  return match ? match.uri : null;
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
  const dir = ownerDirectory(ownerKey);
  for (const file of listMatchingFiles(dir, recordId)) {
    if (file.exists) file.delete();
  }
}
