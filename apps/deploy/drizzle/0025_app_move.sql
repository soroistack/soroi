CREATE TABLE "app_move" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"app_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"actor" jsonb NOT NULL,
	"source_app_server_id" uuid,
	"source_server_resource_id" uuid,
	"target_app_server_id" uuid,
	"target_server_resource_id" uuid,
	"status" text NOT NULL,
	"phase" text NOT NULL,
	"phases" jsonb NOT NULL,
	"phase_started_at" timestamp with time zone NOT NULL,
	"waiting_for" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_deployment_id" uuid,
	"deployment_id" uuid,
	"source_database_id" uuid,
	"target_database_id" uuid,
	"created_target_instance" boolean DEFAULT false NOT NULL,
	"volume" boolean NOT NULL,
	"stopped_source" boolean DEFAULT false NOT NULL,
	"encrypted_passphrase" text,
	"upload_token_hash" text,
	"download_token_hash" text,
	"database_bytes" bigint,
	"volume_bytes" bigint,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"switched_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app_server" ADD COLUMN "host_protocol" integer;--> statement-breakpoint
ALTER TABLE "app_move" ADD CONSTRAINT "app_move_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_move" ADD CONSTRAINT "app_move_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_move" ADD CONSTRAINT "app_move_source_app_server_id_app_server_id_fk" FOREIGN KEY ("source_app_server_id") REFERENCES "public"."app_server"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_move" ADD CONSTRAINT "app_move_source_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("source_server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_move" ADD CONSTRAINT "app_move_target_app_server_id_app_server_id_fk" FOREIGN KEY ("target_app_server_id") REFERENCES "public"."app_server"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_move" ADD CONSTRAINT "app_move_target_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("target_server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "app_move_app_idx" ON "app_move" USING btree ("app_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "app_move_open_idx" ON "app_move" USING btree ("app_id") WHERE "app_move"."status" in ('running', 'rolling_back', 'failed');