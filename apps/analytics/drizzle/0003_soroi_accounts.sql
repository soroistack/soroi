-- Soroi Account owns users and sessions now. Sites and tokens point at Soroi workspaces, which live in the identity database.
ALTER TABLE "access_token" DROP CONSTRAINT "access_token_user_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "site" DROP CONSTRAINT "site_owner_id_user_id_fk";--> statement-breakpoint
DROP TABLE "account" CASCADE;--> statement-breakpoint
DROP TABLE "session" CASCADE;--> statement-breakpoint
DROP TABLE "verification" CASCADE;--> statement-breakpoint
DROP TABLE "user" CASCADE;--> statement-breakpoint
-- Old tokens belong to no workspace, so they stop working. People make new ones in Settings.
DELETE FROM "access_token";--> statement-breakpoint
ALTER TABLE "access_token" ADD COLUMN "workspace_id" text NOT NULL;
