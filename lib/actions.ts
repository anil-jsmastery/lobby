"use server";

import { refresh } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { folders } from "@/lib/db/schema";
import { ensureTeam } from "@/lib/team-data";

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
