ALTER TABLE "namespaces" ADD COLUMN "soroi_workspace_id" text;--> statement-breakpoint
ALTER TABLE "namespaces" ADD CONSTRAINT "namespaces_soroiWorkspaceId_unique" UNIQUE("soroi_workspace_id");