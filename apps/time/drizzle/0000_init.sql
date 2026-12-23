CREATE SCHEMA "time";
--> statement-breakpoint
CREATE TABLE "time"."entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"description" text DEFAULT '' NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	CONSTRAINT "entry_ends_after_start" CHECK ("time"."entry"."ended_at" is null or "time"."entry"."ended_at" >= "time"."entry"."started_at")
);
--> statement-breakpoint
CREATE TABLE "time"."entry_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."lock" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"client_id" uuid,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"locked_by" uuid NOT NULL,
	"locked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."person" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"time_zone" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."client" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"client_id" uuid,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"asked_by" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"entry_id" uuid,
	"start_date" date,
	"end_date" date,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activity_by" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."question_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time"."question_read" (
	"question_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_read_question_id_user_id_pk" PRIMARY KEY("question_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "time"."entry" ADD CONSTRAINT "entry_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "time"."project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time"."lock" ADD CONSTRAINT "lock_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "time"."client"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time"."project" ADD CONSTRAINT "project_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "time"."client"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time"."question_message" ADD CONSTRAINT "question_message_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "time"."question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time"."question_read" ADD CONSTRAINT "question_read_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "time"."question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_workspace_id_user_id_started_at_index" ON "time"."entry" USING btree ("workspace_id","user_id","started_at");--> statement-breakpoint
CREATE INDEX "entry_workspace_id_started_at_index" ON "time"."entry" USING btree ("workspace_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "entry_one_running" ON "time"."entry" USING btree ("workspace_id","user_id") WHERE "time"."entry"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "entry_change_entry_id_at_index" ON "time"."entry_change" USING btree ("entry_id","at");--> statement-breakpoint
CREATE INDEX "entry_change_workspace_id_owner_id_at_index" ON "time"."entry_change" USING btree ("workspace_id","owner_id","at");--> statement-breakpoint
CREATE INDEX "lock_workspace_id_starts_at_index" ON "time"."lock" USING btree ("workspace_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "client_name_unique" ON "time"."client" USING btree ("workspace_id",lower("name")) WHERE "time"."client"."archived_at" is null;--> statement-breakpoint
CREATE INDEX "project_workspace_id_index" ON "time"."project" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_name_unique" ON "time"."project" USING btree ("workspace_id",lower("name")) WHERE "time"."project"."archived_at" is null;--> statement-breakpoint
CREATE INDEX "question_workspace_id_person_id_activity_at_index" ON "time"."question" USING btree ("workspace_id","person_id","activity_at");--> statement-breakpoint
CREATE INDEX "question_workspace_id_activity_at_index" ON "time"."question" USING btree ("workspace_id","activity_at");--> statement-breakpoint
CREATE INDEX "question_entry_id_index" ON "time"."question" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "question_message_question_id_created_at_index" ON "time"."question_message" USING btree ("question_id","created_at");