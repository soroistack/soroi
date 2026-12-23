CREATE TABLE "meet"."call_person" (
	"identity" text PRIMARY KEY NOT NULL,
	"call_id" uuid NOT NULL,
	"guest" boolean NOT NULL,
	"first_seen_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "meet"."call_person" ADD CONSTRAINT "call_person_call_id_call_id_fk" FOREIGN KEY ("call_id") REFERENCES "meet"."call"("id") ON DELETE cascade ON UPDATE no action;