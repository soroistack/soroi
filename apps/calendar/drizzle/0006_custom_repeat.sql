ALTER TABLE "calendar"."event" ADD COLUMN "repeat_every" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar"."event" ADD COLUMN "repeat_weekdays" integer[] DEFAULT '{}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar"."event" ADD COLUMN "repeat_count" integer;