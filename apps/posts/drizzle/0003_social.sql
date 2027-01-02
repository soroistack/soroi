CREATE TABLE "posts"."social_brand" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"space" text NOT NULL,
	"brief" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "posts"."social_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"brand_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"network" text NOT NULL,
	"handle" text,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"why" text NOT NULL,
	"draft" text DEFAULT '' NOT NULL,
	"sent_text" text,
	"status" text DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"posting_at" timestamp with time zone,
	"sent_url" text,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "posts"."social_profile" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"brand_id" uuid NOT NULL,
	"network" text NOT NULL,
	"handle" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "posts"."social_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"brand_id" uuid NOT NULL,
	"agent_name" text NOT NULL,
	"started_by" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"active_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"failed" boolean DEFAULT false NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "posts"."social_worker" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"daily_at" text,
	"requested_at" timestamp with time zone,
	"computer" text,
	"seen_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "posts"."social_item" ADD CONSTRAINT "social_item_brand_id_social_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "posts"."social_brand"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts"."social_item" ADD CONSTRAINT "social_item_run_id_social_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "posts"."social_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts"."social_profile" ADD CONSTRAINT "social_profile_brand_id_social_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "posts"."social_brand"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts"."social_run" ADD CONSTRAINT "social_run_brand_id_social_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "posts"."social_brand"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "social_brand_workspace_id_space_index" ON "posts"."social_brand" USING btree ("workspace_id","space");--> statement-breakpoint
CREATE UNIQUE INDEX "social_item_workspace_id_url_index" ON "posts"."social_item" USING btree ("workspace_id","url");--> statement-breakpoint
CREATE INDEX "social_item_workspace_id_status_created_at_index" ON "posts"."social_item" USING btree ("workspace_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "social_profile_brand_id_network_index" ON "posts"."social_profile" USING btree ("brand_id","network");--> statement-breakpoint
CREATE UNIQUE INDEX "social_profile_workspace_id_network_handle_index" ON "posts"."social_profile" USING btree ("workspace_id","network","handle");--> statement-breakpoint
CREATE INDEX "social_run_workspace_id_started_at_index" ON "posts"."social_run" USING btree ("workspace_id","started_at");