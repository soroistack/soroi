CREATE SCHEMA "slides";
--> statement-breakpoint
CREATE TABLE "slides"."deck" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"elements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"slide_order" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"share_id" text,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deck_shareId_unique" UNIQUE("share_id")
);
--> statement-breakpoint
CREATE TABLE "slides"."file" (
	"deck_id" uuid NOT NULL,
	"id" text NOT NULL,
	"mime_type" text NOT NULL,
	"data_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_deck_id_id_pk" PRIMARY KEY("deck_id","id")
);
--> statement-breakpoint
ALTER TABLE "slides"."file" ADD CONSTRAINT "file_deck_id_deck_id_fk" FOREIGN KEY ("deck_id") REFERENCES "slides"."deck"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deck_workspace_id_updated_at_index" ON "slides"."deck" USING btree ("workspace_id","updated_at");