CREATE TABLE "backup_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"box_id" uuid NOT NULL,
	"app_server_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"hetzner_subaccount_id" integer NOT NULL,
	"username" text NOT NULL,
	"host" text NOT NULL,
	"home_directory" text NOT NULL,
	"encrypted_password" text,
	"credential_version" integer DEFAULT 1 NOT NULL,
	"status" text NOT NULL,
	"purge_after" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"rotated_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "backup_box" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hetzner_project_id" uuid NOT NULL,
	"hetzner_id" integer NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"host" text NOT NULL,
	"capacity_bytes" bigint NOT NULL,
	"used_bytes" bigint DEFAULT 0 NOT NULL,
	"subaccount_limit" integer NOT NULL,
	"subaccount_count" integer DEFAULT 0 NOT NULL,
	"host_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"accepts_accounts" boolean DEFAULT true NOT NULL,
	"snapshot_plan_enabled" boolean DEFAULT false NOT NULL,
	"stats_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_postgres" ADD COLUMN "backup_account_id" uuid;--> statement-breakpoint
ALTER TABLE "backup_account" ADD CONSTRAINT "backup_account_box_id_backup_box_id_fk" FOREIGN KEY ("box_id") REFERENCES "public"."backup_box"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backup_box" ADD CONSTRAINT "backup_box_hetzner_project_id_hetzner_project_id_fk" FOREIGN KEY ("hetzner_project_id") REFERENCES "public"."hetzner_project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "backup_account_server_idx" ON "backup_account" USING btree ("app_server_id") WHERE "backup_account"."status" = 'active';--> statement-breakpoint
CREATE INDEX "backup_account_box_idx" ON "backup_account" USING btree ("box_id");--> statement-breakpoint
CREATE UNIQUE INDEX "backup_box_hetzner_idx" ON "backup_box" USING btree ("hetzner_project_id","hetzner_id");--> statement-breakpoint
ALTER TABLE "app_postgres" ADD CONSTRAINT "app_postgres_backup_account_id_backup_account_id_fk" FOREIGN KEY ("backup_account_id") REFERENCES "public"."backup_account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_postgres" DROP COLUMN "backup_bucket";--> statement-breakpoint
ALTER TABLE "app_postgres" DROP COLUMN "backup_location";