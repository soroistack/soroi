ALTER TABLE "calendar"."calendar" ADD COLUMN "feed_url" text;--> statement-breakpoint
ALTER TABLE "calendar"."calendar" ADD COLUMN "feed_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "calendar"."calendar" ADD COLUMN "feed_error" text;