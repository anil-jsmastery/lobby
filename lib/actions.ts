"use server";

import { refresh } from "next/cache";
import { auth, currentUser } from "@clerk/nextjs/server";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, files, folders, passes, pendingUploads, teams } from "@/lib/db/schema";
import {
  currentVersion, downloadLink, hideObject, LINK_SECONDS, MAX_UPLOAD_BYTES, objectKey, restoreObject, safeContentType,
  uploadLink,
} from "@/lib/storage";
import { lockObject, syncFolder as syncWithBackblaze } from "@/lib/folder-sync";
import { formatBytes, mask } from "@/lib/format";
import { ensureTeam, storedBytes } from "@/lib/team-data";
import { passBlocked, planFor, storageBlocked } from "@/lib/plans";
import { DURATIONS, HIDDEN_KEEP_DAYS, RUNNERS, type Pass } from "@/lib/types";
import { ACCESS, type Access } from "@/lib/pass-rules";
import { createPassKey, deletePassKey } from "@/lib/pass-key";
import { PASS_ADMIN } from "@/lib/pass-admin";

const MAX_NAME = 60;

/** "Q4 brief" → "q4-brief": the {folder} in teams/{team}/{folder}/. */
function slugify(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
}

export type AddFolderResult = { ok: true; id: string; name: string } | { ok: false; error: string };

/** Any member of the team can add a folder. */
export async function addFolder(rawName: string): Promise<AddFolderResult> {
  const { orgId } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };

  const name = String(rawName ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Give the folder a name." };
  if (name.length > MAX_NAME) return { ok: false, error: `Keep the name under ${MAX_NAME} characters.` };
  const slug = slugify(name);
  if (!slug) return { ok: false, error: "Use at least one letter or number in the name." };

  await ensureTeam(orgId);
  const [made] = await db
    .insert(folders)
    .values({ teamId: orgId, name, slug })
    .onConflictDoNothing({ target: [folders.teamId, folders.slug] })
    .returning({ id: folders.id });
  if (!made) return { ok: false, error: `There's already a folder called ${name}.` };

  refresh();
  return { ok: true, id: made.id, name };
}

const MAX_FILE_NAME = 200;
const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/** A plain file name: no folders, no control characters, never "." or "..". */
function cleanFileName(raw: string) {
  const name = String(raw ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[/\\]/g, "-")
    .trim();
  if (!name || name === "." || name === "..") return null;
  if (new TextEncoder().encode(name).length > MAX_FILE_NAME) return null;
  return name;
}

/** The team's folder, or null if it isn't the signed-in team's. */
async function teamFolder(teamId: string, folderId: string) {
  if (!isUuid(folderId)) return null;
  const [folder] = await db
    .select({ id: folders.id, name: folders.name, slug: folders.slug })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.teamId, teamId)));
  return folder ?? null;
}

/**
 * Any member, when they open a folder: brings it in line with Backblaze, so files agents
 * added or hid show up and are logged. Only the open folder, to keep it quick.
 */
export async function syncFolder(folderId: string): Promise<void> {
  const { orgId } = await auth();
  if (!orgId) return;
  const folder = await teamFolder(orgId, String(folderId ?? ""));
  if (!folder) return;
  if (await syncWithBackblaze(orgId, folder)) refresh();
}

export type StartUploadResult =
  | { ok: true; url: string; contentType: string; name: string }
  | { ok: false; error: string };

/** A link the browser PUTs one file to, inside the open folder's path. Any member can upload. */
export async function startUpload(input: { folderId: string; name: string; size: number; type: string }): Promise<StartUploadResult> {
  const { orgId, has } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };

  const name = cleanFileName(input.name);
  if (!name) return { ok: false, error: "That file name can't be used. Rename it and try again." };
  const size = Number(input.size);
  if (!Number.isSafeInteger(size) || size < 0) return { ok: false, error: "Couldn't read that file's size." };
  if (size > MAX_UPLOAD_BYTES) return { ok: false, error: `Files can be up to ${formatBytes(MAX_UPLOAD_BYTES)}.` };

  const folder = await teamFolder(orgId, String(input.folderId ?? ""));
  if (!folder) return { ok: false, error: "That folder isn't in this team." };
  const full = storageBlocked(planFor(has), await storedBytes(orgId), size);
  if (full) return { ok: false, error: full };

  const contentType = safeContentType(String(input.type ?? ""));
  const key = objectKey(orgId, folder.slug, name);
  const url = await uploadLink(key, contentType, size);
  // Backblaze's event for this upload names no one, so remember who started it.
  const pending = { actorName: await signedInName(), expiresAt: new Date(Date.now() + LINK_SECONDS * 1000) };
  await db.insert(pendingUploads).values({ objectKey: key, ...pending }).onConflictDoUpdate({ target: pendingUploads.objectKey, set: pending });
  return { ok: true, url, contentType, name };
}

/** The signed-in person's name, as the logbook shows it. */
async function signedInName() {
  const user = await currentUser();
  return user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || "A team member";
}

export type FinishUploadResult = { ok: true; name: string } | { ok: false; error: string };

/** After the browser's PUT: check Backblaze has the file, then save it and log it. */
export async function finishUpload(input: { folderId: string; name: string }): Promise<FinishUploadResult> {
  const { orgId } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };
  const name = cleanFileName(input.name);
  const folder = name && (await teamFolder(orgId, String(input.folderId ?? "")));
  if (!name || !folder) return { ok: false, error: "That upload doesn't match a folder in this team." };

  // The size comes from Backblaze, not from the browser.
  const key = objectKey(orgId, folder.slug, name);
  const stored = await currentVersion(key);
  if (!stored) return { ok: false, error: `${name} didn't reach storage. Try again.` };
  const sizeBytes = stored.size;
  const versionId = stored.fileId;

  const by = await signedInName();

  await db.transaction(async (tx) => {
    // A folder sync may find this upload first. Whichever records the version logs it.
    await lockObject(tx, key);
    await tx.delete(pendingUploads).where(eq(pendingUploads.objectKey, key));
    const [known] = await tx
      .select({ id: files.id })
      .from(files)
      .where(and(eq(files.folderId, folder.id), eq(files.name, name), eq(files.versionId, versionId)));
    if (known) return;
    const [file] = await tx
      .insert(files)
      .values({ teamId: orgId, folderId: folder.id, name, sizeBytes, versionId, addedByType: "person", addedByName: by })
      .onConflictDoUpdate({
        target: [files.folderId, files.name],
        // Uploading a name again makes a new current version in Backblaze, visible even if the old one was hidden.
        set: { sizeBytes, versionId, addedByType: "person", addedByName: by, passId: null, addedAt: new Date(), hiddenAt: null },
      })
      .returning({ id: files.id });
    await tx.insert(events).values({
      teamId: orgId,
      actorType: "person",
      actorName: by,
      kind: "added",
      text: `Added ${name} to ${folder.name}.`,
      fileId: file.id,
    });
  });

  refresh();
  return { ok: true, name };
}

export type DownloadResult = { ok: true; url: string } | { ok: false; error: string };

/** A link that downloads one of the team's files and stops working after 15 minutes. */
export async function getDownloadLink(fileId: string): Promise<DownloadResult> {
  const { orgId } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };
  const file = await teamFile(orgId, String(fileId ?? ""));
  if (!file) return { ok: false, error: "That file isn't in this team." };
  if (file.hiddenAt) return { ok: false, error: `${file.name} is hidden. Restore it to download it.` };

  return { ok: true, url: await downloadLink(objectKey(orgId, file.slug, file.name), file.name) };
}

/** One of the team's files with its folder, or null if it isn't the signed-in team's. */
async function teamFile(teamId: string, fileId: string) {
  if (!isUuid(fileId)) return null;
  const [file] = await db
    .select({ id: files.id, name: files.name, hiddenAt: files.hiddenAt, slug: folders.slug, folderName: folders.name })
    .from(files)
    .innerJoin(folders, eq(folders.id, files.folderId))
    .where(and(eq(files.id, fileId), eq(files.teamId, teamId)));
  return file ?? null;
}

export type FileActionResult = { ok: true; message: string } | { ok: false; error: string };

/** Any member can hide a file. Backblaze keeps every version for 30 days, so it can be restored. */
export async function hideFile(fileId: string): Promise<FileActionResult> {
  const { orgId } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };
  const file = await teamFile(orgId, String(fileId ?? ""));
  if (!file) return { ok: false, error: "That file isn't in this team." };
  if (file.hiddenAt) return { ok: true, message: "Already hidden." };

  const by = await signedInName();
  // The row stays locked while Backblaze hides the file, so a folder sync waits and then sees it done.
  await db.transaction(async (tx) => {
    const [mine] = await tx
      .update(files)
      .set({ hiddenAt: new Date() })
      .where(and(eq(files.id, file.id), isNull(files.hiddenAt)))
      .returning({ id: files.id });
    if (!mine) return;
    await hideObject(objectKey(orgId, file.slug, file.name));
    await tx.insert(events).values({
      teamId: orgId,
      actorType: "person",
      actorName: by,
      kind: "hidden",
      text: `Hid ${file.name} in ${file.folderName}.`,
      detail: `Every version is kept. Restore it any time in the next ${HIDDEN_KEEP_DAYS} days.`,
      fileId: file.id,
    });
  });

  refresh();
  return { ok: true, message: `${file.name} hidden. Restore it from the logbook or with Show hidden.` };
}

/** Any member can restore a hidden file, until Backblaze removes it after 30 days. */
export async function restoreFile(fileId: string): Promise<FileActionResult> {
  const { orgId } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };
  const file = await teamFile(orgId, String(fileId ?? ""));
  if (!file) return { ok: false, error: "That file isn't in this team." };
  if (!file.hiddenAt) return { ok: true, message: "Already restored." };

  const by = await signedInName();
  // As with hide: the row stays locked while Backblaze restores, so a folder sync sees it done.
  const restored = await db.transaction(async (tx) => {
    const [row] = await tx.select({ hiddenAt: files.hiddenAt }).from(files).where(eq(files.id, file.id)).for("update");
    if (!row?.hiddenAt) return true;
    const stored = await restoreObject(objectKey(orgId, file.slug, file.name));
    if (!stored) return false;
    await tx.update(files).set({ hiddenAt: null, sizeBytes: stored.size, versionId: stored.fileId }).where(eq(files.id, file.id));
    await tx.insert(events).values({
      teamId: orgId,
      actorType: "person",
      actorName: by,
      kind: "restored",
      text: `Restored ${file.name} in ${file.folderName}.`,
      fileId: file.id,
    });
    return true;
  });
  if (!restored) {
    return { ok: false, error: `${file.name} was removed ${HIDDEN_KEEP_DAYS} days after it was hidden. It can't be restored.` };
  }

  refresh();
  return { ok: true, message: `${file.name} restored.` };
}

const MAX_AGENT = 60;

/** Passes not voided and not yet expired: what the plan's pass limit counts. */
async function activePasses(q: Pick<typeof db, "select">, teamId: string) {
  const [row] = await q
    .select({ n: count() })
    .from(passes)
    .where(and(eq(passes.teamId, teamId), isNull(passes.voidedAt), gt(passes.expiresAt, new Date())));
  return row?.n ?? 0;
}

/** `bucket` is the bucket's name, for the agent's first message: the MCP server has no default bucket or prefix setting. */
export type IssuePassResult = { ok: true; pass: Pass; secret: string; bucket: string } | { ok: false; error: string };

/**
 * Team admins only. Makes the pass's Backblaze key, then saves the pass with the key ID.
 * The secret goes back to the browser once, to show the admin, and is never stored or logged.
 */
export async function issuePass(input: {
  agent: string; folderId: string; access: string; duration: string; runner: string;
}): Promise<IssuePassResult> {
  const { orgId, userId, has } = await auth();
  if (!orgId || !userId) return { ok: false, error: "Pick a team first." };
  if (!has(PASS_ADMIN)) return { ok: false, error: "Only a team admin can issue passes." };

  const agent = String(input.agent ?? "").trim().replace(/\s+/g, " ");
  if (!agent) return { ok: false, error: "Give the agent a name so you can spot it in the logbook." };
  if (agent.length > MAX_AGENT) return { ok: false, error: `Keep the agent's name under ${MAX_AGENT} characters.` };
  const access = String(input.access ?? "");
  if (!Object.hasOwn(ACCESS, access)) return { ok: false, error: "Choose Look or Look & add." };
  const duration = DURATIONS.find((d) => d.id === input.duration);
  if (!duration) return { ok: false, error: "Choose how long the pass lasts." };
  const runner = RUNNERS.find((r) => r === input.runner) ?? RUNNERS[0];
  const folder = await teamFolder(orgId, String(input.folderId ?? ""));
  if (!folder) return { ok: false, error: "That folder isn't in this team." };
  const bucket = process.env.B2_BUCKET_NAME;
  if (!bucket) throw new Error("Missing B2_BUCKET_NAME");
  const plan = planFor(has);
  const wanted = { access: access as Access, durationMs: duration.ms };
  const blocked = passBlocked(plan, { ...wanted, activeNow: await activePasses(db, orgId) });
  if (blocked) return { ok: false, error: blocked };

  const issuedAt = new Date();
  const key = await createPassKey({
    team: orgId,
    folder: folder.slug,
    access: access as Access,
    durationSeconds: duration.ms / 1000,
  });
  const by = await signedInName();

  let id: string | null;
  try {
    id = await db.transaction(async (tx) => {
      // Count again with the team locked, so two admins issuing at once can't pass the limit.
      await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, orgId)).for("update");
      if (passBlocked(plan, { ...wanted, activeNow: await activePasses(tx, orgId) })) return null;
      const [pass] = await tx
        .insert(passes)
        .values({
          teamId: orgId, folderId: folder.id, agent, access: access as Access, runner, keyId: key.keyId,
          issuedById: userId, issuedByName: by, issuedAt, expiresAt: key.expiresAt,
        })
        .returning({ id: passes.id });
      await tx.insert(events).values({
        teamId: orgId,
        actorType: "person",
        actorName: by,
        kind: "pass-issued",
        text: `Issued a pass to ${agent} for ${folder.name}.`,
        detail: `${ACCESS[access as Access].label}, ${duration.label}.`,
        passId: pass.id,
      });
      return pass.id;
    });
  } catch (error) {
    // A key with no saved pass couldn't be shown or voided, so it mustn't stay live.
    await deletePassKey(key.keyId).catch(() => {});
    throw error;
  }
  if (!id) {
    await deletePassKey(key.keyId).catch(() => {});
    return { ok: false, error: passBlocked(plan, { ...wanted, activeNow: Infinity }) ?? "The team's plan is full." };
  }

  refresh();
  return {
    ok: true,
    secret: key.secret,
    bucket,
    pass: {
      id, agent, folder: folder.id, folderName: folder.name, access: access as Access, issuedBy: by,
      issuedAt: issuedAt.getTime(), expiresAt: key.expiresAt.getTime(), status: "active", keyId: key.keyId, runner,
    },
  };
}

export type VoidPassResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * Team admins only. Deletes the pass's Backblaze key first, then marks the pass voided
 * and logs it. If the key can't be deleted, the pass stays active and says so.
 */
export async function voidPass(passId: string): Promise<VoidPassResult> {
  const { orgId, has } = await auth();
  if (!orgId) return { ok: false, error: "Pick a team first." };
  if (!has(PASS_ADMIN)) return { ok: false, error: "Only a team admin can void passes." };
  const id = String(passId ?? "");
  if (!isUuid(id)) return { ok: false, error: "That pass isn't in this team." };

  const [pass] = await db
    .select({ id: passes.id, agent: passes.agent, keyId: passes.keyId, expiresAt: passes.expiresAt, voidedAt: passes.voidedAt })
    .from(passes)
    .where(and(eq(passes.id, id), eq(passes.teamId, orgId)));
  if (!pass) return { ok: false, error: "That pass isn't in this team." };
  if (pass.voidedAt) return { ok: true, message: "Already voided." };
  if (pass.expiresAt.getTime() <= Date.now()) return { ok: false, error: "This pass has already expired." };

  await deletePassKey(pass.keyId);
  const by = await signedInName();
  await db.transaction(async (tx) => {
    // Two admins voiding at once: only the first one marks it and logs it.
    const [voided] = await tx
      .update(passes)
      .set({ voidedAt: new Date(), voidedByName: by })
      .where(and(eq(passes.id, pass.id), isNull(passes.voidedAt)))
      .returning({ id: passes.id });
    if (!voided) return;
    await tx.insert(events).values({
      teamId: orgId,
      actorType: "person",
      actorName: by,
      kind: "pass-voided",
      text: `Voided the pass for ${pass.agent}.`,
      detail: `Backblaze B2 key ${mask(pass.keyId)} deleted.`,
      passId: pass.id,
    });
  });

  refresh();
  return { ok: true, message: `Pass voided. ${pass.agent} is locked out.` };
}
