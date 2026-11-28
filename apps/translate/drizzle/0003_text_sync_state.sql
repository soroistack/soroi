ALTER TYPE "public"."revision_kind" ADD VALUE 'confirmed';--> statement-breakpoint
ALTER TABLE "translation" ADD COLUMN "synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "translation" ADD COLUMN "content_changed_at" timestamp with time zone;--> statement-breakpoint
UPDATE "translation" SET "synced_at" = "updated_at" WHERE "synced_at" IS NULL;
