CREATE TABLE "split"."invite_link" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"used_by" uuid,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "split"."invite_link" ADD CONSTRAINT "invite_link_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "split"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invite_link_person_id_index" ON "split"."invite_link" USING btree ("person_id");