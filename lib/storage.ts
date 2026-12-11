// Short-lived presigned links between the browser and our bucket. Signed here
// with the lobby-server key; the browser only ever gets the link.
import "server-only";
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

/** The size Backblaze actually stored, or null if the file isn't there. */
export async function storedSize(key: string): Promise<number | null> {
  const { client, bucketName } = await signing();
  const bucket = await client.getBucket(bucketName);
  if (!bucket) throw new Error(`Bucket ${bucketName} not found`);
  const info = await bucket.getFileInfoByName(key);
  return info ? info.contentLength : null;
}
