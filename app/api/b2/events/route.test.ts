// The webhook acts only on events signed with our secret, and only for our bucket.
import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const applied = vi.fn();
vi.mock("@/lib/bucket-events", () => ({ TEST_EVENT: "b2:TestEvent", RULE_EVENT_TYPES: [], applyBucketEvent: applied }));
vi.mock("@/lib/pass-key", () => ({ b2Server: vi.fn() }));

process.env.B2_SERVER_KEY = "test-server-key";
process.env.B2_BUCKET_NAME = "lobby-drive-test";
const { POST } = await import("./route");
const { webhookSecret } = await import("@/lib/bucket-rule");

const event = (eventType: string, bucketName = "lobby-drive-test") => ({
  accountId: "a", bucketId: "b", bucketName, eventId: `e-${Math.random()}`, eventTimestamp: Date.now(), eventType,
  eventVersion: 1, matchedRuleName: "lobby-file-events", objectName: "teams/org_1/general/notes.txt", objectSize: 5,
  objectVersionId: "v1",
});

function post(body: string, secret = webhookSecret()) {
  const signature = `v1=${createHmac("sha256", secret).update(body).digest("hex")}`;
  return POST(new Request("https://lobby.test/api/b2/events", {
    method: "POST", body, headers: { "x-bz-event-notification-signature": signature },
  }));
}

beforeEach(() => applied.mockReset());

describe("POST /api/b2/events", () => {
  it("uses a 32-character alphanumeric secret, as Backblaze requires", () => {
    expect(webhookSecret()).toMatch(/^[0-9a-zA-Z]{32}$/);
  });

  it("turns away a body signed with another secret", async () => {
    const res = await post(JSON.stringify({ events: [event("b2:ObjectCreated:Upload")] }), "x".repeat(32));
    expect(res.status).toBe(401);
    expect(applied).not.toHaveBeenCalled();
  });

  it("turns away a body changed after signing", async () => {
    const body = JSON.stringify({ events: [event("b2:ObjectCreated:Upload")] });
    const signature = `v1=${createHmac("sha256", webhookSecret()).update(body).digest("hex")}`;
    const res = await POST(new Request("https://lobby.test/api/b2/events", {
      method: "POST", body: body.replace("notes", "other"), headers: { "x-bz-event-notification-signature": signature },
    }));
    expect(res.status).toBe(401);
  });

  it("answers a signed test event without changing anything", async () => {
    const res = await post(JSON.stringify({ events: [event("b2:TestEvent")] }));
    expect(res.status).toBe(200);
    expect(applied).not.toHaveBeenCalled();
  });

  it("applies signed events for our bucket only", async () => {
    const ours = event("b2:ObjectCreated:Upload");
    const res = await post(JSON.stringify({ events: [ours, event("b2:ObjectCreated:Upload", "someone-else")] }));
    expect(res.status).toBe(200);
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied.mock.calls[0][0].eventId).toBe(ours.eventId);
  });

  it("answers 500 when an event can't be saved, so Backblaze sends it again", async () => {
    applied.mockRejectedValueOnce(new Error("database down"));
    await expect(post(JSON.stringify({ events: [event("b2:ObjectCreated:Upload")] }))).rejects.toThrow("database down");
  });
});
