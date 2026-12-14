// A pass key can never include deleteFiles. Runs createPassKey against the SDK's
// B2 simulator with strict auth, then signs in as each pass key it made.
import { beforeEach, describe, expect, it } from "vitest";
import { B2Client, BucketType } from "@backblaze-labs/b2-sdk";
import { B2Simulator } from "@backblaze-labs/b2-sdk/simulator";
import { createPassKey, deletePassKey } from "@/lib/pass-key";
import { ACCESS, type Access } from "@/lib/pass-rules";

// The pass rules in CLAUDE.md, written out again so a change to ACCESS fails here.
const RULES: Record<Access, string[]> = {
  look: ["listBuckets", "listFiles", "readFiles"],
  look_add: ["listBuckets", "listFiles", "readFiles", "writeFiles"],
};
const ACCESSES = Object.keys(ACCESS) as Access[];

let sim: B2Simulator;
let server: B2Client;

beforeEach(async () => {
  sim = new B2Simulator({ strictAuth: true });
  server = new B2Client({ applicationKeyId: "master-key-id", applicationKey: "master-key", transport: sim.transport() });
  await server.authorize();
  const bucket = await server.createBucket({ bucketName: "lobby-drive-test", bucketType: BucketType.AllPrivate });
  process.env.B2_BUCKET_ID = String(bucket.id);
});

const issue = (access: Access) =>
  createPassKey({ team: "org_test", folder: "general", access, durationSeconds: 3600 }, server);

describe("pass keys never get deleteFiles", () => {
  it("ACCESS is exactly the two lists in the pass rules", () => {
    expect(ACCESSES.sort()).toEqual(["look", "look_add"]);
    for (const access of ACCESSES) expect([...ACCESS[access].caps]).toEqual(RULES[access]);
    for (const access of ACCESSES) expect(ACCESS[access].caps).not.toContain("deleteFiles");
  });

  it.each(ACCESSES)("a %s key in Backblaze has only its listed capabilities", async (access) => {
    const key = await issue(access);
    const { keys } = await server.listKeys();
    const made = keys.find((k) => k.applicationKeyId === key.keyId);

    expect(made?.capabilities).not.toContain("deleteFiles");
    expect([...(made?.capabilities ?? [])].sort()).toEqual([...RULES[access]].sort());
    expect(made?.keyName).toMatch(/^lobby-pass-/);
    expect(made?.namePrefix).toBe("teams/org_test/general/");
    expect(made?.bucketIds).toEqual([process.env.B2_BUCKET_ID]);
  });

  it.each(ACCESSES)("signed in as a %s key, Backblaze grants no deleteFiles", async (access) => {
    const key = await issue(access);
    const agent = new B2Client({ applicationKeyId: key.keyId, applicationKey: key.secret, transport: sim.transport() });
    const auth = await agent.authorize();

    expect(auth.apiInfo.storageApi.allowed.capabilities).not.toContain("deleteFiles");
  });

  it.each(["delete", "deleteFiles", "admin", "constructor", "__proto__", "toString", ""])(
    "access %j makes no key",
    async (access) => {
      const before = (await server.listKeys()).keys.length;
      await expect(issue(access as Access)).rejects.toThrow("Unknown pass access");
      expect((await server.listKeys()).keys.length).toBe(before);
    },
  );
});

describe("void deletes the pass key", () => {
  it("removes the key, so the agent can't sign in with it", async () => {
    const key = await issue("look_add");
    await deletePassKey(key.keyId, server);

    expect((await server.listKeys()).keys.map((k) => k.applicationKeyId)).not.toContain(key.keyId);
    const agent = new B2Client({ applicationKeyId: key.keyId, applicationKey: key.secret, transport: sim.transport() });
    await expect(agent.authorize()).rejects.toThrow();
  });

  it("a key that's already gone counts as deleted", async () => {
    const key = await issue("look");
    await deletePassKey(key.keyId, server);
    await expect(deletePassKey(key.keyId, server)).resolves.toBeUndefined();
  });

  it("leaves other keys alone", async () => {
    const [a, b] = [await issue("look"), await issue("look")];
    await deletePassKey(a.keyId, server);
    expect((await server.listKeys()).keys.map((k) => k.applicationKeyId)).toContain(b.keyId);
  });
});
