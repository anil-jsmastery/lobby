// Shapes and constants the app shares between the server and the browser.
import type { Access } from "@/lib/pass-rules";
import type { PlanId } from "@/lib/plans";

export const MIN = 60e3;
export const HR = 60 * MIN;
export const DAY = 24 * HR;

/** Backblaze removes a hidden file this many days after it was hidden (the bucket's lifecycle rule). */
export const HIDDEN_KEEP_DAYS = 30;

export type Actor = { type: "person" | "agent" | "system"; name: string };
export type FileType = "pdf" | "doc" | "sheet" | "image" | "archive";

/** `slug` is the {folder} in teams/{team}/{folder}/. `files` counts the ones not hidden. */
export type Folder = { id: string; name: string; slug: string; files: number };

export type DriveFile = {
  id: string;
  folder: string;
  name: string;
  type: FileType;
  size: string;
  by: Actor;
  at: number;
  hidden?: boolean;
};

export type Pass = {
  id: string;
  agent: string;
  folder: string;
  folderName: string;
  access: Access;
  issuedBy: string;
  issuedAt: number;
  expiresAt: number;
  status: "active" | "expired" | "voided";
  voidedAt?: number;
  voidedBy?: string;
  keyId: string;
  runner: string;
};

export type EventKind =
  | "denied"
  | "pass-issued"
  | "pass-voided"
  | "expired"
  | "added"
  | "hidden"
  | "restored"
  | "deleted"
  | "prompt"
  | "summary";

export type LogEvent = {
  id: string;
  at: number;
  actor: Actor;
  kind: EventKind;
  text: string;
  detail?: string;
  reason?: "capability" | "scope" | "voided";
  passId?: string;
  fileId?: string;
};

export const DURATIONS = [
  { id: "15m", label: "15 min", ms: 15 * MIN },
  { id: "1h", label: "1 hour", ms: HR },
  { id: "8h", label: "8 hours", ms: 8 * HR },
  { id: "24h", label: "1 day", ms: DAY },
  { id: "7d", label: "7 days", ms: 7 * DAY },
  { id: "30d", label: "30 days", ms: 30 * DAY },
] as const;

export const RUNNERS = ["Claude Code", "JetBrains Air", "Other MCP client"];


/** Everything the signed-in screens show for one team, read from the database. */
export type TeamData = {
  /** The Clerk organization ID: the {team} in teams/{team}/{folder}/. */
  teamId: string;
  folders: Folder[];
  files: DriveFile[];
  passes: Pass[];
  events: LogEvent[];
  usedBytes: number;
  /** From Clerk on each request (lib/plans.ts, planFor), never from our database. */
  plan: PlanId;
};
