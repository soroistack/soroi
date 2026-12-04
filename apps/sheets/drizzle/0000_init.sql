CREATE SCHEMA "sheets";
--> statement-breakpoint
CREATE TABLE "sheets"."cell" (
	"tab_id" uuid NOT NULL,
	"row" integer NOT NULL,
	"col" integer NOT NULL,
	"input" text NOT NULL,
	"bold" boolean DEFAULT false NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cell_tab_id_row_col_pk" PRIMARY KEY("tab_id","row","col")
);
--> statement-breakpoint
CREATE TABLE "sheets"."tab" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workbook_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"col_widths" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sheets"."workbook" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sheets"."cell" ADD CONSTRAINT "cell_tab_id_tab_id_fk" FOREIGN KEY ("tab_id") REFERENCES "sheets"."tab"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sheets"."tab" ADD CONSTRAINT "tab_workbook_id_workbook_id_fk" FOREIGN KEY ("workbook_id") REFERENCES "sheets"."workbook"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tab_workbook_id_position_index" ON "sheets"."tab" USING btree ("workbook_id","position");--> statement-breakpoint
CREATE INDEX "workbook_workspace_id_updated_at_index" ON "sheets"."workbook" USING btree ("workspace_id","updated_at");