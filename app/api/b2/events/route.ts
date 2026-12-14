// Backblaze posts our bucket's event notifications here (see lib/bucket-rule.ts).
import { B2_WEBHOOK_SIGNATURE_HEADER, verifyWebhookSignature } from "@backblaze-labs/b2-sdk/notifications";
import { applyBucketEvent, TEST_EVENT } from "@/lib/bucket-events";
import { webhookSecret } from "@/lib/bucket-rule";

export async function POST(request: Request) {
  // The exact bytes Backblaze signed: parsed and re-serialized JSON wouldn't match.
  const body = new Uint8Array(await request.arrayBuffer());
  const result = await verifyWebhookSignature({
    body,
    signature: request.headers.get(B2_WEBHOOK_SIGNATURE_HEADER) ?? undefined,
    secret: webhookSecret(),
  });
  if (!result.valid || !result.payload) {
    // Backblaze's docs disagree on how test events are signed, so say when one is turned away.
    const test = new TextDecoder().decode(body).includes(`"${TEST_EVENT}"`);
    console.warn(`Backblaze event turned away: ${result.reason}${test ? " (a test event)" : ""}.`);
    return new Response("Bad signature", { status: 401 });
  }

  const bucket = process.env.B2_BUCKET_NAME;
  for (const e of result.payload.events) {
    if (String(e.eventType) === TEST_EVENT) {
      console.log(`Backblaze test event received and verified (rule ${e.matchedRuleName}).`);
      continue;
    }
    if (e.bucketName !== bucket) continue;
    // A failure answers 500, and Backblaze sends the event again.
    await applyBucketEvent(e);
  }
  return new Response(null, { status: 200 });
}
