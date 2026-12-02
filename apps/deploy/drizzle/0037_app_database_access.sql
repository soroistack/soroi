CREATE TABLE "app_database_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"instance_id" uuid NOT NULL,
	"database_id" uuid NOT NULL,
	"app_id" uuid,
	"role" text NOT NULL,
	"env_key" text NOT NULL,
	"allow_create" boolean NOT NULL,
	"encrypted_password" text,
	"status" text NOT NULL,
	"status_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app_database_access" ADD CONSTRAINT "app_database_access_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database_access" ADD CONSTRAINT "app_database_access_instance_id_app_postgres_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."app_postgres"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database_access" ADD CONSTRAINT "app_database_access_database_id_app_database_id_fk" FOREIGN KEY ("database_id") REFERENCES "public"."app_database"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_database_access" ADD CONSTRAINT "app_database_access_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "app_database_access_role_idx" ON "app_database_access" USING btree ("instance_id","role") WHERE "app_database_access"."status" <> 'deleted';--> statement-breakpoint
CREATE UNIQUE INDEX "app_database_access_app_idx" ON "app_database_access" USING btree ("app_id","database_id") WHERE "app_database_access"."status" <> 'deleted';--> statement-breakpoint
CREATE INDEX "app_database_access_workspace_idx" ON "app_database_access" USING btree ("workspace_id");