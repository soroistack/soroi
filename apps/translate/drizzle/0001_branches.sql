ALTER TYPE "translate"."revision_kind" ADD VALUE 'reverted';--> statement-breakpoint
CREATE TABLE "translate"."branch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"merged_at" timestamp with time zone,
	"merged_by_id" uuid,
	"merge_change_number" integer,
	CONSTRAINT "branch_projectId_name_unique" UNIQUE("project_id","name")
);
--> statement-breakpoint
CREATE TABLE "translate"."branch_key" (
	"branch_id" uuid NOT NULL,
	"key" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "branch_key_branch_id_key_pk" PRIMARY KEY("branch_id","key")
);
--> statement-breakpoint
CREATE TABLE "translate"."branch_text" (
	"branch_id" uuid NOT NULL,
	"key" text NOT NULL,
	"locale" text NOT NULL,
	"value" text,
	"base_value" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_id" uuid,
	CONSTRAINT "branch_text_branch_id_key_locale_pk" PRIMARY KEY("branch_id","key","locale")
);
--> statement-breakpoint
ALTER TABLE "translate"."change_set" ADD COLUMN "branch" text;--> statement-breakpoint
ALTER TABLE "translate"."change_set" ADD COLUMN "merged_branch" text;--> statement-breakpoint
ALTER TABLE "translate"."branch" ADD CONSTRAINT "branch_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."branch_key" ADD CONSTRAINT "branch_key_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "translate"."branch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."branch_text" ADD CONSTRAINT "branch_text_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "translate"."branch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Each draft group becomes a branch with its drafts as texts. Main keeps its live texts.
CREATE TABLE "translate"."draft_branch" AS
SELECT t."key_id", t."locale", t."value", t."draft_value", t."updated_at", t."updated_by_id", k."project_id", k."key",
	coalesce(nullif(trim(both '-._' from regexp_replace(lower(coalesce(t."draft_group", '')), '[^a-z0-9._-]+', '-', 'g')), ''), 'next-release') AS "name"
FROM "translate"."translation" t
JOIN "translate"."translation_key" k ON k."id" = t."key_id"
WHERE t."draft_value" IS NOT NULL;--> statement-breakpoint
INSERT INTO "translate"."branch" ("project_id", "name", "created_by_id", "created_at", "updated_at")
SELECT "project_id", CASE WHEN "name" = 'main' THEN 'main-drafts' ELSE "name" END, (array_agg("updated_by_id"))[1], min("updated_at"), max("updated_at")
FROM "translate"."draft_branch"
GROUP BY "project_id", "name";--> statement-breakpoint
INSERT INTO "translate"."branch_text" ("branch_id", "key", "locale", "value", "base_value", "updated_at", "updated_by_id")
SELECT b."id", d."key", d."locale", d."draft_value", d."value", d."updated_at", d."updated_by_id"
FROM "translate"."draft_branch" d
JOIN "translate"."branch" b ON b."project_id" = d."project_id" AND b."name" = CASE WHEN d."name" = 'main' THEN 'main-drafts' ELSE d."name" END;--> statement-breakpoint
ALTER TABLE "translate"."translation" DROP COLUMN "draft_value";--> statement-breakpoint
ALTER TABLE "translate"."translation" DROP COLUMN "draft_group";--> statement-breakpoint
DROP TABLE "translate"."draft_branch";
