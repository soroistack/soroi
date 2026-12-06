ALTER TABLE "sheets"."cell" ADD COLUMN "italic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sheets"."cell" ADD COLUMN "align" text;--> statement-breakpoint
ALTER TABLE "sheets"."cell" ADD COLUMN "number_format" text;--> statement-breakpoint
ALTER TABLE "sheets"."cell" ADD COLUMN "fill" text;--> statement-breakpoint
ALTER TABLE "sheets"."workbook" ADD COLUMN "share_id" text;--> statement-breakpoint
ALTER TABLE "sheets"."workbook" ADD CONSTRAINT "workbook_shareId_unique" UNIQUE("share_id");