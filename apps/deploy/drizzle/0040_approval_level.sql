CREATE TABLE "approval_step_up" (
	"session_id" text PRIMARY KEY NOT NULL,
	"used_reauth_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "approval_level" text DEFAULT 'all' NOT NULL;