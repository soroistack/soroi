ALTER TABLE "notes"."page" ADD COLUMN "import_id" text;--> statement-breakpoint
ALTER TABLE "notes"."page" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "page_workspace_id_import_id_index" ON "notes"."page" USING btree ("workspace_id","import_id");