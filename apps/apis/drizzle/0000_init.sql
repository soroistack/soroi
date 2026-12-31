CREATE SCHEMA "apis";
--> statement-breakpoint
CREATE TABLE "apis"."project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"doc" json NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"slug" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"first_published_at" timestamp with time zone,
	"left_out" text[] DEFAULT '{}'::text[] NOT NULL,
	"new_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"public_servers" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_from" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "project_workspace_id_index" ON "apis"."project" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_slug_index" ON "apis"."project" USING btree ("slug");