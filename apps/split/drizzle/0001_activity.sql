CREATE TABLE "split"."activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"via" text,
	"kind" text NOT NULL,
	"entry_id" uuid,
	"text" text NOT NULL,
	"changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "split"."activity" ADD CONSTRAINT "activity_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "split"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_workspace_id_created_at_index" ON "split"."activity" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "activity_group_id_created_at_index" ON "split"."activity" USING btree ("group_id","created_at");