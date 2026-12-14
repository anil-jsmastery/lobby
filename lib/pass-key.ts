// The only place in the app that creates a Backblaze key (enforced by eslint.config.mjs).
// The server key has writeKeys, so it could create a key with any capability, including
// bypassGovernance. Capabilities therefore come only from ACCESS in lib/pass-rules.ts.
import { randomBytes } from "node:crypto";
import { applicationKeyId, B2Client, bucketId as toBucketId } from "@backblaze-labs/b2-sdk";
import { ACCESS, passPrefix, type Access } from "@/lib/pass-rules";

const MAX_DURATION_SECONDS = 999 * 24 * 60 * 60; // Backblaze: less than 1000 days

let serverClient: Promise<B2Client> | null = null;

/** The lobby-server client, authorized once per process. */
export function b2Server(): Promise<B2Client> {
  serverClient ??= (async () => {
    const { B2_SERVER_KEY_ID, B2_SERVER_KEY } = process.env;
    if (!B2_SERVER_KEY_ID || !B2_SERVER_KEY) throw new Error("Missing B2_SERVER_KEY_ID or B2_SERVER_KEY");
    const client = new B2Client({ applicationKeyId: B2_SERVER_KEY_ID, applicationKey: B2_SERVER_KEY });
    await client.authorize();
    return client;
  })().catch((error) => {
    serverClient = null;
    throw error;
  });
  return serverClient;
}

/**
 * Creates a pass key: our bucket only, the folder's path only, for a set time.
 * Returns the secret once. The caller shows it and must never store or log it.
 */
export async function createPassKey(
  options: { team: string; folder: string; access: Access; durationSeconds: number },
  /** Tests pass a client on the B2 simulator. */
  client?: B2Client,
): Promise<{ keyId: string; keyName: string; secret: string; expiresAt: Date }> {
  const { team, folder, access, durationSeconds } = options;
  // `access` can come from a form: anything that isn't a key of ACCESS gets no key at all.
  if (!Object.hasOwn(ACCESS, access)) throw new Error("Unknown pass access");
  const bucketId = process.env.B2_BUCKET_ID;
  if (!bucketId) throw new Error("Missing B2_BUCKET_ID");
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > MAX_DURATION_SECONDS) {
    throw new Error("Pass duration must be a whole number of seconds, from 1 second to 999 days");
  }

  client ??= await b2Server();
  const key = await client.createKey({
    keyName: `lobby-pass-${randomBytes(8).toString("hex")}`,
    capabilities: ACCESS[access].caps,
    bucketIds: [toBucketId(bucketId)],
    namePrefix: passPrefix(team, folder),
    validDurationInSeconds: durationSeconds,
  });

  return {
    keyId: key.applicationKeyId,
    keyName: key.keyName,
    secret: key.applicationKey,
    expiresAt: new Date(key.expirationTimestamp ?? Date.now() + durationSeconds * 1000),
  };
}

/**
 * Deletes a pass key in Backblaze. A key that's already gone counts as deleted, so a Void
 * retried after the database failed still finishes. Throws if the key is still there.
 */
export async function deletePassKey(keyId: string, client?: B2Client): Promise<void> {
  client ??= await b2Server();
  const id = applicationKeyId(keyId);
  try {
    await client.deleteKey(id);
  } catch (error) {
    // Ask Backblaze instead of reading the error's wording: the listing starts at this key ID.
    const { keys } = await client.listKeys({ startApplicationKeyId: id, pageSize: 1 });
    if (keys[0]?.applicationKeyId === keyId) throw error;
  }
}
