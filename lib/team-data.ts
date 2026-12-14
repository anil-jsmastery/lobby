import "server-only";
import { and, count, desc, eq, gt, isNull, or, sum } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, files, folders, passes, teams } from "@/lib/db/schema";
import { formatBytes, fileType } from "@/lib/format";
import { DAY, HIDDEN_KEEP_DAYS, type TeamData } from "@/lib/types";

/** How many logbook entries a screen loads. */
const LOG_LIMIT = 200;

/**
 * The first time a team opens Lobby, make it, with one folder called General.
 * Only the request that inserts the team adds the folder, so two first visits
 * at once still make one.
 */
export async function ensureTeam(teamId: string) {
  await db.transaction(async (tx) => {
    const made = await tx.insert(teams).values({ id: teamId }).onConflictDoNothing().returning({ id: teams.id });
    if (made.length) await tx.insert(folders).values({ teamId, name: "General", slug: "general" });
  });
}

export async function loadTeam(teamId: string, now: number): Promise<TeamData> {
  await ensureTeam(teamId);
  const visible = and(eq(files.teamId, teamId), isNull(files.hiddenAt));
  // Backblaze removes hidden files after 30 days, so older hidden rows aren't shown or restorable.
  const kept = or(isNull(files.hiddenAt), gt(files.hiddenAt, new Date(now - HIDDEN_KEEP_DAYS * DAY)));

  const [folderRows, fileRows, passRows, eventRows, [used]] = await Promise.all([
    db
      .select({ id: folders.id, name: folders.name, slug: folders.slug, files: count(files.id) })
      .from(folders)
      .leftJoin(files, and(eq(files.folderId, folders.id), isNull(files.hiddenAt)))
      .where(eq(folders.teamId, teamId))
      .groupBy(folders.id)
      .orderBy(folders.createdAt),
    db.select().from(files).where(and(eq(files.teamId, teamId), kept)),
    db
      .select({ pass: passes, folderName: folders.name })
      .from(passes)
      .innerJoin(folders, eq(folders.id, passes.folderId))
      .where(eq(passes.teamId, teamId)),
    db.select().from(events).where(eq(events.teamId, teamId)).orderBy(desc(events.at)).limit(LOG_LIMIT),
    db.select({ bytes: sum(files.sizeBytes).mapWith(Number) }).from(files).where(visible),
  ]);

  return {
    teamId,
    folders: folderRows,
    files: fileRows.map((f) => ({
      id: f.id,
      folder: f.folderId,
      name: f.name,
      type: fileType(f.name),
      size: formatBytes(f.sizeBytes),
      by: { type: f.addedByType, name: f.addedByName },
      at: f.addedAt.getTime(),
      hidden: f.hiddenAt !== null,
    })),
    passes: passRows.map(({ pass: p, folderName }) => ({
      id: p.id,
      agent: p.agent,
      folder: p.folderId,
      folderName,
      access: p.access,
      issuedBy: p.issuedByName,
      issuedAt: p.issuedAt.getTime(),
      expiresAt: p.expiresAt.getTime(),
      status: p.voidedAt ? "voided" : p.expiresAt.getTime() <= now ? "expired" : "active",
      voidedAt: p.voidedAt?.getTime(),
      voidedBy: p.voidedByName ?? undefined,
      keyId: p.keyId,
      runner: p.runner,
    })),
    events: eventRows.map((e) => ({
      id: e.id,
      at: e.at.getTime(),
      actor: { type: e.actorType, name: e.actorName },
      kind: e.kind,
      text: e.text,
      detail: e.detail ?? undefined,
      reason: e.reason ?? undefined,
      passId: e.passId ?? undefined,
      fileId: e.fileId ?? undefined,
    })),
    usedBytes: used?.bytes ?? 0,
  };
}
