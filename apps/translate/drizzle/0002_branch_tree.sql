ALTER TABLE "translate"."branch" ADD COLUMN "parent_name" text;--> statement-breakpoint
ALTER TABLE "translate"."branch" ADD COLUMN "fork_change_number" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "translate"."branch_text" ADD COLUMN "fork_value" text;--> statement-breakpoint
-- Every branch so far was made from main, so the parent's text at the fork is main's.
UPDATE "translate"."branch_text" SET "fork_value" = "base_value";--> statement-breakpoint
UPDATE "translate"."branch" AS b SET "fork_change_number" = coalesce((
  SELECT max(cs."number") FROM "translate"."change_set" cs
  WHERE cs."project_id" = b."project_id" AND cs."created_at" <= b."created_at"
), 0);
