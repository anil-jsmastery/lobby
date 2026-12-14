ALTER TYPE "public"."event_kind" ADD VALUE 'deleted' BEFORE 'prompt';--> statement-breakpoint
CREATE TABLE "bucket_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pending_uploads" (
	"object_key" text PRIMARY KEY NOT NULL,
	"actor_name" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "version_id" text;