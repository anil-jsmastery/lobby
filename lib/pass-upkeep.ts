// What the cron job does every 15 minutes (scripts/cron.mts).
import "server-only";
import { and, eq, gt, isNotNull, isNull, lte, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, folders, passes } from "@/lib/db/schema";
import { b2Server, deletePassKey } from "@/lib/pass-key";
import { HR } from "@/lib/types";

/** Logs each pass that ran out of time, once. Backblaze already stopped its key. */
export async function expirePasses(now: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const ran = await tx
      .update(passes)
      .set({ expiredAt: now })
      .where(and(isNull(passes.expiredAt), isNull(passes.voidedAt), lte(passes.expiresAt, now)))
      .returning({ id: passes.id, teamId: passes.teamId, agent: passes.agent, expiresAt: passes.expiresAt });
    if (ran.length) {
      await tx.insert(events).values(
        ran.map((p) => ({
          teamId: p.teamId,
          at: p.expiresAt,
          actorType: "system" as const,
          actorName: "Lobby",
          kind: "expired" as const,
          text: `The pass for ${p.agent} ran out of time.`,
          passId: p.id,
        })),
      );
    }
    return ran.length;
  });
}

/**
 * Deletes every pass key still in Backblaze whose pass is voided or out of time. Void
 * deletes the key itself, so this catches a Void that failed halfway, and expired keys
 * Backblaze still lists. Keys that belong to no pass are left alone.
 */
export async function deleteSpentKeys(now: Date): Promise<number> {
  const live = new Set<string>();
  for await (const k of (await b2Server()).paginateKeys()) {
    if (k.keyName.startsWith("lobby-pass-")) live.add(String(k.applicationKeyId));
  }
  if (!live.size) return 0;
  const spent = await db
    .select({ keyId: passes.keyId })
    .from(passes)
    .where(or(isNotNull(passes.voidedAt), lte(passes.expiresAt, now)));
  let deleted = 0;
  for (const { keyId } of spent) {
    if (!live.has(keyId)) continue;
    await deletePassKey(keyId);
    deleted++;
  }
  return deleted;
}

/** Folders that had an active Look & add pass at any time in the last hour. */
export async function recentlyWritableFolders(now: Date) {
  const hourAgo = new Date(now.getTime() - HR);
  return db
    .selectDistinct({ teamId: folders.teamId, id: folders.id, name: folders.name, slug: folders.slug })
    .from(passes)
    .innerJoin(folders, eq(folders.id, passes.folderId))
    .where(
      and(
        eq(passes.access, "look_add"),
        lte(passes.issuedAt, now),
        gt(passes.expiresAt, hourAgo),
        or(isNull(passes.voidedAt), gt(passes.voidedAt, hourAgo)),
      ),
    );
}
