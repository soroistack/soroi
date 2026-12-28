ALTER TABLE "meet"."call" RENAME COLUMN "transcript_on" TO "summary_on";--> statement-breakpoint
ALTER TABLE "meet"."person" RENAME COLUMN "always_transcribe" TO "always_summarize";--> statement-breakpoint
ALTER TABLE "meet"."call" DROP COLUMN "board_on";--> statement-breakpoint
ALTER TABLE "meet"."call" DROP COLUMN "board_revision";--> statement-breakpoint
UPDATE "meet"."call" SET "board" = null;--> statement-breakpoint
ALTER TABLE "meet"."call" ALTER COLUMN "summary_on" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "meet"."call" ALTER COLUMN "summary_on" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "meet"."call" ADD COLUMN "language" text DEFAULT 'en-US' NOT NULL;--> statement-breakpoint
ALTER TABLE "meet"."call" ADD COLUMN "summary" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "meet"."call" ADD COLUMN "agent_id" text;--> statement-breakpoint
ALTER TABLE "meet"."call" ADD COLUMN "agent_name" text;--> statement-breakpoint
ALTER TABLE "meet"."call" ADD COLUMN "agent_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meet"."person" ADD COLUMN "language" text DEFAULT 'en-US' NOT NULL;