CREATE SCHEMA "notes";
--> statement-breakpoint
CREATE TABLE "notes"."file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"bytes" "bytea" NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notes"."page" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"doc" jsonb NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"share_id" text,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_shareId_unique" UNIQUE("share_id")
);
--> statement-breakpoint
CREATE TABLE "notes"."page_link" (
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	CONSTRAINT "page_link_from_id_to_id_pk" PRIMARY KEY("from_id","to_id")
);
--> statement-breakpoint
ALTER TABLE "notes"."page_link" ADD CONSTRAINT "page_link_from_id_page_id_fk" FOREIGN KEY ("from_id") REFERENCES "notes"."page"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes"."page_link" ADD CONSTRAINT "page_link_to_id_page_id_fk" FOREIGN KEY ("to_id") REFERENCES "notes"."page"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_workspace_id_updated_at_index" ON "notes"."page" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "page_link_to_id_index" ON "notes"."page_link" USING btree ("to_id");