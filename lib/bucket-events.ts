// Applies Backblaze's event notifications for our bucket to the file list and the logbook.
// Files reach the bucket without Lobby (agents write with their pass keys through the MCP
// server), so these events are how the drive and the logbook learn about them.
import "server-only";
import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import type { WebhookEvent } from "@backblaze-labs/b2-sdk/notifications";
import { db } from "@/lib/db";
import { bucketEvents, events, files, folders, passes, pendingUploads } from "@/lib/db/schema";
import { currentVersion } from "@/lib/storage";
import { HIDDEN_KEEP_DAYS, type Actor } from "@/lib/types";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Backblaze's docs name the hide event b2:HideMarkerCreated:Hide; the SDK says b2:ObjectCreated:Hide. Accept both.
const ADDED = ["b2:ObjectCreated:Upload", "b2:ObjectCreated:MultipartUpload", "b2:ObjectCreated:Copy"];
const HIDDEN = ["b2:HideMarkerCreated:Hide", "b2:HideMarkerCreated:LifecycleRule", "b2:ObjectCreated:Hide"];
const DELETED = ["b2:ObjectDeleted:Delete", "b2:ObjectDeleted:LifecycleRule"];

/** The event types our bucket's rule asks for. */
export const RULE_EVENT_TYPES = ["b2:ObjectCreated:*", "b2:HideMarkerCreated:*", "b2:ObjectDeleted:*"];

export const TEST_EVENT = "b2:TestEvent";

/**
 * Lobby's own writes and Backblaze's events for the same file take turns. Held to the end
 * of the transaction.
 */
export async function lockObject(tx: Tx, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

const OUTSIDE: Actor = { type: "system", name: "Outside Lobby" };
const LIFECYCLE: Actor = { type: "system", name: "Backblaze B2" };

/**
 * Who wrote to a folder at a time: the agent whose Look & add pass covered it then.
 * Only those passes can write there. Several at once are all named.
 */
async function writer(tx: Tx, folderId: string, at: Date): Promise<{ actor: Actor; passId: string | null }> {
  const covering = await tx
    .select({ id: passes.id, agent: passes.agent })
    .from(passes)
    .where(
      and(
        eq(passes.folderId, folderId),
        eq(passes.access, "look_add"),
        lte(passes.issuedAt, at),
        gt(passes.expiresAt, at),
        or(isNull(passes.voidedAt), gt(passes.voidedAt, at)),
      ),
    );
  if (!covering.length) return { actor: OUTSIDE, passId: null };
  return {
    actor: { type: "agent", name: covering.map((p) => p.agent).join(" or ") },
    passId: covering.length === 1 ? covering[0].id : null,
  };
}

/**
 * Applies one event, once. Throws on failure so the webhook answers with an error
 * and Backblaze retries; the event ID is only kept when the change is saved.
 */
export async function applyBucketEvent(e: WebhookEvent): Promise<void> {
  const type = String(e.eventType);
  const kind = ADDED.includes(type) ? "added" : HIDDEN.includes(type) ? "hidden" : DELETED.includes(type) ? "deleted" : null;
  // teams/{team}/{folder}/{name}. A name can hold more slashes when an agent writes one.
  const path = /^teams\/([^/]+)\/([^/]+)\/(.+)$/.exec(e.objectName ?? "");
  const key = e.objectName;
  const at = new Date(e.eventTimestamp);
  const byLifecycle = type.endsWith(":LifecycleRule");

  await db.transaction(async (tx) => {
    const [fresh] = await tx.insert(bucketEvents).values({ eventId: e.eventId }).onConflictDoNothing().returning();
    if (!fresh || !kind || !path) return;
    const [, team, slug, name] = path;
    const [folder] = await tx
      .select({ id: folders.id, name: folders.name })
      .from(folders)
      .where(and(eq(folders.teamId, team), eq(folders.slug, slug)));
    if (!folder) return;

    await lockObject(tx, key);
    const [row] = await tx
      .select()
      .from(files)
      .where(and(eq(files.folderId, folder.id), eq(files.name, name)))
      .for("update");
    // Read Backblaze after taking the lock, so a hide or restore Lobby is making has finished.
    const now = await currentVersion(key);
    const log = (actor: Actor, values: { kind: "added" | "hidden" | "restored" | "deleted"; text: string; detail?: string; passId?: string | null; fileId?: string }) =>
      tx.insert(events).values({ teamId: team, at, actorType: actor.type, actorName: actor.name, ...values });

    if (kind === "added") {
      // Already recorded: Lobby's own upload or restore, or this version's event came twice.
      if (row && row.versionId === e.objectVersionId) return;
      // Replaced or hidden again since: the later event says so.
      if (!now || now.fileId !== e.objectVersionId) return;
      const [pending] = await tx
        .delete(pendingUploads)
        .where(and(eq(pendingUploads.objectKey, key), gt(pendingUploads.expiresAt, at)))
        .returning({ actorName: pendingUploads.actorName });
      const { actor, passId } = pending
        ? { actor: { type: "person", name: pending.actorName } satisfies Actor, passId: null }
        : await writer(tx, folder.id, at);
      const values = {
        sizeBytes: now.size, versionId: now.fileId, addedByType: actor.type, addedByName: actor.name, passId, addedAt: at, hiddenAt: null,
      };
      const [file] = await tx
        .insert(files)
        .values({ teamId: team, folderId: folder.id, name, ...values })
        .onConflictDoUpdate({ target: [files.folderId, files.name], set: values })
        .returning({ id: files.id });
      await log(actor, { kind: "added", text: `Added ${name} to ${folder.name}.`, passId, fileId: file.id });
      return;
    }

    if (kind === "hidden") {
      // Not ours, already hidden (Lobby's own hide), or uploaded again since.
      if (!row || row.hiddenAt || now) return;
      const { actor, passId } = byLifecycle ? { actor: LIFECYCLE, passId: null } : await writer(tx, folder.id, at);
      await tx.update(files).set({ hiddenAt: at }).where(eq(files.id, row.id));
      await log(actor, {
        kind: "hidden",
        text: `Hid ${name} in ${folder.name}.`,
        detail: `Every version is kept. Restore it any time in the next ${HIDDEN_KEEP_DAYS} days.`,
        passId,
        fileId: row.id,
      });
      return;
    }

    // A version was deleted. Agents can't delete, so this is Lobby's restore (removing a hide
    // marker), the 30-day lifecycle rule, or someone working in Backblaze directly.
    if (!row) return;
    const actor = byLifecycle ? LIFECYCLE : OUTSIDE;
    if (now && row.hiddenAt) {
      await tx.update(files).set({ hiddenAt: null, sizeBytes: now.size, versionId: now.fileId }).where(eq(files.id, row.id));
      await log(actor, { kind: "restored", text: `Restored ${name} in ${folder.name}.`, fileId: row.id });
    } else if (now && now.fileId !== row.versionId) {
      await tx.update(files).set({ sizeBytes: now.size, versionId: now.fileId }).where(eq(files.id, row.id));
    } else if (!now && !row.hiddenAt) {
      await tx.update(files).set({ hiddenAt: at }).where(eq(files.id, row.id));
      await log(actor, { kind: "deleted", text: `Deleted ${name} from ${folder.name}.`, fileId: row.id });
    }
  });
}
