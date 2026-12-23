CREATE TABLE "notes"."page_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"user_id" uuid,
	"email" text,
	"invited_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_access_pageId_userId_unique" UNIQUE("page_id","user_id"),
	CONSTRAINT "page_access_pageId_email_unique" UNIQUE("page_id","email")
);
--> statement-breakpoint
ALTER TABLE "notes"."page_access" ADD CONSTRAINT "page_access_page_id_page_id_fk" FOREIGN KEY ("page_id") REFERENCES "notes"."page"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_access_user_id_index" ON "notes"."page_access" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "page_access_email_index" ON "notes"."page_access" USING btree ("email");