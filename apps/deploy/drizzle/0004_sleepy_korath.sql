CREATE TABLE "app" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"server_resource_id" uuid,
	"app_server_id" uuid,
	"source_mode" text NOT NULL,
	"git_connection_id" uuid,
	"git_provider" text,
	"repo_full_name" text,
	"repo_id" text,
	"repo_clone_url" text,
	"branch" text,
	"build" jsonb NOT NULL,
	"port" integer NOT NULL,
	"health_check_path" text NOT NULL,
	"memory_mb" integer NOT NULL,
	"cpus" double precision NOT NULL,
	"release_command" text,
	"status" text DEFAULT 'new' NOT NULL,
	"current_deployment_id" uuid,
	"deploy_token_hash" text,
	"webhook_token_hash" text,
	"gitlab_hook_id" text,
	"registry_user" text,
	"encrypted_registry_password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app_domain" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"dns_mode" text NOT NULL,
	"zone_resource_id" uuid,
	"managed_records" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text NOT NULL,
	"status_message" text,
	"checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_env_var" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"key" text NOT NULL,
	"encrypted_value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_server" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"server_resource_id" uuid NOT NULL,
	"status" text NOT NULL,
	"status_message" text,
	"agent_token_hash" text,
	"bootstrap_token_hash" text,
	"bootstrap_expires_at" timestamp with time zone,
	"agent_version" text,
	"agent_sha256" text,
	"setup_state" text,
	"last_heartbeat_at" timestamp with time zone,
	"latest_metrics" jsonb,
	"last_sample_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_server_serverResourceId_unique" UNIQUE("server_resource_id")
);
--> statement-breakpoint
CREATE TABLE "app_server_metric_sample" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_server_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"cpu_percent" double precision NOT NULL,
	"memory_used_bytes" bigint NOT NULL,
	"memory_total_bytes" bigint NOT NULL,
	"apps" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deployment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"trigger" text NOT NULL,
	"source_kind" text NOT NULL,
	"branch" text,
	"commit_sha" text,
	"commit_message" text,
	"commit_author" text,
	"image" text,
	"source_image" text,
	"image_digest" text,
	"rollback_of_id" uuid,
	"delivery_id" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"agent_command_id" uuid,
	"error" text,
	"log_bytes" integer DEFAULT 0 NOT NULL,
	"log_truncated" boolean DEFAULT false NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "deployment_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"position" bigint GENERATED ALWAYS AS IDENTITY (sequence name "deployment_log_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"deployment_id" uuid NOT NULL,
	"stream" text NOT NULL,
	"seq" integer NOT NULL,
	"lines" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "git_connection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"account_login" text NOT NULL,
	"encrypted_refresh_token" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_command" ADD COLUMN "app_server_id" uuid;--> statement-breakpoint
ALTER TABLE "app" ADD CONSTRAINT "app_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app" ADD CONSTRAINT "app_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app" ADD CONSTRAINT "app_app_server_id_app_server_id_fk" FOREIGN KEY ("app_server_id") REFERENCES "public"."app_server"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app" ADD CONSTRAINT "app_git_connection_id_git_connection_id_fk" FOREIGN KEY ("git_connection_id") REFERENCES "public"."git_connection"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app" ADD CONSTRAINT "app_current_deployment_id_deployment_id_fk" FOREIGN KEY ("current_deployment_id") REFERENCES "public"."deployment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_domain" ADD CONSTRAINT "app_domain_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_domain" ADD CONSTRAINT "app_domain_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_domain" ADD CONSTRAINT "app_domain_zone_resource_id_cloud_resource_id_fk" FOREIGN KEY ("zone_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_env_var" ADD CONSTRAINT "app_env_var_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_server" ADD CONSTRAINT "app_server_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_server" ADD CONSTRAINT "app_server_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_server_metric_sample" ADD CONSTRAINT "app_server_metric_sample_app_server_id_app_server_id_fk" FOREIGN KEY ("app_server_id") REFERENCES "public"."app_server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment" ADD CONSTRAINT "deployment_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment" ADD CONSTRAINT "deployment_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment" ADD CONSTRAINT "deployment_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_log" ADD CONSTRAINT "deployment_log_deployment_id_deployment_id_fk" FOREIGN KEY ("deployment_id") REFERENCES "public"."deployment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_connection" ADD CONSTRAINT "git_connection_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_connection" ADD CONSTRAINT "git_connection_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "app_workspace_idx" ON "app" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "app_server_resource_idx" ON "app" USING btree ("server_resource_id");--> statement-breakpoint
CREATE INDEX "app_repo_idx" ON "app" USING btree ("git_connection_id","repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "app_slug_idx" ON "app" USING btree ("workspace_id","slug") WHERE "app"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_deploy_token_idx" ON "app" USING btree ("deploy_token_hash") WHERE "app"."deploy_token_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_webhook_token_idx" ON "app" USING btree ("webhook_token_hash") WHERE "app"."webhook_token_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_domain_domain_idx" ON "app_domain" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "app_domain_app_idx" ON "app_domain" USING btree ("app_id");--> statement-breakpoint
CREATE UNIQUE INDEX "app_env_var_key_idx" ON "app_env_var" USING btree ("app_id","key");--> statement-breakpoint
CREATE INDEX "app_server_workspace_idx" ON "app_server" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "app_server_agent_token_idx" ON "app_server" USING btree ("agent_token_hash") WHERE "app_server"."agent_token_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "app_server_bootstrap_token_idx" ON "app_server" USING btree ("bootstrap_token_hash") WHERE "app_server"."bootstrap_token_hash" is not null;--> statement-breakpoint
CREATE INDEX "app_server_metric_sample_idx" ON "app_server_metric_sample" USING btree ("app_server_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "deployment_number_idx" ON "deployment" USING btree ("app_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "deployment_delivery_idx" ON "deployment" USING btree ("app_id","delivery_id") WHERE "deployment"."delivery_id" is not null;--> statement-breakpoint
CREATE INDEX "deployment_app_status_idx" ON "deployment" USING btree ("app_id","status");--> statement-breakpoint
CREATE INDEX "deployment_workspace_idx" ON "deployment" USING btree ("workspace_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "deployment_command_idx" ON "deployment" USING btree ("agent_command_id");--> statement-breakpoint
CREATE UNIQUE INDEX "deployment_log_seq_idx" ON "deployment_log" USING btree ("deployment_id","seq");--> statement-breakpoint
CREATE INDEX "deployment_log_order_idx" ON "deployment_log" USING btree ("deployment_id","position");--> statement-breakpoint
CREATE INDEX "git_connection_workspace_idx" ON "git_connection" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "git_connection_github_idx" ON "git_connection" USING btree ("external_id") WHERE "git_connection"."provider" = 'github';--> statement-breakpoint
CREATE UNIQUE INDEX "git_connection_gitlab_idx" ON "git_connection" USING btree ("workspace_id","external_id") WHERE "git_connection"."provider" = 'gitlab';--> statement-breakpoint
ALTER TABLE "agent_command" ADD CONSTRAINT "agent_command_app_server_id_app_server_id_fk" FOREIGN KEY ("app_server_id") REFERENCES "public"."app_server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_command_app_server_idx" ON "agent_command" USING btree ("app_server_id","status","created_at");