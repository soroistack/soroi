ALTER TABLE "calendar"."event" ADD COLUMN "import_id" text;--> statement-breakpoint
ALTER TABLE "calendar"."event" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "event_calendar_id_import_id_index" ON "calendar"."event" USING btree ("calendar_id","import_id");