// Sets up Lobby's Backblaze B2 bucket and the lobby-server key. Safe to run again.
// Run: npm run b2:setup   (reads the master key from .env.local, writes the results back to it)
// Prints names and IDs only. Secrets go straight into .env.local and nowhere else.
import { randomBytes } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { B2Client, Capability, type Bucket, type BucketRetentionPolicy, type CorsRule, type LifecycleRule } from "@backblaze-labs/b2-sdk";

const ENV_FILE = ".env.local";
const BUCKET_PREFIX = "lobby-drive-";
const SERVER_KEY_NAME = "lobby-server";

const BUCKET_SETTINGS: { defaultRetention: BucketRetentionPolicy; lifecycleRules: LifecycleRule[]; corsRules: CorsRule[] } = {
  // Governance: our keys can't shorten or remove it (no bypassGovernance); the master key still can.
  defaultRetention: { mode: "governance", period: { duration: 7, unit: "days" } },
  // Hidden versions (hidden by a person or agent, or replaced by an upload) are deleted 30 days later.
  lifecycleRules: [{ fileNamePrefix: "", daysFromHidingToDeleting: 30, daysFromUploadingToHiding: null }],
  // Browsers upload with presigned S3 PUT links made by our server.
  corsRules: [
    {
      corsRuleName: "lobby-browser-uploads",
      allowedOrigins: ["http://localhost:3000", "https://lobby-production-12c7eda1.up.railway.app"],
      allowedOperations: ["s3_put"],
      // content-md5: Object Lock makes Backblaze require it on every upload.
      allowedHeaders: ["content-type", "content-md5", "x-amz-*"],
      exposeHeaders: ["etag"],
      maxAgeSeconds: 3600,
    },
  ],
};

// lobby-server manages files, keys and event notifications. No bypassGovernance, no bucket admin.
// Key capabilities can't be limited to one bucket, so this key is account-wide.
const SERVER_CAPABILITIES: Capability[] = [
  Capability.ListBuckets,
  Capability.ListFiles,
  Capability.ReadFiles,
  Capability.WriteFiles,
  Capability.DeleteFiles,
  Capability.ListKeys,
  Capability.WriteKeys,
  Capability.DeleteKeys,
  Capability.ReadBucketNotifications,
  Capability.WriteBucketNotifications,
];

// --- .env.local: read and update in place, never echo values ---
const envText = readFileSync(ENV_FILE, "utf8");
const env = Object.fromEntries(
  envText
    .split("\n")
    .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => [m[1], m[2].replace(/^(['"])(.*)\1$/, "$2")]),
);

function saveEnv(values: Record<string, string>) {
  let text = readFileSync(ENV_FILE, "utf8");
  for (const [name, value] of Object.entries(values)) {
    const line = `${name}=${value}`;
    const re = new RegExp(`^\\s*${name}\\s*=.*$`, "m");
    text = re.test(text) ? text.replace(re, () => line) : `${text.replace(/\n?$/, "\n")}${line}\n`;
    env[name] = value;
  }
  writeFileSync(`${ENV_FILE}.tmp`, text, { mode: 0o600 });
  renameSync(`${ENV_FILE}.tmp`, ENV_FILE);
  console.log(`Saved to ${ENV_FILE}: ${Object.keys(values).join(", ")}`);
}

const masterKeyId = env.B2_MASTER_KEY_ID;
const masterKey = env.B2_MASTER_KEY;
if (!masterKeyId || !masterKey) {
  const names = Object.keys(env).filter((n) => /B2|BACKBLAZE/i.test(n));
  console.error(`Put the master key in ${ENV_FILE} as B2_MASTER_KEY_ID and B2_MASTER_KEY.`);
  console.error(`Backblaze-looking names found there: ${names.join(", ") || "none"}`);
  process.exit(1);
}

const master = new B2Client({ applicationKeyId: masterKeyId, applicationKey: masterKey });
await master.authorize();

// --- Bucket: reuse ours if it exists, otherwise create it ---
let bucket: Bucket | null = env.B2_BUCKET_NAME ? await master.getBucket(env.B2_BUCKET_NAME) : null;
if (!bucket) {
  const ours = (await master.listBuckets()).filter((b) => b.name.startsWith(BUCKET_PREFIX));
  if (ours.length > 1) {
    console.error(`Found several buckets named ${BUCKET_PREFIX}…: ${ours.map((b) => b.name).join(", ")}.`);
    console.error(`Set B2_BUCKET_NAME in ${ENV_FILE} to the one to use, then run again.`);
    process.exit(1);
  }
  bucket = ours[0] ?? null;
}

if (bucket) {
  if (!bucket.info.fileLockConfiguration.value?.isFileLockEnabled) {
    console.error(`Bucket ${bucket.name} exists without Object Lock. Not changing it.`);
    process.exit(1);
  }
  await bucket.update({ bucketType: "allPrivate", ...BUCKET_SETTINGS });
  console.log(`Bucket ${bucket.name} (${bucket.id}) already exists; settings updated.`);
} else {
  const name = BUCKET_PREFIX + randomBytes(5).toString("hex");
  // b2_create_bucket rejects defaultRetention (though the SDK types allow it), so set it in a second call.
  const { defaultRetention, ...createSettings } = BUCKET_SETTINGS;
  bucket = await master.createBucket({
    bucketName: name,
    bucketType: "allPrivate",
    fileLockEnabled: true,
    ...createSettings,
  });
  await bucket.update({ defaultRetention });
  console.log(`Created bucket ${bucket.name} (${bucket.id}).`);
}
if (env.B2_BUCKET_NAME !== bucket.name || env.B2_BUCKET_ID !== bucket.id) {
  saveEnv({ B2_BUCKET_NAME: bucket.name, B2_BUCKET_ID: bucket.id });
}

// --- lobby-server key: keep the one in .env.local if it is still live, otherwise create one ---
const keys = [];
for await (const k of master.paginateKeys()) keys.push(k);
const current = keys.find((k) => k.applicationKeyId === env.B2_SERVER_KEY_ID);

if (current && env.B2_SERVER_KEY) {
  const missing = SERVER_CAPABILITIES.filter((c) => !current.capabilities.includes(c));
  const extra = current.capabilities.filter((c) => !SERVER_CAPABILITIES.includes(c));
  console.log(`Key ${current.keyName} (${current.applicationKeyId}) already exists; kept.`);
  if (missing.length || extra.length) {
    console.warn(`  Its capabilities differ. Missing: ${missing.join(", ") || "none"}. Extra: ${extra.join(", ") || "none"}.`);
    console.warn(`  To replace it, delete B2_SERVER_KEY_ID from ${ENV_FILE} and run again.`);
  }
} else {
  const key = await master.createKey({ keyName: SERVER_KEY_NAME, capabilities: SERVER_CAPABILITIES });
  saveEnv({ B2_SERVER_KEY_ID: key.applicationKeyId, B2_SERVER_KEY: key.applicationKey });
  console.log(`Created key ${key.keyName} (${key.applicationKeyId}).`);
}
const unused = keys.filter((k) => k.keyName === SERVER_KEY_NAME && k.applicationKeyId !== env.B2_SERVER_KEY_ID);
for (const k of unused) {
  console.warn(`Unused older ${SERVER_KEY_NAME} key ${k.applicationKeyId}: its secret is lost; delete it in Backblaze.`);
}

// --- Check: can lobby-server create a key with more power than it has? ---
const server = new B2Client({ applicationKeyId: env.B2_SERVER_KEY_ID, applicationKey: env.B2_SERVER_KEY });
await server.authorize();
try {
  const probe = await server.createKey({
    keyName: "lobby-setup-probe",
    capabilities: [Capability.BypassGovernance],
    bucketIds: [bucket.id],
    validDurationInSeconds: 60,
  });
  await master.deleteKey(probe.applicationKeyId);
  console.warn("WARNING: lobby-server could create a key with bypassGovernance (deleted it).");
} catch (error) {
  console.log(`Checked: lobby-server can't create a key with bypassGovernance (${(error as Error).name}).`);
}
