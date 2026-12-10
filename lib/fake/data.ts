// Fake data copied from prototype/index.html. Nothing real behind it yet.
import type { Access } from "@/lib/pass-rules";

export const MIN = 60e3;
export const HR = 60 * MIN;
export const DAY = 24 * HR;

export type Actor = { type: "person" | "agent" | "system"; name: string };
export type FileType = "pdf" | "doc" | "sheet" | "image" | "archive";
export type PlanId = "free" | "team" | "business";

export type Folder = { id: string; name: string; files: number };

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
  /** Added during the drill: plays the arrive animation. */
  fresh?: boolean;
};

export const USER = { id: "u_mina", name: "Mina Okafor", role: "Owner", initials: "MO" };
export const TEAM = { id: "org_halftone", name: "Halftone Studio", slug: "halftone", bucket: "lobby-drive" };

export const FOLDERS: Folder[] = [
  { id: "q4-brief", name: "Q4 brief", files: 9 },
  { id: "brand-assets", name: "Brand assets", files: 41 },
  { id: "contracts", name: "Contracts", files: 12 },
  { id: "research-notes", name: "Research notes", files: 23 },
  { id: "client-uploads", name: "Client uploads", files: 67 },
];

export const folderName = (id: string) => FOLDERS.find((f) => f.id === id)?.name ?? id;

export const DURATIONS = [
  { id: "15m", label: "15 min", ms: 15 * MIN },
  { id: "1h", label: "1 hour", ms: HR },
  { id: "8h", label: "8 hours", ms: 8 * HR },
  { id: "24h", label: "1 day", ms: DAY },
  { id: "7d", label: "7 days", ms: 7 * DAY },
] as const;

export const RUNNERS = ["Claude Code", "JetBrains Air", "Other MCP client"];

export const PLANS: { id: PlanId; name: string; price: string; per: string; quotaGB: number; lines: string[] }[] = [
  { id: "free", name: "Free", price: "$0", per: "per team", quotaGB: 10, lines: ["10 GB of storage", "3 active passes", "Look passes only", "Passes up to 1 day"] },
  { id: "team", name: "Team", price: "$12", per: "per month", quotaGB: 1000, lines: ["1 TB of storage", "25 active passes", "Look and Look & add passes", "Passes up to 7 days"] },
  { id: "business", name: "Business", price: "$40", per: "per month", quotaGB: 5000, lines: ["5 TB of storage", "Unlimited passes", "Look and Look & add passes", "Passes up to 30 days"] },
];

const person = (name: string): Actor => ({ type: "person", name });
const agent = (name: string): Actor => ({ type: "agent", name });

/** Builds the starting data, with times relative to `now`. */
export function seed(now: number) {
  const files: DriveFile[] = [
    { id: "f1", folder: "q4-brief", name: "brief-v3.pdf", type: "pdf", size: "2.4 MB", by: person("Leo Duarte"), at: now - 3 * HR },
    { id: "f2", folder: "q4-brief", name: "draft-v4.md", type: "doc", size: "18 KB", by: agent("Copy assistant"), at: now - 40 * MIN },
    { id: "f3", folder: "q4-brief", name: "budget.xlsx", type: "sheet", size: "96 KB", by: person("Priya Raman"), at: now - DAY },
    { id: "f4", folder: "q4-brief", name: "hero-shot-01.jpg", type: "image", size: "6.1 MB", by: person("Sam Whitfield"), at: now - 2 * DAY },
    { id: "f5", folder: "q4-brief", name: "hero-shot-02.jpg", type: "image", size: "5.8 MB", by: person("Sam Whitfield"), at: now - 2 * DAY },
    { id: "f6", folder: "q4-brief", name: "interview-notes.md", type: "doc", size: "31 KB", by: agent("Research agent"), at: now - 5 * HR },
    { id: "f7", folder: "q4-brief", name: "timeline.pdf", type: "pdf", size: "412 KB", by: person("Mina Okafor"), at: now - 4 * DAY },
    { id: "f8", folder: "q4-brief", name: "budget-old.xlsx", type: "sheet", size: "88 KB", by: person("Priya Raman"), at: now - 9 * DAY, hidden: true },
    { id: "f9", folder: "contracts", name: "msa-halftone-2026.pdf", type: "pdf", size: "1.1 MB", by: person("Mina Okafor"), at: now - 20 * DAY },
    { id: "f10", folder: "contracts", name: "nda-northside.pdf", type: "pdf", size: "240 KB", by: person("Leo Duarte"), at: now - 12 * DAY },
    { id: "f11", folder: "research-notes", name: "competitor-scan.md", type: "doc", size: "44 KB", by: agent("Research agent"), at: now - 2 * HR },
    { id: "f12", folder: "research-notes", name: "survey-results.csv", type: "sheet", size: "1.9 MB", by: person("Priya Raman"), at: now - 3 * DAY },
    { id: "f13", folder: "brand-assets", name: "logo-primary.svg", type: "image", size: "12 KB", by: person("Sam Whitfield"), at: now - 30 * DAY },
    { id: "f14", folder: "brand-assets", name: "type-specimen.pdf", type: "pdf", size: "3.3 MB", by: person("Sam Whitfield"), at: now - 30 * DAY },
    { id: "f15", folder: "client-uploads", name: "northside-photos.zip", type: "archive", size: "412 MB", by: person("Leo Duarte"), at: now - 6 * DAY },
  ];

  const passes: Pass[] = [
    { id: "p1", agent: "Research agent", folder: "research-notes", access: "look", issuedBy: "Priya Raman", issuedAt: now - 20 * MIN, expiresAt: now + 41 * MIN, status: "active", keyId: "005f3c9a1e7b0000000000a91", runner: "Claude Code" },
    { id: "p2", agent: "Copy assistant", folder: "q4-brief", access: "look_add", issuedBy: "Mina Okafor", issuedAt: now - 2 * HR, expiresAt: now + 6 * HR + 12 * MIN, status: "active", keyId: "005f3c9a1e7b0000000000a94", runner: "JetBrains Air" },
    { id: "p3", agent: "Nightly summarizer", folder: "contracts", access: "look", issuedBy: "Leo Duarte", issuedAt: now - 2 * DAY, expiresAt: now - DAY, status: "expired", keyId: "005f3c9a1e7b0000000000a87", runner: "Claude Code" },
    { id: "p4", agent: "Old import bot", folder: "client-uploads", access: "look_add", issuedBy: "Leo Duarte", issuedAt: now - 8 * DAY, expiresAt: now + 4 * DAY, status: "voided", voidedAt: now - 3 * DAY, voidedBy: "Leo Duarte", keyId: "005f3c9a1e7b0000000000a72", runner: "Custom script" },
  ];

  const events: LogEvent[] = (
    [
      { at: now - 8 * DAY, actor: person("Leo Duarte"), kind: "pass-issued", text: "Issued a pass to Old import bot for Client uploads.", passId: "p4" },
      { at: now - 3 * DAY, actor: person("Leo Duarte"), kind: "pass-voided", text: "Voided the pass for Old import bot.", passId: "p4" },
      { at: now - 2 * DAY, actor: person("Leo Duarte"), kind: "pass-issued", text: "Issued a pass to Nightly summarizer for Contracts.", passId: "p3" },
      { at: now - DAY, actor: { type: "system", name: "Lobby" }, kind: "expired", text: "The pass for Nightly summarizer ran out of time.", passId: "p3" },
      { at: now - 9 * DAY, actor: person("Priya Raman"), kind: "hidden", text: "Hid budget-old.xlsx in Q4 brief.", fileId: "f8" },
      { at: now - 2 * HR, actor: person("Mina Okafor"), kind: "pass-issued", text: "Issued a pass to Copy assistant for Q4 brief.", passId: "p2" },
      { at: now - 40 * MIN, actor: agent("Copy assistant"), kind: "added", text: "Added draft-v4.md to Q4 brief.", passId: "p2", fileId: "f2" },
      { at: now - 20 * MIN, actor: person("Priya Raman"), kind: "pass-issued", text: "Issued a pass to Research agent for Research notes.", passId: "p1" },
    ] satisfies Omit<LogEvent, "id">[]
  )
    .sort((a, b) => b.at - a.at)
    .map((e, i) => ({ ...e, id: `seed${i}` }));

  return { files, passes, events, plan: "team" as PlanId, usedGB: 312, quotaGB: 1000 };
}
