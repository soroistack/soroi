ALTER TABLE "site" ADD COLUMN "soroi_key_id" uuid;--> statement-breakpoint
ALTER TABLE "site" ADD CONSTRAINT "site_soroiKeyId_unique" UNIQUE("soroi_key_id");