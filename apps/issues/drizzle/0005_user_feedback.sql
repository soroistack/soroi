ALTER TYPE "issues"."state_kind" ADD VALUE 'triage' BEFORE 'backlog';--> statement-breakpoint
CREATE TABLE "issues"."feedback_team" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"team_id" uuid
);
--> statement-breakpoint
CREATE TABLE "issues"."issue_feedback" (
	"issue_id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"email" text,
	"source" text NOT NULL,
	"release" text,
	"environment" text,
	"tags" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_event_id" text
);
--> statement-breakpoint
ALTER TABLE "issues"."feedback_team" ADD CONSTRAINT "feedback_team_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "issues"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issues"."issue_feedback" ADD CONSTRAINT "issue_feedback_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "issues"."issue"("id") ON DELETE cascade ON UPDATE no action;