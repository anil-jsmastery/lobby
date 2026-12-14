import { bigint, index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** A Clerk Organization that has opened Lobby. Its name and plan stay in Clerk. */
export const teams = pgTable("teams", {
  /** The Clerk organization ID, e.g. org_2abc. Also the {team} in a pass's path. */
  id: text("id").primaryKey(),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** The {folder} in teams/{team}/{folder}/. Set once, never changed, so passes keep their path. */
    slug: text("slug").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("folders_team_slug").on(t.teamId, t.slug)],
);

export const actorType = pgEnum("actor_type", ["person", "agent", "system"]);

export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").notNull().references(() => folders.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    addedByType: actorType("added_by_type").notNull(),
    addedByName: text("added_by_name").notNull(),
    /** Set when an agent added it with a pass. */
    passId: uuid("pass_id").references(() => passes.id, { onDelete: "set null" }),
    addedAt: at("added_at").notNull().defaultNow(),
    hiddenAt: at("hidden_at"),
    /** Backblaze's file ID for the current version, so an event for a version we already know is skipped. */
    versionId: text("version_id"),
  },
  // One row per name in a folder, as in the bucket: uploading the same name again replaces it.
  (t) => [uniqueIndex("files_folder_name").on(t.folderId, t.name)],
);

export const access = pgEnum("access", ["look", "look_add"]);

/** A pass is a Backblaze B2 application key. We keep its key ID, never its secret. */
export const passes = pgTable(
  "passes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").notNull().references(() => folders.id, { onDelete: "restrict" }),
    agent: text("agent").notNull(),
    access: access("access").notNull(),
    runner: text("runner").notNull(),
    keyId: text("key_id").notNull().unique(),
    issuedById: text("issued_by_id").notNull(),
    issuedByName: text("issued_by_name").notNull(),
    issuedAt: at("issued_at").notNull().defaultNow(),
    expiresAt: at("expires_at").notNull(),
    voidedAt: at("voided_at"),
    voidedByName: text("voided_by_name"),
  },
  (t) => [index("passes_team").on(t.teamId)],
);

export const eventKind = pgEnum("event_kind", [
  "denied", "pass-issued", "pass-voided", "expired", "added", "hidden", "restored", "deleted", "prompt", "summary",
]);
export const denyReason = pgEnum("deny_reason", ["capability", "scope", "voided"]);

/** The logbook. */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    at: at("at").notNull().defaultNow(),
    actorType: actorType("actor_type").notNull(),
    actorName: text("actor_name").notNull(),
    kind: eventKind("kind").notNull(),
    text: text("text").notNull(),
    detail: text("detail"),
    reason: denyReason("reason"),
    passId: uuid("pass_id").references(() => passes.id, { onDelete: "set null" }),
    fileId: uuid("file_id").references(() => files.id, { onDelete: "set null" }),
  },
  (t) => [index("events_team_at").on(t.teamId, t.at)],
);

/** Backblaze event IDs already handled. Deliveries can repeat, so each is applied once. */
export const bucketEvents = pgTable("bucket_events", {
  eventId: text("event_id").primaryKey(),
  receivedAt: at("received_at").notNull().defaultNow(),
});

/**
 * An upload a person started in Lobby, until it lands. Backblaze's event doesn't say who
 * wrote a file, so this is how an upload is told apart from an agent's.
 */
export const pendingUploads = pgTable("pending_uploads", {
  objectKey: text("object_key").primaryKey(),
  actorName: text("actor_name").notNull(),
  expiresAt: at("expires_at").notNull(),
});
