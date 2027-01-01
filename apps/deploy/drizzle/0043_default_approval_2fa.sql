ALTER TABLE "workspace" ALTER COLUMN "approval_level" SET DEFAULT 'all_2fa';--> statement-breakpoint
UPDATE "workspace" SET "approval_level" = 'all_2fa' WHERE "approval_level" = 'all' AND NOT EXISTS (SELECT 1 FROM "audit_event" WHERE "audit_event"."workspace_id" = "workspace"."id" AND "audit_event"."type" = 'workspace.approval_level_changed' AND "audit_event"."details"->>'to' = 'all');
