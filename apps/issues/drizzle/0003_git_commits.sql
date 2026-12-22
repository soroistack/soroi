CREATE TABLE "issues"."issue_commit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"repo" text NOT NULL,
	"sha" text NOT NULL,
	"subject" text NOT NULL,
	"url" text NOT NULL,
	"author" text NOT NULL,
	"branches" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "issues"."issue_merge_request" CASCADE;--> statement-breakpoint
ALTER TABLE "issues"."issue_commit" ADD CONSTRAINT "issue_commit_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "issues"."issue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_commit_issue_sha" ON "issues"."issue_commit" USING btree ("issue_id","sha");