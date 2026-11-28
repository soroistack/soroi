CREATE SCHEMA "translate";
--> statement-breakpoint
CREATE TYPE "translate"."change_source" AS ENUM('web', 'cli', 'mcp', 'overlay');--> statement-breakpoint
CREATE TYPE "translate"."revision_kind" AS ENUM('value', 'draft', 'draft_published', 'key_created', 'key_deleted', 'description', 'confirmed');--> statement-breakpoint
CREATE TABLE "translate"."api_token" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"prefix" text NOT NULL,
	"can_write" boolean DEFAULT true NOT NULL,
	"created_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "api_token_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "translate"."key_comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key_id" uuid NOT NULL,
	"body" text NOT NULL,
	"source" "translate"."change_source" NOT NULL,
	"author_id" uuid,
	"token_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "translate"."key_location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key_id" uuid NOT NULL,
	"url" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"steps" text DEFAULT '' NOT NULL,
	"seen_at" timestamp with time zone,
	"seen_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "key_location_keyId_url_unique" UNIQUE("key_id","url")
);
--> statement-breakpoint
CREATE TABLE "translate"."overlay_grant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"origin" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "overlay_grant_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "translate"."project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"source_locale" text NOT NULL,
	"change_count" integer DEFAULT 0 NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "translate"."project_locale" (
	"project_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "project_locale_project_id_code_pk" PRIMARY KEY("project_id","code")
);
--> statement-breakpoint
CREATE TABLE "translate"."change_set" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"message" text NOT NULL,
	"source" "translate"."change_source" NOT NULL,
	"author_id" uuid,
	"token_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "change_set_projectId_number_unique" UNIQUE("project_id","number")
);
--> statement-breakpoint
CREATE TABLE "translate"."revision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigserial NOT NULL,
	"change_set_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"key_id" uuid,
	"key_name" text NOT NULL,
	"locale" text,
	"kind" "translate"."revision_kind" NOT NULL,
	"before" text,
	"after" text,
	"draft_group" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "translate"."translation" (
	"key_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"value" text,
	"draft_value" text,
	"draft_group" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_id" uuid,
	"synced_at" timestamp with time zone,
	"content_changed_at" timestamp with time zone,
	CONSTRAINT "translation_key_id_locale_pk" PRIMARY KEY("key_id","locale")
);
--> statement-breakpoint
CREATE TABLE "translate"."translation_key" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "translation_key_projectId_key_unique" UNIQUE("project_id","key")
);
--> statement-breakpoint
ALTER TABLE "translate"."api_token" ADD CONSTRAINT "api_token_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."key_comment" ADD CONSTRAINT "key_comment_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."key_comment" ADD CONSTRAINT "key_comment_key_id_translation_key_id_fk" FOREIGN KEY ("key_id") REFERENCES "translate"."translation_key"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."key_location" ADD CONSTRAINT "key_location_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."key_location" ADD CONSTRAINT "key_location_key_id_translation_key_id_fk" FOREIGN KEY ("key_id") REFERENCES "translate"."translation_key"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."overlay_grant" ADD CONSTRAINT "overlay_grant_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."project_locale" ADD CONSTRAINT "project_locale_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."change_set" ADD CONSTRAINT "change_set_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."revision" ADD CONSTRAINT "revision_change_set_id_change_set_id_fk" FOREIGN KEY ("change_set_id") REFERENCES "translate"."change_set"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."revision" ADD CONSTRAINT "revision_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."revision" ADD CONSTRAINT "revision_key_id_translation_key_id_fk" FOREIGN KEY ("key_id") REFERENCES "translate"."translation_key"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."translation" ADD CONSTRAINT "translation_key_id_translation_key_id_fk" FOREIGN KEY ("key_id") REFERENCES "translate"."translation_key"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "translate"."translation_key" ADD CONSTRAINT "translation_key_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "translate"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "key_comment_key_id_created_at_index" ON "translate"."key_comment" USING btree ("key_id","created_at");--> statement-breakpoint
CREATE INDEX "key_location_project_id_index" ON "translate"."key_location" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "change_set_project_id_created_at_index" ON "translate"."change_set" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "revision_change_set_id_index" ON "translate"."revision" USING btree ("change_set_id");--> statement-breakpoint
CREATE INDEX "revision_project_id_key_name_index" ON "translate"."revision" USING btree ("project_id","key_name");