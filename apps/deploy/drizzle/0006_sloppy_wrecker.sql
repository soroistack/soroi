CREATE TABLE "app_database" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"instance_id" uuid NOT NULL,
	"app_id" uuid,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"encrypted_password" text,
	"status" text NOT NULL,
	"status_message" text,
	"size_bytes" bigint,
	"restore_id" uuid,
	"copied_from" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app_database_reveal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_database_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text,
	"encrypted_password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app_postgres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"app_server_id" uuid NOT NULL,
	"server_resource_id" uuid,
	"version" text NOT NULL,
	"memory_mb" integer NOT NULL,
	"status" text NOT NULL,
	"status_message" text,
	"server_version" text,
	"encrypted_backup_cipher_pass" text NOT NULL,
	"backup_bucket" text,
	"backup_location" text,
	"backup_repo_path" text NOT NULL,
	"backup_retention_days" integer NOT NULL,
	"backups" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"backups_synced_at" timestamp with time zone,
	"backup_queued_at" timestamp with time zone,
	"last_archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_postgres_appServerId_unique" UNIQUE("app_server_id")
);
--> statement-breakpoint
CREATE TABLE "app_postgres_restore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"instance_id" uuid NOT NULL,
	"status" text NOT NULL,
	"target_type" text NOT NULL,
	"target_time" timestamp with time zone,
	"backup_label" text,
	"restored_backup" text,
	"databases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	"dropped_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app_database" ADD CONSTRAINT "app_database_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database" ADD CONSTRAINT "app_database_instance_id_app_postgres_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."app_postgres"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database" ADD CONSTRAINT "app_database_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database_reveal" ADD CONSTRAINT "app_database_reveal_app_database_id_app_database_id_fk" FOREIGN KEY ("app_database_id") REFERENCES "public"."app_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database_reveal" ADD CONSTRAINT "app_database_reveal_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database_reveal" ADD CONSTRAINT "app_database_reveal_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_postgres" ADD CONSTRAINT "app_postgres_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_postgres" ADD CONSTRAINT "app_postgres_app_server_id_app_server_id_fk" FOREIGN KEY ("app_server_id") REFERENCES "public"."app_server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_postgres" ADD CONSTRAINT "app_postgres_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_postgres_restore" ADD CONSTRAINT "app_postgres_restore_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_postgres_restore" ADD CONSTRAINT "app_postgres_restore_instance_id_app_postgres_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."app_postgres"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "app_database_name_idx" ON "app_database" USING btree ("instance_id","name") WHERE "app_database"."status" <> 'deleted';--> statement-breakpoint
CREATE UNIQUE INDEX "app_database_app_idx" ON "app_database" USING btree ("app_id") WHERE "app_database"."kind" = 'app' and "app_database"."status" <> 'deleted';--> statement-breakpoint
CREATE INDEX "app_database_workspace_idx" ON "app_database" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "app_postgres_workspace_idx" ON "app_postgres" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "app_postgres_restore_instance_idx" ON "app_postgres_restore" USING btree ("instance_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "app_postgres_restore_open_idx" ON "app_postgres_restore" USING btree ("instance_id") WHERE "app_postgres_restore"."status" in ('restoring', 'ready', 'dropping');