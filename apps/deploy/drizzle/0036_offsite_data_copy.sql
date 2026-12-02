CREATE TABLE "offsite_data_copy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"app_id" uuid,
	"app_server_id" uuid,
	"app_slug" text NOT NULL,
	"command_id" uuid,
	"object_key" text NOT NULL,
	"status" text NOT NULL,
	"size_bytes" bigint,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "offsite_data_copy_objectKey_unique" UNIQUE("object_key")
);
--> statement-breakpoint
ALTER TABLE "offsite_data_copy" ADD CONSTRAINT "offsite_data_copy_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offsite_data_copy" ADD CONSTRAINT "offsite_data_copy_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offsite_data_copy" ADD CONSTRAINT "offsite_data_copy_app_server_id_app_server_id_fk" FOREIGN KEY ("app_server_id") REFERENCES "public"."app_server"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offsite_data_copy" ADD CONSTRAINT "offsite_data_copy_command_id_agent_command_id_fk" FOREIGN KEY ("command_id") REFERENCES "public"."agent_command"("id") ON DELETE set null ON UPDATE no action;