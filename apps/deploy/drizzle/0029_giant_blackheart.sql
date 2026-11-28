-- Dokkr was called Orbit. Servers set up before the rename keep renamed_at null until their
-- agent migrated (features/apps/server/rename-migration.ts). The default comes after the column,
-- so only new servers get it.
ALTER TABLE "app_server" ADD COLUMN "renamed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app_server" ALTER COLUMN "renamed_at" SET DEFAULT now();--> statement-breakpoint
UPDATE "app_domain" SET "dns_mode" = 'dokkr' WHERE "dns_mode" = 'orbit';
