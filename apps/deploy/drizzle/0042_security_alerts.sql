ALTER TABLE "app_server" ADD COLUMN "agent_silent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app_server" ADD COLUMN "last_ssh_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app_server" ADD COLUMN "security_files" jsonb;--> statement-breakpoint
ALTER TABLE "offsite_copy" ADD COLUMN "alerted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "offsite_data_copy" ADD COLUMN "alerted_at" timestamp with time zone;--> statement-breakpoint
UPDATE "workspace" SET "approval_level" = 'all' WHERE "approval_level" IN ('off', 'paid');
