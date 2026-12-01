-- Deleting a workspace in the login service deletes its projects, secrets, links and log.
-- User ids have no foreign key on purpose: access history must outlive a deleted account,
-- so the rotation list still shows what that person could see.
ALTER TABLE "secrets"."project" ADD CONSTRAINT "project_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "auth"."workspaces"("id") ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE "secrets"."share" ADD CONSTRAINT "share_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "auth"."workspaces"("id") ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE "secrets"."activity" ADD CONSTRAINT "activity_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "auth"."workspaces"("id") ON DELETE cascade;
