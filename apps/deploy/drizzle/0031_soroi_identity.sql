CREATE TABLE "oauth_authorization" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"state" text,
	"code_challenge" text NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"code_hash" text,
	"grant_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_authorization_codeHash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "oauth_client" (
	"client_id" text PRIMARY KEY NOT NULL,
	"client_secret_hash" text,
	"name" text,
	"redirect_uris" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_token" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"access_token_hash" text NOT NULL,
	"refresh_token_hash" text,
	"client_id" text NOT NULL,
	"user_id" text NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"access_expires_at" timestamp with time zone NOT NULL,
	"refresh_expires_at" timestamp with time zone,
	"rotated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_token_accessTokenHash_unique" UNIQUE("access_token_hash"),
	CONSTRAINT "oauth_token_refreshTokenHash_unique" UNIQUE("refresh_token_hash")
);
--> statement-breakpoint
ALTER TABLE "workspace_member" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "workspace_member" CASCADE;--> statement-breakpoint
ALTER TABLE "app_database_reveal" DROP CONSTRAINT "app_database_reveal_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "deployment" DROP CONSTRAINT "deployment_created_by_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "git_connection" DROP CONSTRAINT "git_connection_created_by_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "assistant_conversation" DROP CONSTRAINT "assistant_conversation_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "assistant_usage" DROP CONSTRAINT "assistant_usage_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "workspace_quota_override" DROP CONSTRAINT "workspace_quota_override_updated_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "database_credential_reveal" DROP CONSTRAINT "database_credential_reveal_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "mcp_grant" DROP CONSTRAINT "mcp_grant_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "mcp_grant" DROP CONSTRAINT "mcp_grant_oauth_client_id_oauth_application_client_id_fk";
--> statement-breakpoint
ALTER TABLE "operation_plan" DROP CONSTRAINT "operation_plan_approved_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "operation_plan" DROP CONSTRAINT "operation_plan_rejected_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "server_stock_wait" DROP CONSTRAINT "server_stock_wait_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "storage_box_secret" DROP CONSTRAINT "storage_box_secret_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "vulnerability_visit" DROP CONSTRAINT "vulnerability_visit_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "oauth_authorization" ADD CONSTRAINT "oauth_authorization_client_id_oauth_client_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_client"("client_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_token" ADD CONSTRAINT "oauth_token_client_id_oauth_client_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_client"("client_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oauth_authorization_user_idx" ON "oauth_authorization" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauth_token_client_user_idx" ON "oauth_token" USING btree ("client_id","user_id");