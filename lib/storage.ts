// Short-lived presigned links between the browser and our bucket. Signed here
// with the lobby-server key; the browser only ever gets the link.
import "server-only";
import { AccessDeniedError, type fileId } from "@backblaze-labs/b2-sdk";
import { presignS3GetObjectUrl, presignS3PutObjectUrl } from "@backblaze-labs/b2-sdk/s3";
import { b2Server } from "@/lib/pass-key";
import { passPrefix } from "@/lib/pass-rules";

/** How long an upload or download link works. The Download toast says 15 minutes. */
export const LINK_SECONDS = 15 * 60;
/** A single S3 PUT tops out at 5 GB. */
export const MAX_UPLOAD_BYTES = 5e9;

/** A file's name in the bucket: always inside its folder's path. */
export const objectKey = (team: string, folderSlug: string, name: string) => passPrefix(team, folderSlug) + name;

async function signing() {
  const { B2_SERVER_KEY_ID, B2_SERVER_KEY, B2_BUCKET_NAME } = process.env;
  if (!B2_SERVER_KEY_ID || !B2_SERVER_KEY || !B2_BUCKET_NAME) {
    throw new Error("Missing B2_SERVER_KEY_ID, B2_SERVER_KEY or B2_BUCKET_NAME");
  }
  const client = await b2Server();
  return {
    client,
    bucketName: B2_BUCKET_NAME,
    base: { accountInfo: client.accountInfo, applicationKeyId: B2_SERVER_KEY_ID, applicationKey: B2_SERVER_KEY },
  };
}

/** Types that could run as a page from the storage origin are stored as plain bytes. */
export function safeContentType(type: string) {
  const t = type.trim().toLowerCase();
  if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(t) || /html|xml|javascript|ecmascript|svg/.test(t)) {
    return "application/octet-stream";
  }
  return t;
}

export async function uploadLink(key: string, contentType: string, contentLength: number) {
  const { base, bucketName } = await signing();
  return presignS3PutObjectUrl({ ...base, bucketName, fileName: key, contentType, contentLength, expiresIn: LINK_SECONDS });
}

export async function downloadLink(key: string, name: string) {
  const { base, bucketName } = await signing();
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return presignS3GetObjectUrl({
    ...base,
    bucketName,
    fileName: key,
    expiresIn: LINK_SECONDS,
    responseContentDisposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  });
}

type FileId = ReturnType<typeof fileId>;

async function ourBucket() {
  const { client, bucketName } = await signing();
  const bucket = await client.getBucket(bucketName);
  if (!bucket) throw new Error(`Bucket ${bucketName} not found`);
  return bucket;
}

/** A file's current version in Backblaze. */
export type Stored = { fileId: string; size: number };

/** The current version Backblaze actually stored, or null if the file is hidden or isn't there. */
export async function currentVersion(key: string): Promise<(Stored & { uploadedAt: number }) | null> {
  const info = await (await ourBucket()).getFileInfoByName(key);
  return info ? { fileId: String(info.fileId), size: info.contentLength, uploadedAt: info.uploadTimestamp } : null;
}

/** Every visible file under a prefix, by name in the bucket. One listing, with the server key. */
export async function listVisible(prefix: string): Promise<Map<string, Stored>> {
  const found = new Map<string, Stored>();
  for await (const f of (await ourBucket()).paginateFileNames({ prefix })) {
    if (f.action === "upload" || f.action === "copy") found.set(f.fileName, { fileId: String(f.fileId), size: f.contentLength });
  }
  return found;
}

/** A file's newest version of any kind (a hide marker included), or null if none is left. */
export async function newestVersion(key: string): Promise<{ action: string; uploadedAt: number } | null> {
  for await (const v of (await ourBucket()).paginateFileVersions({ prefix: key })) {
    // Newest first; names that only start with `key` sort after it.
    return v.fileName === key ? { action: v.action, uploadedAt: v.uploadTimestamp } : null;
  }
  return null;
}

/** Hides a file with Backblaze's hide marker. Every version stays until the 30-day lifecycle rule removes it. */
export async function hideObject(key: string) {
  await (await ourBucket()).hideFile(key);
}

/**
 * Brings a hidden file back and returns its current version, or null when no real version is
 * left (the lifecycle rule removed it). Deletes the hide marker with the server key;
 * if Object Lock refuses that, copies the last real version back as the current one.
 */
export async function restoreObject(key: string): Promise<Stored | null> {
  const bucket = await ourBucket();

  // Newest first. Names that only start with `key` sort after it, so stop at the first one.
  const markers: { fileId: FileId }[] = [];
  let real: { fileId: FileId; size: number } | null = null;
  for await (const v of bucket.paginateFileVersions({ prefix: key })) {
    if (v.fileName !== key) break;
    if (v.action === "hide") {
      if (!real) markers.push({ fileId: v.fileId });
      continue;
    }
    if (v.action === "upload" || v.action === "copy") {
      real = { fileId: v.fileId, size: v.contentLength };
      break;
    }
  }
  if (!real) return null;

  try {
    // Newest marker first; if that one is locked, none come off and we copy instead.
    for (const m of markers) await bucket.deleteFileVersion(key, m.fileId);
  } catch (error) {
    if (!(error instanceof AccessDeniedError)) throw error;
    const copy = await bucket.copyFile({ sourceFileId: real.fileId, fileName: key });
    return { fileId: String(copy.fileId), size: real.size };
  }
  return { fileId: String(real.fileId), size: real.size };
}
