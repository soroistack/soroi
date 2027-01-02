ALTER TABLE "issues"."issue" ADD COLUMN "import_source" text;--> statement-breakpoint
ALTER TABLE "issues"."issue" ADD COLUMN "import_id" text;--> statement-breakpoint
ALTER TABLE "issues"."issue" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_import" ON "issues"."issue" USING btree ("workspace_id","import_source","import_id");