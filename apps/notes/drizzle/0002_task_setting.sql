CREATE TABLE "notes"."task_setting" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"backlog_days" integer DEFAULT 30 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
