CREATE SCHEMA "pdf";
--> statement-breakpoint
CREATE TABLE "pdf"."file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size" bigint NOT NULL,
	"page_count" integer NOT NULL,
	"blob_key" text NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "file_workspace_id_updated_at_index" ON "pdf"."file" USING btree ("workspace_id","updated_at");