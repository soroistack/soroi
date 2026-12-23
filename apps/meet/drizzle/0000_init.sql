CREATE SCHEMA "meet";
--> statement-breakpoint
CREATE TABLE "meet"."meeting" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"code" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"last_joined_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE INDEX "meeting_workspace_idx" ON "meet"."meeting" USING btree ("workspace_id",coalesce("last_joined_at", "created_at") desc);--> statement-breakpoint
CREATE INDEX "meeting_workspace_starts_idx" ON "meet"."meeting" USING btree ("workspace_id","starts_at");