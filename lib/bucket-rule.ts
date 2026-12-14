// Our bucket's event notification rule: Backblaze posts every add, hide and delete under
// teams/ to our webhook, signed with a secret only the server can work out.
import "server-only";
import { createHmac } from "node:crypto";
import type { EventType } from "@backblaze-labs/b2-sdk";
import type { EventNotificationRule } from "@backblaze-labs/b2-sdk/notifications";
import { RULE_EVENT_TYPES } from "@/lib/bucket-events";
import { b2Server } from "@/lib/pass-key";

const RULE_NAME = "lobby-file-events";
export const WEBHOOK_PATH = "/api/b2/events";

/**
 * The webhook's signing secret: 32 hex characters (Backblaze wants 32 alphanumeric) worked
 * out from the server key, so there's no extra secret to keep. Replacing the server key
 * replaces it, and the next start sets the rule again.
 */
export function webhookSecret() {
  const key = process.env.B2_SERVER_KEY;
  if (!key) throw new Error("Missing B2_SERVER_KEY");
  return createHmac("sha256", key).update("lobby-bucket-events").digest("hex").slice(0, 32);
}

/**
 * Makes sure the bucket's rule posts to `url` with our secret. Keeps any other rules,
 * since setting rules replaces them all. Does nothing when the rule is already right.
 */
export async function ensureBucketRule(url: string): Promise<"set" | "unchanged"> {
  const name = process.env.B2_BUCKET_NAME;
  if (!name) throw new Error("Missing B2_BUCKET_NAME");
  const bucket = await (await b2Server()).getBucket(name);
  if (!bucket) throw new Error(`Bucket ${name} not found`);

  const rule: EventNotificationRule = {
    name: RULE_NAME,
    eventTypes: RULE_EVENT_TYPES as EventType[],
    objectNamePrefix: "teams/",
    isEnabled: true,
    isSuspended: false,
    suspensionReason: "",
    targetConfiguration: { targetType: "webhook", url, hmacSha256SigningSecret: webhookSecret() },
  };

  const { eventNotificationRules: rules } = await bucket.getNotificationRules();
  const live = rules.find((r) => r.name === RULE_NAME);
  const same =
    live &&
    live.isEnabled &&
    !live.isSuspended &&
    live.objectNamePrefix === rule.objectNamePrefix &&
    live.targetConfiguration.url === url &&
    live.targetConfiguration.hmacSha256SigningSecret === rule.targetConfiguration.hmacSha256SigningSecret &&
    [...live.eventTypes].sort().join() === [...rule.eventTypes].sort().join();
  if (same) return "unchanged";

  // A suspended rule can't be edited, only deleted and added again: leave it out first.
  const others = rules.filter((r) => r.name !== RULE_NAME);
  if (live?.isSuspended) await bucket.setNotificationRules(others);
  await bucket.setNotificationRules([...others, rule]);
  return "set";
}
