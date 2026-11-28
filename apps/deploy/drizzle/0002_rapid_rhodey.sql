CREATE TABLE "assistant_conversation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"reported_plans" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"role" text NOT NULL,
	"kind" text NOT NULL,
	"content" jsonb NOT NULL,
	"text" text,
	"tools" jsonb,
	"plan_ids" uuid[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text,
	"conversation_id" uuid,
	"model" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cache_read_tokens" integer NOT NULL,
	"cache_write_tokens" integer NOT NULL,
	"cost_millicents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_command" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"database_id" uuid,
	"test_restore_id" uuid,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"error" text,
	"plan_id" uuid,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "database_backup" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"database_id" uuid NOT NULL,
	"label" text NOT NULL,
	"type" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"stopped_at" timestamp with time zone NOT NULL,
	"size_bytes" bigint,
	"repo_size_bytes" bigint,
	"wal_start" text,
	"wal_stop" text,
	"error" boolean DEFAULT false NOT NULL,
	"expired_at" timestamp with time zone,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "database_credential_reveal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"database_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text,
	"role" text NOT NULL,
	"database" text NOT NULL,
	"encrypted_password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "database_restore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_database_id" uuid NOT NULL,
	"target_database_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"target_time" timestamp with time zone,
	"backup_label" text,
	"status" text NOT NULL,
	"restored_backup" text,
	"error" text,
	"switched_over_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "database_test_restore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"database_id" uuid NOT NULL,
	"status" text NOT NULL,
	"target_time" timestamp with time zone,
	"worker_project_id" uuid,
	"worker_resource_id" uuid,
	"bootstrap_token_hash" text,
	"bootstrap_expires_at" timestamp with time zone,
	"agent_token_hash" text,
	"last_heartbeat_at" timestamp with time zone,
	"expected_min_sentinel_seq" integer,
	"checks" jsonb,
	"checked_tables" integer,
	"checked_rows" bigint,
	"error" text,
	"scheduled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"worker_deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "managed_database" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"engine" text NOT NULL,
	"version" text NOT NULL,
	"status" text NOT NULL,
	"status_message" text,
	"hetzner_project_id" uuid NOT NULL,
	"location" text NOT NULL,
	"server_resource_id" uuid,
	"volume_resource_id" uuid,
	"network_resource_id" uuid,
	"firewall_resource_id" uuid,
	"server_type" text NOT NULL,
	"volume_gb" integer NOT NULL,
	"public_access" boolean DEFAULT false NOT NULL,
	"allowed_cidrs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"private_network_cidr" text,
	"host" text,
	"public_host" text,
	"port" integer NOT NULL,
	"admin_role" text NOT NULL,
	"default_database" text NOT NULL,
	"encrypted_backup_cipher_pass" text NOT NULL,
	"backup_bucket" text NOT NULL,
	"backup_repo_path" text NOT NULL,
	"backup_retention_days" integer NOT NULL,
	"restored_from_id" uuid,
	"last_heartbeat_at" timestamp with time zone,
	"latest_metrics" jsonb,
	"setup_state" text,
	"agent_token_hash" text,
	"bootstrap_token_hash" text,
	"bootstrap_expires_at" timestamp with time zone,
	"agent_version" text,
	"agent_sha256" text,
	"last_test_restore_at" timestamp with time zone,
	"delete_after" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"backups_expire_at" timestamp with time zone,
	"backups_purged_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dns_zone" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resource_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"record_sets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"records_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dns_zone_resourceId_unique" UNIQUE("resource_id")
);
--> statement-breakpoint
CREATE TABLE "storage_box_contents" (
	"resource_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"subaccounts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"snapshots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storage_box_secret" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"subaccount_id" text,
	"username" text,
	"encrypted_password" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cloud_resource" ADD COLUMN "managed_by" text;--> statement-breakpoint
ALTER TABLE "assistant_conversation" ADD CONSTRAINT "assistant_conversation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_conversation" ADD CONSTRAINT "assistant_conversation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_message" ADD CONSTRAINT "assistant_message_conversation_id_assistant_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."assistant_conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_usage" ADD CONSTRAINT "assistant_usage_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_usage" ADD CONSTRAINT "assistant_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_usage" ADD CONSTRAINT "assistant_usage_conversation_id_assistant_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."assistant_conversation"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_command" ADD CONSTRAINT "agent_command_database_id_managed_database_id_fk" FOREIGN KEY ("database_id") REFERENCES "public"."managed_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_command" ADD CONSTRAINT "agent_command_test_restore_id_database_test_restore_id_fk" FOREIGN KEY ("test_restore_id") REFERENCES "public"."database_test_restore"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_backup" ADD CONSTRAINT "database_backup_database_id_managed_database_id_fk" FOREIGN KEY ("database_id") REFERENCES "public"."managed_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_credential_reveal" ADD CONSTRAINT "database_credential_reveal_database_id_managed_database_id_fk" FOREIGN KEY ("database_id") REFERENCES "public"."managed_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_credential_reveal" ADD CONSTRAINT "database_credential_reveal_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_credential_reveal" ADD CONSTRAINT "database_credential_reveal_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_restore" ADD CONSTRAINT "database_restore_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_restore" ADD CONSTRAINT "database_restore_source_database_id_managed_database_id_fk" FOREIGN KEY ("source_database_id") REFERENCES "public"."managed_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_restore" ADD CONSTRAINT "database_restore_target_database_id_managed_database_id_fk" FOREIGN KEY ("target_database_id") REFERENCES "public"."managed_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_test_restore" ADD CONSTRAINT "database_test_restore_database_id_managed_database_id_fk" FOREIGN KEY ("database_id") REFERENCES "public"."managed_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_test_restore" ADD CONSTRAINT "database_test_restore_worker_project_id_hetzner_project_id_fk" FOREIGN KEY ("worker_project_id") REFERENCES "public"."hetzner_project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_test_restore" ADD CONSTRAINT "database_test_restore_worker_resource_id_cloud_resource_id_fk" FOREIGN KEY ("worker_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_database" ADD CONSTRAINT "managed_database_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_database" ADD CONSTRAINT "managed_database_hetzner_project_id_hetzner_project_id_fk" FOREIGN KEY ("hetzner_project_id") REFERENCES "public"."hetzner_project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_database" ADD CONSTRAINT "managed_database_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_database" ADD CONSTRAINT "managed_database_volume_resource_id_cloud_resource_id_fk" FOREIGN KEY ("volume_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_database" ADD CONSTRAINT "managed_database_network_resource_id_cloud_resource_id_fk" FOREIGN KEY ("network_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_database" ADD CONSTRAINT "managed_database_firewall_resource_id_cloud_resource_id_fk" FOREIGN KEY ("firewall_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dns_zone" ADD CONSTRAINT "dns_zone_resource_id_cloud_resource_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dns_zone" ADD CONSTRAINT "dns_zone_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_box_contents" ADD CONSTRAINT "storage_box_contents_resource_id_cloud_resource_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_box_contents" ADD CONSTRAINT "storage_box_contents_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_box_secret" ADD CONSTRAINT "storage_box_secret_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_box_secret" ADD CONSTRAINT "storage_box_secret_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_box_secret" ADD CONSTRAINT "storage_box_secret_resource_id_cloud_resource_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_conversation_owner_idx" ON "assistant_conversation" USING btree ("user_id","workspace_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_message_seq_idx" ON "assistant_message" USING btree ("conversation_id","seq");--> statement-breakpoint
CREATE INDEX "assistant_usage_workspace_idx" ON "assistant_usage" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_command_database_idx" ON "agent_command" USING btree ("database_id","status","created_at");--> statement-breakpoint
CREATE INDEX "agent_command_test_restore_idx" ON "agent_command" USING btree ("test_restore_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "database_backup_label_idx" ON "database_backup" USING btree ("database_id","label");--> statement-breakpoint
CREATE INDEX "database_restore_source_idx" ON "database_restore" USING btree ("source_database_id");--> statement-breakpoint
CREATE INDEX "database_test_restore_database_idx" ON "database_test_restore" USING btree ("database_id","scheduled_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "database_test_restore_agent_token_idx" ON "database_test_restore" USING btree ("agent_token_hash") WHERE "database_test_restore"."agent_token_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "database_test_restore_bootstrap_token_idx" ON "database_test_restore" USING btree ("bootstrap_token_hash") WHERE "database_test_restore"."bootstrap_token_hash" is not null;--> statement-breakpoint
CREATE INDEX "managed_database_workspace_idx" ON "managed_database" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "managed_database_agent_token_idx" ON "managed_database" USING btree ("agent_token_hash") WHERE "managed_database"."agent_token_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "managed_database_bootstrap_token_idx" ON "managed_database" USING btree ("bootstrap_token_hash") WHERE "managed_database"."bootstrap_token_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "managed_database_name_idx" ON "managed_database" USING btree ("workspace_id","name") WHERE "managed_database"."status" <> 'deleted';--> statement-breakpoint
CREATE UNIQUE INDEX "dns_zone_name_idx" ON "dns_zone" USING btree ("name");--> statement-breakpoint
CREATE INDEX "storage_box_secret_resource_idx" ON "storage_box_secret" USING btree ("resource_id");