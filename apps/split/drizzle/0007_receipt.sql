CREATE TABLE "split"."receipt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"mime" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipt_entryId_unique" UNIQUE("entry_id")
);
--> statement-breakpoint
ALTER TABLE "split"."receipt" ADD CONSTRAINT "receipt_entry_id_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "split"."entry"("id") ON DELETE cascade ON UPDATE no action;