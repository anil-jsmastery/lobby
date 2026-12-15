// Brings one folder's file list in line with Backblaze. Agents write to the bucket with their
// pass keys through the MCP server, not through Lobby, so opening a folder lists it in
// Backblaze with the server key and records what changed, once, in the logbook.
import "server-only";
import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, files, passes, pendingUploads } from "@/lib/db/schema";
import { passPrefix } from "@/lib/pass-rules";
import { currentVersion, listVisible, newestVersion } from "@/lib/storage";
import { HIDDEN_KEEP_DAYS, type Actor } from "@/lib/types";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SyncFolder = { id: string; name: string; slug: string };

/**
 * Lobby's own uploads and the folder sync take turns on a file. Held to the end of the
 * transaction. Lobby's hide and restore lock the file's row, which the sync also takes.
 */
export async function lockObject(tx: Tx, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

const OUTSIDE: Actor = { type: "system", name: "Outside Lobby" };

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
 * Lists the folder in Backblaze, compares it with the database and fixes each file that
 * differs. Returns how many files changed. Files that match cost no more than the listing.
 */
export async function syncFolder(teamId: string, folder: SyncFolder): Promise<number> {
  const prefix = passPrefix(teamId, folder.slug);
  const [listed, rows] = await Promise.all([
    listVisible(prefix),
    db
      .select({ name: files.name, versionId: files.versionId, hiddenAt: files.hiddenAt })
      .from(files)
      .where(eq(files.folderId, folder.id)),
  ]);
  const known = new Map(rows.map((r) => [prefix + r.name, r]));

  const differ: string[] = [];
  for (const [key, stored] of listed) {
    const row = known.get(key);
    if (!row || row.hiddenAt || row.versionId !== stored.fileId) differ.push(key);
  }
  for (const [key, row] of known) if (!row.hiddenAt && !listed.has(key)) differ.push(key);

  let changed = 0;
  for (const key of differ) if (await syncFile(teamId, folder, key, key.slice(prefix.length))) changed++;
  return changed;
}

/**
 * One file, under its lock. Backblaze is read again after the lock is taken, so a hide,
 * restore or upload Lobby was making has finished, and a second sync finds nothing to do.
 */
async function syncFile(teamId: string, folder: SyncFolder, key: string, name: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockObject(tx, key);
    const [row] = await tx
      .select()
      .from(files)
      .where(and(eq(files.folderId, folder.id), eq(files.name, name)))
      .for("update");
    const now = await currentVersion(key);
    const log = (
      actor: Actor,
      at: Date,
      values: { kind: "added" | "hidden" | "restored" | "deleted"; text: string; detail?: string; passId?: string | null; fileId: string },
    ) => tx.insert(events).values({ teamId, at, actorType: actor.type, actorName: actor.name, ...values });

    if (now) {
      if (row && !row.hiddenAt && row.versionId === now.fileId) return false;
      if (row && row.versionId === now.fileId) {
        // A version we know, visible again: restored in Backblaze directly.
        await tx.update(files).set({ hiddenAt: null, sizeBytes: now.size }).where(eq(files.id, row.id));
        await log(OUTSIDE, new Date(), { kind: "restored", text: `Restored ${name} in ${folder.name}.`, fileId: row.id });
        return true;
      }
      if (row && !row.hiddenAt && row.versionId === null) {
        // Saved before versions were recorded: just note the version.
        await tx.update(files).set({ versionId: now.fileId, sizeBytes: now.size }).where(eq(files.id, row.id));
        return false;
      }

      // A version we don't know: a new file or a replacement.
      const at = new Date(now.uploadedAt);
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
        .values({ teamId, folderId: folder.id, name, ...values })
        .onConflictDoUpdate({ target: [files.folderId, files.name], set: values })
        .returning({ id: files.id });
      await log(actor, at, { kind: "added", text: `Added ${name} to ${folder.name}.`, passId, fileId: file.id });
      return true;
    }

    // Gone from the listing.
    if (!row || row.hiddenAt) return false;
    const newest = await newestVersion(key);
    if (newest?.action === "hide") {
      const at = new Date(newest.uploadedAt);
      const { actor, passId } = await writer(tx, folder.id, at);
      await tx.update(files).set({ hiddenAt: at }).where(eq(files.id, row.id));
      await log(actor, at, {
        kind: "hidden",
        text: `Hid ${name} in ${folder.name}.`,
        detail: `Every version is kept. Restore it any time in the next ${HIDDEN_KEEP_DAYS} days.`,
        passId,
        fileId: row.id,
      });
    } else {
      // No hide marker: its versions were deleted, which agents can't do.
      await tx.update(files).set({ hiddenAt: new Date() }).where(eq(files.id, row.id));
      await log(OUTSIDE, new Date(), { kind: "deleted", text: `Deleted ${name} from ${folder.name}.`, fileId: row.id });
    }
    return true;
  });
}
