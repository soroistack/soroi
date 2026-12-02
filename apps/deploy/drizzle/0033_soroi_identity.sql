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
