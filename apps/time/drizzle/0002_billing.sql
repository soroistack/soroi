CREATE TABLE "time"."billing_rule" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"min_minutes" integer DEFAULT 0 NOT NULL,
	"round_minutes" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	CONSTRAINT "billing_rule_range" CHECK ("time"."billing_rule"."min_minutes" between 0 and 480 and "time"."billing_rule"."round_minutes" between 0 and 240)
);
--> statement-breakpoint
CREATE TABLE "time"."fix_rule" (
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"min_minutes" integer DEFAULT 0 NOT NULL,
	"round_minutes" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fix_rule_workspace_id_user_id_pk" PRIMARY KEY("workspace_id","user_id"),
	CONSTRAINT "fix_rule_range" CHECK ("time"."fix_rule"."min_minutes" between 0 and 480 and "time"."fix_rule"."round_minutes" between 0 and 240)
);
--> statement-breakpoint
ALTER TABLE "time"."project" ADD COLUMN "bill_percent" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "time"."project" ADD CONSTRAINT "project_bill_percent_range" CHECK ("time"."project"."bill_percent" between 10 and 1000);