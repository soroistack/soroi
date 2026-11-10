CREATE TABLE "offsite_copy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"instance_id" uuid,
	"database_name" text NOT NULL,
	"object_key" text NOT NULL,
	"status" text NOT NULL,
	"size_bytes" bigint,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "offsite_copy_objectKey_unique" UNIQUE("object_key")
);
--> statement-breakpoint
ALTER TABLE "offsite_copy" ADD CONSTRAINT "offsite_copy_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offsite_copy" ADD CONSTRAINT "offsite_copy_instance_id_app_postgres_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."app_postgres"("id") ON DELETE set null ON UPDATE no action;