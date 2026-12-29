ALTER TABLE "ads"."social_item" ADD COLUMN "posting_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ads"."social_item" ADD COLUMN "sent_url" text;--> statement-breakpoint
ALTER TABLE "ads"."social_item" ADD COLUMN "error" text;